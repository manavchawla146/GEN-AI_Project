export const CHAT_CONFIG = {
  assistantName: "PetPal 🐾",
  proxyUrl: window.__ASSISTANT_PROXY_URL__ || "http://localhost:4000",
  apiBase: window.__API_BASE__ || "http://localhost:5000",   
  maxHistory: 40,
  voice: true,
  ttsLang: "en-US",
  ttsRate: 1.05,
  welcome: "Hi — I'm PetPal. Upload a picture of your pet or ask about feeding, behavior, or health.",
};
