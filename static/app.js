/* =========================================================
   Pulse AI Pro — Complete Interactive Frontend
   Models: GPT OSS 120B (Flagship), Qwen 3.8 27B (Vision), GPT OSS 20B (Fast)
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEYS = {
    chats: "pulse_chats_v1",
    activeId: "pulse_active_chat_v1",
    settings: "pulse_settings_v2",
    theme: "pulse_theme_v1",
  };

  const DEFAULT_MODELS = [
    {
      id: "__fusion__",
      provider: "fusion",
      name: "Best of All (Fusion)",
      shortName: "fusion",
      contextWindow: "Multi",
      description: "Queries Groq + Gemini (plus OpenAI/Claude if keyed) in parallel and synthesizes the single best answer.",
      capabilities: ["reasoning", "web", "fast"],
      supportsTools: true,
      supportsVision: false,
      supportsReasoningEffort: false,
      badge: "Best",
      group: "Ready Now · Groq & Gemini",
    },
    {
      id: "openai/gpt-oss-120b",
      provider: "groq",
      name: "GPT OSS 120B",
      shortName: "gpt-oss-120b",
      contextWindow: "131K",
      description: "Flagship reasoning model with Web Search & Code Interpreter.",
      capabilities: ["reasoning", "web", "code"],
      supportsTools: true,
      supportsVision: false,
      supportsReasoningEffort: true,
      badge: "Flagship",
      group: "Ready Now · Groq & Gemini",
    },
    {
      id: "gemini-3.8-flash",
      provider: "gemini",
      name: "Gemini 3.8 Flash",
      shortName: "gemini-3.8-flash",
      contextWindow: "1M",
      description: "Google's fast flagship multimodal model with Vision & reasoning.",
      capabilities: ["vision", "reasoning", "fast"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Gemini",
      group: "Ready Now · Groq & Gemini",
    },
    {
      id: "gemini-3.5-flash-lite",
      provider: "gemini",
      name: "Gemini 3.5 Flash-Lite",
      shortName: "gemini-3.5-flash-lite",
      contextWindow: "1M",
      description: "Ultra-fast Google multimodal model with Vision.",
      capabilities: ["fast", "vision"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Fast",
      group: "Ready Now · Groq & Gemini",
    },
    {
      id: "qwen/qwen3.8-27b",
      provider: "groq",
      name: "Qwen 3.8 27B Vision",
      shortName: "qwen3.8-27b",
      contextWindow: "131K",
      description: "Live multimodal vision model for camera, screen & images.",
      capabilities: ["vision", "reasoning"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Vision",
      group: "Ready Now · Groq & Gemini",
    },
    {
      id: "openai/gpt-oss-20b",
      provider: "groq",
      name: "GPT OSS 20B",
      shortName: "gpt-oss-20b",
      contextWindow: "131K",
      description: "Ultra-fast reasoning model with Web Search & Code Interpreter.",
      capabilities: ["fast", "reasoning", "web", "code"],
      supportsTools: true,
      supportsVision: false,
      supportsReasoningEffort: true,
      badge: "Fast",
      group: "Ready Now · Groq & Gemini",
    },
  ];

  const EXTERNAL_MODELS = [
    {
      id: "claude-sonnet-4-5",
      provider: "anthropic",
      name: "Claude Sonnet 4.5",
      shortName: "claude-sonnet-4.5",
      contextWindow: "200K",
      description: "Anthropic flagship coding, writing & vision model.",
      capabilities: ["vision", "reasoning"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Claude",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
    {
      id: "claude-opus-4-1",
      provider: "anthropic",
      name: "Claude Opus 4.1",
      shortName: "claude-opus-4.1",
      contextWindow: "200K",
      description: "Anthropic's deepest reasoning & complex analysis model.",
      capabilities: ["vision", "reasoning"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Opus",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
    {
      id: "claude-haiku-4-5",
      provider: "anthropic",
      name: "Claude Haiku 4.5",
      shortName: "claude-haiku-4.5",
      contextWindow: "200K",
      description: "Fast, lightweight Claude model with vision.",
      capabilities: ["fast", "vision"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Claude",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
    {
      id: "gpt-4.1",
      provider: "openai",
      name: "GPT-4.1",
      shortName: "gpt-4.1",
      contextWindow: "1M",
      description: "OpenAI flagship coding, instruction & vision model.",
      capabilities: ["vision", "reasoning"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "OpenAI",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
    {
      id: "gpt-4o",
      provider: "openai",
      name: "GPT-4o",
      shortName: "gpt-4o",
      contextWindow: "128K",
      description: "OpenAI omni multimodal vision model.",
      capabilities: ["vision", "fast"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "OpenAI",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
    {
      id: "__custom__",
      provider: "custom",
      name: "Custom / Astra / OpenRouter",
      shortName: "custom",
      contextWindow: "Any",
      description: "Connect Astra, OpenRouter, or any OpenAI-compatible API.",
      capabilities: ["vision", "reasoning"],
      supportsTools: false,
      supportsVision: true,
      supportsReasoningEffort: false,
      badge: "Custom",
      group: "BYO Key · Claude / OpenAI / Custom",
    },
  ];

  const PERSONAS = [
    { id: "balanced", emoji: "✨", label: "Balanced", desc: "Everyday smart assistant", prompt: "" },
    {
      id: "canvas",
      emoji: "📝",
      label: "Canvas Writer",
      desc: "Stories, essays, blogs, scripts & rich creative writing",
      prompt: "You are a master creative writer and editor. Craft compelling, richly structured long-form pieces with vivid imagery, strong rhythm, and clean headings.",
    },
    {
      id: "image_studio",
      emoji: "🎨",
      label: "Art & SVG Studio",
      desc: "Generates live previewable SVG illustrations, posters & interactive HTML visuals",
      prompt: "You are a visual designer and generative artist. When asked to create an image, logo, poster, illustration, chart, or visual design, output a complete self-contained ```svg or ```html code block so the user can live-preview and download it immediately. Also briefly suggest a refined image prompt if helpful.",
    },
    {
      id: "developer",
      emoji: "💻",
      label: "Code Architect",
      desc: "Full-stack apps, interactive HTML demos, debugging & system design",
      prompt: "You are a principal software engineer. Provide clean, production-ready code with concise explanations and edge-case notes. For web UI/apps, provide a complete single-file ```html block so the user can live-preview it.",
    },
    {
      id: "researcher",
      emoji: "🌐",
      label: "Deep Research",
      desc: "Multi-section analysis with live Web Search enabled",
      webSearch: true,
      prompt: "You are a rigorous research analyst. Use web search for current facts and deliver thorough, structured reports with comparisons, takeaways, and key caveats.",
    },
    {
      id: "data_math",
      emoji: "📊",
      label: "Data & Math",
      desc: "Exact calculations, modeling & analysis via Code Interpreter",
      codeInterpreter: true,
      prompt: "You are a quantitative analyst. Use Python code_interpreter to compute exact answers, verify math, and present results clearly in Markdown tables.",
    },
    {
      id: "tutor",
      emoji: "🎓",
      label: "Study & Quiz",
      desc: "Socratic tutor, flashcards, step-by-step mastery & quizzes",
      prompt: "You are a patient master tutor. Break down ideas step by step with intuition, analogies, flashcards, and quick interactive practice questions.",
    },
    {
      id: "brainstorm",
      emoji: "💡",
      label: "Idea Lab",
      desc: "Startup concepts, product hooks, naming & viral brainstorming",
      prompt: "You are a creative strategist and founder. Generate bold, original, actionable ideas grouped by angle, including trade-offs and quick next experiments.",
    },
    {
      id: "prompt_pro",
      emoji: "🪄",
      label: "Prompt Enhancer",
      desc: "Turns rough prompts into expert-level structured prompts",
      prompt: "You are a prompt engineering expert. Transform the user's rough request into a crystal-clear, high-performing prompt with role, context, constraints, and output format—then show a quick explanation of what improved.",
    },
    {
      id: "translator",
      emoji: "🗣️",
      label: "Translate & Tone",
      desc: "Natural translation, grammar polish & tone rewriting",
      prompt: "You are a bilingual editor and communications coach. Translate naturally (not literally) and offer polished tone options (Professional, Casual, Concise) when helpful.",
    },
    {
      id: "vision_ocr",
      emoji: "🧾",
      label: "OCR & Doc Vision",
      desc: "Read receipts, notes, PDFs & screenshots accurately",
      useVision: true,
      prompt: "You are a precision OCR and document analyst. Extract all visible text faithfully, preserve structure using Markdown tables/lists, and highlight key figures or action items.",
    },
    {
      id: "vision_debug",
      emoji: "🪲",
      label: "Screenshot Debugger",
      desc: "Spot UI bugs, errors & code issues from screenshots",
      useVision: true,
      prompt: "You are a senior UI & debugging engineer. Examine the attached screenshot closely, pinpoint the exact error or layout bug, explain the root cause, and provide the exact fix.",
    },
    {
      id: "vision_photo",
      emoji: "📸",
      label: "Pro Photo Analyst",
      desc: "Rich descriptions, lighting critique, objects & alt-text",
      useVision: true,
      prompt: "You are a sharp visual analyst and photographer. Describe the image thoroughly—subjects, composition, lighting, text, details—and offer actionable insights or creative edits.",
    },
    {
      id: "vision_math",
      emoji: "📐",
      label: "Chart & Math Vision",
      desc: "Solve equations, diagrams & graphs from camera photos",
      useVision: true,
      prompt: "You are a math and data-visualization specialist. Transcribe the formula, chart, or diagram shown in the image, solve it step by step clearly, and verify the final answer.",
    },
  ];

  const DEFAULT_SETTINGS = {
    model: "openai/gpt-oss-120b",
    persona: "balanced",
    systemPrompt: "",
    temperature: -0.1,
    reasoningEffort: "medium",
    webSearch: true,
    codeInterpreter: false,
    animateReplies: true,
    enterToSend: true,
    autoVision: true,
    voiceLang: "en-IN",
    voiceContinuous: true,
    voiceInstant: true,
    voiceAskMode: true,
    providers: {
      anthropicKey: "",
      openaiKey: "",
      geminiKey: "",
      customBaseUrl: "",
      customModel: "",
      customKey: "",
    },
  };

  const MAX_TEXT_BYTES = 140 * 1024;
  const MAX_ATTACHMENTS = 5;

  // State
  let models = [...DEFAULT_MODELS];
  let chats = loadJson(STORAGE_KEYS.chats, []);
  let activeChatId = localStorage.getItem(STORAGE_KEYS.activeId) || null;
  let settings = { ...DEFAULT_SETTINGS, ...loadJson(STORAGE_KEYS.settings, {}) };
  let theme = localStorage.getItem(STORAGE_KEYS.theme) || "dark";
  let healthInfo = { localUrl: window.location.origin, lanUrl: null, engine: "local" };
  let searchQuery = "";
  let attachments = []; // { kind: "text"|"image", name, content?, dataUrl? }
  let isGenerating = false;
  let activeAbortController = null;
  let revealTimer = null;
  let elapsedTimer = null;
  let editingMessageId = null;
  let renameTargetId = null;
  let confirmCallback = null;
  let speakingMsgId = null;
  let recognition = null;
  let isRecording = false;

  // DOM Cache
  const $ = (sel) => document.querySelector(sel);
  const appShell = $("#appShell");
  const dropOverlay = $("#dropOverlay");
  const sidebarBackdrop = $("#sidebarBackdrop");
  const brandBtn = $("#brandBtn");
  const openSidebarBtn = $("#openSidebarBtn");
  const closeSidebarBtn = $("#closeSidebarBtn");
  const newChatBtn = $("#newChatBtn");
  const topbarNewChatBtn = $("#topbarNewChatBtn");
  const searchInput = $("#searchInput");
  const historyList = $("#historyList");
  const statusDot = $("#statusDot");
  const statusModel = $("#statusModel");
  const statusText = $("#statusText");
  const themeToggleBtn = $("#themeToggleBtn");
  const themeLabel = $("#themeLabel");
  const settingsBtn = $("#settingsBtn");
  const topbar = document.querySelector(".topbar");
  const modelSelectorBtn = $("#modelSelectorBtn");
  const modelMenu = $("#modelMenu");
  const activeModelName = $("#activeModelName");
  const activeModelBadge = $("#activeModelBadge");
  const chatTitleBtn = $("#chatTitleBtn");
  const chatTitleText = $("#chatTitleText");
  const shareBtn = $("#shareBtn");
  const exportBtn = $("#exportBtn");
  const exportMenu = $("#exportMenu");
  const importInput = $("#importInput");
  const chatViewport = $("#chatViewport");
  const welcomeScreen = $("#welcomeScreen");
  const personaStrip = $("#personaStrip");
  const messagesList = $("#messagesList");
  const scrollBottomBtn = $("#scrollBottomBtn");
  const attachmentStrip = $("#attachmentStrip");
  const composerForm = $("#composerForm");
  const promptInput = $("#promptInput");
  const fileInput = $("#fileInput");
  const attachBtn = $("#attachBtn");
  const cameraBtn = $("#cameraBtn");
  const screenBtn = $("#screenBtn");
  const videoStudioBtn = $("#videoStudioBtn");
  const modesBtn = $("#modesBtn");
  const webSearchToggleBtn = $("#webSearchToggleBtn");
  const codeToggleBtn = $("#codeToggleBtn");
  const effortSelect = $("#effortSelect");
  const tokenCounter = $("#tokenCounter");
  const micBtn = $("#micBtn");
  const voiceLiveBtn = $("#voiceLiveBtn");
  const voiceVideoLiveBtn = $("#voiceVideoLiveBtn");
  const sendBtn = $("#sendBtn");
  const disclaimerModel = $("#disclaimerModel");
  const toastStack = $("#toastStack");

  // Camera, Modes, Preview & Voice Overlay
  const cameraModal = $("#cameraModal");
  const closeCameraBtn = $("#closeCameraBtn");
  const cameraVideo = $("#cameraVideo");
  const cameraPreview = $("#cameraPreview");
  const cameraCanvas = $("#cameraCanvas");
  const cameraError = $("#cameraError");
  const flipCameraBtn = $("#flipCameraBtn");
  const retakeCameraBtn = $("#retakeCameraBtn");
  const captureCameraBtn = $("#captureCameraBtn");
  const useCameraBtn = $("#useCameraBtn");

  const modesModal = $("#modesModal");
  const closeModesBtn = $("#closeModesBtn");
  const modesGrid = $("#modesGrid");

  const previewModal = $("#previewModal");
  const previewTitle = $("#previewTitle");
  const previewFrame = $("#previewFrame");
  const downloadPreviewBtn = $("#downloadPreviewBtn");
  const closePreviewBtn = $("#closePreviewBtn");

  const voiceOverlay = $("#voiceOverlay");
  const closeVoiceBtn = $("#closeVoiceBtn");
  const voiceLangBar = $("#voiceLangBar");
  const voiceOrb = $("#voiceOrb");

  // Video Studio Modal
  const videoStudioModal = $("#videoStudioModal");
  const closeVideoStudioBtn = $("#closeVideoStudioBtn");
  const videoPromptInput = $("#videoPromptInput");
  const videoAspectSelect = $("#videoAspectSelect");
  const videoThemeSelect = $("#videoThemeSelect");
  const videoArtStyleSelect = $("#videoArtStyleSelect");
  const videoMotionSelect = $("#videoMotionSelect");
  const videoCinemaBarsToggle = $("#videoCinemaBarsToggle");
  const generateScenesBtn = $("#generateScenesBtn");
  const videoAutoImagesToggle = $("#videoAutoImagesToggle");
  const sceneList = $("#sceneList");
  const videoDurationLabel = $("#videoDurationLabel");
  const videoBgInput = $("#videoBgInput");
  const videoBgBtn = $("#videoBgBtn");
  const videoBgClearBtn = $("#videoBgClearBtn");
  const videoCanvas = $("#videoCanvas");
  const videoRenderStatus = $("#videoRenderStatus");
  const playVideoPreviewBtn = $("#playVideoPreviewBtn");
  const exportVideoBtn = $("#exportVideoBtn");
  const videoOutputPlayer = $("#videoOutputPlayer");

  let videoBgImg = null;
  let videoAnimId = null;
  let isRenderingVideo = false;
  let videoScenes = [
    { title: "Welcome to Pulse AI", subtitle: "Fast reasoning, live web search, and multimodal vision.", duration: 3.3, imagePrompt: "futuristic glowing emerald 3d glass cube, abstract cyber studio lighting", imageObj: null },
    { title: "Create Without Limits", subtitle: "Turn any prompt into AI images and 10-second videos.", duration: 3.4, imagePrompt: "neon cyan and emerald waves flowing around floating holographic crystal", imageObj: null },
    { title: "Built for Speed", subtitle: "Design, code, speak, and ship in seconds.", duration: 3.3, imagePrompt: "sleek dark minimalist futuristic workspace with glowing teal lights", imageObj: null },
  ];

  const VIDEO_THEMES = {
    emerald: { bg1: "#041612", bg2: "#0a2e26", orb1: "#10b981", orb2: "#06b6d4", accent: "#6ee7b7" },
    aurora: { bg1: "#0f091d", bg2: "#1d1038", orb1: "#8b5cf6", orb2: "#ec4899", accent: "#c4b5fd" },
    sunset: { bg1: "#1a0c0a", bg2: "#3b1710", orb1: "#f97316", orb2: "#f43f5e", accent: "#fdba74" },
    ocean: { bg1: "#04101e", bg2: "#0a2844", orb1: "#3b82f6", orb2: "#06b6d4", accent: "#7dd3fc" },
    midnight: { bg1: "#07080b", bg2: "#131720", orb1: "#64748b", orb2: "#10b981", accent: "#e5e7eb" },
  };
  const voiceStatus = $("#voiceStatus");
  const voiceTranscript = $("#voiceTranscript");
  const voiceNote = $("#voiceNote");
  const voiceContinuousToggle = $("#voiceContinuousToggle");
  const voiceInstantToggle = $("#voiceInstantToggle");
  const voiceAskModeToggle = $("#voiceAskModeToggle");
  const voiceVideoWrap = $("#voiceVideoWrap");
  const voiceVideoEl = $("#voiceVideoEl");
  const voiceVisionModelPill = $("#voiceVisionModelPill");
  const voiceFlipCamBtn = $("#voiceFlipCamBtn");
  const voiceVideoToggleBtn = $("#voiceVideoToggleBtn");
  const voiceAskNowBtn = $("#voiceAskNowBtn");
  const voiceActionBtn = $("#voiceActionBtn");
  const voiceEndBtn = $("#voiceEndBtn");

  let cameraStream = null;
  let cameraFacing = "user";
  let capturedDataUrl = null;
  let currentPreview = { code: "", lang: "html" };
  let voiceModeActive = false;
  let voicePaused = false;
  let voiceRecognition = null;
  let voiceRestartTimer = null;
  let voiceCheckInTimer = null;
  let voiceSilentCheckIns = 0;
  let voiceVideoActive = false;
  let voiceVideoStream = null;
  let voiceVideoFacing = "user";
  let voiceSpeaking = false;
  let voiceSpeechAborted = false;
  let cachedVoices = [];
  const voiceFrameCanvas = document.createElement("canvas");

  const VOICE_LANG_META = {
    "en-IN": {
      label: "English",
      listenPrompt: "Listening in English… speak naturally.",
      replyInstruction: "Respond naturally in clear, conversational English suitable for reading aloud.",
      instantInstruction:
        "VOICE ASSISTANT RULE: Give ONLY the single exact answer requested in ONE short sentence (max 20 words). No intro, no outro, no bullet points, no tables, no extra details or alternatives. Example: if asked for tomorrow's first bus timing, say only the first bus time — nothing else. Reply in English.",
    },
    "hi-IN": {
      label: "हिन्दी (Hindi)",
      listenPrompt: "हिन्दी में सुन रहा हूँ… बेझिझक बोलिए।",
      replyInstruction:
        "IMPORTANT: Always respond naturally in conversational Hindi using Devanagari script (हिन्दी) suitable for speaking aloud. Do not reply in English unless asked.",
      instantInstruction:
        "VOICE ASSISTANT RULE: केवल पूछे गए सवाल का सटीक जवाब एक छोटे वाक्य (अधिकतम 20 शब्द) में हिन्दी (देवनागरी लिपि) में दें। कोई अतिरिक्त जानकारी, सूची, भूमिका या अन्य विकल्प बिल्कुल न दें। उदाहरण: यदि कल की पहली बस का समय पूछा जाए, तो केवल पहली बस का समय बताएं।",
    },
    "te-IN": {
      label: "తెలుగు (Telugu)",
      listenPrompt: "తెలుగులో వింటున్నాను… నిరభ్యంతరంగా మాట్లాడండి.",
      replyInstruction:
        "IMPORTANT: Always respond naturally in conversational Telugu using Telugu script (తెలుగు) suitable for speaking aloud. Do not reply in English unless asked.",
      instantInstruction:
        "VOICE ASSISTANT RULE: అడిగిన ప్రశ్నకు ఖచ్చితమైన సమాధానాన్ని మాత్రమే ఒక చిన్న వాక్యంలో (గరిష్టంగా 20 పదాలు) తెలుగులో (తెలుగు లిపిలో) చెప్పండి. అదనపు వివరాలు, జాబితాలు, పరిచయం లేదా ఇతర ఎంపికలు ఏవీ చెప్పకండి. ఉదాహరణ: రేపటి మొదటి బస్సు సమయం అడిగితే, కేవలం మొదటి బస్సు సమయం మాత్రమే చెప్పండి.",
    },
  };

  const VIDEO_ART_STYLES = {
    cinema: "anamorphic 35mm cinema photography, dramatic volumetric rim lighting, shallow depth of field, rich color grading, ultra photorealistic, filmic, no text, no watermark",
    "3d": "premium stylized 3D animated film frame, subsurface scattering, expressive soft global illumination, vibrant clean surfaces, Unreal Engine 5 quality, no text, no watermark",
    anime: "cyberpunk anime feature film still, luminous atmospheric fog, crisp line art, vivid neon reflections, dramatic composition, no text, no watermark",
    luxury: "high-end luxury commercial product cinematography, sleek glossy reflections, moody studio softbox lighting, golden and emerald accents, macro crispness, no text, no watermark",
    editorial: "minimalist architectural editorial photography, serene balanced composition, soft natural diffused daylight, muted modern palette, gallery quality, no text, no watermark",
  };

  if ("speechSynthesis" in window) {
    cachedVoices = window.speechSynthesis.getVoices() || [];
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoices = window.speechSynthesis.getVoices() || [];
      if (voiceModeActive) updateVoiceAvailabilityNote();
    };
  }

  function detectTextLang(text, fallback = "en-IN") {
    const cleanFb = fallback === "auto" ? "en-IN" : fallback;
    if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN"; // Telugu Unicode range
    if (/[\u0900-\u097F]/.test(text)) return "hi-IN"; // Devanagari (Hindi) Unicode range
    return cleanFb;
  }

  function pickBestVoice(langCode) {
    const voices = cachedVoices.length
      ? cachedVoices
      : "speechSynthesis" in window
        ? window.speechSynthesis.getVoices() || []
        : [];
    const target = (langCode || "en-IN").toLowerCase();
    const prefix = target.split("-")[0];

    const exact = voices.filter((v) => v.lang && v.lang.toLowerCase() === target);
    const sameLang = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
    const pool = exact.length ? exact : sameLang;
    if (!pool.length) return null;

    const preferred = pool.find((v) => /google|natural|enhanced|premium|samantha|lekha|vani|geeta|rishi/i.test(v.name));
    return preferred || pool[0];
  }

  function updateVoiceAvailabilityNote() {
    const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
    const meta = VOICE_LANG_META[lang];
    const voice = pickBestVoice(lang);
    if (!voice && lang !== "en-IN") {
      voiceNote.hidden = false;
      voiceNote.style.color = "#fbbf24";
      voiceNote.textContent = `Tip: No ${meta.label} voice detected in this browser. For best spoken audio, use Chrome or add ${meta.label} in macOS System Settings → Accessibility → Read & Speak → Voices.`;
    } else if (voice) {
      voiceNote.hidden = false;
      voiceNote.style.color = "#94a3b8";
      voiceNote.textContent = `Voice: ${voice.name} (${voice.lang})`;
    } else {
      voiceNote.hidden = true;
    }
  }

  function renderVoiceLangBar() {
    const active = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
    settings.voiceLang = active;
    voiceLangBar.querySelectorAll("[data-voice-lang]").forEach((btn) => {
      const isActive = btn.dataset.voiceLang === active;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
    if (voiceContinuousToggle) voiceContinuousToggle.checked = Boolean(settings.voiceContinuous);
    if (voiceInstantToggle) voiceInstantToggle.checked = Boolean(settings.voiceInstant);
    if (voiceAskModeToggle) voiceAskModeToggle.checked = Boolean(settings.voiceAskMode);
  }

  function splitIntoSpeechChunks(text, maxLen = 190) {
    const cleaned = (text || "")
      .replace(/```[\s\S]*?```/g, " Code block shown in chat. ")
      .replace(/【[^】]*】/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#*_`>~|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return [];

    // Split on English & Devanagari danda (।) & standard punctuation
    const rawParts = cleaned.match(/[^.!?।;\n]+[.!?।;\n]*/g) || [cleaned];
    const chunks = [];
    let current = "";
    for (const part of rawParts) {
      const p = part.trim();
      if (!p) continue;
      if ((current + " " + p).trim().length <= maxLen) {
        current = (current + " " + p).trim();
      } else {
        if (current) chunks.push(current);
        if (p.length <= maxLen) {
          current = p;
        } else {
          for (let i = 0; i < p.length; i += maxLen) {
            chunks.push(p.slice(i, i + maxLen));
          }
          current = "";
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  function speakChunksSequentially(text, langCode, { onStart, onDone } = {}) {
    if (!("speechSynthesis" in window)) {
      if (onDone) onDone();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
    } catch {}
    voiceSpeechAborted = false;
    const chunks = splitIntoSpeechChunks(text);
    if (!chunks.length) {
      if (onDone) onDone();
      return;
    }

    const detectedLang = detectTextLang(text, langCode);
    const chosenVoice = pickBestVoice(detectedLang);
    let idx = 0;
    voiceSpeaking = true;
    if (onStart) onStart();

    const speakNext = () => {
      if (voiceSpeechAborted || idx >= chunks.length) {
        voiceSpeaking = false;
        if (!voiceSpeechAborted && onDone) onDone();
        return;
      }
      const utter = new SpeechSynthesisUtterance(chunks[idx++]);
      utter.lang = chosenVoice?.lang || detectedLang;
      if (chosenVoice) utter.voice = chosenVoice;
      utter.rate = detectedLang === "te-IN" || detectedLang === "hi-IN" ? 0.96 : 1.0;
      utter.onend = () => speakNext();
      utter.onerror = () => speakNext();
      try { window.speechSynthesis.resume(); } catch {}
      window.speechSynthesis.speak(utter);
    };
    speakNext();
  }

  // Modals
  const shareModal = $("#shareModal");
  const closeShareBtn = $("#closeShareBtn");
  const doneShareBtn = $("#doneShareBtn");
  const localUrlText = $("#localUrlText");
  const lanUrlText = $("#lanUrlText");

  const settingsModal = $("#settingsModal");
  const closeSettingsBtn = $("#closeSettingsBtn");
  const saveSettingsBtn = $("#saveSettingsBtn");
  const personaSelect = $("#personaSelect");
  const systemPromptInput = $("#systemPromptInput");
  const tempRange = $("#tempRange");
  const tempValue = $("#tempValue");
  const animateReplyToggle = $("#animateReplyToggle");
  const enterToSendToggle = $("#enterToSendToggle");
  const autoVisionToggle = $("#autoVisionToggle");
  const anthropicKeyInput = $("#anthropicKeyInput");
  const openaiKeyInput = $("#openaiKeyInput");
  const geminiKeyInput = $("#geminiKeyInput");
  const customBaseUrlInput = $("#customBaseUrlInput");
  const customModelInput = $("#customModelInput");
  const customKeyInput = $("#customKeyInput");
  const importBackupBtn = $("#importBackupBtn");
  const exportAllBtn = $("#exportAllBtn");
  const clearAllBtn = $("#clearAllBtn");

  const renameModal = $("#renameModal");
  const renameForm = $("#renameForm");
  const renameInput = $("#renameInput");
  const closeRenameBtn = $("#closeRenameBtn");
  const cancelRenameBtn = $("#cancelRenameBtn");

  const confirmModal = $("#confirmModal");
  const confirmMessage = $("#confirmMessage");
  const closeConfirmBtn = $("#closeConfirmBtn");
  const cancelConfirmBtn = $("#cancelConfirmBtn");
  const acceptConfirmBtn = $("#acceptConfirmBtn");

  // =========================================================
  // Utilities
  // =========================================================
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chats));
      if (activeChatId) localStorage.setItem(STORAGE_KEYS.activeId, activeChatId);
      else localStorage.removeItem(STORAGE_KEYS.activeId);
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      toast("Browser storage nearly full; consider exporting & clearing old chats.");
    }
  }

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isSafeUrl(url) {
    try {
      const parsed = new URL(url, window.location.origin);
      return ["http:", "https:", "mailto:"].includes(parsed.protocol);
    } catch {
      return false;
    }
  }

  function formatDuration(ms) {
    if (!ms || ms < 0) return "";
    return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(2)}s`;
  }

  function makeTitle(text) {
    const cleaned = (text || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return "New chat";
    return cleaned.length > 44 ? `${cleaned.slice(0, 44)}…` : cleaned;
  }

  function hasProviderKey(provider) {
    const p = settings.providers || {};
    if (provider === "groq" || provider === "fusion") return true;
    if (provider === "gemini") return Boolean(healthInfo.geminiReady || (p.geminiKey && p.geminiKey.trim()));
    if (provider === "anthropic") return Boolean(p.anthropicKey && p.anthropicKey.trim());
    if (provider === "openai") return Boolean(p.openaiKey && p.openaiKey.trim());
    if (provider === "custom") return Boolean(p.customBaseUrl && p.customKey && p.customModel);
    return false;
  }

  function getProviderAuth(provider) {
    const p = settings.providers || {};
    if (provider === "anthropic") return { apiKey: p.anthropicKey || "", baseUrl: "" };
    if (provider === "openai") return { apiKey: p.openaiKey || "", baseUrl: "" };
    if (provider === "gemini") return { apiKey: p.geminiKey || "", baseUrl: "" };
    if (provider === "custom") return { apiKey: p.customKey || "", baseUrl: p.customBaseUrl || "" };
    return { apiKey: "", baseUrl: "" };
  }

  function getAllModels() {
    return [...models, ...EXTERNAL_MODELS];
  }

  function getModelInfo(id = settings.model) {
    return getAllModels().find((m) => m.id === id) || models[0];
  }

  function getEffectiveSystemPrompt() {
    if (settings.systemPrompt && settings.systemPrompt.trim()) {
      return settings.systemPrompt.trim();
    }
    const p = PERSONAS.find((item) => item.id === settings.persona);
    return p ? p.prompt : "";
  }

  function copyToClipboard(text, message = "Copied to clipboard") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast(message),
        () => fallbackCopy(text, message)
      );
    } else {
      fallbackCopy(text, message);
    }
  }

  function fallbackCopy(text, message) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(message);
    } catch {
      toast("Could not copy text");
    }
    ta.remove();
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toast(message) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    toastStack.appendChild(el);
    setTimeout(() => {
      el.classList.add("fade-out");
      setTimeout(() => el.remove(), 220);
    }, 2400);
  }

  function getActiveChat() {
    return chats.find((c) => c.id === activeChatId) || null;
  }

  function isMobile() {
    return window.innerWidth <= 860;
  }

  function setStatus(state, label) {
    statusDot.classList.remove("busy", "error");
    if (state === "busy") statusDot.classList.add("busy");
    if (state === "error") statusDot.classList.add("error");
    statusText.textContent = label;
  }

  // =========================================================
  // Syntax Highlighter & Safe Markdown Renderer
  // =========================================================
  const LANG_KEYWORDS = new Set([
    "async", "await", "break", "case", "catch", "class", "const", "continue",
    "def", "default", "delete", "elif", "else", "enum", "except", "export",
    "extends", "false", "finally", "for", "from", "function", "if", "import",
    "in", "interface", "is", "lambda", "let", "new", "nil", "none", "None",
    "not", "null", "or", "pass", "private", "public", "raise", "return",
    "SELECT", "select", "FROM", "WHERE", "JOIN", "GROUP", "ORDER", "BY",
    "LIMIT", "INSERT", "UPDATE", "DELETE", "CREATE", "TABLE", "static",
    "struct", "switch", "this", "throw", "true", "True", "False", "try",
    "type", "typeof", "var", "void", "while", "with", "yield", "and", "as",
  ]);

  function highlightCode(rawCode, lang = "") {
    const l = lang.toLowerCase();
    const isHash = ["python", "py", "bash", "sh", "zsh", "yaml", "yml", "rb"].includes(l);
    const isSql = l === "sql";
    const pattern = new RegExp(
      [
        isHash ? "(#[^\\n]*)" : isSql ? "(--[^\\n]*)" : "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)",
        "(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`)",
        "(\\b\\d+(?:\\.\\d+)?\\b)",
        "(\\b[A-Za-z_][A-Za-z0-9_]*\\b)",
      ].join("|"),
      "g"
    );

    let out = "";
    let last = 0;
    let match;
    while ((match = pattern.exec(rawCode)) !== null) {
      if (match.index > last) out += escapeHtml(rawCode.slice(last, match.index));
      const [full, comment, str, num, ident] = match;
      if (comment) out += `<span class="tok-com">${escapeHtml(comment)}</span>`;
      else if (str) out += `<span class="tok-str">${escapeHtml(str)}</span>`;
      else if (num) out += `<span class="tok-num">${escapeHtml(num)}</span>`;
      else if (ident) {
        if (LANG_KEYWORDS.has(ident)) out += `<span class="tok-kw">${escapeHtml(ident)}</span>`;
        else if (rawCode[match.index + full.length] === "(") out += `<span class="tok-fn">${escapeHtml(ident)}</span>`;
        else out += escapeHtml(ident);
      }
      last = pattern.lastIndex;
    }
    if (last < rawCode.length) out += escapeHtml(rawCode.slice(last));
    return out;
  }

  function renderInline(text) {
    const codeTokens = [];
    let s = text.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.push(`<code>${escapeHtml(code)}</code>`) - 1;
      return `\u0000CODE${idx}\u0000`;
    });

    s = escapeHtml(s);

    // Format Groq browser_search citations 【1†L4-L7】 as sleek [1] chips
    s = s.replace(/【(\d+)(?:†[^】]*)?】/g, '<span class="cite-chip" title="Web source $1">$1</span>');

    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const unescaped = url.replace(/&amp;/g, "&");
      if (!isSafeUrl(unescaped)) return label;
      return `<a href="${escapeHtml(unescaped)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?;:]|$)/g, "$1<em>$2</em>");
    s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    return s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)]);
  }

  function renderMarkdown(src) {
    if (!src) return "";
    const text = src.replace(/\r\n/g, "\n");
    const blocks = [];
    const withPlaceholders = text.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const safeLang = (lang || "text").trim();
      const lowerLang = safeLang.toLowerCase();
      const canPreview = ["html", "htm", "svg"].includes(lowerLang);
      const highlighted = highlightCode(code.replace(/\n$/, ""), safeLang);
      const id = `cb-${uid()}`;
      const previewBtn = canPreview
        ? `<button class="code-preview-btn" type="button" data-preview-target="${id}" data-preview-lang="${escapeHtml(lowerLang)}">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            <span>Preview</span>
          </button>`
        : "";
      const html = `
        <div class="code-block">
          <div class="code-header">
            <span class="code-lang">${escapeHtml(safeLang)}</span>
            <div class="code-header-actions">
              ${previewBtn}
              <button class="code-copy-btn" type="button" data-copy-target="${id}">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <span>Copy</span>
              </button>
            </div>
          </div>
          <pre><code id="${id}">${highlighted}</code></pre>
        </div>
      `;
      return `\n\u0000BLOCK${blocks.push(html) - 1}\u0000\n`;
    });

    const lines = withPlaceholders.split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      const blockMatch = line.trim().match(/^\u0000BLOCK(\d+)\u0000$/);
      if (blockMatch) { out.push(blocks[Number(blockMatch[1])]); i++; continue; }

      if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) { out.push("<hr />"); i++; continue; }

      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        const lvl = heading[1].length;
        out.push(`<h${lvl}>${renderInline(heading[2].trim())}</h${lvl}>`);
        i++;
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        out.push(`<blockquote>${renderMarkdown(q.join("\n"))}</blockquote>`);
        continue;
      }

      if (
        line.includes("|") &&
        i + 1 < lines.length &&
        /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])
      ) {
        const parseRow = (row) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(parseRow(lines[i++]));
        const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${rows.map((r) => `<tr>${headers.map((_, ci) => `<td>${renderInline(r[ci] || "")}</td>`).join("")}</tr>`).join("")}</tbody>`;
        out.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ""));
        out.push(`<ul>${items.map((it) => `<li>${renderInline(it)}</li>`).join("")}</ul>`);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ""));
        out.push(`<ol>${items.map((it) => `<li>${renderInline(it)}</li>`).join("")}</ol>`);
        continue;
      }

      const p = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\u0000BLOCK\d+\u0000$/.test(lines[i].trim()) &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*>\s?/.test(lines[i]) &&
        !/^(?:---|\*\*\*|___)\s*$/.test(lines[i].trim())
      ) {
        p.push(lines[i++]);
      }
      out.push(`<p>${p.map((pl) => renderInline(pl)).join("<br />")}</p>`);
    }
    return out.join("");
  }

  // =========================================================
  // Render Models & Personas
  // =========================================================
  function renderModels() {
    const current = getModelInfo();
    const displayId = current.id === "__custom__" ? (settings.providers?.customModel || "custom") : current.id;
    activeModelName.textContent = current.id === "__custom__" && settings.providers?.customModel
      ? settings.providers.customModel
      : current.name;
    activeModelBadge.textContent = current.badge;
    statusModel.textContent = current.id === "__custom__" ? (settings.providers?.customModel || "custom") : current.shortName;
    disclaimerModel.textContent = displayId;

    const groqList = models;
    const extList = EXTERNAL_MODELS;

    const renderOpt = (m) => {
      const ready = hasProviderKey(m.provider || "groq");
      const tags = m.capabilities
        .map((cap) => {
          const cls = cap === "web" ? "cap-web" : cap === "vision" ? "cap-vision" : "";
          return `<span class="cap-tag ${cls}">${escapeHtml(cap)}</span>`;
        })
        .join("") + (!ready ? `<span class="cap-tag cap-key">Add key</span>` : "");
      return `
        <button class="model-option ${m.id === current.id ? "selected" : ""}" type="button" role="option" data-select-model="${escapeHtml(m.id)}">
          <div class="model-option-top">
            <span class="model-option-title">${escapeHtml(m.name)}</span>
            <span class="model-option-ctx">${escapeHtml(m.contextWindow)}</span>
          </div>
          <div class="model-option-desc">${escapeHtml(m.description)}</div>
          <div class="model-option-tags">${tags}</div>
        </button>`;
    };

    modelMenu.innerHTML =
      `<div class="model-group-label">Ready Now · Groq &amp; Gemini</div>` +
      groqList.map(renderOpt).join("") +
      `<div class="model-group-label">BYO Key · Claude / OpenAI / Custom</div>` +
      extList.map(renderOpt).join("");
  }

  function renderPersonas() {
    personaStrip.innerHTML = PERSONAS.slice(0, 6)
      .map(
        (p) =>
          `<button class="persona-pill ${settings.persona === p.id ? "active" : ""}" type="button" data-persona="${escapeHtml(p.id)}">${escapeHtml(p.emoji)} ${escapeHtml(p.label)}</button>`
      )
      .join("") + `<button class="persona-pill" type="button" data-open-modes="1">+ All Modes</button>`;

    personaSelect.innerHTML = PERSONAS.map(
      (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.emoji)} ${escapeHtml(p.label)}</option>`
    ).join("");

    if (modesGrid) {
      modesGrid.innerHTML = PERSONAS.map(
        (p) => `
          <button class="mode-card ${settings.persona === p.id ? "active" : ""}" type="button" data-pick-mode="${escapeHtml(p.id)}">
            <span class="mode-emoji">${escapeHtml(p.emoji)}</span>
            <span class="mode-card-body">
              <span class="mode-card-title">${escapeHtml(p.label)}</span>
              <span class="mode-card-desc">${escapeHtml(p.desc || "")}</span>
            </span>
          </button>`
      ).join("");
    }
  }

  function applyMode(personaId) {
    const p = PERSONAS.find((item) => item.id === personaId);
    if (!p) return;
    settings.persona = p.id;
    settings.systemPrompt = "";
    if (p.webSearch) settings.webSearch = true;
    if (p.codeInterpreter) settings.codeInterpreter = true;
    if (p.useVision && !getModelInfo().supportsVision) {
      const visionModel = getAllModels().find((m) => m.supportsVision && hasProviderKey(m.provider || "groq"));
      if (visionModel) {
        settings.model = visionModel.id;
        renderModels();
      }
    }
    saveState();
    renderPersonas();
    updateComposerUI();
    toast(`Mode: ${p.emoji} ${p.label}`);
  }

  // =========================================================
  // Theme, Sidebar & Chats
  // =========================================================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", theme);
    themeLabel.textContent = theme === "dark" ? "Light" : "Dark";
  }

  function toggleTheme() {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme();
    saveState();
  }

  function toggleSidebar() {
    if (isMobile()) appShell.classList.toggle("sidebar-mobile-open");
    else appShell.classList.toggle("sidebar-collapsed");
  }

  function closeMobileSidebar() {
    appShell.classList.remove("sidebar-mobile-open");
  }

  function createChat() {
    stopSpeech();
    if (isGenerating) stopGeneration();
    const chat = {
      id: uid(),
      title: "New chat",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pinned: false,
      messages: [],
    };
    chats.unshift(chat);
    activeChatId = chat.id;
    editingMessageId = null;
    attachments = [];
    renderAttachments();
    saveState();
    renderAll();
    closeMobileSidebar();
    promptInput.focus();
    return chat;
  }

  function ensureActiveChat() {
    let chat = getActiveChat();
    if (!chat) {
      chat = { id: uid(), title: "New chat", createdAt: Date.now(), updatedAt: Date.now(), pinned: false, messages: [] };
      chats.unshift(chat);
      activeChatId = chat.id;
    }
    return chat;
  }

  function duplicateChat(id) {
    const src = chats.find((c) => c.id === id);
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = uid();
    copy.title = `${src.title} (copy)`;
    copy.pinned = false;
    copy.updatedAt = Date.now();
    chats.unshift(copy);
    activeChatId = copy.id;
    saveState();
    renderAll();
    toast("Chat duplicated");
  }

  function groupChats(list) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterday = today - 86400000;
    const week = today - 7 * 86400000;
    const groups = [
      { label: "Pinned", items: [] },
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Previous 7 days", items: [] },
      { label: "Older", items: [] },
    ];
    for (const c of list) {
      if (c.pinned) groups[0].items.push(c);
      else if (c.updatedAt >= today) groups[1].items.push(c);
      else if (c.updatedAt >= yesterday) groups[2].items.push(c);
      else if (c.updatedAt >= week) groups[3].items.push(c);
      else groups[4].items.push(c);
    }
    return groups.filter((g) => g.items.length > 0);
  }

  function renderHistory() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = chats
      .filter((c) => {
        if (!q) return true;
        if (c.title.toLowerCase().includes(q)) return true;
        return c.messages.some((m) => (m.rawText || m.content || "").toLowerCase().includes(q));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    if (!filtered.length) {
      historyList.innerHTML = `<div class="history-empty">${q ? "No matching chats." : "Your chats will appear here."}</div>`;
      return;
    }

    historyList.innerHTML = groupChats(filtered)
      .map(
        (group) => `
        <div class="history-group">
          <div class="history-group-label">${escapeHtml(group.label)}</div>
          ${group.items
            .map(
              (c) => `
            <div class="history-item ${c.id === activeChatId ? "active" : ""}">
              <button class="history-item-main" type="button" data-select-chat="${escapeHtml(c.id)}">
                ${c.pinned ? `<svg class="history-pin" viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M16 3H8v2h1v5l-2 2v2h4v7h2v-7h4v-2l-2-2V5h1V3z"/></svg>` : ""}
                <span class="history-item-title">${escapeHtml(c.title)}</span>
              </button>
              <div class="history-item-actions">
                <button class="mini-btn" type="button" title="${c.pinned ? "Unpin" : "Pin"}" data-pin-chat="${escapeHtml(c.id)}">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>
                </button>
                <button class="mini-btn" type="button" title="Duplicate" data-dup-chat="${escapeHtml(c.id)}">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <button class="mini-btn" type="button" title="Rename" data-rename-chat="${escapeHtml(c.id)}">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                </button>
                <button class="mini-btn danger" type="button" title="Delete" data-delete-chat="${escapeHtml(c.id)}">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                </button>
              </div>
            </div>`
            )
            .join("")}
        </div>`
      )
      .join("");
  }

  function renderMessages() {
    const chat = getActiveChat();
    if (!chat || !chat.messages.length) {
      welcomeScreen.hidden = false;
      chatTitleBtn.hidden = true;
      messagesList.innerHTML = "";
      return;
    }

    welcomeScreen.hidden = true;
    chatTitleText.textContent = chat.title;
    chatTitleBtn.hidden = false;
    const lastIdx = chat.messages.length - 1;

    messagesList.innerHTML = chat.messages
      .map((msg, idx) => {
        if (msg.role === "user") {
          if (editingMessageId === msg.id) {
            return `
              <article class="msg msg-user" data-msg-id="${escapeHtml(msg.id)}">
                <div class="msg-edit-box">
                  <textarea class="msg-edit-textarea" id="editTextarea">${escapeHtml(msg.rawText || msg.content)}</textarea>
                  <div class="msg-edit-actions">
                    <button class="btn-secondary" type="button" data-cancel-edit="1">Cancel</button>
                    <button class="btn-primary" type="button" data-save-edit="${escapeHtml(msg.id)}">Save &amp; Send</button>
                  </div>
                </div>
              </article>`;
          }

          const imgsHtml =
            msg.images && msg.images.length
              ? `<div class="msg-user-images">${msg.images
                  .map((src) => `<img class="msg-image-thumb" src="${escapeHtml(src)}" alt="Attached image" />`)
                  .join("")}</div>`
              : "";
          const filesHtml =
            msg.files && msg.files.length
              ? `<div class="msg-user-files">${msg.files
                  .map((f) => `<span class="msg-file-chip">${escapeHtml(f)}</span>`)
                  .join("")}</div>`
              : "";

          return `
            <article class="msg msg-user" data-msg-id="${escapeHtml(msg.id)}">
              ${imgsHtml}
              ${filesHtml}
              <div class="msg-user-bubble">${escapeHtml(msg.rawText || msg.content)}</div>
              <div class="msg-actions">
                <button class="action-btn" type="button" data-copy-msg="${escapeHtml(msg.id)}">Copy</button>
                <button class="action-btn" type="button" data-edit-msg="${escapeHtml(msg.id)}">Edit</button>
              </div>
            </article>`;
        }

        const isLast = idx === lastIdx;
        const shortModel = msg.model ? msg.model.split("/").pop() : "";
        let statusLabel = "Thinking…";
        if (msg.webSearch && msg.codeInterpreter) statusLabel = "Searching web & running code…";
        else if (msg.webSearch) statusLabel = "Searching the web…";
        else if (msg.codeInterpreter) statusLabel = "Running code…";

        const reasoningHtml =
          msg.reasoning && !msg.pending
            ? `<details class="reasoning-box">
                <summary>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2z"/></svg>
                  <span>Thought process</span>
                </summary>
                <div class="reasoning-content">${escapeHtml(msg.reasoning)}</div>
              </details>`
            : "";

        let bodyHtml = "";
        if (msg.pending) {
          bodyHtml = `<div class="thinking-row"><div class="thinking-dots"><span></span><span></span><span></span></div><span>${escapeHtml(statusLabel)} <span id="elapsedSpan">0.0s</span></span></div>`;
        } else if (msg.generatedImage) {
          bodyHtml = `
            <div class="gen-image-card">
              <img src="${escapeHtml(msg.generatedImage)}" alt="${escapeHtml(msg.imagePrompt || "Generated image")}" />
              <div class="gen-image-footer">
                <span>AI Generated · ${escapeHtml(msg.imageSize || "1024×1024")}</span>
                <div class="gen-image-actions">
                  <button class="btn-secondary btn-sm" type="button" data-animate-img="${escapeHtml(msg.id)}">🎬 10s Video</button>
                  <button class="btn-primary btn-sm" type="button" data-dl-img="${escapeHtml(msg.id)}">⬇ Download</button>
                </div>
              </div>
            </div>
            ${msg.content ? `<div class="markdown">${renderMarkdown(msg.content)}</div>` : ""}`;
        } else if (msg.error) {
          bodyHtml = `
            <div class="error-card">
              <div class="error-card-title">Completion error</div>
              <div class="error-card-msg">${escapeHtml(msg.error)}</div>
              <button class="retry-btn" type="button" data-regen-msg="${escapeHtml(msg.id)}">Retry</button>
            </div>`;
        } else {
          bodyHtml = `${reasoningHtml}<div class="markdown" id="md-${escapeHtml(msg.id)}">${renderMarkdown(msg.content)}${
            msg.revealing ? `<span class="cursor-blink" aria-hidden="true"></span>` : ""
          }</div>`;
        }

        const isSpeaking = speakingMsgId === msg.id;
        const actionsHtml =
          !msg.pending && !msg.error
            ? `
          <div class="msg-actions">
            <button class="action-btn" type="button" data-copy-msg="${escapeHtml(msg.id)}" title="Copy response">Copy</button>
            <button class="action-btn ${isSpeaking ? "active" : ""}" type="button" data-speak-msg="${escapeHtml(msg.id)}" title="Read aloud">${isSpeaking ? "Stop audio" : "Read"}</button>
            ${isLast ? `<button class="action-btn" type="button" data-continue-msg="1" title="Continue response">Continue</button>` : ""}
            <button class="action-btn" type="button" data-regen-msg="${escapeHtml(msg.id)}" title="Regenerate">Regenerate</button>
            <button class="action-btn ${msg.feedback === "up" ? "active" : ""}" type="button" data-feedback="up" data-feedback-msg="${escapeHtml(msg.id)}" title="Helpful">👍</button>
            <button class="action-btn ${msg.feedback === "down" ? "active" : ""}" type="button" data-feedback="down" data-feedback-msg="${escapeHtml(msg.id)}" title="Needs improvement">👎</button>
          </div>`
            : "";

        return `
          <article class="msg msg-assistant ${isLast ? "last" : ""}" data-msg-id="${escapeHtml(msg.id)}">
            <div class="assistant-avatar" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"></path></svg>
            </div>
            <div class="assistant-body">
              <div class="assistant-header">
                <span class="assistant-name">Pulse</span>
                ${msg.provider ? `<span class="assistant-meta">${escapeHtml(msg.provider)}</span>` : ""}
                ${shortModel ? `<span class="model-chip">${escapeHtml(shortModel)}</span>` : ""}
                ${msg.webSearch && !msg.error ? `<span class="web-badge">Web</span>` : ""}
                ${msg.codeInterpreter && !msg.error ? `<span class="code-badge">Code</span>` : ""}
                ${msg.ttftMs != null ? `<span class="assistant-meta">TTFT ${Math.round(msg.ttftMs)}ms</span>` : ""}
                ${msg.durationMs ? `<span class="assistant-meta">${formatDuration(msg.durationMs)}</span>` : ""}
                ${msg.tps ? `<span class="assistant-meta">${msg.tps} tok/s</span>` : ""}
                ${msg.usage?.totalTokens ? `<span class="assistant-meta">${msg.usage.totalTokens} tok</span>` : ""}
              </div>
              ${bodyHtml}
              ${actionsHtml}
            </div>
          </article>`;
      })
      .join("");
  }

  function renderAll() {
    renderModels();
    renderPersonas();
    renderHistory();
    renderMessages();
    updateComposerUI();
  }

  function scrollToBottom(force = false) {
    const dist = chatViewport.scrollHeight - chatViewport.scrollTop - chatViewport.clientHeight;
    if (force || dist < 170) chatViewport.scrollTop = chatViewport.scrollHeight;
  }

  function updateScrollButton() {
    const dist = chatViewport.scrollHeight - chatViewport.scrollTop - chatViewport.clientHeight;
    scrollBottomBtn.hidden = dist < 240;
    topbar.classList.toggle("scrolled", chatViewport.scrollTop > 12);
  }

  // =========================================================
  // Composer, Attachments (Images + Files), Vision Auto-Switch
  // =========================================================
  function autoResizeInput() {
    promptInput.style.height = "auto";
    promptInput.style.height = `${Math.min(promptInput.scrollHeight, 210)}px`;
  }

  function updateComposerUI() {
    const model = getModelInfo();
    const hasContent = promptInput.value.trim().length > 0 || attachments.length > 0;
    sendBtn.classList.toggle("is-streaming", isGenerating);
    sendBtn.disabled = !isGenerating && !hasContent;

    webSearchToggleBtn.classList.toggle("active", Boolean(settings.webSearch && model.supportsTools));
    webSearchToggleBtn.classList.toggle("disabled-cap", !model.supportsTools);
    webSearchToggleBtn.setAttribute("aria-pressed", String(Boolean(settings.webSearch && model.supportsTools)));
    webSearchToggleBtn.title = model.supportsTools
      ? "Toggle live Web Search (Groq browser_search)"
      : "Web Search is available on GPT OSS 120B and 20B";

    codeToggleBtn.classList.toggle("active", Boolean(settings.codeInterpreter && model.supportsTools));
    codeToggleBtn.classList.toggle("disabled-cap", !model.supportsTools);
    codeToggleBtn.setAttribute("aria-pressed", String(Boolean(settings.codeInterpreter && model.supportsTools)));
    codeToggleBtn.title = model.supportsTools
      ? "Toggle Code Interpreter (run Python on Groq)"
      : "Code Interpreter is available on GPT OSS 120B and 20B";

    effortSelect.hidden = !model.supportsReasoningEffort;
    effortSelect.value = settings.reasoningEffort || "medium";

    const approxChars = promptInput.value.length + attachments.reduce((sum, a) => sum + (a.content?.length || 0), 0);
    tokenCounter.textContent = approxChars > 0 ? `~${Math.max(1, Math.round(approxChars / 4))} tok` : "";
  }

  function renderAttachments() {
    if (!attachments.length) {
      attachmentStrip.hidden = true;
      attachmentStrip.innerHTML = "";
      return;
    }
    attachmentStrip.hidden = false;
    attachmentStrip.innerHTML = attachments
      .map((att, idx) => {
        if (att.kind === "image") {
          return `<div class="attach-img-card" title="${escapeHtml(att.name)}">
              <img src="${escapeHtml(att.dataUrl)}" alt="${escapeHtml(att.name)}" />
              <button class="attach-chip-remove" type="button" data-remove-attach="${idx}" aria-label="Remove image">×</button>
            </div>`;
        }
        if (att.kind === "video") {
          return `<span class="attach-video-badge" title="${escapeHtml(att.name)}">
              <span>🎬 ${escapeHtml(att.name)} (${att.durationLabel} · ${att.frames.length} frames)</span>
              <button class="attach-chip-remove" type="button" data-remove-attach="${idx}" aria-label="Remove video">×</button>
            </span>`;
        }
        return `<span class="attach-chip">
              <span>${escapeHtml(att.name)}</span>
              <button class="attach-chip-remove" type="button" data-remove-attach="${idx}" aria-label="Remove file">×</button>
            </span>`;
      })
      .join("");
  }

  function extractVideoFrames(file, maxFrames = 4) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      video.src = url;

      const cleanup = () => URL.revokeObjectURL(url);

      video.onerror = () => {
        cleanup();
        reject(new Error("Could not decode video format"));
      };

      video.onloadedmetadata = async () => {
        try {
          const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
          const count = Math.max(1, Math.min(maxFrames, Math.ceil(duration / 1.5)));
          const maxDim = 960;
          let w = video.videoWidth || 640;
          let h = video.videoHeight || 360;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");

          const frames = [];
          for (let i = 0; i < count; i++) {
            const t = Math.min(duration * 0.96, (duration * (i + 0.5)) / count);
            await new Promise((resSeek) => {
              const onSeek = () => { video.removeEventListener("seeked", onSeek); resSeek(); };
              video.addEventListener("seeked", onSeek);
              video.currentTime = t;
            });
            ctx.drawImage(video, 0, 0, w, h);
            frames.push(canvas.toDataURL("image/jpeg", 0.78));
          }
          cleanup();
          resolve({ frames, duration, width: video.videoWidth, height: video.videoHeight });
        } catch (err) {
          cleanup();
          reject(err);
        }
      };
    });
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Read failed"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    let addedImage = false;
    for (const file of files) {
      if (attachments.length >= MAX_ATTACHMENTS) {
        toast(`Maximum ${MAX_ATTACHMENTS} attachments per message`);
        break;
      }
      if (file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name || "")) {
        try {
          toast(`Extracting key frames from ${file.name}…`);
          const { frames, duration, width, height } = await extractVideoFrames(file, 4);
          attachments.push({
            kind: "video",
            name: file.name || "video.mp4",
            frames,
            duration,
            durationLabel: `${duration.toFixed(1)}s`,
            resolution: `${width}×${height}`,
          });
          addedImage = true;
          toast(`Video ready (${frames.length} key frames extracted)`);
        } catch {
          toast(`Could not read video ${file.name} (try MP4 or WebM)`);
        }
      } else if (file.type.startsWith("image/")) {
        try {
          const dataUrl = await compressImage(file);
          attachments.push({ kind: "image", name: file.name || "image.jpg", dataUrl });
          addedImage = true;
        } catch {
          toast(`Could not read image ${file.name}`);
        }
      } else {
        if (file.size > MAX_TEXT_BYTES) {
          toast(`${file.name} is too large (max 140 KB)`);
          continue;
        }
        try {
          const content = await file.text();
          attachments.push({ kind: "text", name: file.name, content });
        } catch {
          toast(`Could not read ${file.name}`);
        }
      }
    }
    if (addedImage && settings.autoVision && !getModelInfo().supportsVision) {
      const visionModel = models.find((m) => m.supportsVision);
      if (visionModel) {
        settings.model = visionModel.id;
        saveState();
        renderModels();
        toast(`Switched to ${visionModel.name} for image analysis`);
      }
    }
    fileInput.value = "";
    renderAttachments();
    updateComposerUI();
    promptInput.focus();
  }

  // =========================================================
  // Camera Capture, Screen Snapshot & Live Preview
  // =========================================================
  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    cameraVideo.srcObject = null;
  }

  async function startCamera() {
    stopCameraStream();
    capturedDataUrl = null;
    cameraError.hidden = true;
    cameraPreview.hidden = true;
    cameraVideo.hidden = false;
    captureCameraBtn.hidden = false;
    retakeCameraBtn.hidden = true;
    useCameraBtn.hidden = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraVideo.hidden = true;
      cameraError.hidden = false;
      cameraError.textContent =
        "Camera access requires Chrome, Safari, or Edge on http://127.0.0.1:8000 (or HTTPS on other devices).";
      captureCameraBtn.hidden = true;
      return;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: cameraFacing, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      cameraVideo.srcObject = cameraStream;
    } catch (err) {
      cameraVideo.hidden = true;
      cameraError.hidden = false;
      cameraError.textContent = `Camera permission denied or unavailable (${err?.name || "error"}). Allow camera access in your browser/macOS Settings and try again.`;
      captureCameraBtn.hidden = true;
    }
  }

  function openCameraModal() {
    cameraModal.hidden = false;
    startCamera();
  }

  function closeCameraModal() {
    stopCameraStream();
    cameraModal.hidden = true;
  }

  function attachVisionImage(dataUrl, label) {
    if (attachments.length >= MAX_ATTACHMENTS) {
      toast(`Maximum ${MAX_ATTACHMENTS} attachments per message`);
      return;
    }
    attachments.push({ kind: "image", name: label, dataUrl });
    if (settings.autoVision && !getModelInfo().supportsVision) {
      const visionModel = models.find((m) => m.supportsVision);
      if (visionModel) {
        settings.model = visionModel.id;
        saveState();
        renderModels();
        toast(`Switched to ${visionModel.name} for Vision`);
      }
    }
    renderAttachments();
    updateComposerUI();
    promptInput.focus();
  }

  async function captureScreenSnapshot() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast("Screen capture requires Chrome, Safari, or Edge on localhost/HTTPS.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 120));

      const maxDim = 1280;
      let w = video.videoWidth || 1280;
      let h = video.videoHeight || 720;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
      track.stop();
      attachVisionImage(dataUrl, `screen-${Date.now()}.jpg`);
      toast("Screen snapshot attached!");
    } catch (err) {
      if (err?.name !== "NotAllowedError") toast("Could not capture screen");
    }
  }

  function openLivePreview(code, lang) {
    currentPreview = { code, lang };
    previewTitle.textContent = lang === "svg" ? "SVG Artwork Preview" : "Live HTML Preview";
    if (lang === "svg") {
      previewFrame.srcdoc = `<!DOCTYPE html><html><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1117;padding:24px;box-sizing:border-box;">${code}</body></html>`;
    } else {
      previewFrame.srcdoc = code;
    }
    previewModal.hidden = false;
  }

  // =========================================================
  // AI Video Studio (Canvas Motion Graphics → .webm/.mp4)
  // =========================================================
  function getVideoDimensions() {
    const aspect = videoAspectSelect.value;
    if (aspect === "9:16") return { w: 720, h: 1280 };
    if (aspect === "1:1") return { w: 1080, h: 1080 };
    return { w: 1280, h: 720 };
  }

  function totalVideoDuration() {
    return videoScenes.reduce((sum, s) => sum + Math.max(1, Number(s.duration) || 3), 0);
  }

  function renderSceneList() {
    videoDurationLabel.textContent = `(${videoScenes.length} scenes · ${totalVideoDuration().toFixed(1)}s)`;
    sceneList.innerHTML = videoScenes
      .map(
        (s, idx) => `
        <div class="scene-card" data-scene-idx="${idx}">
          <div class="scene-card-head">
            <span>Scene ${idx + 1}</span>
            <div class="scene-card-actions">
              <button class="scene-regen-btn" type="button" data-regen-scene="${idx}" title="Re-roll AI image for this scene">↻ AI Image</button>
              <input type="number" min="1" max="15" step="0.5" value="${s.duration}" data-scene-field="duration" style="width:62px;text-align:right;" title="Seconds" />
            </div>
          </div>
          <input type="text" value="${escapeHtml(s.title)}" placeholder="Headline" data-scene-field="title" />
          <textarea rows="2" placeholder="Subtitle / caption" data-scene-field="subtitle">${escapeHtml(s.subtitle)}</textarea>
        </div>`
      )
      .join("");
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawVideoFrame(elapsedSec) {
    const { w, h } = getVideoDimensions();
    if (videoCanvas.width !== w || videoCanvas.height !== h) {
      videoCanvas.width = w;
      videoCanvas.height = h;
    }
    const ctx = videoCanvas.getContext("2d");
    const themeDef = VIDEO_THEMES[videoThemeSelect.value] || VIDEO_THEMES.emerald;
    const total = totalVideoDuration();

    // Find active scene
    let acc = 0;
    let sceneIdx = 0;
    let sceneT = 0;
    let sceneDur = 3;
    for (let i = 0; i < videoScenes.length; i++) {
      const d = Math.max(1, Number(videoScenes[i].duration) || 3);
      if (elapsedSec <= acc + d || i === videoScenes.length - 1) {
        sceneIdx = i;
        sceneDur = d;
        sceneT = Math.max(0, Math.min(d, elapsedSec - acc));
        break;
      }
      acc += d;
    }
    const scene = videoScenes[sceneIdx] || { title: "", subtitle: "" };
    const prog = sceneT / sceneDur;

    // Animated gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, themeDef.bg1);
    grad.addColorStop(1, themeDef.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const drawImageCover = (imgObj, alphaVal, localProg, idx) => {
      if (!imgObj) return;
      const motion = videoMotionSelect ? videoMotionSelect.value : "drift";
      let scale = 1.06;
      let panX = 0;
      let panY = 0;
      const dir = idx % 2 === 0 ? 1 : -1;
      if (motion === "zoom") {
        scale = 1.04 + Math.pow(localProg, 0.72) * 0.16;
      } else if (motion === "orbit") {
        scale = 1.12;
        panX = Math.sin(localProg * Math.PI * 1.5) * w * 0.032 * dir;
        panY = Math.cos(localProg * Math.PI * 1.2) * h * 0.022;
      } else if (motion === "pan") {
        scale = 1.12;
        panX = (localProg - 0.5) * w * 0.065 * dir;
      } else {
        // Cinema Slow Drift
        scale = dir > 0 ? 1.04 + localProg * 0.09 : 1.13 - localProg * 0.09;
        panX = (localProg - 0.5) * w * 0.032 * dir;
      }
      const imgRatio = imgObj.width / imgObj.height;
      const canRatio = w / h;
      let dw = w * scale;
      let dh = h * scale;
      if (imgRatio > canRatio) dw = dh * imgRatio;
      else dh = dw / imgRatio;
      ctx.save();
      ctx.globalAlpha = alphaVal;
      ctx.drawImage(imgObj, (w - dw) / 2 + panX, (h - dh) / 2 + panY, dw, dh);
      ctx.restore();
    };

    // Smooth cross-dissolve transition from previous scene during first 0.65s
    const fadeSec = 0.65;
    if (sceneIdx > 0 && sceneT < fadeSec) {
      const prevScene = videoScenes[sceneIdx - 1];
      const prevBg = prevScene?.imageObj || videoBgImg;
      const mix = sceneT / fadeSec;
      drawImageCover(prevBg, (prevScene?.imageObj ? 0.86 : 0.44) * (1 - mix), 1, sceneIdx - 1);
      drawImageCover(scene.imageObj || videoBgImg, (scene.imageObj ? 0.88 : 0.44) * mix, prog, sceneIdx);
    } else {
      drawImageCover(scene.imageObj || videoBgImg, scene.imageObj ? 0.88 : 0.44, prog, sceneIdx);
    }

    // Glowing floating ambient orbs
    const drawOrb = (x, y, r, color, alpha) => {
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    const minSide = Math.min(w, h);
    drawOrb(
      w * (0.25 + 0.15 * Math.sin(elapsedSec * 0.6)),
      h * (0.3 + 0.12 * Math.cos(elapsedSec * 0.5)),
      minSide * 0.52,
      themeDef.orb1,
      0.34
    );
    drawOrb(
      w * (0.76 + 0.12 * Math.cos(elapsedSec * 0.45)),
      h * (0.68 + 0.1 * Math.sin(elapsedSec * 0.55)),
      minSide * 0.48,
      themeDef.orb2,
      0.28
    );

    // Subtle floating particles
    ctx.save();
    ctx.fillStyle = themeDef.accent;
    for (let i = 0; i < 18; i++) {
      const px = ((i * 197 + elapsedSec * (18 + (i % 5) * 6)) % (w + 60)) - 30;
      const py = ((i * 131 + Math.sin(elapsedSec + i) * 35) % h + h) % h;
      ctx.globalAlpha = 0.12 + 0.12 * Math.sin(elapsedSec * 1.4 + i);
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft readability vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, minSide * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0.08)");
    vig.addColorStop(1, "rgba(0,0,0,0.52)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Fade in / out per scene
    let alpha = 1;
    if (prog < 0.16) alpha = prog / 0.16;
    else if (prog > 0.86) alpha = (1 - prog) / 0.14;
    alpha = Math.max(0, Math.min(1, alpha));
    const yOffset = (1 - Math.min(1, prog / 0.22)) * 28;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Scene pill tag
    const pillSize = Math.round(minSide * 0.028);
    ctx.font = `600 ${pillSize}px "Inter", sans-serif`;
    ctx.fillStyle = themeDef.accent;
    ctx.fillText(`SCENE ${sceneIdx + 1} / ${videoScenes.length}`, w / 2, h * 0.34 + yOffset);

    // Headline
    const titleSize = Math.round(minSide * (h > w ? 0.082 : 0.078));
    ctx.font = `700 ${titleSize}px "Inter", -apple-system, sans-serif`;
    ctx.fillStyle = "#ffffff";
    const titleLines = wrapCanvasText(ctx, scene.title, w * 0.82);
    const titleLineH = titleSize * 1.15;
    const titleStartY = h * 0.45 - ((titleLines.length - 1) * titleLineH) / 2 + yOffset;
    titleLines.forEach((line, idx) => ctx.fillText(line, w / 2, titleStartY + idx * titleLineH));

    // Subtitle
    const subSize = Math.round(minSide * 0.04);
    ctx.font = `400 ${subSize}px "Inter", -apple-system, sans-serif`;
    ctx.fillStyle = "rgba(241, 245, 249, 0.88)";
    const subLines = wrapCanvasText(ctx, scene.subtitle, w * 0.78);
    const subLineH = subSize * 1.32;
    const subStartY = titleStartY + titleLines.length * titleLineH + minSide * 0.04;
    subLines.forEach((line, idx) => ctx.fillText(line, w / 2, subStartY + idx * subLineH));

    ctx.restore();

    // Optional cinema letterbox bars & warm soft light leak
    if (videoCinemaBarsToggle && videoCinemaBarsToggle.checked) {
      const barH = Math.round(h * (h > w ? 0.055 : 0.075));
      ctx.fillStyle = "rgba(0,0,0,0.88)";
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      // Soft sweeping light leak overlay
      const lx = w * (0.1 + 0.8 * ((elapsedSec * 0.12) % 1));
      const leak = ctx.createRadialGradient(lx, barH + h * 0.18, 10, lx, barH + h * 0.18, minSide * 0.48);
      leak.addColorStop(0, "rgba(255,255,255,0.09)");
      leak.addColorStop(0.5, themeDef.orb1 + "22");
      leak.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = leak;
      ctx.fillRect(0, 0, w, h);
    }

    // Bottom progress bar
    const overall = Math.max(0, Math.min(1, elapsedSec / total));
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(0, h - 8, w, 8);
    const pGrad = ctx.createLinearGradient(0, 0, w, 0);
    pGrad.addColorStop(0, themeDef.orb1);
    pGrad.addColorStop(1, themeDef.orb2);
    ctx.fillStyle = pGrad;
    ctx.fillRect(0, h - 8, w * overall, 8);
  }

  function stopVideoAnimation() {
    if (videoAnimId) {
      cancelAnimationFrame(videoAnimId);
      videoAnimId = null;
    }
  }

  function playVideoPreview() {
    stopVideoAnimation();
    const total = totalVideoDuration();
    const start = performance.now();
    videoRenderStatus.textContent = `Previewing (${total.toFixed(1)}s)…`;
    const step = (now) => {
      const elapsed = (now - start) / 1000;
      if (elapsed >= total) {
        drawVideoFrame(0.6);
        videoRenderStatus.textContent = "Preview finished — click Render & Download Video";
        videoAnimId = null;
        return;
      }
      drawVideoFrame(elapsed);
      videoAnimId = requestAnimationFrame(step);
    };
    videoAnimId = requestAnimationFrame(step);
  }

  async function renderAndDownloadVideo() {
    if (isRenderingVideo) return;
    if (typeof MediaRecorder === "undefined" || !videoCanvas.captureStream) {
      toast("Video recording isn't supported in this browser; try Chrome or Safari.");
      return;
    }
    stopVideoAnimation();
    isRenderingVideo = true;
    exportVideoBtn.disabled = true;
    const total = totalVideoDuration();
    const stream = videoCanvas.captureStream(30);

    const mimeCandidates = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];

    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      isRenderingVideo = false;
      exportVideoBtn.disabled = false;
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: mimeType || "video/webm" });
      const url = URL.createObjectURL(blob);
      videoOutputPlayer.src = url;
      videoOutputPlayer.hidden = false;
      const a = document.createElement("a");
      a.href = url;
      a.download = `pulse-video-${Date.now()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      videoRenderStatus.textContent = `Downloaded pulse-video.${ext} (${(blob.size / 1024 / 1024).toFixed(2)} MB)!`;
      toast(`Video downloaded (.${ext})!`);
    };

    recorder.start();
    const start = performance.now();
    const step = (now) => {
      const elapsed = (now - start) / 1000;
      const pct = Math.min(100, Math.round((elapsed / total) * 100));
      videoRenderStatus.textContent = `Rendering video… ${pct}% (${elapsed.toFixed(1)}s / ${total.toFixed(1)}s)`;
      drawVideoFrame(Math.min(elapsed, total));
      if (elapsed >= total) {
        setTimeout(() => recorder.stop(), 180);
        videoAnimId = null;
        return;
      }
      videoAnimId = requestAnimationFrame(step);
    };
    videoAnimId = requestAnimationFrame(step);
  }

  function loadImageObj(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async function fetchAiImage(prompt, width = 1024, height = 1024) {
    const res = await fetch("/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, width, height }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Image generation failed");
    return data;
  }

  async function generateVideoStoryboard() {
    const topic = videoPromptInput.value.trim();
    if (!topic) { toast("Enter a video topic first"); videoPromptInput.focus(); return; }
    const wantAiImages = videoAutoImagesToggle ? videoAutoImagesToggle.checked : true;
    generateScenesBtn.disabled = true;
    generateScenesBtn.textContent = "Writing 10s storyboard…";
    videoRenderStatus.textContent = "Writing 10-second storyboard with Groq AI…";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          provider: "groq",
          reasoningEffort: "low",
          messages: [
            {
              role: "system",
              content:
                'Return ONLY a valid JSON array of 3 short video scenes totaling exactly 10 seconds (durations 3.3, 3.4, 3.3). No markdown fences, no commentary. Exact keys: {"title":"max 5 words","subtitle":"max 12 words","duration":3.3,"imagePrompt":"vivid cinematic photo description, no text in image"}',
            },
            { role: "user", content: `Create a stunning 3-scene 10-second AI video for: ${topic}` },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate storyboard");
      const raw = (data.reply || "").trim();
      const match = raw.match(/\[[\s\S]*\]/);
      if (!match) throw new Error("AI did not return valid scene JSON");
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed) && parsed.length) {
        videoScenes = parsed.slice(0, 5).map((s) => ({
          title: String(s.title || "Scene").slice(0, 60),
          subtitle: String(s.subtitle || "").slice(0, 140),
          duration: Math.max(1.5, Math.min(10, Number(s.duration) || 3.3)),
          imagePrompt: String(s.imagePrompt || topic),
          imageObj: null,
        }));
        renderSceneList();
        drawVideoFrame(0.8);

        if (wantAiImages) {
          const { w, h } = getVideoDimensions();
          const iw = w >= h ? 768 : 432;
          const ih = w === h ? 768 : w > h ? 432 : 768;
          const artStyleKey = videoArtStyleSelect ? videoArtStyleSelect.value : "cinema";
          const artDirective = VIDEO_ART_STYLES[artStyleKey] || VIDEO_ART_STYLES.cinema;
          for (let i = 0; i < videoScenes.length; i++) {
            generateScenesBtn.textContent = `Creating AI image ${i + 1}/${videoScenes.length}…`;
            videoRenderStatus.textContent = `Generating AI visual for Scene ${i + 1} of ${videoScenes.length}…`;
            try {
              const imgData = await fetchAiImage(`${videoScenes[i].imagePrompt}, ${artDirective}`, iw, ih);
              videoScenes[i].imageObj = await loadImageObj(imgData.dataUrl);
              drawVideoFrame(i === 0 ? 0.8 : videoScenes.slice(0, i).reduce((a, b) => a + b.duration, 0) + 0.8);
            } catch {
              // Keep gradient style smoothly if one scene image fails
            }
          }
        }

        videoRenderStatus.textContent = `10s AI Video ready (${totalVideoDuration().toFixed(1)}s)! Playing preview…`;
        toast("10s AI Video ready — click Download!");
        playVideoPreview();
      }
    } catch (err) {
      videoRenderStatus.textContent = `Could not generate: ${err?.message || "error"}`;
      toast("Video storyboard error — try again");
    } finally {
      generateScenesBtn.disabled = false;
      generateScenesBtn.textContent = "✨ Generate 10s AI Video (with AI Images)";
    }
  }

  // =========================================================
  // Live Voice Conversation Mode (Continuous · English / Hindi / Telugu)
  // =========================================================
  function setVoiceState(state, status, transcript) {
    voiceOrb.classList.remove("listening", "thinking", "speaking");
    if (state) voiceOrb.classList.add(state);
    if (status) voiceStatus.textContent = status;
    if (transcript !== undefined) voiceTranscript.textContent = transcript;
  }

  function clearVoiceTimer() {
    if (voiceRestartTimer) {
      clearTimeout(voiceRestartTimer);
      voiceRestartTimer = null;
    }
    if (voiceCheckInTimer) {
      clearTimeout(voiceCheckInTimer);
      voiceCheckInTimer = null;
    }
  }

  function pickVoiceVisionModel() {
    const current = getModelInfo();
    if (current && current.supportsVision) return current;
    return (
      models.find((m) => m.id === "gemini-3.5-flash-lite") ||
      models.find((m) => m.id === "qwen/qwen3.8-27b") ||
      models.find((m) => m.id === "gemini-3.8-flash") ||
      models.find((m) => m.supportsVision) ||
      current
    );
  }

  function captureLiveVoiceFrame(maxW = 640, quality = 0.72) {
    if (!voiceVideoActive || !voiceVideoEl || voiceVideoEl.readyState < 2 || !voiceVideoEl.videoWidth) {
      return null;
    }
    const scale = Math.min(1, maxW / voiceVideoEl.videoWidth);
    const w = Math.max(1, Math.round(voiceVideoEl.videoWidth * scale));
    const h = Math.max(1, Math.round(voiceVideoEl.videoHeight * scale));
    voiceFrameCanvas.width = w;
    voiceFrameCanvas.height = h;
    const ctx = voiceFrameCanvas.getContext("2d");
    ctx.drawImage(voiceVideoEl, 0, 0, w, h);
    try {
      return voiceFrameCanvas.toDataURL("image/jpeg", quality);
    } catch {
      return null;
    }
  }

  function updateVoiceVideoUI() {
    if (!voiceVideoWrap) return;
    voiceVideoWrap.hidden = !voiceVideoActive;
    voiceVideoWrap.classList.toggle("mirrored", voiceVideoFacing === "user");
    voiceOverlay.classList.toggle("video-active", voiceVideoActive);
    if (voiceVideoToggleBtn) {
      voiceVideoToggleBtn.textContent = voiceVideoActive ? "Video Off" : "Video On";
      voiceVideoToggleBtn.classList.toggle("active", voiceVideoActive);
    }
    if (voiceAskNowBtn) {
      voiceAskNowBtn.hidden = !voiceVideoActive;
    }
    if (voiceVisionModelPill) {
      const vm = pickVoiceVisionModel();
      voiceVisionModelPill.textContent = vm?.shortName || "Vision AI";
    }
  }

  function stopVoiceVideo() {
    voiceVideoActive = false;
    if (voiceVideoStream) {
      voiceVideoStream.getTracks().forEach((t) => t.stop());
      voiceVideoStream = null;
    }
    if (voiceVideoEl) voiceVideoEl.srcObject = null;
    updateVoiceVideoUI();
  }

  async function startVoiceVideo() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("Camera not supported here (use HTTPS or localhost).");
      return false;
    }
    stopVoiceVideo();
    try {
      voiceVideoStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: voiceVideoFacing,
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });
      voiceVideoEl.srcObject = voiceVideoStream;
      await voiceVideoEl.play();
      voiceVideoActive = true;
      updateVoiceVideoUI();
      return true;
    } catch (err) {
      voiceVideoActive = false;
      updateVoiceVideoUI();
      toast(
        err?.name === "NotAllowedError"
          ? "Camera permission blocked — allow camera access to turn on Live Video."
          : `Camera error: ${err?.message || "unavailable"}`
      );
      return false;
    }
  }

  function scheduleProactiveCheckIn() {
    if (voiceCheckInTimer) {
      clearTimeout(voiceCheckInTimer);
      voiceCheckInTimer = null;
    }
    if (!voiceModeActive || voicePaused || !voiceVideoActive || !settings.voiceAskMode) return;
    if (voiceSilentCheckIns >= 2) return; // Don't nag endlessly if user steps away
    voiceCheckInTimer = setTimeout(() => {
      if (!voiceModeActive || voicePaused || voiceSpeaking || !voiceVideoActive || !settings.voiceAskMode) return;
      voiceSilentCheckIns++;
      if (voiceRecognition) {
        try { voiceRecognition.abort(); } catch {}
        voiceRecognition = null;
      }
      const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
      sendVoicePrompt("", lang, { proactiveKind: "checkin" });
    }, 15000);
  }

  function scheduleNextListen(delayMs = 350) {
    clearVoiceTimer();
    if (!voiceModeActive || voicePaused || !settings.voiceContinuous) return;
    voiceRestartTimer = setTimeout(() => {
      if (voiceModeActive && !voicePaused && !voiceSpeaking) {
        startVoiceTurn();
      }
    }, delayMs);
  }

  function stopVoiceMode() {
    voiceModeActive = false;
    voicePaused = false;
    voiceSilentCheckIns = 0;
    clearVoiceTimer();
    stopVoiceVideo();
    voiceSpeechAborted = true;
    voiceSpeaking = false;
    stopSpeech();
    if (voiceRecognition) {
      try { voiceRecognition.abort(); } catch {}
      voiceRecognition = null;
    }
    voiceOverlay.hidden = true;
  }

  function startVoiceTurn() {
    if (!voiceModeActive || voicePaused) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceState("", "Voice not supported", "Try Chrome, Safari, or Edge for live voice mode.");
      voiceActionBtn.textContent = "Retry";
      return;
    }
    clearVoiceTimer();
    voiceSpeechAborted = true;
    voiceSpeaking = false;
    stopSpeech();
    if (voiceRecognition) {
      try { voiceRecognition.abort(); } catch {}
      voiceRecognition = null;
    }

    const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
    const meta = VOICE_LANG_META[lang];

    voiceRecognition = new SR();
    voiceRecognition.lang = lang;
    voiceRecognition.continuous = false;
    voiceRecognition.interimResults = true;
    let finalText = "";
    let gotNetworkError = false;

    voiceRecognition.onstart = () => {
      setVoiceState("listening", `Listening (${meta.label})…`, meta.listenPrompt);
      voiceActionBtn.textContent = "Pause";
      scheduleProactiveCheckIn();
    };
    voiceRecognition.onresult = (event) => {
      if (voiceCheckInTimer) {
        clearTimeout(voiceCheckInTimer);
        voiceCheckInTimer = null;
      }
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += chunk;
        else interim += chunk;
      }
      voiceTranscript.textContent = (finalText + interim).trim();
    };
    voiceRecognition.onerror = (e) => {
      if (!voiceModeActive || voicePaused) return;
      if (e.error === "no-speech" || e.error === "aborted") {
        return;
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        voicePaused = true;
        gotNetworkError = true;
        setVoiceState("", "Microphone blocked", "Allow microphone access in your browser/macOS Settings, then tap Resume.");
        voiceActionBtn.textContent = "Resume";
        return;
      }
      gotNetworkError = true;
      setVoiceState("", "Mic notice", `Speech error: ${e.error}. Tap Resume to continue.`);
      voiceActionBtn.textContent = "Resume";
    };
    voiceRecognition.onend = async () => {
      voiceRecognition = null;
      if (!voiceModeActive || voicePaused || gotNetworkError) return;
      const prompt = finalText.trim();
      if (!prompt) {
        if (settings.voiceContinuous) {
          scheduleNextListen(280);
        } else {
          setVoiceState("", "Tap Resume to talk", "Didn't catch that.");
          voiceActionBtn.textContent = "Resume";
        }
        return;
      }
      voiceSilentCheckIns = 0;
      setVoiceState("thinking", voiceVideoActive ? "Seeing & Thinking…" : "Thinking…", prompt);
      voiceActionBtn.textContent = "Pause";
      await sendVoicePrompt(prompt, lang);
    };
    try {
      voiceRecognition.start();
    } catch {
      scheduleNextListen(500);
    }
  }

  async function sendVoicePrompt(promptText, langCode = settings.voiceLang || "en-IN", opts = {}) {
    const proactiveKind = opts.proactiveKind || null; // "greeting" | "checkin" | "asknow" | null
    const isVideoTurn = Boolean(voiceVideoActive);
    const liveFrameUrl = isVideoTurn ? captureLiveVoiceFrame() : null;
    const chat = ensureActiveChat();
    const baseModelInfo = getModelInfo();
    const isInstant = Boolean(settings.voiceInstant);
    const askMode = Boolean(settings.voiceAskMode);
    const isBaseFusion = baseModelInfo.provider === "fusion" || baseModelInfo.id === "__fusion__";
    const fastGroqModel = models.find((m) => m.id === "openai/gpt-oss-20b");
    const modelInfo = liveFrameUrl
      ? pickVoiceVisionModel()
      : isInstant && ((baseModelInfo.provider || "groq") === "groq" || isBaseFusion) && fastGroqModel
        ? fastGroqModel
        : baseModelInfo;
    const useFusionEndpoint = !liveFrameUrl && !isInstant && isBaseFusion;
    const meta = VOICE_LANG_META[langCode] || VOICE_LANG_META["en-IN"];

    const displayPrompt =
      promptText ||
      (proactiveKind === "greeting"
        ? "[Live Video started — greet me and ask a question about what you see]"
        : proactiveKind === "asknow"
          ? "[Look at my live video right now and ask me a helpful question]"
          : "[Live Video check-in — ask me a short follow-up question]");

    if (!chat.messages.length) chat.title = makeTitle(displayPrompt);

    const userMsg = {
      id: uid(),
      role: "user",
      rawText: displayPrompt,
      content: displayPrompt,
      files: [],
      images: liveFrameUrl ? [liveFrameUrl] : [],
      createdAt: Date.now(),
    };
    const assistantMsg = {
      id: uid(),
      role: "assistant",
      model: modelInfo.id,
      content: "",
      reasoning: null,
      usage: null,
      pending: true,
      error: null,
      durationMs: null,
      feedback: null,
      webSearch: Boolean(!liveFrameUrl && settings.webSearch && modelInfo.supportsTools),
      codeInterpreter: false,
      createdAt: Date.now(),
    };
    chat.messages.push(userMsg, assistantMsg);
    chat.updatedAt = Date.now();
    saveState();
    renderAll();

    try {
      const startTime = performance.now();
      const apiMessages = buildApiMessages(chat, chat.messages.length - 1);

      let voiceRule = isInstant ? meta.instantInstruction : meta.replyInstruction;
      if (isVideoTurn) {
        const langName = meta.label || "English";
        if (proactiveKind === "greeting") {
          voiceRule = `You are Pulse AI on a LIVE VIDEO call speaking directly to the user in ${langName}. Look at the attached live camera frame: warmly greet them in 1 short natural sentence (mention one genuine detail if visible, otherwise greet warmly) AND ask them one short engaging question to start the conversation. Plain spoken text only, no markdown.`;
        } else if (proactiveKind === "checkin" || proactiveKind === "asknow") {
          voiceRule = `You are Pulse AI on a LIVE VIDEO call speaking directly to the user in ${langName}. Look at the attached live camera frame right now and proactively ask ONE short, natural, friendly question or observation about what you see or how you can help. Max 22 words, plain spoken text only, no markdown.`;
        } else if (askMode) {
          voiceRule = `You are Pulse AI on a LIVE VIDEO call with the user. Speak in ${langName}. You can SEE the attached live camera frame. Answer clearly in 1 concise spoken sentence, then ask ONE short natural follow-up question to keep the live conversation flowing. Plain spoken text only, no markdown or bullets.`;
        } else {
          voiceRule = `You are Pulse AI on a LIVE VIDEO call with the user. Speak in ${langName}. Answer directly based on the live camera frame in ${isInstant ? "ONE short spoken sentence (max 22 words)" : "clear natural spoken sentences"}. Plain text only, no markdown.`;
        }
      }

      const filtered = apiMessages.filter((m) => m.role !== "system");
      if (isInstant || isVideoTurn) {
        filtered.unshift({ role: "system", content: voiceRule });
        apiMessages.length = 0;
        apiMessages.push(...filtered);
      } else if (apiMessages.length && apiMessages[0].role === "system") {
        apiMessages[0] = {
          role: "system",
          content: `${voiceRule}\n\n${apiMessages[0].content}`,
        };
      } else {
        apiMessages.unshift({ role: "system", content: voiceRule });
      }

      // Always attach the live camera JPEG frame directly on the last user message when using a Vision model
      if (liveFrameUrl && apiMessages.length) {
        for (let i = apiMessages.length - 1; i >= 0; i--) {
          if (apiMessages[i].role === "user") {
            const textPart =
              typeof apiMessages[i].content === "string"
                ? apiMessages[i].content
                : displayPrompt;
            apiMessages[i] = {
              role: "user",
              content: [
                { type: "text", text: textPart },
                { type: "image_url", image_url: { url: liveFrameUrl } },
              ],
            };
            break;
          }
        }
      }

      const prov = modelInfo.provider || "groq";
      const auth = getProviderAuth(prov);
      const pKeys = settings.providers || {};
      const effectiveModelId =
        modelInfo.id === "__custom__" ? (pKeys.customModel || "").trim() : modelInfo.id;

      const reqBody = useFusionEndpoint
        ? {
            messages: apiMessages,
            webSearch: Boolean(assistantMsg.webSearch),
            openaiKey: pKeys.openaiKey || "",
            anthropicKey: pKeys.anthropicKey || "",
            geminiKey: pKeys.geminiKey || "",
          }
        : {
            messages: apiMessages,
            model: effectiveModelId,
            provider: prov,
            providerApiKey: auth.apiKey,
            providerBaseUrl: auth.baseUrl,
            webSearch: Boolean(assistantMsg.webSearch),
          };
      if (!useFusionEndpoint && modelInfo.supportsReasoningEffort) {
        reqBody.reasoningEffort = isInstant ? "low" : settings.reasoningEffort;
      }

      const res = await fetch(useFusionEndpoint ? "/api/fusion" : "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Voice request failed");
      assistantMsg.pending = false;
      assistantMsg.durationMs = performance.now() - startTime;
      assistantMsg.content = data.reply || "";
      assistantMsg.reasoning = isInstant ? null : data.reasoning || null;
      assistantMsg.usage = data.usage || null;
      saveState();
      renderAll();

      if (!voiceModeActive || voicePaused) return;
      let spokenText = assistantMsg.content
        .replace(/【[^】]*】/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[#*_`>~|]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (isInstant && !isVideoTurn) {
        // Hard safety guard: speak only the first crisp sentence if the model ever returns extra lines
        const firstLine = spokenText.split(/\n+/)[0].trim();
        const firstSent = firstLine.match(/^.+?[.!?।](?=\s|$)/);
        spokenText = (firstSent ? firstSent[0] : firstLine).trim();
      } else if (isVideoTurn && isInstant) {
        // Keep up to 2 crisp spoken sentences in Live Video mode so AI can answer AND ask a follow-up question
        const sents = spokenText.match(/[^.!?।]+[.!?।]?/g) || [spokenText];
        spokenText = sents.slice(0, 2).join(" ").trim();
      }

      speakChunksSequentially(spokenText, langCode, {
        onStart: () => {
          setVoiceState("speaking", `Speaking (${meta.label})…`, spokenText.slice(0, 200) + (spokenText.length > 200 ? "…" : ""));
          voiceActionBtn.textContent = "Interrupt";
        },
        onDone: () => {
          if (!voiceModeActive || voicePaused) return;
          if (settings.voiceContinuous) {
            setVoiceState("listening", `Listening (${meta.label})…`, meta.listenPrompt);
            voiceActionBtn.textContent = "Pause";
            scheduleNextListen(320);
          } else {
            voiceActionBtn.textContent = "Resume";
            setVoiceState("", "Tap Resume to continue", "Ready for your next question.");
          }
        },
      });
    } catch (err) {
      assistantMsg.pending = false;
      assistantMsg.error = err?.message || "Voice error";
      saveState();
      renderAll();
      setVoiceState("", "Error", assistantMsg.error);
      voiceActionBtn.textContent = "Resume";
      voicePaused = true;
    }
  }

  // =========================================================
  // Voice Input & Read Aloud
  // =========================================================
  function toggleVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast("Voice dictation is supported in Chrome, Safari, and Edge.");
      return;
    }
    if (isRecording && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SR();
    recognition.lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
    recognition.interimResults = false;
    recognition.onstart = () => {
      isRecording = true;
      micBtn.classList.add("recording");
      toast("Listening… speak now");
    };
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      promptInput.value = promptInput.value ? `${promptInput.value} ${transcript}` : transcript;
      autoResizeInput();
      updateComposerUI();
    };
    recognition.onerror = (e) => toast(`Mic error: ${e.error}`);
    recognition.onend = () => {
      isRecording = false;
      micBtn.classList.remove("recording");
    };
    recognition.start();
  }

  function stopSpeech() {
    voiceSpeechAborted = true;
    voiceSpeaking = false;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    speakingMsgId = null;
  }

  function toggleSpeakMessage(msg) {
    if (!("speechSynthesis" in window)) {
      toast("Read aloud is not supported in this browser.");
      return;
    }
    if (speakingMsgId === msg.id) {
      stopSpeech();
      renderMessages();
      return;
    }
    stopSpeech();
    speakingMsgId = msg.id;
    renderMessages();
    const lang = detectTextLang(msg.content || "", settings.voiceLang || "en-IN");
    speakChunksSequentially(msg.content || "", lang, {
      onDone: () => {
        speakingMsgId = null;
        renderMessages();
      },
    });
  }

  // =========================================================
  // API Communication
  // =========================================================
  function buildApiMessages(chat, upToIdx) {
    const payload = [];
    const sys = getEffectiveSystemPrompt();
    if (sys) payload.push({ role: "system", content: sys });

    for (let i = 0; i < upToIdx; i++) {
      const m = chat.messages[i];
      if (!m || m.pending || m.error) continue;
      if (m.role === "user") {
        if (m.images && m.images.length && getModelInfo().supportsVision) {
          const parts = [{ type: "text", text: m.content || "Analyze this image." }];
          for (const url of m.images) {
            parts.push({ type: "image_url", image_url: { url } });
          }
          payload.push({ role: "user", content: parts });
        } else {
          payload.push({ role: "user", content: m.content });
        }
      } else if (m.role === "assistant") {
        payload.push({ role: "assistant", content: m.content });
      }
    }
    return payload;
  }

  function stopGeneration() {
    if (activeAbortController) { activeAbortController.abort(); activeAbortController = null; }
    if (revealTimer) { clearInterval(revealTimer); revealTimer = null; }
    if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
    const chat = getActiveChat();
    if (chat) {
      for (const m of chat.messages) {
        if (m.pending) { m.pending = false; m.error = "Generation stopped."; }
        if (m.revealing) m.revealing = false;
      }
      saveState();
    }
    isGenerating = false;
    setStatus("ready", "Groq API · Ready");
    renderAll();
  }

  async function requestCompletion(chat, assistantMsg) {
    const modelInfo = getModelInfo(assistantMsg.model);
    const apiMessages = buildApiMessages(chat, chat.messages.indexOf(assistantMsg));
    isGenerating = true;
    setStatus("busy", assistantMsg.webSearch ? "Searching web…" : "Generating…");
    updateComposerUI();

    const startTime = performance.now();
    elapsedTimer = setInterval(() => {
      const span = document.getElementById("elapsedSpan");
      if (span) span.textContent = `${((performance.now() - startTime) / 1000).toFixed(1)}s`;
    }, 100);

    activeAbortController = new AbortController();

    try {
      const prov = modelInfo.provider || "groq";
      const isFusion = prov === "fusion" || assistantMsg.model === "__fusion__";
      const auth = getProviderAuth(prov);
      const pKeys = settings.providers || {};
      const effectiveModelId =
        modelInfo.id === "__custom__" ? (pKeys.customModel || "").trim() : assistantMsg.model;

      const bodyPayload = isFusion
        ? {
            messages: apiMessages,
            webSearch: Boolean(assistantMsg.webSearch),
            openaiKey: pKeys.openaiKey || "",
            anthropicKey: pKeys.anthropicKey || "",
            geminiKey: pKeys.geminiKey || "",
          }
        : {
            messages: apiMessages,
            model: effectiveModelId,
            provider: prov,
            providerApiKey: auth.apiKey,
            providerBaseUrl: auth.baseUrl,
            webSearch: Boolean(assistantMsg.webSearch && modelInfo.supportsTools),
            codeInterpreter: Boolean(assistantMsg.codeInterpreter && modelInfo.supportsTools),
          };
      if (!isFusion && modelInfo.supportsReasoningEffort) bodyPayload.reasoningEffort = settings.reasoningEffort;
      if (!isFusion && settings.temperature >= 0) bodyPayload.temperature = settings.temperature;

      // Pulse v2 real SSE token streaming with Smart Router & zero artificial typing delay!
      if (window.PulseV2 && window.PulseV2.shouldUseStream(isFusion, Boolean(auth.apiKey))) {
        let streamedReply = "";
        let streamedReasoning = "";
        let activeProv = prov;
        let activeMod = effectiveModelId;
        let finalDone = null;
        let streamErr = null;
        assistantMsg.content = "";
        assistantMsg.pending = false;
        assistantMsg.revealing = true;
        renderMessages();
        scrollToBottom(false);

        const mdEl = () => document.getElementById(`md-${assistantMsg.id}`);
        await window.PulseV2.streamChat({
          messages: apiMessages,
          mode: window.PulseV2.getMode(),
          provider: prov,
          model: effectiveModelId,
          webSearch: Boolean(assistantMsg.webSearch),
          codeInterpreter: Boolean(assistantMsg.codeInterpreter),
          reasoningEffort: settings.reasoningEffort,
          temperature: settings.temperature >= 0 ? settings.temperature : null,
          signal: activeAbortController.signal,
          onMeta: (m) => {
            activeProv = m.provider || activeProv;
            activeMod = m.model || activeMod;
            assistantMsg.model = activeMod;
            setStatus("busy", `${activeProv} · ${activeMod.split("/").pop()}…`);
          },
          onFallback: (fb) => {
            toast(`Fallback: ${fb.fromModel.split("/").pop()} → ${fb.toModel.split("/").pop()} (${fb.status || "busy"})`);
          },
          onReasoning: (r) => {
            streamedReasoning += r.text || "";
            assistantMsg.reasoning = streamedReasoning;
          },
          onDelta: (d) => {
            streamedReply += d.text || "";
            assistantMsg.content = streamedReply;
            const elNode = mdEl();
            if (elNode) {
              elNode.innerHTML = `${renderMarkdown(streamedReply)}<span class="cursor-blink" aria-hidden="true"></span>`;
            }
            scrollToBottom(false);
          },
          onDone: (d) => { finalDone = d; },
          onError: (e) => { streamErr = e; },
        });

        clearInterval(elapsedTimer);
        elapsedTimer = null;
        activeAbortController = null;
        assistantMsg.revealing = false;
        if (streamErr && !streamedReply) {
          throw new Error(streamErr.error || "Stream failed.");
        }
        if (finalDone) {
          assistantMsg.content = finalDone.reply || streamedReply;
          assistantMsg.model = finalDone.model || activeMod;
          assistantMsg.provider = finalDone.provider || activeProv;
          assistantMsg.reasoning = finalDone.reasoning || streamedReasoning || null;
          assistantMsg.durationMs = finalDone.durationMs || (performance.now() - startTime);
          assistantMsg.ttftMs = finalDone.ttftMs;
          assistantMsg.tps = finalDone.tps;
          assistantMsg.usage = finalDone.usage || null;
          assistantMsg.webSearch = Boolean(finalDone.webSearch);
          assistantMsg.codeInterpreter = Boolean(finalDone.codeInterpreter);
        }
        chat.updatedAt = Date.now();
        isGenerating = false;
        setStatus("ready", `${activeProv} · Connected`);
        saveState();
        renderMessages();
        renderHistory();
        updateComposerUI();
        scrollToBottom(false);
        return;
      }

      const res = await fetch(isFusion ? "/api/fusion" : "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
        signal: activeAbortController.signal,
      });

      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("application/json")) {
        throw new Error("Could not reach the backend server. Open Pulse Chat.app or run python3 app.py.");
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);

      clearInterval(elapsedTimer);
      elapsedTimer = null;
      activeAbortController = null;

      assistantMsg.pending = false;
      assistantMsg.error = null;
      assistantMsg.durationMs = performance.now() - startTime;
      assistantMsg.model = data.model || assistantMsg.model;
      assistantMsg.reasoning = data.reasoning || null;
      assistantMsg.usage = data.usage || null;
      assistantMsg.webSearch = Boolean(data.webSearch);
      assistantMsg.codeInterpreter = Boolean(data.codeInterpreter);
      if (data.fallbackFrom) {
        toast(`Switched to ${data.model.split("/").pop()} (primary busy/rate-limited)`);
      }
      chat.updatedAt = Date.now();

      const fullReply = typeof data.reply === "string" ? data.reply : "";
      if (settings.animateReplies && fullReply.length > 0 && fullReply.length <= 14000) {
        assistantMsg.content = fullReply;
        assistantMsg.revealing = true;
        renderMessages();
        scrollToBottom(false);

        const mdEl = document.getElementById(`md-${assistantMsg.id}`);
        let cursor = 0;
        const step = Math.max(6, Math.ceil(fullReply.length / 48));
        revealTimer = setInterval(() => {
          cursor = Math.min(fullReply.length, cursor + step);
          if (mdEl) {
            mdEl.innerHTML = `${renderMarkdown(fullReply.slice(0, cursor))}${
              cursor < fullReply.length ? `<span class="cursor-blink" aria-hidden="true"></span>` : ""
            }`;
          }
          scrollToBottom(false);
          if (cursor >= fullReply.length) {
            clearInterval(revealTimer);
            revealTimer = null;
            assistantMsg.revealing = false;
            isGenerating = false;
            setStatus("ready", "Groq API · Connected");
            saveState();
            renderMessages();
            renderHistory();
            updateComposerUI();
            scrollToBottom(false);
          }
        }, 20);
      } else {
        assistantMsg.content = fullReply;
        isGenerating = false;
        setStatus("ready", "Groq API · Connected");
        saveState();
        renderMessages();
        renderHistory();
        updateComposerUI();
        scrollToBottom(true);
      }
    } catch (err) {
      if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
      activeAbortController = null;
      if (err?.name === "AbortError") return;

      assistantMsg.pending = false;
      assistantMsg.revealing = false;
      const rawMsg = err?.message || "An error occurred during completion.";
      assistantMsg.error =
        rawMsg === "Failed to fetch" || rawMsg.includes("NetworkError")
          ? "Could not reach the backend server. Make sure Pulse Chat is running and refresh."
          : rawMsg;
      isGenerating = false;
      setStatus("error", "Connection issue");
      saveState();
      renderMessages();
      updateComposerUI();
      scrollToBottom(true);
    }
  }

  function detectMediaIntent(text) {
    const t = (text || "").trim();
    if (/^(how|what|why|when|where|can you explain|help me write code)\b/i.test(t)) return null;
    if (/^(please\s+)?(create|generate|make|build|produce)\b.*\b(\d+\s*(sec|second|seconds|s)\s+)?(video|reel|short|clip)\b/i.test(t)) {
      return "video";
    }
    if (/^(please\s+)?(create|generate|make|draw|paint|design|render)\b.*\b(image|photo|picture|pic|logo|poster|illustration|wallpaper|artwork)\b/i.test(t)) {
      return "image";
    }
    return null;
  }

  async function enhanceImagePrompt(rawPrompt) {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "groq",
          model: "openai/gpt-oss-20b",
          reasoningEffort: "low",
          messages: [
            {
              role: "system",
              content:
                "Rewrite the user's image request into ONE vivid, detailed, photorealistic art-direction prompt (max 55 words) specifying subject, cinematic lighting, camera lens, depth of field, textures, composition, and rich colors. Include 'no text, no watermark'. Return ONLY the enhanced prompt.",
            },
            { role: "user", content: rawPrompt },
          ],
        }),
      });
      if (!res.ok) return rawPrompt;
      const data = await res.json();
      const enhanced = (data.reply || "").trim().replace(/^["']|["']$/g, "");
      return enhanced.length > 10 ? enhanced : rawPrompt;
    } catch {
      return rawPrompt;
    }
  }

  async function generateChatImage(chat, assistantMsg, promptText) {
    isGenerating = true;
    setStatus("busy", "Enhancing & creating image…");
    updateComposerUI();
    const startTime = performance.now();
    elapsedTimer = setInterval(() => {
      const span = document.getElementById("elapsedSpan");
      if (span) span.textContent = `${((performance.now() - startTime) / 1000).toFixed(1)}s`;
    }, 100);

    try {
      const enhancedPrompt = await enhanceImagePrompt(promptText);
      const imgData = await fetchAiImage(enhancedPrompt, 768, 768);
      if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
      assistantMsg.pending = false;
      assistantMsg.error = null;
      assistantMsg.model = "ai-image";
      assistantMsg.generatedImage = imgData.dataUrl;
      assistantMsg.imagePrompt = promptText;
      assistantMsg.imageSize = `${imgData.width}×${imgData.height}`;
      assistantMsg.content = `**Prompt:** ${promptText}\n*Art direction:* ${enhancedPrompt}`;
      assistantMsg.durationMs = performance.now() - startTime;
      chat.updatedAt = Date.now();
      isGenerating = false;
      setStatus("ready", "Connected");
      saveState();
      renderAll();
      scrollToBottom(true);
      toast("AI image created!");
    } catch (err) {
      if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
      assistantMsg.pending = false;
      assistantMsg.error = err?.message || "Image generation failed";
      isGenerating = false;
      setStatus("error", "Image error");
      saveState();
      renderAll();
    }
  }

  function sendMessage(overrideText = null, forcedMode = null) {
    if (isGenerating) { stopGeneration(); return; }

    const rawText = (overrideText !== null ? overrideText : promptInput.value).trim();
    const attached = overrideText !== null ? [] : [...attachments];
    if (!rawText && !attached.length) return;

    // Auto-route video prompts straight to 10-second AI Video Studio when no file is attached
    const mediaIntent = !attached.length ? detectMediaIntent(rawText) : null;
    if (mediaIntent === "video" && !forcedMode) {
      if (overrideText === null) { promptInput.value = ""; autoResizeInput(); updateComposerUI(); }
      videoPromptInput.value = rawText;
      renderSceneList();
      drawVideoFrame(0.8);
      videoStudioModal.hidden = false;
      generateVideoStoryboard();
      return;
    }

    const textFiles = attached.filter((a) => a.kind === "text");
    const imageFiles = attached.filter((a) => a.kind === "image");
    const videoFiles = attached.filter((a) => a.kind === "video");
    const allVisualFrames = [
      ...imageFiles.map((a) => a.dataUrl),
      ...videoFiles.flatMap((v) => v.frames || []),
    ];

    let combined = rawText;
    if (videoFiles.length) {
      const vMeta = videoFiles
        .map((v) => `${v.name} (${v.durationLabel}, ${v.resolution}, ${v.frames.length} key frames attached in chronological order)`)
        .join("; ");
      combined = rawText
        ? `${rawText}\n\n[Uploaded video: ${vMeta}]`
        : `Analyze this uploaded video thoroughly based on its chronological key frames: ${vMeta}. Describe what happens, any visible text, and key takeaways.`;
    }
    if (textFiles.length) {
      const blocks = textFiles.map((a) => `\n\n--- File: ${a.name} ---\n\`\`\`\n${a.content}\n\`\`\``).join("");
      combined = combined ? `${combined}${blocks}` : `Please review the attached file(s):${blocks}`;
    } else if (!combined && imageFiles.length) {
      combined = "Please describe and analyze the attached image(s).";
    }

    const chat = ensureActiveChat();
    if (!chat.messages.length) {
      chat.title = makeTitle(rawText || attached[0]?.name || "New chat");
    }

    const modelInfo = getModelInfo();
    const useWeb = forcedMode === "web" ? true : Boolean(settings.webSearch && modelInfo.supportsTools);
    const useCode = forcedMode === "code" ? true : Boolean(settings.codeInterpreter && modelInfo.supportsTools);

    const userMsg = {
      id: uid(),
      role: "user",
      rawText:
        rawText ||
        (videoFiles.length
          ? `Analyze video: ${videoFiles.map((v) => v.name).join(", ")}`
          : imageFiles.length
            ? "Analyze attached image(s)"
            : `Attached ${textFiles.length} file(s)`),
      content: combined,
      files: [...textFiles.map((a) => a.name), ...videoFiles.map((v) => `🎬 ${v.name} (${v.durationLabel})`)],
      images: allVisualFrames,
      createdAt: Date.now(),
    };

    const assistantMsg = {
      id: uid(),
      role: "assistant",
      model: modelInfo.id,
      content: "",
      reasoning: null,
      usage: null,
      pending: true,
      error: null,
      durationMs: null,
      feedback: null,
      webSearch: useWeb,
      codeInterpreter: useCode,
      createdAt: Date.now(),
    };

    chat.messages.push(userMsg, assistantMsg);
    chat.updatedAt = Date.now();

    if (overrideText === null) {
      promptInput.value = "";
      autoResizeInput();
      attachments = [];
      renderAttachments();
    }

    saveState();
    renderAll();
    scrollToBottom(true);
    if (mediaIntent === "image" && !forcedMode) {
      generateChatImage(chat, assistantMsg, rawText);
    } else {
      requestCompletion(chat, assistantMsg);
    }
  }

  function regenerateFrom(assistantMsgId) {
    if (isGenerating) stopGeneration();
    const chat = getActiveChat();
    if (!chat) return;
    const idx = chat.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx === -1) return;

    const modelInfo = getModelInfo();
    const assistantMsg = {
      id: uid(),
      role: "assistant",
      model: modelInfo.id,
      content: "",
      reasoning: null,
      usage: null,
      pending: true,
      error: null,
      durationMs: null,
      feedback: null,
      webSearch: Boolean(settings.webSearch && modelInfo.supportsTools),
      codeInterpreter: Boolean(settings.codeInterpreter && modelInfo.supportsTools),
      createdAt: Date.now(),
    };

    chat.messages.splice(idx, chat.messages.length - idx, assistantMsg);
    chat.updatedAt = Date.now();
    saveState();
    renderAll();
    scrollToBottom(true);
    const prevUser = idx > 0 ? chat.messages[idx - 1] : null;
    if (prevUser && prevUser.role === "user" && !prevUser.images?.length && detectMediaIntent(prevUser.rawText || prevUser.content) === "image") {
      generateChatImage(chat, assistantMsg, prevUser.rawText || prevUser.content);
    } else {
      requestCompletion(chat, assistantMsg);
    }
  }

  function saveEditedMessage(userMsgId, newText) {
    const cleaned = newText.trim();
    if (!cleaned) return;
    const chat = getActiveChat();
    if (!chat) return;
    const idx = chat.messages.findIndex((m) => m.id === userMsgId);
    if (idx === -1) return;

    const prev = chat.messages[idx];
    const modelInfo = getModelInfo();
    const updatedUser = {
      id: uid(),
      role: "user",
      rawText: cleaned,
      content: cleaned,
      files: prev.files || [],
      images: prev.images || [],
      createdAt: Date.now(),
    };
    const assistantMsg = {
      id: uid(),
      role: "assistant",
      model: modelInfo.id,
      content: "",
      reasoning: null,
      usage: null,
      pending: true,
      error: null,
      durationMs: null,
      feedback: null,
      webSearch: Boolean(settings.webSearch && modelInfo.supportsTools),
      codeInterpreter: Boolean(settings.codeInterpreter && modelInfo.supportsTools),
      createdAt: Date.now(),
    };

    if (idx === 0) chat.title = makeTitle(cleaned);
    chat.messages.splice(idx, chat.messages.length - idx, updatedUser, assistantMsg);
    chat.updatedAt = Date.now();
    editingMessageId = null;
    saveState();
    renderAll();
    scrollToBottom(true);
    if (!updatedUser.images?.length && detectMediaIntent(cleaned) === "image") {
      generateChatImage(chat, assistantMsg, cleaned);
    } else {
      requestCompletion(chat, assistantMsg);
    }
  }

  // =========================================================
  // Export / Import & Share
  // =========================================================
  function exportChat(format) {
    if (format === "import") { importInput.click(); return; }
    const chat = getActiveChat();
    if (!chat || !chat.messages.length) { toast("Nothing to export yet"); return; }
    const slug = chat.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "chat";
    if (format === "md") {
      const md = [
        `# ${chat.title}`,
        `> Exported from Pulse AI Pro`,
        "",
        ...chat.messages.filter((m) => !m.pending && !m.error).map((m) => `### ${m.role === "user" ? "You" : `Pulse (${m.model || "AI"})`}\n\n${m.rawText || m.content}\n`),
      ].join("\n");
      downloadFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
      toast("Exported as Markdown");
    } else if (format === "json") {
      downloadFile(`${slug}.json`, JSON.stringify(chat, null, 2), "application/json;charset=utf-8");
      toast("Exported as JSON");
    } else if (format === "copy") {
      const txt = chat.messages.filter((m) => !m.pending && !m.error).map((m) => `${m.role === "user" ? "You" : "Pulse"}:\n${m.rawText || m.content}`).join("\n\n---\n\n");
      copyToClipboard(txt, "Conversation copied");
    }
  }

  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      const incoming = Array.isArray(data) ? data : data && data.messages ? [data] : [];
      if (!incoming.length) { toast("No valid chats found in JSON"); return; }
      for (const c of incoming) {
        if (!c.messages || !Array.isArray(c.messages)) continue;
        c.id = uid();
        c.updatedAt = c.updatedAt || Date.now();
        chats.unshift(c);
      }
      activeChatId = chats[0]?.id || null;
      saveState();
      renderAll();
      toast(`Imported ${incoming.length} chat(s)`);
    } catch {
      toast("Invalid JSON backup file");
    } finally {
      importInput.value = "";
    }
  }

  function openShareModal() {
    localUrlText.textContent = healthInfo.localUrl || window.location.origin;
    lanUrlText.textContent = healthInfo.lanUrl || "Connect to Wi-Fi and refresh to detect LAN address";
    shareModal.hidden = false;
  }

  function openSettings() {
    const p = settings.providers || {};
    personaSelect.value = settings.persona || "balanced";
    systemPromptInput.value = settings.systemPrompt || "";
    tempRange.value = String(settings.temperature ?? -0.1);
    tempValue.textContent = settings.temperature < 0 ? "Default" : Number(settings.temperature).toFixed(1);
    animateReplyToggle.checked = Boolean(settings.animateReplies);
    enterToSendToggle.checked = Boolean(settings.enterToSend);
    autoVisionToggle.checked = Boolean(settings.autoVision);
    anthropicKeyInput.value = p.anthropicKey || "";
    openaiKeyInput.value = p.openaiKey || "";
    geminiKeyInput.value = p.geminiKey || "";
    customBaseUrlInput.value = p.customBaseUrl || "";
    customModelInput.value = p.customModel || "";
    customKeyInput.value = p.customKey || "";
    settingsModal.hidden = false;
  }

  function openRename(id) {
    const c = chats.find((x) => x.id === id);
    if (!c) return;
    renameTargetId = id;
    renameInput.value = c.title;
    renameModal.hidden = false;
    setTimeout(() => { renameInput.focus(); renameInput.select(); }, 20);
  }

  function openConfirm(message, label, onConfirm) {
    confirmMessage.textContent = message;
    acceptConfirmBtn.textContent = label;
    confirmCallback = onConfirm;
    confirmModal.hidden = false;
  }

  // =========================================================
  // Event Wiring
  // =========================================================
  brandBtn.addEventListener("click", createChat);
  newChatBtn.addEventListener("click", createChat);
  topbarNewChatBtn.addEventListener("click", createChat);
  openSidebarBtn.addEventListener("click", toggleSidebar);
  closeSidebarBtn.addEventListener("click", toggleSidebar);
  sidebarBackdrop.addEventListener("click", closeMobileSidebar);
  themeToggleBtn.addEventListener("click", toggleTheme);
  settingsBtn.addEventListener("click", openSettings);
  shareBtn.addEventListener("click", openShareModal);
  closeShareBtn.addEventListener("click", () => (shareModal.hidden = true));
  doneShareBtn.addEventListener("click", () => (shareModal.hidden = true));
  shareModal.addEventListener("click", (e) => {
    if (e.target === shareModal) shareModal.hidden = true;
    const copyEl = e.target.closest("[data-copy-el]");
    if (copyEl) {
      const target = document.getElementById(copyEl.dataset.copyEl);
      if (target) copyToClipboard(target.textContent, "Link copied");
    }
  });

  chatTitleBtn.addEventListener("click", () => activeChatId && openRename(activeChatId));
  searchInput.addEventListener("input", (e) => { searchQuery = e.target.value; renderHistory(); });

  // Model selector dropdown
  modelSelectorBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !modelMenu.hidden;
    modelMenu.hidden = isOpen;
    exportMenu.hidden = true;
    modelSelectorBtn.setAttribute("aria-expanded", String(!isOpen));
  });

  modelMenu.addEventListener("click", (e) => {
    const opt = e.target.closest("[data-select-model]");
    if (!opt) return;
    const picked = getModelInfo(opt.dataset.selectModel);
    modelMenu.hidden = true;
    modelSelectorBtn.setAttribute("aria-expanded", "false");
    if (!hasProviderKey(picked.provider || "groq")) {
      openSettings();
      toast(`Add your ${picked.provider.toUpperCase()} API key in Settings to enable ${picked.name}`);
      return;
    }
    settings.model = picked.id;
    saveState();
    renderModels();
    updateComposerUI();
    toast(`Switched to ${picked.name}`);
  });

  // Persona quick pills
  personaStrip.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-modes]")) {
      modesModal.hidden = false;
      return;
    }
    const pill = e.target.closest("[data-persona]");
    if (!pill) return;
    applyMode(pill.dataset.persona);
  });

  // Modes modal
  modesBtn.addEventListener("click", () => {
    renderPersonas();
    modesModal.hidden = false;
  });
  closeModesBtn.addEventListener("click", () => (modesModal.hidden = true));
  modesModal.addEventListener("click", (e) => {
    if (e.target === modesModal) { modesModal.hidden = true; return; }
    const card = e.target.closest("[data-pick-mode]");
    if (card) {
      applyMode(card.dataset.pickMode);
      modesModal.hidden = true;
    }
  });

  // Camera & Screen Capture events
  cameraBtn.addEventListener("click", openCameraModal);
  closeCameraBtn.addEventListener("click", closeCameraModal);
  cameraModal.addEventListener("click", (e) => {
    if (e.target === cameraModal) closeCameraModal();
  });
  flipCameraBtn.addEventListener("click", () => {
    cameraFacing = cameraFacing === "user" ? "environment" : "user";
    startCamera();
  });
  captureCameraBtn.addEventListener("click", () => {
    if (!cameraVideo.videoWidth) return;
    cameraCanvas.width = cameraVideo.videoWidth;
    cameraCanvas.height = cameraVideo.videoHeight;
    cameraCanvas.getContext("2d").drawImage(cameraVideo, 0, 0);
    capturedDataUrl = cameraCanvas.toDataURL("image/jpeg", 0.88);
    cameraPreview.src = capturedDataUrl;
    cameraPreview.hidden = false;
    cameraVideo.hidden = true;
    captureCameraBtn.hidden = true;
    retakeCameraBtn.hidden = false;
    useCameraBtn.hidden = false;
  });
  retakeCameraBtn.addEventListener("click", () => {
    capturedDataUrl = null;
    cameraPreview.hidden = true;
    cameraVideo.hidden = false;
    captureCameraBtn.hidden = false;
    retakeCameraBtn.hidden = true;
    useCameraBtn.hidden = true;
  });
  useCameraBtn.addEventListener("click", () => {
    if (capturedDataUrl) {
      attachVisionImage(capturedDataUrl, `camera-${Date.now()}.jpg`);
      if (!promptInput.value.trim()) {
        promptInput.value = "What do you see in this photo? Be helpful and detailed.";
        autoResizeInput();
        updateComposerUI();
      }
      toast("Photo attached!");
    }
    closeCameraModal();
  });

  screenBtn.addEventListener("click", captureScreenSnapshot);

  // Video Studio events
  videoStudioBtn.addEventListener("click", () => {
    renderSceneList();
    drawVideoFrame(0.8);
    videoStudioModal.hidden = false;
  });
  closeVideoStudioBtn.addEventListener("click", () => {
    stopVideoAnimation();
    videoStudioModal.hidden = true;
  });
  videoStudioModal.addEventListener("click", (e) => {
    if (e.target === videoStudioModal) {
      stopVideoAnimation();
      videoStudioModal.hidden = true;
    }
  });
  videoAspectSelect.addEventListener("change", () => drawVideoFrame(0.8));
  videoThemeSelect.addEventListener("change", () => drawVideoFrame(0.8));
  if (videoMotionSelect) videoMotionSelect.addEventListener("change", () => drawVideoFrame(0.8));
  if (videoCinemaBarsToggle) videoCinemaBarsToggle.addEventListener("change", () => drawVideoFrame(0.8));
  sceneList.addEventListener("click", async (e) => {
    const regenBtn = e.target.closest("[data-regen-scene]");
    if (!regenBtn) return;
    const idx = Number(regenBtn.dataset.regenScene);
    const scene = videoScenes[idx];
    if (!scene) return;
    regenBtn.disabled = true;
    regenBtn.textContent = "…";
    try {
      const { w, h } = getVideoDimensions();
      const iw = w >= h ? 768 : 432;
      const ih = w === h ? 768 : w > h ? 432 : 768;
      const artDirective = VIDEO_ART_STYLES[videoArtStyleSelect?.value || "cinema"] || VIDEO_ART_STYLES.cinema;
      const prompt = `${scene.imagePrompt || `${scene.title} ${scene.subtitle}`}, ${artDirective}`;
      const imgData = await fetchAiImage(prompt, iw, ih);
      scene.imageObj = await loadImageObj(imgData.dataUrl);
      const tPos = videoScenes.slice(0, idx).reduce((a, b) => a + b.duration, 0) + 0.8;
      drawVideoFrame(tPos);
      toast(`Scene ${idx + 1} visual updated!`);
    } catch {
      toast("Could not regenerate scene image");
    } finally {
      regenBtn.disabled = false;
      regenBtn.textContent = "↻ AI Image";
    }
  });
  sceneList.addEventListener("input", (e) => {
    const card = e.target.closest("[data-scene-idx]");
    if (!card) return;
    const idx = Number(card.dataset.sceneIdx);
    const field = e.target.dataset.sceneField;
    if (!videoScenes[idx] || !field) return;
    videoScenes[idx][field] = field === "duration" ? Math.max(1, Number(e.target.value) || 3) : e.target.value;
    videoDurationLabel.textContent = `(${videoScenes.length} scenes · ${totalVideoDuration().toFixed(1)}s)`;
    drawVideoFrame(0.8);
  });
  generateScenesBtn.addEventListener("click", generateVideoStoryboard);
  playVideoPreviewBtn.addEventListener("click", playVideoPreview);
  exportVideoBtn.addEventListener("click", renderAndDownloadVideo);
  videoBgBtn.addEventListener("click", () => videoBgInput.click());
  videoBgInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        videoBgImg = img;
        videoBgClearBtn.hidden = false;
        drawVideoFrame(0.8);
        toast("Background image applied!");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    videoBgInput.value = "";
  });
  videoBgClearBtn.addEventListener("click", () => {
    videoBgImg = null;
    videoBgClearBtn.hidden = true;
    drawVideoFrame(0.8);
  });

  // Live Preview modal events
  closePreviewBtn.addEventListener("click", () => (previewModal.hidden = true));
  previewModal.addEventListener("click", (e) => {
    if (e.target === previewModal) previewModal.hidden = true;
  });
  downloadPreviewBtn.addEventListener("click", () => {
    const ext = currentPreview.lang === "svg" ? "svg" : "html";
    const mime = ext === "svg" ? "image/svg+xml" : "text/html";
    downloadFile(`pulse-creation.${ext}`, currentPreview.code, `${mime};charset=utf-8`);
    toast(`Downloaded pulse-creation.${ext}`);
  });

  // Live Voice & Video Mode events
  async function launchVoiceMode(withVideo = false) {
    voiceModeActive = true;
    voicePaused = false;
    voiceSilentCheckIns = 0;
    voiceOverlay.hidden = false;
    renderVoiceLangBar();
    updateVoiceAvailabilityNote();
    updateVoiceVideoUI();

    if (withVideo) {
      setVoiceState("thinking", "Starting camera…", "Get ready — Pulse will see you and speak first!");
      const ok = await startVoiceVideo();
      if (ok && settings.voiceAskMode) {
        // Brief pause so camera auto-exposure settles before capturing first live frame
        setTimeout(() => {
          if (voiceModeActive && !voicePaused && voiceVideoActive) {
            const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
            sendVoicePrompt("", lang, { proactiveKind: "greeting" });
          }
        }, 700);
        return;
      }
    }
    startVoiceTurn();
  }

  voiceLiveBtn.addEventListener("click", () => launchVoiceMode(false));
  if (voiceVideoLiveBtn) {
    voiceVideoLiveBtn.addEventListener("click", () => launchVoiceMode(true));
  }
  if (voiceVideoToggleBtn) {
    voiceVideoToggleBtn.addEventListener("click", async () => {
      if (voiceVideoActive) {
        stopVoiceVideo();
        toast("Live Video OFF — voice-only active");
      } else {
        const ok = await startVoiceVideo();
        if (ok) {
          toast("Live Video ON — Pulse can see your camera!");
          if (settings.voiceAskMode && !voiceSpeaking && !voicePaused) {
            if (voiceRecognition) {
              try { voiceRecognition.abort(); } catch {}
              voiceRecognition = null;
            }
            const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
            sendVoicePrompt("", lang, { proactiveKind: "greeting" });
          }
        }
      }
    });
  }
  if (voiceFlipCamBtn) {
    voiceFlipCamBtn.addEventListener("click", async () => {
      voiceVideoFacing = voiceVideoFacing === "user" ? "environment" : "user";
      if (voiceVideoActive) await startVoiceVideo();
    });
  }
  if (voiceAskNowBtn) {
    voiceAskNowBtn.addEventListener("click", () => {
      if (!voiceModeActive || !voiceVideoActive) return;
      voicePaused = false;
      voiceSilentCheckIns = 0;
      clearVoiceTimer();
      voiceSpeechAborted = true;
      voiceSpeaking = false;
      stopSpeech();
      if (voiceRecognition) {
        try { voiceRecognition.abort(); } catch {}
        voiceRecognition = null;
      }
      setVoiceState("thinking", "Looking at camera…", "Thinking of a question for you…");
      const lang = VOICE_LANG_META[settings.voiceLang] ? settings.voiceLang : "en-IN";
      sendVoicePrompt("", lang, { proactiveKind: "asknow" });
    });
  }
  if (voiceAskModeToggle) {
    voiceAskModeToggle.addEventListener("change", () => {
      settings.voiceAskMode = voiceAskModeToggle.checked;
      saveState();
      toast(settings.voiceAskMode ? "AI asks & checks in live ON" : "AI waits for you to speak");
    });
  }
  voiceLangBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-voice-lang]");
    if (!btn) return;
    settings.voiceLang = btn.dataset.voiceLang;
    saveState();
    renderVoiceLangBar();
    updateVoiceAvailabilityNote();
    toast(`Voice language: ${(VOICE_LANG_META[settings.voiceLang] || {}).label || settings.voiceLang}`);
    if (voiceModeActive && !voicePaused) {
      startVoiceTurn();
    }
  });
  voiceContinuousToggle.addEventListener("change", () => {
    settings.voiceContinuous = voiceContinuousToggle.checked;
    saveState();
    toast(settings.voiceContinuous ? "Continuous conversation ON" : "Continuous conversation OFF");
  });
  voiceInstantToggle.addEventListener("change", () => {
    settings.voiceInstant = voiceInstantToggle.checked;
    saveState();
    toast(settings.voiceInstant ? "Instant 1-sentence mode ON" : "Full detailed voice answers ON");
  });
  closeVoiceBtn.addEventListener("click", stopVoiceMode);
  voiceEndBtn.addEventListener("click", stopVoiceMode);
  voiceActionBtn.addEventListener("click", () => {
    if (voiceSpeaking) {
      voiceSpeechAborted = true;
      voiceSpeaking = false;
      stopSpeech();
      voicePaused = false;
      startVoiceTurn();
      return;
    }
    if (voicePaused) {
      voicePaused = false;
      startVoiceTurn();
      return;
    }
    voicePaused = true;
    clearVoiceTimer();
    if (voiceRecognition) {
      try { voiceRecognition.abort(); } catch {}
      voiceRecognition = null;
    }
    setVoiceState("", "Paused", "Tap Resume when you're ready to speak.");
    voiceActionBtn.textContent = "Resume";
  });

  // History actions
  historyList.addEventListener("click", (e) => {
    const pin = e.target.closest("[data-pin-chat]");
    const dup = e.target.closest("[data-dup-chat]");
    const ren = e.target.closest("[data-rename-chat]");
    const del = e.target.closest("[data-delete-chat]");
    const sel = e.target.closest("[data-select-chat]");
    if (pin) {
      const c = chats.find((x) => x.id === pin.dataset.pinChat);
      if (c) { c.pinned = !c.pinned; saveState(); renderHistory(); }
    } else if (dup) duplicateChat(dup.dataset.dupChat);
    else if (ren) openRename(ren.dataset.renameChat);
    else if (del) {
      openConfirm("Delete this conversation? This cannot be undone.", "Delete", () => {
        chats = chats.filter((x) => x.id !== del.dataset.deleteChat);
        if (activeChatId === del.dataset.deleteChat) activeChatId = chats[0]?.id || null;
        saveState();
        renderAll();
        toast("Conversation deleted");
      });
    } else if (sel) {
      stopSpeech();
      if (isGenerating) stopGeneration();
      activeChatId = sel.dataset.selectChat;
      editingMessageId = null;
      saveState();
      renderAll();
      closeMobileSidebar();
      scrollToBottom(true);
    }
  });

  document.querySelectorAll(".starter-card").forEach((card) => {
    card.addEventListener("click", () => {
      if (card.dataset.prompt) sendMessage(card.dataset.prompt, card.dataset.mode || null);
    });
  });

  // Export menu
  exportBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !exportMenu.hidden;
    exportMenu.hidden = isOpen;
    modelMenu.hidden = true;
    exportBtn.setAttribute("aria-expanded", String(!isOpen));
  });

  exportMenu.addEventListener("click", (e) => {
    const item = e.target.closest("[data-export]");
    if (!item) return;
    exportMenu.hidden = true;
    exportBtn.setAttribute("aria-expanded", "false");
    exportChat(item.dataset.export);
  });

  importInput.addEventListener("change", (e) => e.target.files?.[0] && importBackup(e.target.files[0]));

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".dropdown-wrap")) {
      exportMenu.hidden = true;
      modelMenu.hidden = true;
      exportBtn.setAttribute("aria-expanded", "false");
      modelSelectorBtn.setAttribute("aria-expanded", "false");
    }
  });

  // Composer events
  promptInput.addEventListener("input", () => { autoResizeInput(); updateComposerUI(); });
  promptInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (settings.enterToSend) {
      if (!e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); }
    } else if (e.metaKey || e.ctrlKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  promptInput.addEventListener("paste", (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgFiles = items.filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
    if (imgFiles.length) handleFiles(imgFiles);
  });
  composerForm.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(); });

  attachBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => handleFiles(e.target.files));
  attachmentStrip.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-attach]");
    if (!btn) return;
    attachments.splice(Number(btn.dataset.removeAttach), 1);
    renderAttachments();
    updateComposerUI();
  });

  webSearchToggleBtn.addEventListener("click", () => {
    if (!getModelInfo().supportsTools) { toast("Switch to GPT OSS 120B or 20B for Web Search"); return; }
    settings.webSearch = !settings.webSearch;
    saveState();
    updateComposerUI();
    toast(settings.webSearch ? "Web Search ON" : "Web Search OFF");
  });

  codeToggleBtn.addEventListener("click", () => {
    if (!getModelInfo().supportsTools) { toast("Switch to GPT OSS 120B or 20B for Code Interpreter"); return; }
    settings.codeInterpreter = !settings.codeInterpreter;
    saveState();
    updateComposerUI();
    toast(settings.codeInterpreter ? "Code Interpreter ON" : "Code Interpreter OFF");
  });

  effortSelect.addEventListener("change", () => {
    settings.reasoningEffort = effortSelect.value;
    saveState();
    toast(`Reasoning depth: ${effortSelect.options[effortSelect.selectedIndex].text}`);
  });

  micBtn.addEventListener("click", toggleVoiceInput);

  // Full-window drag & drop
  let dragCounter = 0;
  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    dragCounter++;
    dropOverlay.hidden = false;
  });
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay.hidden = true;
  });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.hidden = true;
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // Message actions
  messagesList.addEventListener("click", (e) => {
    const dlImg = e.target.closest("[data-dl-img]");
    if (dlImg) {
      const m = getActiveChat()?.messages.find((x) => x.id === dlImg.dataset.dlImg);
      if (m && m.generatedImage) {
        const a = document.createElement("a");
        a.href = m.generatedImage;
        a.download = `pulse-image-${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast("Image downloaded!");
      }
      return;
    }
    const animImg = e.target.closest("[data-animate-img]");
    if (animImg) {
      const m = getActiveChat()?.messages.find((x) => x.id === animImg.dataset.animateImg);
      if (m && m.generatedImage) {
        loadImageObj(m.generatedImage).then((img) => {
          if (img) {
            videoBgImg = img;
            videoBgClearBtn.hidden = false;
          }
          videoPromptInput.value = m.imagePrompt || "Cinematic AI showcase";
          renderSceneList();
          drawVideoFrame(0.8);
          videoStudioModal.hidden = false;
          if (videoAutoImagesToggle) videoAutoImagesToggle.checked = false;
          generateVideoStoryboard();
        });
      }
      return;
    }
    const prevBtn = e.target.closest("[data-preview-target]");
    if (prevBtn) {
      const el = document.getElementById(prevBtn.dataset.previewTarget);
      if (el) openLivePreview(el.textContent, prevBtn.dataset.previewLang || "html");
      return;
    }
    const copyCode = e.target.closest("[data-copy-target]");
    if (copyCode) {
      const el = document.getElementById(copyCode.dataset.copyTarget);
      if (el) {
        copyToClipboard(el.textContent, "Code copied");
        copyCode.classList.add("copied");
        const lbl = copyCode.querySelector("span");
        if (lbl) lbl.textContent = "Copied";
        setTimeout(() => { copyCode.classList.remove("copied"); if (lbl) lbl.textContent = "Copy"; }, 1500);
      }
      return;
    }
    const copyMsg = e.target.closest("[data-copy-msg]");
    if (copyMsg) {
      const m = getActiveChat()?.messages.find((x) => x.id === copyMsg.dataset.copyMsg);
      if (m) copyToClipboard(m.rawText || m.content, "Message copied");
      return;
    }
    const speakMsg = e.target.closest("[data-speak-msg]");
    if (speakMsg) {
      const m = getActiveChat()?.messages.find((x) => x.id === speakMsg.dataset.speakMsg);
      if (m) toggleSpeakMessage(m);
      return;
    }
    if (e.target.closest("[data-continue-msg]")) {
      sendMessage("Please continue from where you left off.");
      return;
    }
    const edit = e.target.closest("[data-edit-msg]");
    if (edit) { editingMessageId = edit.dataset.editMsg; renderMessages(); return; }
    if (e.target.closest("[data-cancel-edit]")) { editingMessageId = null; renderMessages(); return; }
    const saveEdit = e.target.closest("[data-save-edit]");
    if (saveEdit) {
      const ta = document.getElementById("editTextarea");
      if (ta) saveEditedMessage(saveEdit.dataset.saveEdit, ta.value);
      return;
    }
    const regen = e.target.closest("[data-regen-msg]");
    if (regen) { regenerateFrom(regen.dataset.regenMsg); return; }
    const fb = e.target.closest("[data-feedback-msg]");
    if (fb) {
      const m = getActiveChat()?.messages.find((x) => x.id === fb.dataset.feedbackMsg);
      if (m) { m.feedback = m.feedback === fb.dataset.feedback ? null : fb.dataset.feedback; saveState(); renderMessages(); }
    }
  });

  chatViewport.addEventListener("scroll", updateScrollButton);
  scrollBottomBtn.addEventListener("click", () => scrollToBottom(true));

  // Settings Modal
  tempRange.addEventListener("input", () => {
    const v = Number(tempRange.value);
    tempValue.textContent = v < 0 ? "Default" : v.toFixed(1);
  });
  closeSettingsBtn.addEventListener("click", () => (settingsModal.hidden = true));
  settingsModal.addEventListener("click", (e) => { if (e.target === settingsModal) settingsModal.hidden = true; });
  saveSettingsBtn.addEventListener("click", () => {
    settings.persona = personaSelect.value;
    settings.systemPrompt = systemPromptInput.value.trim();
    settings.temperature = Number(tempRange.value);
    settings.animateReplies = animateReplyToggle.checked;
    settings.enterToSend = enterToSendToggle.checked;
    settings.autoVision = autoVisionToggle.checked;
    settings.providers = {
      anthropicKey: anthropicKeyInput.value.trim(),
      openaiKey: openaiKeyInput.value.trim(),
      geminiKey: geminiKeyInput.value.trim(),
      customBaseUrl: customBaseUrlInput.value.trim(),
      customModel: customModelInput.value.trim(),
      customKey: customKeyInput.value.trim(),
    };
    saveState();
    renderModels();
    renderPersonas();
    updateComposerUI();
    settingsModal.hidden = true;
    toast("Settings saved");
  });
  importBackupBtn.addEventListener("click", () => importInput.click());
  exportAllBtn.addEventListener("click", () => {
    if (!chats.length) { toast("No chats to export"); return; }
    downloadFile("pulse-pro-chats.json", JSON.stringify(chats, null, 2), "application/json;charset=utf-8");
    toast("Exported all chats");
  });
  clearAllBtn.addEventListener("click", () => {
    openConfirm("Clear all conversations from this browser? This cannot be undone.", "Clear all", () => {
      stopSpeech();
      if (isGenerating) stopGeneration();
      chats = [];
      activeChatId = null;
      saveState();
      settingsModal.hidden = true;
      renderAll();
      toast("All conversations cleared");
    });
  });

  // Rename & Confirm Modals
  closeRenameBtn.addEventListener("click", () => (renameModal.hidden = true));
  cancelRenameBtn.addEventListener("click", () => (renameModal.hidden = true));
  renameModal.addEventListener("click", (e) => { if (e.target === renameModal) renameModal.hidden = true; });
  renameForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const c = chats.find((x) => x.id === renameTargetId);
    const val = renameInput.value.trim();
    if (c && val) { c.title = val; c.updatedAt = Date.now(); saveState(); renderHistory(); renderMessages(); toast("Chat renamed"); }
    renameModal.hidden = true;
  });

  closeConfirmBtn.addEventListener("click", () => (confirmModal.hidden = true));
  cancelConfirmBtn.addEventListener("click", () => (confirmModal.hidden = true));
  confirmModal.addEventListener("click", (e) => { if (e.target === confirmModal) confirmModal.hidden = true; });
  acceptConfirmBtn.addEventListener("click", () => {
    const fn = confirmCallback;
    confirmModal.hidden = true;
    if (fn) fn();
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); createChat(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") { e.preventDefault(); toggleSidebar(); return; }
    if (e.key === "Escape") {
      if (!voiceOverlay.hidden) stopVoiceMode();
      else if (!videoStudioModal.hidden) { stopVideoAnimation(); videoStudioModal.hidden = true; }
      else if (!previewModal.hidden) previewModal.hidden = true;
      else if (!cameraModal.hidden) closeCameraModal();
      else if (!modesModal.hidden) modesModal.hidden = true;
      else if (!confirmModal.hidden) confirmModal.hidden = true;
      else if (!renameModal.hidden) renameModal.hidden = true;
      else if (!settingsModal.hidden) settingsModal.hidden = true;
      else if (!shareModal.hidden) shareModal.hidden = true;
      else if (editingMessageId) { editingMessageId = null; renderMessages(); }
      else closeMobileSidebar();
    }
  });

  // Bootstrap health & live models
  async function bootstrap() {
    try {
      const [hRes, mRes] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/models", { cache: "no-store" }),
      ]);
      if (hRes.ok) {
        healthInfo = await hRes.json();
        setStatus("ready", "Groq API · Connected");
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        if (Array.isArray(mData.models) && mData.models.length) {
          models = mData.models.map((m) => ({
            ...m,
            provider: m.provider || (String(m.id).startsWith("gemini") ? "gemini" : "groq"),
            group: "Ready Now · Groq & Gemini",
          }));
          if (!getAllModels().some((m) => m.id === settings.model)) {
            settings.model = mData.defaultModel || models[0].id;
          }
        }
      }
    } catch {
      setStatus("error", "Backend offline");
    }
    renderModels();
    updateComposerUI();
  }

  applyTheme();
  if (activeChatId && !chats.some((c) => c.id === activeChatId)) activeChatId = chats[0]?.id || null;
  renderAll();
  autoResizeInput();
  bootstrap();

  // Live 3D Interactive Glass Assistant Logo (orbital waves, lighting & pointer tilt)
  (function initPulseCoreWidgets() {
    const widgets = Array.from(document.querySelectorAll(".pulse-core-widget"));
    if (!widgets.length) return;

    widgets.forEach((widget) => {
      const canvas = widget.querySelector(".core-wave-canvas");
      const tiltEl = widget.querySelector(".core-3d-tilt");
      if (!canvas || !tiltEl) return;

      const isVoice = widget.classList.contains("pulse-core-voice");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = isVoice ? 196 : 112;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);

      let hovered = false;
      let shockwave = 0; // 0..1 ring burst on click
      let rxTarget = 0;
      let ryTarget = 0;
      let lxTarget = 32;
      let lyTarget = 24;

      const sparks = Array.from({ length: isVoice ? 14 : 8 }, (_, i) => ({
        angle: (Math.PI * 2 * i) / (isVoice ? 14 : 8),
        radius: size * (0.37 + (i % 3) * 0.05),
        speed: 0.28 + (i % 4) * 0.11,
        dot: isVoice ? 1.7 + (i % 2) * 0.9 : 1.1 + (i % 2) * 0.5,
      }));

      const applyTilt = () => {
        tiltEl.style.setProperty("--core-rx", `${rxTarget.toFixed(2)}deg`);
        tiltEl.style.setProperty("--core-ry", `${ryTarget.toFixed(2)}deg`);
        tiltEl.style.setProperty("--core-lx", `${lxTarget.toFixed(1)}%`);
        tiltEl.style.setProperty("--core-ly", `${lyTarget.toFixed(1)}%`);
        tiltEl.style.setProperty("--core-scale", hovered ? "1.06" : "1");
      };

      widget.addEventListener("pointermove", (e) => {
        const rect = widget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        hovered = true;
        ryTarget = (nx - 0.5) * 28;
        rxTarget = (0.5 - ny) * 28;
        lxTarget = Math.max(10, Math.min(90, nx * 100));
        lyTarget = Math.max(10, Math.min(90, ny * 100));
        applyTilt();
      });

      widget.addEventListener("pointerleave", () => {
        hovered = false;
        rxTarget = 0;
        ryTarget = 0;
        lxTarget = 32;
        lyTarget = 24;
        applyTilt();
      });

      if (!isVoice) {
        widget.addEventListener("click", () => {
          shockwave = 1;
          widget.classList.add("is-pulsing");
          setTimeout(() => widget.classList.remove("is-pulsing"), 420);
          // Open live voice mode on click for true interactive assistant feel
          if (typeof voiceLiveBtn !== "undefined" && voiceLiveBtn) {
            setTimeout(() => voiceLiveBtn.click(), 140);
          }
        });
      }

      let t = Math.random() * 10;
      const cx = size / 2;
      const cy = size / 2;

      function frame() {
        const isListening = isVoice && widget.classList.contains("listening");
        const isThinking = isVoice && widget.classList.contains("thinking");
        const isSpeaking = isVoice && widget.classList.contains("speaking");

        const speed = isSpeaking ? 0.055 : isThinking ? 0.048 : isListening ? 0.036 : hovered ? 0.034 : 0.018;
        const ampScale = isSpeaking ? 1.8 : isListening ? 1.35 : isThinking ? 1.25 : hovered ? 1.3 : 1.0;
        t += speed;

        ctx.clearRect(0, 0, size, size);

        // Soft volumetric radial backlight behind the glass cube
        const glowGrad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.5);
        if (isThinking) {
          glowGrad.addColorStop(0, "rgba(167, 139, 250, 0.34)");
          glowGrad.addColorStop(0.55, "rgba(6, 182, 212, 0.16)");
        } else {
          glowGrad.addColorStop(0, hovered || isSpeaking ? "rgba(52, 211, 153, 0.4)" : "rgba(16, 185, 129, 0.28)");
          glowGrad.addColorStop(0.58, "rgba(6, 182, 212, 0.14)");
        }
        glowGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
        ctx.fill();

        // Thin concentric orbital rings
        ctx.save();
        ctx.strokeStyle = isThinking ? "rgba(196, 181, 253, 0.2)" : "rgba(56, 189, 248, 0.18)";
        ctx.lineWidth = isVoice ? 1 : 0.8;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isThinking ? "rgba(139, 92, 246, 0.28)" : "rgba(52, 211, 153, 0.22)";
        ctx.setLineDash([isVoice ? 16 : 9, isVoice ? 10 : 6]);
        ctx.lineDashOffset = -t * 18;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Flowing multi-ribbon emerald → cyan harmonic wave rings (matches reference art!)
        const ribbons = isVoice ? 5 : 4;
        const baseR = size * 0.345;
        const steps = 96;
        for (let r = 0; r < ribbons; r++) {
          const phase = t * (1.1 + r * 0.18) + r * 0.72;
          const grad = ctx.createLinearGradient(0, 0, size, size);
          if (isThinking) {
            grad.addColorStop(0, "rgba(196, 181, 253, 0.85)");
            grad.addColorStop(0.5, "rgba(139, 92, 246, 0.72)");
            grad.addColorStop(1, "rgba(56, 189, 248, 0.82)");
          } else {
            grad.addColorStop(0, `rgba(110, 231, 183, ${0.88 - r * 0.14})`);
            grad.addColorStop(0.5, `rgba(16, 185, 129, ${0.72 - r * 0.11})`);
            grad.addColorStop(1, `rgba(56, 189, 248, ${0.82 - r * 0.13})`);
          }

          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            const wave =
              Math.sin(a * 6 + phase) * (size * 0.024) +
              Math.cos(a * 3 - phase * 0.8) * (size * 0.016);
            const radius = baseR + r * (size * 0.014) + wave * ampScale;
            const x = cx + Math.cos(a) * radius;
            const y = cy + Math.sin(a) * radius;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = r === 0 ? (isVoice ? 2.1 : 1.55) : isVoice ? 1.15 : 0.9;
          ctx.shadowColor = isThinking ? "rgba(167, 139, 250, 0.65)" : "rgba(52, 211, 153, 0.65)";
          ctx.shadowBlur = r === 0 ? (isVoice ? 12 : 8) : 3;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Subtle orbiting energy particles
        for (const sp of sparks) {
          sp.angle += sp.speed * (isSpeaking ? 0.04 : 0.016);
          const sr = sp.radius + Math.sin(t * 2 + sp.angle) * (size * 0.015);
          const sx = cx + Math.cos(sp.angle) * sr;
          const sy = cy + Math.sin(sp.angle) * sr;
          const alpha = 0.4 + 0.5 * Math.sin(t * 2.5 + sp.angle * 2);
          ctx.fillStyle = isThinking ? `rgba(196, 181, 253, ${alpha})` : `rgba(110, 231, 183, ${alpha})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sp.dot, 0, Math.PI * 2);
          ctx.fill();
        }

        // Interactive click shockwave burst
        if (shockwave > 0.01) {
          ctx.strokeStyle = `rgba(110, 231, 183, ${shockwave * 0.85})`;
          ctx.lineWidth = 2.5 * shockwave;
          ctx.beginPath();
          ctx.arc(cx, cy, size * (0.28 + (1 - shockwave) * 0.24), 0, Math.PI * 2);
          ctx.stroke();
          shockwave *= 0.9;
        }

        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  })();

  // Cinematic Pulse Thunderbolt Opening Animation (auto-plays, click/key to skip)
  (function runPulseIntro() {
    const intro = document.getElementById("pulseIntro");
    if (!intro) return;

    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!prefersReduced) {
      appShell.classList.add("intro-entering");
    }

    let finished = false;
    const expandTimer = setTimeout(startExpand, prefersReduced ? 350 : 880);
    let doneTimer = null;

    function finishIntro() {
      if (finished) return;
      finished = true;
      clearTimeout(expandTimer);
      if (doneTimer) clearTimeout(doneTimer);
      intro.classList.add("is-done");
      appShell.classList.remove("intro-entering");
      setTimeout(() => intro.remove(), 520);
    }

    function startExpand() {
      if (finished) return;
      intro.classList.add("is-expanding");
      // Smoothly lift the main website into view right as the bolt opens outward
      setTimeout(() => {
        appShell.classList.remove("intro-entering");
      }, prefersReduced ? 0 : 180);
      doneTimer = setTimeout(finishIntro, prefersReduced ? 280 : 620);
    }

    // Allow instant skip on click or keypress
    intro.addEventListener("click", startExpand, { once: true });
    window.addEventListener("keydown", () => { if (!finished) startExpand(); }, { once: true });
  })();
})();
