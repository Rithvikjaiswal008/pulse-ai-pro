# Pulse AI Pro

A responsive, multi-model AI workspace featuring **`Best of All (Fusion)`**, **Groq (`GPT OSS 120B`, `GPT OSS 20B`, `Qwen 3.8 27B Vision`)**, **Google Gemini (`Gemini 3.8 Flash`, `Gemini 3.5 Flash-Lite`)**, live **Web Search**, **Code Interpreter**, **AI Image Generation**, **10s Cinema Video Studio**, **Camera & Screen Capture**, **Live Voice Mode**, **14 Creative & Vision Modes**, a **live 3D frosted-glass Pulse Core logo**, and a **thunderbolt opening splash**.

## Ready-Now Models (via Environment Variables)

- **`Best of All (Fusion)`** — Runs all active providers (**Groq + Gemini**, plus OpenAI/Claude if keyed) in parallel and synthesizes the single best answer, showing every model's raw response inside **Thought process**.
- **`openai/gpt-oss-120b`** *(Flagship)* — 131K context, reasoning effort (`Low` / `Balanced` / `Deep`), live **Web Search** (`browser_search`), and **Code Interpreter** (`code_interpreter`)
- **`gemini-3.8-flash`** *(Google · 1M context)* — Vision + reasoning with automatic failover to `gemini-3.5-flash-lite` on `503`
- **`gemini-3.5-flash-lite`** *(Google · 1M context)* — Ultra-fast multimodal Vision & chat
- **`qwen/qwen3.8-27b`** *(Vision · 131K)* — Multimodal camera, screen & video frame analysis
- **`openai/gpt-oss-20b`** *(Fast · 131K)* — Ultra-fast reasoning with **Web Search** & **Code Interpreter**

### Optional BYO-Key Providers (`Settings → AI Providers`)
- **Anthropic:** `Claude Sonnet 4.5`, `Claude Opus 4.1`, `Claude Haiku 4.5` *(with Vision)*
- **OpenAI:** `GPT-4.1`, `GPT-4o` *(with Vision)*
- **Custom / OpenRouter / Astra:** Any OpenAI-compatible Base URL, Model ID & API key

## Features

- **Thunderbolt Opening Splash** & **Interactive 3D Glass Pulse Core Logo** (60 FPS orbital wave ribbons, cursor-tracked lighting & 3D tilt, click shockwave → Live Voice Mode)
- **Smart Auto-Failover:** Automatically retries `gpt-oss-120b` → `gpt-oss-20b` → `gemini-3.5-flash-lite` on `429` rate limits, and `gemini-3.8-flash` → `gemini-3.5-flash-lite` on `503`
- **Live Web Search** (`browser_search`) with clean circular citation chips + **Code Interpreter** (`code_interpreter`)
- **AI Image Generation** (`/api/image`) with automatic **AI Art-Direction prompt enhancement**, download, and **10s Video** conversion
- **Cinema Video Studio** (`16:9`, `9:16`, `1:1`) — AI storyboard generator, 5 Art Direction styles, 4 Camera Motion presets, smooth cross-dissolves, cinema letterbox bars, light leaks, per-scene `↻ AI Image` re-roll, and real **`.webm` / `.mp4` download**
- **Upload & Analyze Video** (`.mp4`, `.webm`, `.mov`) — automatic chronological key-frame extraction sent straight to Vision
- **Camera Capture & Screen Snapshot** — live webcam (front/rear Flip) and screen capture straight to Vision
- **Live Voice Mode** (`English`, `हिन्दी · Hindi`, `తెలుగు · Telugu`) — continuous auto-listen loop, **Instant 1-sentence** mode, sentence-chunked TTS with auto-resume, and voice dictation
- **14 Creative & Vision Pro Modes** — Balanced, Canvas Writer, Art & SVG Studio, Code Architect, Deep Research, Data & Math, Study & Quiz, Idea Lab, Prompt Enhancer, Translate & Tone, OCR & Doc Vision, Screenshot Debugger, Pro Photo Analyst, Chart & Math Vision
- **Live HTML / SVG Canvas Preview** — sandboxed `Preview` + one-click Download on every `html` / `svg` code block
- **Chat Management:** search, pin, duplicate, rename, delete, edit & resend, continue, regenerate, Markdown/JSON export, JSON backup import, Dark & Light themes, mobile drawer layout

## Deploy Publicly (Render / Docker)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Rithvikjaiswal008/pulse-ai-pro)

Set these **Environment Variables** in your host dashboard (no secrets are stored in this repo):
- `GROQ_API_KEY` — required for Groq models, Web Search, Code Interpreter & Whisper
- `GEMINI_API_KEY` — optional (enables `Gemini 3.8 Flash`, `Gemini 3.5 Flash-Lite`, failover & Fusion)
- `HOST` = `0.0.0.0` (default)
- `PORT` = `8000` (default)

## Local Run

```bash
pip install -r requirements.txt
export GROQ_API_KEY="your_groq_key"
export GEMINI_API_KEY="your_gemini_key" # optional
python3 app.py
```

Open **http://127.0.0.1:8000**.

> **Security:** All API keys stay strictly server-side in environment variables. Saved chats, settings, and optional BYO provider keys live privately in each user's browser `localStorage`.
