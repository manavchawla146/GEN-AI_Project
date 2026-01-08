/* File: user-frontend/integrations/chat-assistant/chatService.js */
import { CHAT_CONFIG } from "./chatConfig.js";

/**
 * Helper to read auth token (tries window.PETPAL_TOKEN, tokenKey from config, access_token)
 */
function getAuthToken() {
  const tokenKey = CHAT_CONFIG?.tokenKey || 'token';
  return window.PETPAL_TOKEN || localStorage.getItem(tokenKey) || localStorage.getItem('access_token') || null;
}

async function parseJsonSafe(response) {
  try { return await response.json(); } catch (e) { return null; }
}

/**
 * Analyze pet photo
 * opts: { proxyBase: string } optional override for proxy base
 */
export async function analyzePetPhoto(base64Image, initialPetDetails = null, opts = {}) {
  const base = opts?.proxyBase || CHAT_CONFIG?.proxyUrl || "http://localhost:4000";
  const endpoint = `${base.replace(/\/$/, "")}/analyze-pet`;

  const token = getAuthToken();

  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        image: base64Image,
        initialPetDetails: initialPetDetails || null
      }),
    });

    if (!res.ok) {
      const json = await parseJsonSafe(res);
      const msg = (json && (json.error || json.message)) || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    if (!json || !json.ok) throw new Error(json?.error || json?.message || "Analysis error");
    return json;
  } catch (err) {
    console.error("analyzePetPhoto failed:", err);
    throw err;
  }
}

/**
 * Send message to assistant
 * opts: { proxyBase: string }
 */
export async function sendMessageToAssistant(message = "", petDetails = null, history = [], opts = {}) {
  const base = opts?.proxyBase || CHAT_CONFIG?.proxyUrl || "http://localhost:4000";
  const endpoint = `${base.replace(/\/$/, "")}/chat`;

  const token = getAuthToken();

  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        message: message || "",
        petDetails: petDetails || null,
        history: history || []
      }),
    });

    if (!res.ok) {
      const json = await parseJsonSafe(res);
      const msg = (json && (json.error || json.message)) || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    if (!json || !json.ok) throw new Error(json?.error || json?.message || "Assistant error");
    return json;
  } catch (err) {
    console.error("sendMessageToAssistant failed:", err);
    throw err;
  }
}
