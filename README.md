# Pulse AI Pro

A complete, responsive ChatGPT-style AI workspace powered by Groq's flagship models out of the box—plus optional BYO-key support for Anthropic Claude, OpenAI, Google Gemini, and Custom / Astra / OpenRouter endpoints.

## Models Included

### Active Immediately (Groq — Ready Now)
- **`openai/gpt-oss-120b`** *(Default Flagship)* — 131K context, reasoning effort control (`Low` / `Balanced` / `Deep`), live **Web Search** (`browser_search`), and **Code Interpreter** (`code_interpreter`)
- **`qwen/qwen3.8-27b`** *(Vision)* — 131K context multimodal image + text analysis (camera, screen capture, `⌘V` paste, drag & drop)
- **`openai/gpt-oss-20b`** *(Fast)* — Ultra-fast 131K reasoning model with **Web Search** & **Code Interpreter**

### Optional BYO-Key Providers (`Settings → AI Providers`)
- **Anthropic:** `Claude Sonnet 4.5`, `Claude Opus 4.1`, `Claude Haiku 4.5` *(all with Vision)*
- **OpenAI:** `GPT-4.1`, `GPT-4o` *(with Vision)*
- **Google:** `Gemini 2.5 Pro`, `Gemini 2.5 Flash` *(with Vision)*
- **Custom / Astra / OpenRouter:** Any OpenAI-compatible Base URL, Model ID, and API key

## All Features

- **Model Switcher** with capability badges (`REASONING`, `WEB`, `CODE`, `VISION`, `FAST`) and context window indicators
- **Live Web Search** (`browser_search`) with clean circular citation chips (`1`, `2`, ...)
- **Code Interpreter** (`code_interpreter`) for exact math, modeling & Python execution on Groq servers
- **Camera Capture** (`Camera` button) — live webcam with front/rear Flip, Take Photo, Retake, and auto-switch to Vision
- **Screen Capture** (`Screen` button) — snap any window/tab/screen straight to Vision
- **Live Voice Conversation Mode** (emerald waveform button) — animated orb overlay with hands-free listen → think → speak loop
- **Voice Dictation & Read Aloud** — mic button in composer + `Read` button on every assistant reply
- **14 Creative & Vision Pro Studio Modes** (`Modes` button):
  - Balanced · Canvas Writer · Art & SVG Studio · Code Architect · Deep Research · Data & Math · Study & Quiz · Idea Lab · Prompt Enhancer · Translate & Tone
  - Vision Pro: **OCR & Doc Vision** · **Screenshot Debugger** · **Pro Photo Analyst** · **Chart & Math Vision**
- **Live HTML / SVG Canvas Preview** — green `Preview` button on every `html` or `svg` code block with sandboxed live preview and one-click Download
- **Collapsible Thought Process** reasoning accordion on replies
- **Full Chat Management** — search, pin, duplicate, rename, delete, edit & resend, continue, regenerate, Markdown/JSON export, and JSON backup import
- **Share & Access Modal** — shows local URL, live Wi-Fi LAN URL (`http://<mac-ip>:8000`), and cloud deployment steps
- **Dark & Light Themes** + responsive mobile drawer + keyboard shortcuts (`⌘K`, `⌘B`, `⌘V`, `Esc`)

## How Anyone Can Access It

1. **On Your Mac:** Open **`Pulse Chat.app`** from `/Applications` (or Spotlight → `Pulse Chat`).
2. **Same Wi-Fi (Phone / Laptop / Tablet):** Click **Share** in the top bar and open the displayed LAN URL (`http://<mac-ip>:8000`). *(Note: browsers require HTTPS for Camera/Screen/Mic on other devices.)*
3. **Permanent Public `https://` Link:** Upload `app.py`, `requirements.txt`, `Dockerfile`, `render.yaml`, and `static/` to a **private** GitHub repo (remove the hardcoded fallback key in `app.py` first!), deploy on **Render.com** or **Railway.app**, and set `GROQ_API_KEY` as an environment variable.

## File Guide

- `app.py` — Python backend (Groq + multi-provider routing; used for cloud deployment)
- `PulseServer.java` — Zero-install Java 27 backend (used by `Pulse Chat.app` on macOS)
- `static/index.html` — Layout & modals (Camera, Modes, Preview, Voice, Share, Settings)
- `static/styles.css` — Dark/Light design system & responsive mobile layout
- `static/app.js` — All frontend chat, studio modes, capture, preview, and multi-provider logic
- `Dockerfile`, `render.yaml`, `.env.example`, `.gitignore` — Cloud deployment configuration
- `requirements.txt` — Python dependency (`openai>=1.0.0`)

> **Security:** Never expose API keys in frontend JavaScript or commit real keys to a public repository. Your saved chats, settings, and optional BYO provider keys live privately in your browser's `localStorage`.
