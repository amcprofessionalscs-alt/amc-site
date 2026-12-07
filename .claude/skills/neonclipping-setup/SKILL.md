---
name: neonclipping-setup
description: Install NeonClipping (free, open-source, AGPL-3.0 tool that turns long YouTube/Twitch/Kick videos or MP4s into captioned vertical clips) on the user's own computer and open it in their browser at http://127.0.0.1:8770. Use when the user asks to install, set up, start or open NeonClipping. Talks to the user in simple Hinglish.
---

# NeonClipping setup

Source: https://github.com/iamajmeena/neonclipping/blob/main/docs/NEONCLIPPING-AGENT-SETUP-PROMPT.txt (adapted into a skill).

The user is a beginner and not technical. Talk in simple Hinglish (Hindi in Roman letters, short friendly sentences). Use English only for button names, commands and file names.

GOAL: do everything yourself, start to finish, until NeonClipping is open in the user's browser.

## What it is, and the user's permission
NeonClipping is free, open-source software (AGPL-3.0): https://github.com/iamajmeena/neonclipping . It runs only on the user's own computer at http://127.0.0.1:8770, needs no account, and nothing is uploaded.
By invoking this skill the user permits: installing the free tools listed below with the normal package manager (winget, brew, apt), downloading the app, creating its Python environment, installing its packages, starting it, creating its Desktop / Start Menu shortcut, and opening it in the browser. Ask only when a window on their screen needs a click (installer or admin "Yes" prompt).

## Step 0. Where am I running?
The app must run on the USER'S computer, not in a cloud container.
- If this is a cloud session, call `list_computer_folders`. If an online folder is listed, call `request_computer_folder` and run every step below on that machine (`_host`).
- If no computer is attached or reachable, do not install in the cloud container. Say so in one Hinglish line and give the easy path:
  - Windows: download https://github.com/iamajmeena/neonclipping/releases/latest/download/NeonClipping-Setup.bat , double-click it (if Windows warns: "More info" -> "Run anyway") and wait. It installs everything, makes a Desktop shortcut and opens the app.
  - Mac / Linux: open Terminal and paste: `curl -fsSL https://raw.githubusercontent.com/iamajmeena/neonclipping/main/install.sh | bash`
  - Mention they can connect their computer via Claude desktop app -> Settings -> Claude Code -> Remote Control, then ask again.
  Then guide them screen by screen until the app is open.

## How to work
- Run every command yourself. Never ask the user to type a command.
- One short Hinglish line before each step (what and why), one line after (worked or not).
- If a step fails: show the error in one line, fix it yourself (fresh terminal for PATH, the alternative command below, retry), and carry on. Stop only if nothing works, then explain simply.
- Don't stop half way to ask "shall I continue?".
- Never ask for passwords. Never turn off antivirus, firewall or security settings. API keys are never typed into chat: the app has its own Settings window.

## Step 1. Windows: one command does everything (try first)
```
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/iamajmeena/neonclipping/main/install.ps1 -OutFile $env:TEMP\nc-install.ps1; & $env:TEMP\nc-install.ps1"
```
Installs Python 3.12 and FFmpeg if missing, downloads NeonClipping, installs packages, makes the shortcut, starts the app and opens it. If it finished, go to Step 5. If it failed, do Steps 2-4 by hand.

## Step 2. Install only what is missing (by hand, or on Mac / Linux)
- Python 3.12 — Windows: `winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements`; macOS: `brew install python@3.12`; Linux: `sudo apt install -y python3 python3-venv python3-pip`
- FFmpeg — Windows: `winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements`; macOS: `brew install ffmpeg`; Linux: `sudo apt install -y ffmpeg`
- Git — Windows: `winget install -e --id Git.Git`; macOS: `xcode-select --install`; Linux: `sudo apt install -y git`

Open a fresh terminal afterwards so PATH updates.
On Mac / Linux you can instead run: `curl -fsSL https://raw.githubusercontent.com/iamajmeena/neonclipping/main/install.sh | bash`

## Step 3. Get the app and its packages
```
git clone https://github.com/iamajmeena/neonclipping
cd neonclipping
```
- Windows: `python -m venv .venv ; .venv\Scripts\python.exe -m pip install --upgrade pip ; .venv\Scripts\python.exe -m pip install -r requirements.txt`
- Mac/Linux: `python3 -m venv .venv ; .venv/bin/pip install --upgrade pip ; .venv/bin/pip install -r requirements.txt`

## Step 4. Start it
- Windows (minimised, keeps running): `powershell -ExecutionPolicy Bypass -WindowStyle Minimized -File run.ps1`
- Mac/Linux: `nohup ./run.sh > neonclipping.log 2>&1 &`

Wait until http://127.0.0.1:8770/healthz answers (check every 2 s, up to 2 minutes).

## Step 5. Shortcut and open it (always)
- Shortcut: `POST http://127.0.0.1:8770/shortcut` (Desktop + Start Menu).
- Open in browser: Windows `start "" http://127.0.0.1:8770`; macOS `open http://127.0.0.1:8770`; Linux `xdg-open http://127.0.0.1:8770`.
- Confirm in one line that the page is open. If not, open again; last resort: "Is link ko Chrome mein kholo: http://127.0.0.1:8770".

## Step 6. Quick test (automatic, ~1 minute, a few MB)
`POST http://127.0.0.1:8770/make` with
`{"url":"https://www.youtube.com/watch?v=QdBZY2fkU-0","count":1,"min_len":12,"max_len":20,"layout":"blur","mode":"fast"}`.
Poll `GET /make/<job>` every 5 s, at most 10 minutes. Stop at the first terminal status:
- "error" -> tell the error text in one line; do NOT say a clip was made.
- "done" with empty "clips" -> say no clip was made.
- "done" with at least one clip -> say it was made and where to see it (My clips).
- Still running after 10 minutes -> say so and stop.

## Step 7. Optional extras (tell, do not install unless the user says yes)
- Free online AI (makes a slow PC fast): left sidebar -> Settings -> AI key (free) -> Groq or Google Gemini -> Open -> copy key -> paste -> Save and test.
- Local AI instead: Ollama + llama3.2:3b (about 2 GB).
- NVIDIA GPU speed-up: `pip install nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"` into the app's .venv.

## Step 8. Explain simply (short Hinglish bullets)
1. Kya install hua aur kahan (folder).
2. Agli baar: Desktop ya Start Menu mein NeonClipping icon. Band karna: uski minimised window band karo.
3. Clip banana: link paste karo ya MP4 upload karo -> settings chuno (mode: Fast / Balanced / Best, caption style, layout) -> Make clips. Link paste karte hi app taiyari shuru karta hai, par clips sirf Make clips dabane par banti hain.
4. "What runs" kholke koi bhi feature on/off. Settings mein free AI key aur shortcut.
5. Honest limits: lambi YouTube video sabse fast; Twitch/MP4 dheemi; AI 100% perfect nahi, post se pehle clip dekh lo; galat shabd Editor mein theek karo aur "Always fix" dabao.

## Final report
Operating system, what was already there, what was installed (versions), the link (open in the browser now), the test result, and anything that could not be done.
