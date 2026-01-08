import "dotenv/config";
import { Pinecone } from "@pinecone-database/pinecone";
import fetch from "node-fetch";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const HF_API_KEY = process.env.HF_API_KEY;
const PINECONE_API_KEY = process.env.PINECONE_API_KEY;
const PINECONE_INDEX_NAME = process.env.PINECONE_INDEX_NAME;

if (!PINECONE_API_KEY || !PINECONE_INDEX_NAME) {
  throw new Error("Missing Pinecone API key or index name in environment");
}

export const pinecone = new Pinecone({ apiKey: PINECONE_API_KEY });
export const pineconeIndex = pinecone.Index(PINECONE_INDEX_NAME);

const GEMINI_CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || "gemini-2.0-flash";
const EMBEDDING_MODEL_NAME = process.env.EMBEDDING_MODEL_NAME || "sentence-transformers/all-mpnet-base-v2";
const EMBEDDING_MODEL_API = process.env.EMBEDDING_MODEL_API || `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(EMBEDDING_MODEL_NAME)}/pipeline/feature-extraction`;
const HF_AUTH_HEADER = HF_API_KEY ? { Authorization: `Bearer ${HF_API_KEY}` } : {};

const DEFAULT_TIMEOUT = 25000;
const MAX_RETRIES = 4;
const BASE_BACKOFF_MS = 500;
let activeRequests = 0;
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT_REQUESTS || 6);

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

function jitter(ms) {
  return Math.floor(ms * (0.5 + Math.random() * 0.5));
}

async function withConcurrencyLimit(fn) {
  while (activeRequests >= MAX_CONCURRENT) {
    await sleep(50);
  }
  activeRequests++;
  try {
    return await fn();
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
  }
}

async function requestWithRetries(url, opts = {}, { timeout = DEFAULT_TIMEOUT, retries = MAX_RETRIES, name = "request" } = {}) {
  let attempt = 0;
  let lastErr = null;
  while (attempt <= retries) {
    attempt++;
    const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error("Request timed out")), timeout));
    try {
      const start = Date.now();
      const fetchPromise = withConcurrencyLimit(() => fetch(url, opts));
      const res = await Promise.race([fetchPromise, timeoutPromise]);
      const latency = Date.now() - start;
      let rawText = "";
      try {
        rawText = await res.text();
      } catch (e) {
        rawText = "";
      }
      let parsed = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch (e) {
        parsed = null;
      }
      if (res.ok) {
        return { status: res.status, json: parsed, rawText, latency };
      }
      const status = res.status;
      const isTransient = status === 429 || status === 502 || status === 503 || status === 504;
      const info = { status, rawText, json: parsed, latency };
      if (!isTransient) {
        const err = new Error(`${name} failed HTTP ${status}`);
        err.info = info;
        throw err;
      }
      lastErr = new Error(`${name} transient HTTP ${status}`);
      lastErr.info = info;
      if (attempt > retries) throw lastErr;
      const backoff = jitter(BASE_BACKOFF_MS * Math.pow(2, attempt - 1));
      await sleep(backoff);
      continue;
    } catch (err) {
      lastErr = err;
      if (attempt > retries) throw err;
      const backoff = jitter(BASE_BACKOFF_MS * Math.pow(2, attempt - 1));
      await sleep(backoff);
      continue;
    }
  }
  throw lastErr || new Error("requestWithRetries failed");
}

async function hfApiFetch(inputs, maxRetries = 3) {
  if (!EMBEDDING_MODEL_API) throw new Error("Missing EMBEDDING_MODEL_API config");
  const body = JSON.stringify({ inputs });
  const headers = { ...HF_AUTH_HEADER, "Content-Type": "application/json" };
  const res = await requestWithRetries(EMBEDDING_MODEL_API, { method: "POST", headers, body }, { retries: maxRetries, name: "hfApiFetch" });
  if (res.json !== null) return res.json;
  if (res.rawText) {
    try {
      return JSON.parse(res.rawText);
    } catch (e) {
      return res.rawText;
    }
  }
  return null;
}

export async function getEmbedding(text) {
  if (!text) throw new Error("getEmbedding requires text");
  const data = await hfApiFetch(text, 3);
  if (!data) throw new Error("Empty response from Hugging Face API");
  if (Array.isArray(data)) {
    if (data.length > 0 && Array.isArray(data[0]) && typeof data[0][0] === "number") {
      return data[0];
    }
    if (data.length > 0 && typeof data[0] === "number") {
      return data;
    }
    return data;
  }
  if (data.embedding && Array.isArray(data.embedding)) return data.embedding;
  if (data.embeddings && Array.isArray(data.embeddings)) return data.embeddings;
  throw new Error("Invalid embedding response format from Hugging Face API");
}

async function googleApiFetch(endpoint, body, { apiKey = GEMINI_API_KEY, timeout = DEFAULT_TIMEOUT, retries = MAX_RETRIES } = {}) {
  const keyQuery = apiKey ? `?key=${encodeURIComponent(apiKey)}` : "";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${endpoint}${keyQuery}`;
  const headers = { "Content-Type": "application/json" };
  const bodyStr = JSON.stringify(body || {});
  const res = await requestWithRetries(url, { method: "POST", headers, body: bodyStr }, { timeout, retries, name: "googleApiFetch" });
  if (res.json !== null) return res.json;
  if (res.rawText) {
    try {
      return JSON.parse(res.rawText);
    } catch (e) {
      throw Object.assign(new Error("googleApiFetch non-JSON response"), { raw: res.rawText, status: res.status });
    }
  }
  return null;
}

export async function generateContent(payload) {
  const endpoint = `${GEMINI_CHAT_MODEL}:generateContent`;
  return googleApiFetch(endpoint, payload, {});
}

export async function googleApiGenerateWithFallback(payload, fallbackModels = []) {
  const baseModel = payload.model || GEMINI_CHAT_MODEL;
  const candidates = [baseModel, ...fallbackModels.filter(m => m && m !== baseModel)];
  let lastErr = null;
  for (const model of candidates) {
    const p = { ...payload, model };
    try {
      const r = await generateContent(p);
      return r;
    } catch (err) {
      lastErr = err;
      await sleep(200 + Math.random() * 300);
      continue;
    }
  }
  throw lastErr || new Error("generateWithFallback failed");
}
