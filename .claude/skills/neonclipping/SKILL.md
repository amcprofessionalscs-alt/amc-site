---
name: neonclipping
description: Turn a raw screen-recording or talking-head video (Descript, Loom, phone) into 2–3 dynamic vertical captioned clips in the @Monte_Motivated black-and-silver look, decide where each one goes, and schedule them through Buffer. Use when Demonte asks to "clip", "neonclip", clean up, cut up or post a video he just uploaded or recorded.
---

# neonclipping

End to end: **find the upload → cut and clean → vertical captioned clips → check → deliver → post.** Proven on the GrokBot Bot Marketplace video (Dec 7, 2026). `examples/grokbot.json` is that run's full config; copy it as a starting point.

Brand defaults (confirm once if anything is new): handle **@Monte_Motivated**, **black and silver**, Montserrat 900, 9:16 at 1080×1920, 25–60 s per clip, end card = handle + a CTA he supplies (default "Comment <KEYWORD> and I'll send you my setup."). AI/productivity content is Monte / Next Step OS. **Never** post it to the AMC Professionals cleaning page, and never mix brands in one clip.

## 1. Find and fetch the source

- "The video I just uploaded" is usually the newest MP4/MOV in Google Drive: run `list_recent_files`. A Descript export shows up as `<Title>.mp4`.
- The Google Drive connector refuses files over **10 MB** in either direction. Download big files with Composio `GOOGLEDRIVE_DOWNLOAD_FILE`, which returns a 1-hour `s3url`, then `curl` it into a fresh working folder. If Composio's googledrive isn't connected, `COMPOSIO_MANAGE_CONNECTIONS` gives a link to send him.
- `read_file_content` on the video returns Descript's transcript, which is good for planning before the download finishes.
- Descript MP4s carry a caption track: `ffmpeg -i source.mp4 -map 0:s:0 subs.srt`. Those cue timings drive the captions. Whisper can't download its model on this network, so don't wait on `hyperframes transcribe`.

## 2. Look before cutting (privacy check is mandatory)

- Make contact sheets: `ffmpeg -i source.mp4 -vf "fps=1/10,scale=320:-1,tile=4x4" -frames:v 1 sheet.png`, plus full-size frames around every planned cut.
- **Blur anything private**: client emails, names, dollar amounts, open chats, inboxes, API keys. The GrokBot video opened on a chat holding a client's email address and invoice totals. Put each one in `blur` as `{x,y,w,h,start,end}` in source pixels and seconds.
- Find the webcam bubble (`cam_crop: [x, y, size]`). It becomes its own circle, and the copy inside the panel gets blurred out.
- Find where the useful screen sits vertically (`screen_y`), so browser chrome and the taskbar stay out.
- Cut out the Descript/Loom editor UI that shows at the very start or end.

## 3. Pick the clips

Read the transcript and pick **2–3 clips**, each cut from source ranges (`ranges`, in seconds), ending on a word:
- **Main** (45–60 s): the whole story, tightened, with filler cut out ("Open.", "Hold on.", "Uh…").
- **Hook** (20–30 s): the single most valuable claim, with a bold benefit title.
- **List or angle** (30–45 s): a second angle for the next day.

Title: 2–3 short lines, on screen at frame 0, stating only what actually happens in the video. Use `fixes` to correct names to what's on screen (he says "steals and clip dares" for **Stills & Clips Desk**). Add `focus` keyframes `[srcTime, x, y, zoom]` to push in on what he's talking about, and `badges` `[srcTime, "TEXT"]` for "BOT ADDED"-style moments.

## 4. Build

```bash
npx -y skills add heygen-com/hyperframes --all -a claude-code -g -y      # once per session
HF="node ~/.claude/skills/hyperframes/scripts/plugin-cli.mjs"
cd <workdir> && $HF init proj --skip-skills --skill=hyperframes       # scaffold that gen.py copies
python3 -I <skill>/scripts/cut.py  config.json      # trims, squeezes pauses, blurs, cleans audio to -14 LUFS, maps words
python3 -I <skill>/scripts/gen.py  config.json      # writes <workdir>/<clip>/index.html
cd <workdir>/<clip> && $HF check --json && $HF snapshot --at 0,<mid>,<end-1> --no-end -o ../snap_<clip>
$HF render -o ../out_<clip>.mp4                      # ~2–4 min per clip; run in the background
```

Layout gen.py produces: silver title (y≈292) → progress bar → rounded screen panel 1000×600 with GSAP pans and punch-ins → word-by-word captions (current word white with a glow, spoken words light grey, coming words dim) → webcam circle with silver ring → handle → end card.

Known traps, already fixed in the scripts (keep them fixed):
- Word pop tweens need `immediateRender:false`, or words that haven't been spoken yet render pre-scaled and run together ("HASSOME").
- Caption groups use flex + `column-gap`, not text spaces.
- The webcam comes from the **unblurred** source, or the privacy blur hits his face.
- The panel's `y` is clamped so the taskbar never shows.
- `check` warns about TikTok's right edge on wide captions and about the handle sitting under the safe zone. Both are accepted.

**Look at the snapshots** before rendering: frame 0 is the hook, nothing private is readable, captions are spaced, and no face is duplicated.

## 5. Deliver

Copy the renders to `/mnt/user-data/outputs/` and send them with `SendUserFile`, with one line each (moment, length). Include `POSTING_PLAN.md` with a caption in his voice and 3–5 hashtags per clip.

## 6. Post (Buffer)

Buffer (org "My organization", timezone America/Phoenix) has: **monte_motivated Instagram** (business), **Demonte Williams LinkedIn**, and **AMC Professionals LLC Facebook** (keep AI content off this one). TikTok and YouTube aren't connected, so tell him to upload those by hand.

Buffer needs a **public, direct** video URL:
1. Re-encode each clip to ≤7 MB so it fits the Drive connector (two-pass x264 at about `6.6 MB × 8 / seconds − 110` kbps video, 96k audio).
2. Upload to Drive with `create_file` (file reference `sha256:<hash>:<path>`, `disableConversionToGoogleType`).
3. `share_file` with `permissionId: "anyoneWithLink"` — **only after he says yes** to making those files public.
4. Video URL: `https://drive.usercontent.google.com/download?id=<ID>&export=download&confirm=t`. Composio's temporary `s3url` gets rejected ("Video could not be read").

Default distribution: main clip → Instagram Reel plus LinkedIn, `shareNow`. Hook → Instagram Reel at midday (`customScheduled`, `-07:00`). Angle clip → Instagram Reel the next morning around 7:30. Instagram needs `metadata.instagram {type: "reel", shouldShareToFeed: true}`. Confirm `status: "sent"` with `get_post` and give him the `externalLink`s. Remind him to keep the Drive files shared until the last scheduled post goes out, then make them private again.
