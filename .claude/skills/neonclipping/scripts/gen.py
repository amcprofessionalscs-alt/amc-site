#!/usr/bin/env python3
"""neonclipping step 3: write a 1080x1920 HyperFrames composition per clip.

Usage: python3 -I gen.py <config.json> [clip ...]
Needs <workdir>/<clip>/assets/{edit.mp4,cam.mp4,edit.json} from cut.py and a HyperFrames
scaffold at <workdir>/proj (npx hyperframes init proj --skip-skills).
"""
import json, os, shutil, sys, html
cfg=json.load(open(sys.argv[1])); W=cfg["workdir"]; B=cfg.get("brand",{})
SRC_W,SRC_H=cfg.get("source_size",[1280,720])
CROP_Y=cfg.get("screen_y",[75,675])   # source rows that hold the useful screen (drops browser chrome/taskbar)
S=600/(CROP_Y[1]-CROP_Y[0])
PW,PH=1000,600
def src2ed(keep,t):
    off=0
    for x,y in keep:
        if t<x: return off
        if t<=y: return off+t-x
        off+=y-x
    return off
CFG={k:dict(title=v["title"],cam=v.get("focus",[[0,SRC_W/2,SRC_H/2,1]]),badges=v.get("badges",[])) for k,v in cfg["clips"].items()}
CTA=B.get("cta","Follow for more.")
HANDLE=B.get("handle","@Monte_Motivated"); SUB=B.get("sub","FOLLOW FOR DAILY AI SYSTEMS")
def groups(words):
    out=[];cur=[]
    for i,w in enumerate(words):
        cur.append(w)
        gap = words[i+1]["start"]-w["end"] if i+1<len(words) else 9
        if len(cur)>=3 or sum(len(x["text"])+1 for x in cur)>17 or w["text"][-1] in ".,?!" or gap>0.15:
            out.append(cur);cur=[]
    if cur: out.append(cur)
    return out
