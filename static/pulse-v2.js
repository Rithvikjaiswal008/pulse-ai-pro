/* Pulse AI Pro v2 — Smart Router Bar, AI Providers Management UI, SSE Streaming & Advanced Voice */
(() => {
  "use strict";

  const STORAGE_KEY = "pulse_v2_prefs";
  const MODES = [
    { id: "pulse-auto", name: "Pulse Auto" },
    { id: "pulse-instant", name: "Pulse Instant" },
    { id: "pulse-balanced", name: "Pulse Balanced" },
    { id: "pulse-deep-think", name: "Pulse Deep Think" },
    { id: "pulse-research", name: "Pulse Research" },
    { id: "pulse-coding", name: "Pulse Coding" },
    { id: "pulse-vision", name: "Pulse Vision" },
    { id: "pulse-voice", name: "Pulse Voice" },
    { id: "pulse-creative", name: "Pulse Creative" },
    { id: "manual", name: "Manual Model" },
  ];

  const prefs = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        mode: saved.mode || "pulse-auto",
        voiceId: saved.voiceId || "browser:auto",
        voiceStyle: saved.voiceStyle || "neutral",
        voiceSpeed: Number(saved.voiceSpeed) || 1.0,
      };
    } catch {
      return { mode: "pulse-auto", voiceId: "browser:auto", voiceStyle: "neutral", voiceSpeed: 1.0 };
    }
  })();

  let serverState = null;
  let voiceCaps = null;
  let activeAudioEl = null;

  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  }

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "text") node.textContent = String(v);
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === "checked" || k === "selected" || k === "disabled" || k === "open") node[k] = Boolean(v);
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c == null || c === false) continue;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  }

  function clearNode(n) {
    while (n && n.firstChild) n.removeChild(n.firstChild);
  }

  function fmtTs(ts) {
    if (!ts) return "Never";
    try { return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }); }
    catch { return "—"; }
  }

  async function fetchProviders() {
    try {
      const r = await fetch("/api/providers", { cache: "no-store" });
      if (r.ok) {
        serverState = await r.json();
        updateRouterBarStatus();
      }
    } catch {}
    return serverState;
  }

  async function fetchVoiceCaps() {
    try {
      const r = await fetch("/api/voice/capabilities", { cache: "no-store" });
      if (r.ok) voiceCaps = await r.json();
    } catch {}
    return voiceCaps;
  }

  function updateRouterBarStatus() {
    const badge = document.getElementById("pulseFreeBadge");
    const hint = document.getElementById("pulseRouteHint");
    if (badge && serverState) {
      const freeOnly = serverState.freeOnly !== false;
      badge.textContent = freeOnly ? "Free Only: ON" : "Free Only: OFF";
      badge.className = `pulse-free-badge${freeOnly ? "" : " off"}`;
    }
    if (hint && serverState) {
      const connected = (serverState.providers || []).filter((p) => p.status === "connected" && p.enabled);
      hint.textContent = connected.length
        ? `${connected.length} active: ${connected.map((p) => p.name).join(", ")}`
        : "No free provider connected";
    }
  }

  function injectRouterBar() {
    const form = document.getElementById("composerForm") || document.querySelector(".composer-wrap") || document.querySelector(".composer");
    if (!form || document.getElementById("pulseRouterBar")) return;

    const sel = h("select", { id: "pulseModeSelect", class: "pulse-router-select", "aria-label": "Pulse AI Intelligence Mode" },
      ...MODES.map((m) => h("option", { value: m.id, text: m.name, selected: prefs.mode === m.id }))
    );
    sel.addEventListener("change", () => {
      prefs.mode = sel.value;
      savePrefs();
      const hint = document.getElementById("pulseRouteHint");
      if (hint) {
        const found = MODES.find((m) => m.id === prefs.mode);
        hint.textContent = found ? `Mode: ${found.name}` : "";
      }
    });

    const freeBadge = h("span", { id: "pulseFreeBadge", class: "pulse-free-badge", text: "Free Only: ON" });
    const pvBtn = h("button", { type: "button", class: "pulse-pill-btn", text: "AI Providers", onClick: openProvidersModal });
    const hint = h("span", { id: "pulseRouteHint", class: "pulse-route-hint", text: "Smart Router ready" });

    const bar = h("div", { id: "pulseRouterBar", class: "pulse-router-bar" }, sel, freeBadge, pvBtn, hint);
    form.parentNode.insertBefore(bar, form);
  }

  function injectSidebarProvidersBtn() {
    const footer = document.querySelector(".footer-btns");
    if (!footer || document.getElementById("openProvidersBtn")) return;
    const btn = h("button", {
      type: "button", id: "openProvidersBtn", class: "footer-btn", title: "AI Providers & Smart Router",
      onClick: openProvidersModal,
    }, h("span", { text: "Providers" }));
    footer.appendChild(btn);
  }

  function injectAdvancedVoiceControls() {
    const controls = document.querySelector(".voice-controls");
    if (!controls || document.getElementById("pulseVoiceAdv")) return;

    const voiceSel = h("select", { id: "pulseVoiceSelect", "aria-label": "Voice identity" });
    const styleSel = h("select", { id: "pulseVoiceStyle", "aria-label": "Speaking style" },
      ...["neutral", "warm", "clear", "calm", "upbeat", "concise"].map((s) =>
        h("option", { value: s, text: `Style: ${s}`, selected: prefs.voiceStyle === s })
      )
    );
    const speedSel = h("select", { id: "pulseVoiceSpeed", "aria-label": "Speech speed" },
      ...[0.75, 0.9, 1.0, 1.15, 1.25, 1.5].map((sp) =>
        h("option", { value: String(sp), text: `${sp}x`, selected: Math.abs(prefs.voiceSpeed - sp) < 0.01 })
      )
    );
    const stopBtn = h("button", {
      type: "button", class: "pulse-interrupt-btn", text: "Interrupt / Stop",
      onClick: () => stopSpeaking(),
    });

    const populateVoices = () => {
      clearNode(voiceSel);
      const list = (voiceCaps && voiceCaps.voices) || [{ id: "browser:auto", name: "Browser Native (Auto)", provider: "browser" }];
      for (const v of list) {
        voiceSel.appendChild(h("option", {
          value: v.id,
          text: `${v.name}${v.freeTierEligible ? " · Free" : ""}`,
          selected: prefs.voiceId === v.id,
        }));
      }
      // Append actual local browser-native voices for real voice identities
      if (typeof window.speechSynthesis !== "undefined") {
        const nativeVoices = window.speechSynthesis.getVoices().slice(0, 10);
        for (const nv of nativeVoices) {
          const id = `browser:${nv.name}`;
          voiceSel.appendChild(h("option", {
            value: id,
            text: `${nv.name} (${nv.lang}) · Browser`,
            selected: prefs.voiceId === id,
          }));
        }
      }
    };

    voiceSel.addEventListener("change", () => { prefs.voiceId = voiceSel.value; savePrefs(); });
    styleSel.addEventListener("change", () => { prefs.voiceStyle = styleSel.value; savePrefs(); });
    speedSel.addEventListener("change", () => { prefs.voiceSpeed = Number(speedSel.value) || 1.0; savePrefs(); });

    const adv = h("div", { id: "pulseVoiceAdv", class: "pulse-voice-adv" }, voiceSel, styleSel, speedSel, stopBtn);
    controls.parentNode.insertBefore(adv, controls);
    populateVoices();
    fetchVoiceCaps().then(populateVoices);
    if (typeof window.speechSynthesis !== "undefined") {
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }
  }

  function stopSpeaking() {
    try { if (activeAudioEl) { activeAudioEl.pause(); activeAudioEl = null; } } catch {}
    try { if (typeof window.speechSynthesis !== "undefined") window.speechSynthesis.cancel(); } catch {}
  }

  async function speakText(text) {
    stopSpeaking();
    const vid = prefs.voiceId || "browser:auto";
    if (!vid.startsWith("browser:")) {
      try {
        const r = await fetch("/api/voice/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voiceId: vid, speed: prefs.voiceSpeed, style: prefs.voiceStyle }),
        });
        const d = await r.json();
        if (r.ok && d.audioDataUrl) {
          activeAudioEl = new Audio(d.audioDataUrl);
          activeAudioEl.playbackRate = prefs.voiceSpeed;
          await activeAudioEl.play();
          return true;
        }
      } catch {}
    }
    if (typeof window.speechSynthesis !== "undefined") {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = prefs.voiceSpeed;
      if (vid.startsWith("browser:") && vid !== "browser:auto") {
        const target = vid.slice("browser:".length);
        const match = window.speechSynthesis.getVoices().find((v) => v.name === target);
        if (match) u.voice = match;
      }
      window.speechSynthesis.speak(u);
      return true;
    }
    return false;
  }

  async function openProvidersModal() {
    const modal = document.getElementById("providersModal");
    const body = document.getElementById("providersModalBody");
    if (!modal || !body) return;
    modal.hidden = false;
    clearNode(body);
    body.appendChild(h("p", { class: "pulse-pv-msg", text: "Loading live provider status & telemetry…" }));

    const [stateRes, telRes] = await Promise.all([
      fetch("/api/providers", { cache: "no-store" }),
      fetch("/api/telemetry", { cache: "no-store" }),
    ]);
    serverState = await stateRes.json();
    const tel = telRes.ok ? await telRes.json() : {};
    updateRouterBarStatus();
    renderProvidersModalBody(body, serverState, tel);
  }

  function renderProvidersModalBody(body, state, tel) {
    clearNode(body);

    const patchGlobal = async (patch) => {
      const r = await fetch("/api/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (r.ok) {
        serverState = await r.json();
        updateRouterBarStatus();
        renderProvidersModalBody(body, serverState, tel);
      }
    };

    const mkToggle = (label, checked, key) => {
      const inp = h("input", { type: "checkbox", checked });
      inp.addEventListener("change", () => patchGlobal({ [key]: inp.checked }));
      return h("label", { class: "pulse-pv-check" }, inp, label);
    };

    const refreshBtn = h("button", { type: "button", class: "btn-secondary btn-sm", text: "Discover Models" });
    refreshBtn.addEventListener("click", async () => {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Discovering…";
      const r = await fetch("/api/providers/discover", { method: "POST" });
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Discover Models";
      if (r.ok) {
        const d = await r.json();
        serverState = d.state;
        updateRouterBarStatus();
        renderProvidersModalBody(body, serverState, tel);
      }
    });

    const toolbar = h("div", { class: "pulse-pv-toolbar" },
      h("div", { class: "pulse-pv-toggles" },
        mkToggle("Free Only Mode (strict $0)", state.freeOnly !== false, "freeOnly"),
        mkToggle("Automatic Fallback", state.autoFallback !== false, "autoFallback"),
        mkToggle("Multi-Model Synthesis", state.multiModelEnabled !== false, "multiModelEnabled"),
        mkToggle("Response Cache", state.cacheEnabled !== false, "cacheEnabled")
      ),
      refreshBtn
    );

    const kpiGrid = h("div", { class: "pulse-telemetry-grid" },
      kpi("Avg TTFT", tel.avgTtftMs != null ? `${tel.avgTtftMs} ms` : "—"),
      kpi("Avg Total Latency", tel.avgLatencyMs != null ? `${tel.avgLatencyMs} ms` : "—"),
      kpi("Avg Speed", tel.avgTps != null ? `${tel.avgTps} tok/s` : "—"),
      kpi("Cache Hit Rate", tel.cache && tel.cache.hitRate != null ? `${tel.cache.hitRate}%` : "0%"),
      kpi("Env", state.env || "production")
    );

    const grid = h("div", { class: "pulse-pv-grid" });
    for (const p of (state.providers || [])) {
      const statusCls = p.status === "connected" ? "pulse-badge-ok"
        : p.status === "cooldown" || p.status === "restricted" ? "pulse-badge-warn"
        : p.status === "error" ? "pulse-badge-err"
        : "pulse-badge-off";
      const statusLabel = p.status === "connected" ? "Connected"
        : p.status === "cooldown" ? `Cooldown (${p.cooldownRemainingSec}s)`
        : p.status === "restricted" ? "Dev/Eval Restricted"
        : p.status === "error" ? "Error"
        : "Disconnected";

      const policyLabel = p.freeTierPolicy === "free_only_models" ? ":free / $0"
        : p.freeTierPolicy === "dev_eval_only" ? "Dev/Eval Trial"
        : p.freeTierPolicy === "credits_required" ? "Credits Required"
        : p.freeTierPolicy === "local_free" ? "Local Free"
        : "Free Tier";

      const enChk = h("input", { type: "checkbox", checked: p.enabled !== false });
      enChk.addEventListener("change", () => patchGlobal({ providers: { [p.id]: { enabled: enChk.checked } } }));

      const prioSel = h("select", { "aria-label": `${p.name} priority` },
        ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => h("option", { value: String(n), text: `P${n}`, selected: p.priority === n }))
      );
      prioSel.addEventListener("change", () => patchGlobal({ providers: { [p.id]: { priority: Number(prioSel.value) } } }));

      const modelSel = h("select", { "aria-label": `${p.name} default model` },
        h("option", { value: "", text: "Auto best model" }),
        ...(p.models || []).slice(0, 40).map((m) =>
          h("option", { value: m.id, text: `${m.id}${m.freeTierEligible ? " (Free)" : " (Paid)"}`, selected: p.defaultModel === m.id })
        )
      );
      modelSel.addEventListener("change", () => patchGlobal({ providers: { [p.id]: { defaultModel: modelSel.value } } }));

      const testOut = h("div", { class: "pulse-pv-msg", text: p.lastError ? `Last error: ${p.lastError}` : "" });
      const testBtn = h("button", { type: "button", class: "btn-secondary btn-sm", text: "Test" });
      testBtn.addEventListener("click", async () => {
        testBtn.disabled = true;
        testBtn.textContent = "Testing…";
        testOut.textContent = "Running controlled connection check…";
        try {
          const r = await fetch(`/api/providers/${encodeURIComponent(p.id)}/test`, { method: "POST" });
          const d = await r.json();
          testOut.textContent = d.ok
            ? `OK · ${d.latencyMs} ms · ${d.modelCount} models (${d.freeModelCount} free)`
            : `Failed: ${d.error || d.status}`;
          fetchProviders();
        } catch (e) {
          testOut.textContent = `Test failed: ${e.message}`;
        }
        testBtn.disabled = false;
        testBtn.textContent = "Test";
      });

      const quotaEntries = Object.entries(p.quota || {}).filter(([k]) => k !== "updatedAt");
      const quotaText = quotaEntries.length
        ? quotaEntries.map(([k, v]) => `${k}: ${v}`).join(" · ")
        : "Quota headers appear after live requests";

      const modelsBox = (p.models && p.models.length)
        ? h("details", {},
            h("summary", { class: "pulse-pv-msg", style: "cursor:pointer;font-weight:600", text: `Models (${p.modelCount} total · ${p.freeModelCount} free-eligible)` }),
            h("div", { class: "pulse-model-list" },
              ...p.models.slice(0, 35).map((m) =>
                h("div", { class: "pulse-model-row" },
                  h("span", { text: m.id }),
                  h("span", { text: `${m.freeTierEligible ? "FREE" : "PAID"}${m.contextWindow ? ` · ${Math.round(m.contextWindow / 1000)}K` : ""}` })
                )
              )
            )
          )
        : h("div", { class: "pulse-pv-msg", text: `Set server env var ${p.envKeyName} to enable discovery (keys are never shown in browser).` });

      grid.appendChild(h("section", { class: "pulse-pv-card" },
        h("div", { class: "pulse-pv-head" },
          h("div", {},
            h("div", { class: "pulse-pv-name", text: p.name }),
            h("div", { class: "pulse-pv-desc", text: p.description })
          ),
          h("div", { class: "pulse-pv-badges" },
            h("span", { class: `pulse-badge ${statusCls}`, text: statusLabel }),
            h("span", { class: "pulse-badge pulse-badge-info", text: policyLabel })
          )
        ),
        h("div", { class: "pulse-pv-metrics" },
          metric("Latency", p.avgLatencyMs != null ? `${p.avgLatencyMs}ms` : "—"),
          metric("Error rate", `${p.errorRate || 0}%`),
          metric("Circuit", p.circuitState || "closed"),
          metric("Last OK", fmtTs(p.lastSuccessAt))
        ),
        h("div", { class: "pulse-pv-controls" },
          h("label", { class: "pulse-pv-check" }, enChk, "On"),
          prioSel,
          modelSel,
          testBtn
        ),
        h("div", { class: "pulse-pv-msg", text: quotaText }),
        testOut,
        modelsBox
      ));
    }

    body.append(toolbar, kpiGrid, grid,
      h("p", { class: "pulse-pv-msg", text: "Security: API credentials are read exclusively from server-side environment variables and are never sent to or stored in this page." })
    );
  }

  function kpi(label, val) {
    return h("div", { class: "pulse-kpi" },
      h("div", { class: "pulse-kpi-label", text: label }),
      h("div", { class: "pulse-kpi-val", text: val })
    );
  }
  function metric(label, val) {
    return h("div", {}, h("span", { text: label }), h("strong", { text: val }));
  }

  /**
   * Real SSE Token Streaming client for /api/chat/stream (zero artificial typing delays!).
   */
  async function streamChat({ messages, mode, provider, model, webSearch, codeInterpreter, reasoningEffort, temperature, signal, onMeta, onReasoning, onDelta, onFallback, onDone, onError }) {
    const resp = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages,
        mode: mode || prefs.mode || "pulse-auto",
        provider,
        model,
        webSearch: Boolean(webSearch),
        codeInterpreter: Boolean(codeInterpreter),
        reasoningEffort,
        temperature,
      }),
      signal,
    });
    if (!resp.ok || !resp.body) {
      let msg = `Stream request failed (${resp.status})`;
      try { const j = await resp.json(); if (j.error) msg = j.error; } catch {}
      if (onError) onError({ error: msg });
      return;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const rawEvent = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        let evName = "message";
        let dataLine = "";
        for (const line of rawEvent.split("\n")) {
          if (line.startsWith("event:")) evName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        let data;
        try { data = JSON.parse(dataLine); } catch { continue; }
        if (evName === "meta" && onMeta) onMeta(data);
        else if (evName === "reasoning" && onReasoning) onReasoning(data);
        else if (evName === "delta" && onDelta) onDelta(data);
        else if (evName === "fallback" && onFallback) onFallback(data);
        else if (evName === "done" && onDone) onDone(data);
        else if (evName === "error" && onError) onError(data);
      }
    }
  }

  function init() {
    injectRouterBar();
    injectSidebarProvidersBtn();
    injectAdvancedVoiceControls();
    const closeBtn = document.getElementById("closeProvidersModalBtn");
    const modal = document.getElementById("providersModal");
    if (closeBtn && modal) {
      closeBtn.addEventListener("click", () => { modal.hidden = true; });
      modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
    }
    fetchProviders();
  }

  window.PulseV2 = {
    getMode: () => prefs.mode || "pulse-auto",
    shouldUseStream: (isFusion, hasClientKey) => !isFusion && !hasClientKey && (prefs.mode || "pulse-auto") !== "manual",
    streamChat,
    openProvidersModal,
    speakText,
    stopSpeaking,
    refreshProviders: fetchProviders,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
