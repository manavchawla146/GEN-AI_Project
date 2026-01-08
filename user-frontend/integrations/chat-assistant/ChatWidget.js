// File: user-frontend/integrations/chat-assistant/ChatWidget.js
import { sendMessageToAssistant, analyzePetPhoto } from "./chatService.js";
import { CHAT_CONFIG } from "./chatConfig.js";

(function () {
  if (window.__petpal_widget_initialized) return;
  window.__petpal_widget_initialized = true;

  const API_BASE = (CHAT_CONFIG && CHAT_CONFIG.apiBase) ? CHAT_CONFIG.apiBase.replace(/\/$/, "") : "http://localhost:5000";
  const PROXY_BASE = (CHAT_CONFIG && CHAT_CONFIG.proxyUrl) ? CHAT_CONFIG.proxyUrl.replace(/\/$/, "") : "http://localhost:4000";
  const TOKEN_KEYS = ["token", "access_token"];
  let widgetState = "upload";
  let history = [];
  let isLoggedIn = false;
  let initialPetDetails = [];
  let sessionPetDetails = null;
  let newPetFromAnalysis = null;
  let userName = "there";
  let lastDisplayedProducts = [];
  let isProcessing = false;

  let recognition = null;
  let isListening = false;
  let supportsRecognition = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  let supportsTTS = !!window.speechSynthesis;
  let autoListenEnabled = true;

  const MASCOT_LOGO_URL = "/assets/pettry-mascot.jpg";

  const css = `
#petpal-root{z-index:99999;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.petpal-toggle{position:fixed;right:20px;bottom:20px;width:64px;height:64px;border-radius:999px;border:3px solid #fff;display:flex;align-items:center;justify-content:center;background-image:url('${MASCOT_LOGO_URL}');background-size:cover;background-position:center;cursor:pointer;box-shadow:0 10px 30px rgba(2,6,23,0.12)}
.petpal-widget{position:fixed;right:20px;bottom:100px;width:380px;height:560px;border-radius:14px;box-shadow:0 30px 60px rgba(2,6,23,0.12);overflow:hidden;display:flex;flex-direction:column;background:#fff;transition:all .2s}
.petpal-widget.petpal-hidden{opacity:0;transform:translateY(6px);pointer-events:none}
.petpal-header{background:linear-gradient(90deg,#FF6B35,#F7931E);color:#fff;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;font-weight:700}
.petpal-header-title{display:flex;align-items:center;gap:10px}
.petpal-header-img{width:36px;height:36px;border-radius:999px;background:#fff}
.petpal-body{flex:1;display:flex;flex-direction:column;overflow:hidden;background:#fbfdff}
.petpal-upload-screen{padding:18px;display:flex;flex-direction:column;align-items:center;gap:12px;height:100%;overflow:auto}
.petpal-upload-btn{width:100%;padding:12px;border-radius:10px;border:none;font-weight:600;cursor:pointer}
.petpal-camera-btn{background:#fff;border:1px solid #e6eef8}
.petpal-gallery-btn{background:#fff;border:1px solid #e6eef8}
.petpal-upload-primary{background:#FF6B35;color:#fff}
.petpal-skip-btn{background:none;border:none;color:#6b7280;cursor:pointer}
.petpal-chat-view{flex:1;padding:12px;overflow:auto;display:flex;flex-direction:column;gap:12px}
.petpal-footer{border-top:1px solid #eee;padding:10px;display:flex;gap:8px;align-items:center;background:#fff}
.petpal-input{flex:1;padding:10px 12px;border-radius:10px;border:1px solid #e6eef8;outline:none}
.petpal-send{background:#FF6B35;color:#fff;border:none;width:40px;height:40px;border-radius:8px;cursor:pointer}
.petpal-mic{width:40px;height:40px;border-radius:8px;border:none;background:#f0f0f0;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .14s}
.petpal-mic.mic-ready{background:#fff;color:#333;box-shadow:0 4px 14px rgba(0,0,0,0.06)}
.petpal-mic.mic-user-turn{background:#FF6B35;color:white;box-shadow:0 10px 30px rgba(255,107,53,0.18);transform:scale(1.03)}
.petpal-mic.listening{animation:petpal-mic-pulse 1.2s infinite}
@keyframes petpal-mic-pulse{0%{box-shadow:0 8px 18px rgba(255,107,53,0.14)}50%{box-shadow:0 18px 36px rgba(255,107,53,0.08)}100%{box-shadow:0 8px 18px rgba(255,107,53,0.14)}}
.petpal-msg{max-width:85%;padding:12px 14px;border-radius:14px;line-height:1.4;word-break:break-word;font-size:14px}
.petpal-msg.user{margin-left:auto;background:linear-gradient(90deg,#e9f2ff,#dbeeff);border-radius:14px 14px 6px 14px;color:#0b2447}
.petpal-msg.bot{background:#fff;border:1px solid #eef3ff;border-radius:14px 14px 14px 6px;color:#0b2447}
.petpal-typing{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:14px;background:#fff;border:1px solid #eef3ff}
.petpal-dots{display:flex;gap:6px;align-items:center}
.petpal-dots span{width:8px;height:8px;border-radius:50%;background:#d1d5db;animation:petpal-dot 1s infinite ease-in-out}
.petpal-dots span:nth-child(2){animation-delay:.12s}
.petpal-dots span:nth-child(3){animation-delay:.24s}
@keyframes petpal-dot{0%{transform:translateY(0);opacity:.65}50%{transform:translateY(-6px);opacity:1}100%{transform:translateY(0);opacity:.65}}
`;
  const style = document.createElement("style"); style.innerHTML = css; document.head.appendChild(style);

  const root = document.createElement("div"); root.id = "petpal-root"; document.body.appendChild(root);
  const toggle = document.createElement("button"); toggle.className = "petpal-toggle"; toggle.setAttribute("aria-label","Open PetPal"); root.appendChild(toggle);

  const widget = document.createElement("div"); widget.className = "petpal-widget petpal-hidden";
  widget.innerHTML = `
  <div class="petpal-header">
    <div class="petpal-header-title">
      <img src="${MASCOT_LOGO_URL}" class="petpal-header-img" alt="PetPal" />
      <div style="font-weight:700">${CHAT_CONFIG.assistantName || "PetPal"}</div>
    </div>
    <button id="petpal-close" aria-label="Close" style="background:none;border:none;color:white;font-size:18px;cursor:pointer">✕</button>
  </div>
  <div class="petpal-body">
    <div id="petpal-upload-screen" class="petpal-upload-screen">
      <div style="width:72px;height:72px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:36px;background:linear-gradient(135deg,#ff6b3533,#f7931e33)">🐾</div>
      <h3 style="margin:0;font-size:1.1rem">Let's See Your Pet!</h3>
      <p style="color:#6b7280;margin:0 0 6px 0">Upload a photo to get personalized advice and product recommendations.</p>
      <button id="petpal-camera-btn" class="petpal-upload-btn petpal-camera-btn">📷 Take Photo (camera)</button>
      <button id="petpal-gallery-btn" class="petpal-upload-btn petpal-gallery-btn">🖼️ Choose from Gallery</button>
      <button id="petpal-skip-btn" class="petpal-skip-btn">Skip for now</button>
      <input id="petpal-file-camera" type="file" accept="image/*" capture="environment" style="display:none" />
      <input id="petpal-file-gallery" type="file" accept="image/*" style="display:none" />
    </div>
    <div id="petpal-chat-view" class="petpal-chat-view" style="display:none"></div>
  </div>
  <div id="petpal-footer" class="petpal-footer" style="display:none">
    <button id="petpal-mic" class="petpal-mic" title="Click to speak">🎙️</button>
    <input id="petpal-input" class="petpal-input" placeholder="Ask about products..." />
    <button id="petpal-send" class="petpal-send" title="Send">➤</button>
  </div>
  `;
  root.appendChild(widget);

  const uploadScreen = widget.querySelector("#petpal-upload-screen");
  const chatView = widget.querySelector("#petpal-chat-view");
  const footer = widget.querySelector("#petpal-footer");
  const cameraBtn = widget.querySelector("#petpal-camera-btn");
  const galleryBtn = widget.querySelector("#petpal-gallery-btn");
  const skipBtn = widget.querySelector("#petpal-skip-btn");
  const fileCamera = widget.querySelector("#petpal-file-camera");
  const fileGallery = widget.querySelector("#petpal-file-gallery");
  const micBtn = widget.querySelector("#petpal-mic");
  const input = widget.querySelector("#petpal-input");
  const sendBtn = widget.querySelector("#petpal-send");
  const closeBtn = widget.querySelector("#petpal-close");

  function getToken() {
    if (window.Auth && typeof window.Auth.getToken === "function") {
      try { const t = window.Auth.getToken(); if (t) return t; } catch(e){}
    }
    if (window.PETPAL_TOKEN) return window.PETPAL_TOKEN;
    for (const k of TOKEN_KEYS) { const v = localStorage.getItem(k); if (v) return v; }
    try { const user = JSON.parse(localStorage.getItem("user") || "null"); if (user && user.token) return user.token; } catch(e){}
    return null;
  }

  function persist() {
    sessionStorage.setItem("petpal_chat_history", JSON.stringify(history || []));
    sessionStorage.setItem("petpal_session_details", JSON.stringify(sessionPetDetails || null));
  }
  function loadHistory() {
    try { history = JSON.parse(sessionStorage.getItem("petpal_chat_history") || "[]"); } catch(e){ history = []; }
    try { sessionPetDetails = JSON.parse(sessionStorage.getItem("petpal_session_details") || "null"); } catch(e){ sessionPetDetails = null; }
    history = history.filter(h => (h && String(h.text || "").trim() !== "..."));
    sessionStorage.setItem("petpal_chat_history", JSON.stringify(history));
    chatView.innerHTML = ""; history.forEach(renderMessageObject); chatView.scrollTop = chatView.scrollHeight;
  }

  function renderMessageObject(m) {
    const el = document.createElement("div");
    el.className = "petpal-msg " + (m.sender === "user" ? "user" : "bot");
    if (m.html) el.innerHTML = m.text; else el.textContent = m.text;
    chatView.appendChild(el);
    chatView.scrollTop = chatView.scrollHeight;
    return el;
  }
  function addMessage(sender, text, html=false) {
    if (String(text || "").trim() === "...") return;
    const m = { sender, text, html, ts: Date.now() };
    history.push(m);
    if (history.length > (CHAT_CONFIG.maxHistory || 40)) history = history.slice(-(CHAT_CONFIG.maxHistory || 40));
    persist();
    return renderMessageObject(m);
  }

  function removeLegacyDotMessages() {
    const nodes = Array.from(chatView.querySelectorAll(".petpal-msg"));
    nodes.forEach(n => {
      const t = (n.textContent || "").trim();
      if (t === "..." || t === "Analyzing..." || t === "Loading...") n.remove();
    });
    const typers = Array.from(chatView.querySelectorAll(".petpal-typing"));
    typers.forEach(t => t.remove());
  }

  function renderTypingBubble() {
    removeLegacyDotMessages();
    const wrap = document.createElement("div"); wrap.className = "petpal-typing";
    const dots = document.createElement("div"); dots.className = "petpal-dots"; dots.innerHTML = "<span></span><span></span><span></span>";
    wrap.appendChild(dots);
    chatView.appendChild(wrap);
    chatView.scrollTop = chatView.scrollHeight;
    return wrap;
  }

  function showUploadScreen() { uploadScreen.style.display = "flex"; chatView.style.display = "none"; footer.style.display = "none"; widgetState="upload"; updateMicVisual("idle"); }
  function showChatScreen() { uploadScreen.style.display = "none"; chatView.style.display = "flex"; footer.style.display = "flex"; widgetState="chat"; updateMicVisual("idle"); input.focus(); }

  function speakTextPromise(text) {
    return new Promise((resolve) => {
      if (!supportsTTS || !CHAT_CONFIG.voice) return resolve();
      try {
        stopRecognition();
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = CHAT_CONFIG.ttsLang || "en-US";
        utt.rate = CHAT_CONFIG.ttsRate || 1.05;
        utt.onend = () => { resolve(); };
        utt.onerror = () => { resolve(); };
        window.speechSynthesis.speak(utt);
      } catch (e) { resolve(); }
    });
  }

  function updateMicVisual(state) {
    micBtn.classList.remove("mic-user-turn","listening","mic-ready");
    if (state === "user-turn") micBtn.classList.add("mic-user-turn");
    else if (state === "listening") { micBtn.classList.add("listening"); micBtn.classList.add("mic-user-turn"); }
    else micBtn.classList.add("mic-ready");
  }

  function stopRecognition() {
    if (recognition && isListening) {
      try { recognition.onresult = null; recognition.onend = null; recognition.onerror = null; recognition.stop(); } catch(e) {}
    }
    isListening = false;
    recognition = null;
  }

  function initRecognitionIfNeeded() {
    return;
  }

  function startListening() {
    if (!supportsRecognition || !autoListenEnabled) {
      updateMicVisual("idle");
      return Promise.resolve(false);
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { updateMicVisual("idle"); return Promise.resolve(false); }
    stopRecognition();
    recognition = new SR();
    recognition.lang = CHAT_CONFIG.ttsLang || "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => { isListening = true; updateMicVisual("listening"); };
    recognition.onresult = (ev) => {
      const transcript = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
      if (transcript && transcript.trim()) {
        try { recognition.stop(); } catch(e) {}
        isListening = false;
        updateMicVisual("idle");
        onUserSpoken(transcript.trim());
      }
    };
    recognition.onend = () => {
      isListening = false;
      updateMicVisual("user-turn");
      recognition = null;
    };
    recognition.onerror = () => {
      isListening = false;
      updateMicVisual("user-turn");
      recognition = null;
    };
    try {
      recognition.start();
      return Promise.resolve(true);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  async function assistantSpeakThenListen(text) {
    stopRecognition();
    updateMicVisual("idle");
    await speakTextPromise(text);
    updateMicVisual("user-turn");
    try { await startListening(); } catch(e) {}
  }

  async function onUserSpoken(text) {
    addMessage("user", text);
    updateMicVisual("idle");
    isProcessing = true;
    const typing = renderTypingBubble();
    try {
      const resp = await sendMessageToAssistant(text, sessionPetDetails, history);
      typing.remove();
      isProcessing = false;
      if (resp?.reply) {
        addMessage("bot", resp.reply);
        if (resp.tool_calls && resp.tool_calls.length) handleToolCalls(resp.tool_calls);
        await assistantSpeakThenListen(resp.reply);
      } else if (resp?.tool_calls && resp.tool_calls.length) {
        handleToolCalls(resp.tool_calls);
        updateMicVisual("user-turn");
        try { await startListening(); } catch(e) {}
      } else {
        addMessage("bot", "I didn't understand that — can you rephrase?");
        await assistantSpeakThenListen("I didn't understand that — can you rephrase?");
      }
    } catch (err) {
      typing.remove();
      isProcessing = false;
      addMessage("bot", `⚠️ Connection failed: ${err.message || err}`);
      updateMicVisual("user-turn");
      try { await startListening(); } catch(e) {}
    }
  }

  async function sendTextMessage(text) {
    if (!text || !text.trim()) return;
    stopAllAudio();
    addMessage("user", text);
    input.value = "";
    isProcessing = true;
    const typing = renderTypingBubble();
    try {
      const resp = await sendMessageToAssistant(text, sessionPetDetails, history);
      typing.remove(); isProcessing = false;
      if (resp?.reply) {
        addMessage("bot", resp.reply);
        if (resp.tool_calls && resp.tool_calls.length) handleToolCalls(resp.tool_calls);
        await assistantSpeakThenListen(resp.reply);
      } else if (resp?.tool_calls && resp.tool_calls.length) {
        handleToolCalls(resp.tool_calls);
        updateMicVisual("user-turn");
        try { await startListening(); } catch(e) {}
      } else {
        addMessage("bot", "I'm not sure how to respond to that.");
        await assistantSpeakThenListen("I'm not sure how to respond to that.");
      }
    } catch (err) {
      typing.remove(); isProcessing = false;
      addMessage("bot", `⚠️ Connection failed: ${err.message || err}`);
      updateMicVisual("user-turn");
      try { await startListening(); } catch(e) {}
    }
  }

  function stopAllAudio() {
    stopRecognition();
    try { window.speechSynthesis.cancel(); } catch(e) {}
    updateMicVisual("idle");
  }

  function handleToolCalls(toolCalls) {
    for (const tool of toolCalls || []) {
      if (!tool || !tool.name) continue;
      if (tool.name === "show_product_cards") renderProductCards(tool.args?.products || []);
      else if (tool.name === "add_item_to_cart") {
        if (window.petPalIntegration && typeof window.petPalIntegration.addItemToCart === "function") {
          window.petPalIntegration.addItemToCart(tool.args);
          addMessage("bot", `Okay, I’ve added ${tool.args.product_name} to your cart.`);
        }
      } else if (tool.name === "redirect_to_checkout") {
        if (lastDisplayedProducts && lastDisplayedProducts.length && window.petPalIntegration) {
          lastDisplayedProducts.forEach(p => window.petPalIntegration.addItemToCart({ product_id: p.product_id, product_name: p.name }));
        }
        if (isLoggedIn) window.location.href = (CHAT_CONFIG.checkoutUrl || "/#/checkout");
        else {
          const redirectParam = encodeURIComponent((CHAT_CONFIG.checkoutUrl || "/#/checkout"));
          const sep = (CHAT_CONFIG.loginUrl || "http://localhost:3000/#/login").includes("?") ? "&" : "?";
          window.location.href = `${(CHAT_CONFIG.loginUrl || "http://localhost:3000/#/login")}${sep}redirect=${redirectParam}`;
        }
      } else if (tool.name === "show_add_pet_card") {
        newPetFromAnalysis = tool.args?.newPet || null;
        renderAddPetCard();
      }
    }
  }

  function renderProductCards(products) {
    if (!products || !products.length) return;
    lastDisplayedProducts = products;
    const wrapper = document.createElement("div"); wrapper.className = "petpal-msg bot";
    const row = document.createElement("div"); row.style.display = "flex"; row.style.gap = "10px"; row.style.overflowX = "auto"; row.style.padding = "8px";
    products.forEach(p => {
      const card = document.createElement("div"); card.style.minWidth = "200px"; card.style.borderRadius = "10px"; card.style.border = "1px solid #eee"; card.style.background = "#fff"; card.style.overflow = "hidden";
      card.innerHTML = `<img src="${p.main_image_url || p.imageUrl || '/assets/placeholder.png'}" style="width:100%;height:120px;object-fit:cover" /><div style="padding:8px"><div style="font-weight:700">${p.name||p.title||'Product'}</div><div style="color:#FF6B35;margin-top:6px">${p.price?('$'+p.price):''}</div><div style="margin-top:8px;font-size:12px;color:#555;height:36px;overflow:hidden">${(p.description||'').substring(0,120)}</div><div style="display:flex;gap:6px;margin-top:8px"><button class="addBtn" style="flex:1;padding:8px;border-radius:6px;background:#2f7af9;color:#fff;border:none;cursor:pointer">Add</button><a href="#/product/${p.product_id||p.id||''}" target="_blank" style="padding:8px;border-radius:6px;background:#f0f0f0;color:#333;text-decoration:none">View</a></div></div>`;
      row.appendChild(card);
      card.querySelector(".addBtn").addEventListener("click", () => {
        if (window.petPalIntegration && typeof window.petPalIntegration.addItemToCart === "function") {
          window.petPalIntegration.addItemToCart({ product_id: p.product_id || p.id, product_name: p.name });
          addMessage("bot", `Added ${p.name} to your cart.`);
        } else alert("Add-to-cart not available.");
      });
    });
    wrapper.appendChild(row);
    chatView.appendChild(wrapper);
    chatView.scrollTop = chatView.scrollHeight;
  }

  function renderAddPetCard() {
    if (!chatView) return;
    if (chatView.querySelector(".petpal-add-pet-card")) return;
    const card = document.createElement("div"); card.className = "petpal-msg bot petpal-add-pet-card";
    const petTitle = newPetFromAnalysis?.name || newPetFromAnalysis?.type || "New Pet";
    card.innerHTML = `<div style="font-weight:700;margin-bottom:8px">${petTitle}</div><div style="color:#666;margin-bottom:10px">I detected a new pet. Would you like to add it to your profile?</div><div style="display:flex;gap:8px"><button id="pet-add-yes" style="flex:1;padding:10px;border-radius:8px;background:#FF6B35;color:#fff;border:none">Add</button><button id="pet-add-no" style="flex:1;padding:10px;border-radius:8px;background:#f0f0f0;border:none">Skip</button></div>`;
    chatView.appendChild(card); chatView.scrollTop = chatView.scrollHeight;
    card.querySelector("#pet-add-no").onclick = () => { newPetFromAnalysis = null; card.remove(); };
    card.querySelector("#pet-add-yes").onclick = async () => {
      const token = getToken();
      if (!token) { addMessage("bot", "Please login to save pets."); return; }
      try {
        const rc = await fetch(`${API_BASE}/api/chat-context`, { method: "GET", headers: { "Authorization": `Bearer ${token}`, "Content-Type":"application/json" }});
        if (!rc.ok) return addMessage("bot", "Failed to add pet (auth).");
        const jd = await rc.json(); const uid = jd.user?.id || jd.user?.user_id || jd.user?.userId;
        const payload = {};
        const nameStr = (newPetFromAnalysis?.name || "My Pet").toString().trim() || "My Pet";
        const typeStr = (newPetFromAnalysis?.type || "unknown").toString().trim() || "unknown";
        payload.name = nameStr;
        payload.pet_type = typeStr;
        const breedVal = (newPetFromAnalysis?.breed || "").toString().trim();
        if (breedVal) payload.breed = breedVal;
        const r = await fetch(`${API_BASE}/api/users/${uid}/pets`, { method: "POST", headers: { "Authorization": `Bearer ${token}`, "Content-Type":"application/json" }, body: JSON.stringify(payload) });
        if (r.ok) { addMessage("bot", "Pet saved ✅"); newPetFromAnalysis = null; card.remove(); initialPetDetails = await fetchSavedPets(); }
        else { const t = await r.text().catch(()=>r.statusText); addMessage("bot", `Could not add pet: ${t}`); }
      } catch (e) { addMessage("bot", "Error adding pet."); }
    };
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("No file"));
      if (file.size > 20 * 1024 * 1024) return reject(new Error("File too large"));
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (err) => reject(err);
    });
  }

  async function fetchSavedPets() {
    const token = getToken();
    if (!token) return [];
    try {
      const r = await fetch(`${API_BASE}/api/user/pets`, { method: "GET", headers: { "Authorization": `Bearer ${token}`, "Content-Type":"application/json" }});
      if (r.ok) { const j = await r.json(); return j.items || j.pets || []; }
    } catch(e) {}
    return [];
  }

  async function processImageBase64(b64) {
    showChatScreen();
    isProcessing = true;
    updateMicVisual("idle");
    const typing = renderTypingBubble();
    try {
      const resp = await analyzePetPhoto(b64, initialPetDetails || []);
      typing.remove(); isProcessing = false;
      if (resp && resp.ok && resp.analysis) {
        if (isLoggedIn && resp.petDetails) {
          const saved = await fetchSavedPets();
          let found = false;
          const newType = (resp.petDetails.type || "").toLowerCase().trim();
          if (newType) found = saved.some(p => (p.pet_type || "").toLowerCase() === newType || (p.name||"").toLowerCase() === (resp.petDetails.name||"").toLowerCase());
          if (!found && resp.tool_calls && resp.tool_calls.find(t=>t.name==="show_add_pet_card")) {}
          else if (!found && resp.petDetails) {
            newPetFromAnalysis = resp.petDetails;
            renderAddPetCard();
          }
        }
        addMessage("bot", resp.analysis);
        if (resp.tool_calls && resp.tool_calls.length) handleToolCalls(resp.tool_calls);
        uploadScreen.style.display = "none";
        await assistantSpeakThenListen(resp.analysis);
      } else {
        throw new Error(resp?.error || resp?.message || "Analysis failed");
      }
    } catch (err) {
      typing.remove(); isProcessing = false;
      addMessage("bot", `⚠️ Photo analysis failed: ${err.message || err}`);
      showUploadScreen();
      updateMicVisual("user-turn");
      try { await startListening(); } catch(e) {}
    }
  }

  let cameraModal = null, cameraStream = null;
  async function openCameraModal() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fileCamera.click(); return; }
    cameraModal = document.createElement("div"); cameraModal.style = "position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:100000";
    cameraModal.innerHTML = `<div style="background:#fff;padding:12px;border-radius:12px;width:360px;max-width:95%"><video id="petpal-video" autoplay playsinline style="width:100%;border-radius:8px;background:#000"></video><div style="display:flex;gap:8px;margin-top:8px"><button id="petpal-capture" style="flex:1;padding:10px;border-radius:8px;background:#FF6B35;color:#fff;border:none">Capture</button><button id="petpal-cancel" style="flex:1;padding:10px;border-radius:8px;background:#f0f0f0;border:none">Cancel</button></div></div>`;
    document.body.appendChild(cameraModal);
    const video = cameraModal.querySelector("#petpal-video");
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      video.srcObject = cameraStream;
    } catch (e) {
      cameraModal.remove(); cameraModal = null; fileCamera.click(); return;
    }
    cameraModal.querySelector("#petpal-cancel").onclick = stopCameraModal;
    cameraModal.querySelector("#petpal-capture").onclick = () => {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1024; canvas.height = video.videoHeight || 768;
      const ctx = canvas.getContext("2d"); ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      stopCameraModal();
      processImageBase64(dataUrl);
    };
  }
  function stopCameraModal() { if (cameraStream) cameraStream.getTracks().forEach(t=>t.stop()); cameraStream=null; if (cameraModal) { cameraModal.remove(); cameraModal=null; } }

  fileCamera.addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0]; fileCamera.value = "";
    if (!f) return;
    try { const b = await fileToBase64(f); await processImageBase64(b); } catch(e){ addMessage("bot","⚠️ Photo failed."); showUploadScreen(); }
  });
  fileGallery.addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0]; fileGallery.value = "";
    if (!f) return;
    try { const b = await fileToBase64(f); await processImageBase64(b); } catch(e){ addMessage("bot","⚠️ Photo failed."); showUploadScreen(); }
  });

  cameraBtn.addEventListener("click", () => openCameraModal());
  galleryBtn.addEventListener("click", () => fileGallery.click());
  skipBtn.addEventListener("click", async () => {
    const ctx = await fetchContext();
    sessionPetDetails = initialPetDetails;
    persist();
    const welcome = isLoggedIn ? (initialPetDetails.length ? `Hi ${userName}! How can I help you with your pets today?` : `Hi ${userName}! How can I help?`) : (CHAT_CONFIG.welcome || "Hi! How can I help you today?");
    showChatScreen();
    addMessage("bot", welcome);
    await assistantSpeakThenListen(welcome);
  });

  sendBtn.addEventListener("click", () => sendTextMessage(input.value));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendTextMessage(input.value); } });

  micBtn.addEventListener("click", async () => {
    if (!supportsRecognition) { alert("Speech recognition not available in this browser."); return; }
    if (isListening) { stopRecognition(); updateMicVisual("user-turn"); }
    else {
      updateMicVisual("listening");
      try { await startListening(); } catch(e) { updateMicVisual("user-turn"); }
    }
  });

  async function fetchContext() {
    const token = getToken();
    if (!token) { isLoggedIn = false; return { isLoggedIn:false, user:null, pets:[] }; }
    let userNameFallback = "there";
    try { const user = JSON.parse(localStorage.getItem("user") || "null"); if (user && user.full_name) userNameFallback = user.full_name.split(" ")[0]; } catch(e){}
    try {
      const resp = await fetch(`${API_BASE}/api/chat-context`, { method: "GET", headers: { "Authorization": `Bearer ${token}`, "Content-Type":"application/json" }});
      if (resp.status === 401) { localStorage.removeItem("token"); localStorage.removeItem("user"); isLoggedIn=false; return { isLoggedIn:false, user:null, pets:[] }; }
      if (!resp.ok) throw new Error(`API ${resp.status}`);
      const d = await resp.json();
      isLoggedIn = true;
      userName = d.user?.full_name?.split(" ")[0] || userNameFallback;
      initialPetDetails = d.pets || d.items || [];
      const uid = d.user?.id || d.user?.user_id || d.user?.userId; if (uid) sessionStorage.setItem("petpal_user_id", uid);
      return { isLoggedIn:true, user:d.user, pets:initialPetDetails };
    } catch (err) {
      isLoggedIn = false;
      return { isLoggedIn:false, user:null, pets:[] };
    }
  }

  async function openWidget() {
    widget.classList.remove("petpal-hidden");
    const ctx = await fetchContext();
    isLoggedIn = ctx.isLoggedIn;
    sessionPetDetails = ctx.pets || [];
    persist();
    initialPetDetails = ctx.pets || [];
    loadHistory();
    if (history.length) { showChatScreen(); input.focus(); updateMicVisual("user-turn"); try{ await startListening(); }catch(e){} }
    else showUploadScreen();
  }
  function closeWidget() {
    widget.classList.add("petpal-hidden");
    stopAllAudio();
    history = []; persist(); sessionPetDetails = null; sessionStorage.removeItem("petpal_session_details");
    showUploadScreen();
  }
  toggle.addEventListener("click", () => widget.classList.contains("petpal-hidden") ? openWidget() : closeWidget());
  closeBtn.addEventListener("click", closeWidget);

  window.PetPal = { open: openWidget, close: closeWidget, debug: () => ({ isLoggedIn, userName, initialPetDetails, sessionPetDetails, token: getToken() }) };
  Object.defineProperty(window, "PetPalState", { get: () => ({ isLoggedIn, userName, pets: initialPetDetails, token: getToken() }) });

  if (!supportsRecognition) micBtn.style.display = "none";
})();