def build(name):
    d=f"{W}/{name}"; meta=json.load(open(f"{d}/assets/edit.json"))
    for f in ("hyperframes.json","package.json","meta.json","AGENTS.md","CLAUDE.md"):
        if os.path.exists(f"{W}/proj/{f}"): shutil.copy(f"{W}/proj/{f}",d)
    c=CFG[name]; keep=meta["keep"]; vd=round(meta["duration"]-0.05,3); END=2.6; T=round(vd+END,3)
    # camera keyframes in edited time
    kf=[]
    for st,fx,fy,z in c["cam"]:
        et=src2ed(keep,st)
        s=S*z; x=min(0,max(PW-SRC_W*s,PW/2-fx*s)); y=min(-CROP_Y[0]*s,max(PH-CROP_Y[1]*s,PH/2-fy*s))
        kf.append((round(et,3),round(x,1),round(y,1),round(z,3)))
    badges=[(round(src2ed(keep,t),3),txt) for t,txt in c["badges"]]
    gs=groups(meta["words"])
    gh=[];js=[]
    for gi,g in enumerate(gs):
        a=max(0.15,g[0]["start"]-0.05); b=min(vd,g[-1]["end"]+0.08)
        if gi+1<len(gs): b=min(b,max(a+0.2,gs[gi+1][0]["start"]-0.05))
        spans="".join(f'<span class="w" id="g{gi}w{wi}">{html.escape(w["text"])}</span> ' for wi,w in enumerate(g))
        gh.append(f'<div class="grp" id="g{gi}">{spans.replace("</span> ","</span>").strip()}</div>')
        js.append(f'cap(tl,"#g{gi}",{a:.3f},{b:.3f},[{",".join(f"{w["start"]:.3f}" for w in g)}]);')
    title="".join(f'<div class="tl"><span>{html.escape(l)}</span></div>' for l in c["title"])
    bh="".join(f'<div class="badge" id="b{i}"><i>&#10003;</i>{html.escape(t)}</div>' for i,(t,_) in enumerate([(x[1],0) for x in badges]))
    bjs="".join(f'tl.fromTo("#b{i}",{{opacity:0,y:-20,scale:.9}},{{opacity:1,y:0,scale:1,duration:.35,ease:"back.out(2)"}},{t:.3f});tl.to("#b{i}",{{opacity:0,y:-12,duration:.3,ease:"power2.in"}},{min(t+2.6,vd-0.4):.3f});' for i,(t,_) in enumerate(badges))
    camjs=f'tl.set("#scr",{{x:{kf[0][1]},y:{kf[0][2]},scale:{kf[0][3]}}},0);'
    for (t0,*_),(t1,x,y,z) in zip(kf,kf[1:]):
        camjs+=f'tl.to("#scr",{{x:{x},y:{y},scale:{z},duration:.6,ease:"power3.inOut"}},{max(t1-0.15,t0):.3f});'
    tlen=len(c["title"])
    doc=f'''<!doctype html>
<html lang="en"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=1080, height=1920" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
:root{{--black:#050505;--ink:#f4f4f4;--silver:#c9ccd1;--steel:#8a8f96;--display:"Montserrat";}}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:1080px;height:1920px;overflow:hidden;background:var(--black)}}
#root{{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:var(--display);
 background:radial-gradient(120% 60% at 50% 38%,#1b1c1f 0%,#0b0b0c 55%,#050505 100%)}}
.sheen{{position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,255,255,.018) 0 2px,transparent 2px 9px)}}
.silver{{background:linear-gradient(180deg,#ffffff 0%,#d9dce0 45%,#9da2a8 70%,#eef0f2 100%);-webkit-background-clip:text;background-clip:text;color:transparent}}
#head{{position:absolute;left:0;top:292px;width:1080px;text-align:center}}
#head .tl{{overflow:visible;line-height:1.02}}
#head .tl span{{display:inline-block;font-weight:900;font-size:54px;letter-spacing:-.02em;text-transform:uppercase;
 background:linear-gradient(180deg,#fff 0%,#dfe2e6 45%,#9da2a8 72%,#f2f3f5 100%);-webkit-background-clip:text;background-clip:text;color:transparent}}
#panel{{position:absolute;left:40px;top:{1120-PH}px;width:{PW}px;height:{PH}px;border-radius:28px;overflow:hidden;
 box-shadow:0 0 0 3px #b8bcc2,0 0 0 5px #2a2b2e,0 30px 80px rgba(0,0,0,.7);background:#111}}
#scr{{position:absolute;left:0;top:0;width:{SRC_W*S:.1f}px;height:{SRC_H*S:.1f}px;transform-origin:0 0}}
#bar{{position:absolute;left:40px;top:{1120-PH-14}px;width:{PW}px;height:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden}}
#barf{{width:100%;height:100%;background:linear-gradient(90deg,#8a8f96,#ffffff,#c9ccd1);transform-origin:0 50%}}
#caps{{position:absolute;left:0;top:1138px;width:1080px;height:110px}}
.grp{{position:absolute;left:120px;width:768px;top:0;text-align:center;font-weight:900;font-size:76px;line-height:1.05;
 letter-spacing:-.01em;text-transform:uppercase;opacity:0;visibility:hidden;white-space:nowrap;display:flex;justify-content:center;column-gap:.26em}}
.w{{display:inline-block;color:#7d8187}}
.w.on{{color:#ffffff;text-shadow:0 0 18px rgba(255,255,255,.45)}}
#camwrap{{position:absolute;left:{(1080-300)//2}px;top:1290px;width:300px;height:300px;border-radius:50%;overflow:hidden;
 box-shadow:0 0 0 5px #c9ccd1,0 0 0 9px #1a1a1c,0 20px 60px rgba(0,0,0,.8)}}
#cam{{position:absolute;left:0;top:0;width:300px;height:300px}}
#handle{{position:absolute;left:0;top:1612px;width:1080px;text-align:center;font-weight:700;font-size:34px;letter-spacing:.06em;color:var(--silver)}}
.badge{{position:absolute;left:80px;top:{1120-PH+24}px;padding:14px 24px;border-radius:999px;background:rgba(10,10,12,.86);
 border:2px solid #c9ccd1;color:#fff;font-weight:800;font-size:30px;letter-spacing:.05em;opacity:0}}
.badge i{{font-style:normal;color:#c9ccd1;margin-right:10px}}
#end{{position:absolute;inset:0;background:radial-gradient(90% 50% at 50% 45%,#1d1e21,#050505);opacity:0}}
#end .h{{position:absolute;left:0;top:640px;width:1080px;text-align:center;font-weight:900;font-size:96px;letter-spacing:-.02em}}
#end .rule{{position:absolute;left:340px;top:780px;width:400px;height:3px;background:linear-gradient(90deg,transparent,#d9dce0,transparent)}}
#end .cta{{position:absolute;left:120px;width:840px;top:830px;text-align:center;font-weight:800;font-size:54px;line-height:1.15;color:#f4f4f4}}
#end .sub{{position:absolute;left:0;top:1060px;width:1080px;text-align:center;font-weight:700;font-size:30px;letter-spacing:.22em;color:var(--steel)}}
</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{T}" data-width="1080" data-height="1920">
 <div class="sheen"></div>
 <div id="bar"><div id="barf"></div></div>
 <div id="panel" data-layout-allow-overflow><video id="scr" class="clip" data-start="0" data-duration="{vd}" data-track-index="0" data-has-audio="true" src="assets/edit.mp4" playsinline></video>
  {bh}</div>
 <div id="head" class="clip" data-start="0" data-duration="{vd}" data-track-index="1" data-track-kind="graphics">{title}</div>
 <div id="camwrap"><video id="cam" class="clip" data-start="0" data-duration="{vd}" data-track-index="2" muted src="assets/cam.mp4" playsinline></video></div>
 <div id="handle" class="clip" data-start="0" data-duration="{vd}" data-track-index="3">{HANDLE}</div>
 <div id="caps" class="clip" data-start="0" data-duration="{vd}" data-track-index="4" data-track-kind="captions">{"".join(gh)}</div>
 <div id="endc" class="clip" data-start="{vd-0.4:.3f}" data-duration="{END+0.4:.3f}" data-track-index="5" style="position:absolute;inset:0">
  <div id="end"><div class="h silver">{HANDLE}</div><div class="rule"></div><div class="cta">{html.escape(CTA)}</div><div class="sub">{html.escape(SUB)}</div></div></div>
</div>
<script>
document.querySelectorAll(".grp").forEach(g=>{{const f=window.__hyperframes&&window.__hyperframes.fitTextFontSize?window.__hyperframes.fitTextFontSize(g.textContent.toUpperCase(),{{fontFamily:"Montserrat",fontWeight:900,maxWidth:690,baseFontSize:76,minFontSize:44,step:2}}):null; if(f&&f.fontSize) g.style.fontSize=f.fontSize+"px";}});
const tl=gsap.timeline({{paused:true}});
function cap(tl,g,a,b,ws){{
  tl.set(g,{{visibility:"visible"}},a);
  tl.fromTo(g,{{opacity:0,scale:.86,y:16}},{{opacity:1,scale:1,y:0,duration:.14,ease:"back.out(2.4)"}},a);
  const kids=document.querySelectorAll(g+" .w");
  ws.forEach((t,i)=>{{ tl.set(kids[i],{{color:"#ffffff",textShadow:"0 0 18px rgba(255,255,255,.45)"}},Math.max(a,t));
    tl.fromTo(kids[i],{{scale:1.16}},{{scale:1,duration:.18,ease:"power2.out",immediateRender:false}},Math.max(a,t));
    if(i>0) tl.set(kids[i-1],{{color:"#d4d6da",textShadow:"none"}},Math.max(a,t)); }});
  tl.to(g,{{opacity:0,duration:.08,ease:"power2.in"}},b-0.08);
  tl.set(g,{{opacity:0,visibility:"hidden"}},b);
}}
// hook title: on screen at frame 0, then settles smaller
tl.fromTo("#head .tl span",{{scale:1.08}},{{scale:1,duration:.5,ease:"power3.out",stagger:.06}},0);
tl.fromTo("#head",{{scale:1.0}},{{scale:{0.78 if tlen>2 else 0.85},y:-10,duration:.5,ease:"power3.inOut"}},2.4);
tl.fromTo("#barf",{{scaleX:0}},{{scaleX:1,duration:{vd},ease:"none"}},0);
{camjs}
{bjs}
{"".join(js)}
tl.fromTo("#end",{{opacity:0}},{{opacity:1,duration:.4,ease:"power2.out"}},{vd-0.4:.3f});
tl.fromTo("#end .h",{{opacity:0,y:30}},{{opacity:1,y:0,duration:.45,ease:"power3.out"}},{vd-0.2:.3f});
tl.fromTo("#end .rule",{{scaleX:0}},{{scaleX:1,duration:.45,ease:"power3.out"}},{vd:.3f});
tl.fromTo("#end .cta",{{opacity:0,y:24}},{{opacity:1,y:0,duration:.45,ease:"power3.out"}},{vd+0.15:.3f});
tl.fromTo("#end .sub",{{opacity:0}},{{opacity:1,duration:.4}},{vd+0.35:.3f});
window.__timelines["main"]=tl; tl.seek(0);
</script></body></html>'''
    open(f"{d}/index.html","w").write(doc); print(name,"T",T,"groups",len(gs))
for n in (sys.argv[2:] or CFG): build(n)
