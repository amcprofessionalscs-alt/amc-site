#!/usr/bin/env python3
"""neonclipping step 2: cut + clean each clip and map caption words to the edited timeline.

Usage: python3 -I cut.py <config.json> [clip ...]
Writes <workdir>/<clip>/assets/{edit.mp4, cam.mp4, edit.json}.
"""
import json, os, re, subprocess, sys, wave
import numpy as np

cfg = json.load(open(sys.argv[1]))
W = cfg["workdir"]; SRC = cfg["source"]
CAM = cfg.get("cam_crop")            # [x, y, size] of the webcam bubble in the source, or null
BLURS = cfg.get("blur", [])          # [{x,y,w,h,start,end}] source-time regions to blur (private info)
HIDE_CAM_IN_PANEL = cfg.get("hide_cam_in_panel", True)

def srt_cues(path):
    txt = open(path, encoding="utf-8").read()
    out = []
    for blk in re.split(r"\n\s*\n", txt.strip()):
        lines = blk.strip().splitlines()
        m = next((re.match(r"(\d+):(\d+):(\d+)[,.](\d+) --> (\d+):(\d+):(\d+)[,.](\d+)", l) for l in lines if "-->" in l), None)
        if not m: continue
        g = list(map(int, m.groups()))
        a = g[0]*3600+g[1]*60+g[2]+g[3]/1000; b = g[4]*3600+g[5]*60+g[6]+g[7]/1000
        text = " ".join(l for l in lines[lines.index(next(l for l in lines if "-->" in l))+1:])
        out.append([a, b, re.sub(r"^[^:]{2,40}:\s+", "", text)])  # drop "Speaker Name:" labels
    return out

CUES = cfg.get("cues") or srt_cues(cfg["srt"])
for fix_from, fix_to in cfg.get("fixes", {}).items():   # brand/name corrections
    for c in CUES: c[2] = c[2].replace(fix_from, fix_to)

# loudness envelope (50 ms windows) -> quiet threshold
wav = f"{W}/_src.wav"
if not os.path.exists(wav):
    subprocess.run(["ffmpeg","-v","error","-y","-i",SRC,"-vn","-ac","1","-ar","16000",wav], check=True)
w = wave.open(wav); a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float)
n = len(a)//800; db = 20*np.log10(np.sqrt((a[:n*800].reshape(n,800)**2).mean(1))/32768+1e-9)
thr = np.percentile(db, 30) + 3

def gaps(a, b):
    out = []; s = None
    for i in range(int(a/0.05), min(int(b/0.05), len(db))):
        q = db[i] < thr
        if q and s is None: s = i
        if not q and s is not None:
            if (i-s)*0.05 > 0.45: out.append((s*0.05, i*0.05))
            s = None
    return out

def words_in(a, b, t):
    ws = t.split(); L = sum(len(x)+1 for x in ws); cur = a; res = []
    for x in ws:
        d = (b-a)*(len(x)+1)/L; res.append([x, cur, cur+d]); cur += d
    return res

def build(name, ranges):
    keep = []
    for a, b in ranges:
        cur = a
        for g0, g1 in gaps(a, b):          # squeeze internal pauses > 0.45 s to ~0.24 s
            if g0 <= a+0.05: cur = max(cur, g1-0.12); continue
            if g1 >= b-0.05: b = min(b, g0+0.15); break
            keep.append((cur, g0+0.12)); cur = g1-0.12
        keep.append((cur, b))
    keep = [(round(x,3), round(y,3)) for x, y in keep if y-x > 0.1]
    def m(t):
        off = 0
        for x, y in keep:
            if t < x: return off
            if t <= y: return off+t-x
            off += y-x
        return off
    words = []
    for ca, cb, ct in CUES:
        for wd, s, e in words_in(ca, cb, ct):
            if any(x <= (s+e)/2 <= y for x, y in keep):
                words.append({"text": wd, "start": round(m(s),3), "end": round(m(e),3)})
    k = len(keep)
    # panel video: blur private regions + the webcam bubble, then cut
    chain = ["[0:v]null[p0]"]; last = "p0"
    regions = list(BLURS)
    if CAM and HIDE_CAM_IN_PANEL:
        x, y, s = CAM; regions.append({"x": max(0,x-14), "y": max(0,y-14), "w": s+30, "h": s+30, "dark": True})
    for i, r in enumerate(regions):
        en = f":enable='between(t,{r['start']},{r['end']})'" if "start" in r else ""
        dark = ",eq=brightness=-0.25" if r.get("dark") else ""
        chain.append(f"[{last}]split=2[q{i}][c{i}];[c{i}]crop={r['w']}:{r['h']}:{r['x']}:{r['y']},boxblur=18:3{dark}[k{i}];[q{i}][k{i}]overlay={r['x']}:{r['y']}{en}[p{i+1}]")
        last = f"p{i+1}"
    chain.append(f"[{last}]split={k}" + "".join(f"[s{i}]" for i in range(k)))
    for i, (x, y) in enumerate(keep):
        chain.append(f"[s{i}]trim={x}:{y},setpts=PTS-STARTPTS[v{i}];[0:a]atrim={x}:{y},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={max(0,y-x-0.03):.3f}:d=0.03[a{i}]")
    chain.append("".join(f"[v{i}][a{i}]" for i in range(k)) + f"concat=n={k}:v=1:a=1[vc][ac]")
    chain.append("[ac]highpass=f=80,afftdn=nf=-30,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,loudnorm=I=-14:TP=-1.5:LRA=9[ao]")
    d = f"{W}/{name}/assets"; os.makedirs(d, exist_ok=True)
    subprocess.run(["ffmpeg","-v","error","-y","-i",SRC,"-filter_complex",";".join(chain),"-map","[vc]","-map","[ao]",
        "-c:v","libx264","-preset","veryfast","-crf","16","-g","30","-r","30","-c:a","aac","-b:a","192k","-ar","48000",f"{d}/edit.mp4"], check=True)
    if CAM:   # webcam from the UNblurred source, upscaled for the circle
        x, y, s = CAM; inner = int(s*0.92); ox, oy = x+(s-inner)//2, y+(s-inner)//2
        cf = ";".join(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS[u{i}]" for i, (a, b) in enumerate(keep)) + ";" + \
             "".join(f"[u{i}]" for i in range(k)) + f"concat=n={k}:v=1:a=0,crop={inner}:{inner}:{ox}:{oy},scale=600:600:flags=lanczos,unsharp=5:5:0.6[cv]"
        subprocess.run(["ffmpeg","-v","error","-y","-i",SRC,"-filter_complex",cf,"-map","[cv]","-c:v","libx264","-preset","veryfast","-crf","17","-g","30","-r","30",f"{d}/cam.mp4"], check=True)
    dur = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"{d}/edit.mp4"]))
    json.dump({"keep": keep, "duration": dur, "words": words}, open(f"{d}/edit.json","w"), indent=1)
    print(name, "segments", len(keep), "dur", round(dur,2), "words", len(words))

for nm in (sys.argv[2:] or cfg["clips"]): build(nm, cfg["clips"][nm]["ranges"])
