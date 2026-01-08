import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import {
  pineconeIndex,
  getEmbedding,
  generateContent
} from "./ai-clients.js";
import { getProductsByIds } from "./mock-product-db.js";

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = [
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error("CORS not allowed"));
    },
  })
);

app.use(express.json({ limit: "25mb" }));
app.use(morgan("dev"));

function respondError(res, status, msg) {
  return res
    .status(status)
    .json({ ok: false, error: typeof msg === "string" ? msg : JSON.stringify(msg) });
}

function formatHistoryForGemini(history) {
  const valid_history = history.filter(msg => msg.text && msg.text !== "...");
  return valid_history.map(msg => ({
    role: msg.sender === "user" ? "user" : "model",
    parts: [{ text: msg.text }]
  }));
}

const SYSTEM_PROMPT = `You are PetPal, a friendly, knowledgeable, and professional virtual pet assistant for the e-commerce store 'Pettry'.

Your goal is to help users find products and answer questions.

You must write in clear, natural paragraphs. Do not use markdown or asterisks.

You have the following tools:

1. 'search_product_database': Use this when the user asks for a product, recommendations, or items.
2. 'add_item_to_cart': Use this *only* when the user explicitly asks to add a *specific* product to their cart (for example: "Add the orthopedic dog bed to my cart").
3. 'redirect_to_checkout': Use this *only* when the user says "checkout", "buy now", or similar.
4. 'show_product_cards': Use this when you want to show products.
5. 'show_add_pet_card': Use this if the analyzed pet type is new.

When adding to cart, you must provide both the product name and product_id from the shown recommendations.

Be concise, friendly, and never assume the product ID if you don’t have it. Ask the user which product they meant first.`;


const RAG_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "search_product_database",
        description: "Searches the product database for items based on a user's query.",
        parameters: {
          type: "OBJECT",
          properties: { search_query: { type: "STRING" } },
          required: ["search_query"]
        },
      },
      {
        name: "add_item_to_cart",
        description: "Adds a specific product to the user's shopping cart. The product must already have been shown to the user.",
        parameters: {
          type: "OBJECT",
          properties: {
            product_id: { type: "STRING" },
            product_name: { type: "STRING" }
          },
          required: ["product_id", "product_name"]
        },
      },
      {
        name: "show_product_cards",
        description: "Displays product recommendation cards to the user in the UI.",
        parameters: {
          type: "OBJECT",
          properties: {
            products: { type: "ARRAY", items: { type: "OBJECT" } }
          },
          required: ["products"]
        },
      },
      {
        name: "redirect_to_checkout",
        description: "Redirects the user to the checkout or login page.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "show_add_pet_card",
        description: "Asks the user if they want to add a newly detected pet to their profile.",
        parameters: {
          type: "OBJECT",
          properties: {
            newPet: { type: "OBJECT" }
          },
          required: ["newPet"]
        },
      }
    ]
  }
];

app.get("/health", (req, res) => {
  res.json({ ok: true, status: "assistant-proxy alive" });
});

app.post("/analyze-pet", async (req, res) => {
  try {
    const { image: base64Image, initialPetDetails = [] } = req.body;
    if (!base64Image) {
      return respondError(res, 400, "image (Base64 string) is required");
    }

    const parts = base64Image.split(",");
    const mimeTypeMatch = parts[0].match(/:(.*?);/);
    const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/jpeg";
    const b64 = parts[1];

    const petAnalysisTool = {
      functionDeclarations: [
        {
          name: "analyze_pet",
          description: "Analyze a pet photo and return both friendly message and structured details",
          parameters: {
            type: "object",
            properties: {
              friendlyMessage: { type: "string" },
              petDetails: { 
                type: "object",
                properties: {
                  type: { type: "string" },
                  breed: { type: "string" },
                  age: { type: "string" },
                  size: { type: "string" },
                  health: { type: "string" },
                  characteristics: { type: "array", items: { type: "string" } }
                },
                required: ["type", "breed", "age", "size", "health"]
              }
            },
            required: ["friendlyMessage", "petDetails"]
          },
        }
      ]
    };

    const payload = {
      contents: [
        {
          parts: [
            { text: "You are an expert pet analyst. Look at this image and call the 'analyze_pet' tool with the pet's details. You must call this tool." },
            { inlineData: { mimeType: mimeType, data: b64 } }
          ]
        }
      ],
      tools: [petAnalysisTool],
      toolConfig: {
        functionCallingConfig: {
          mode: "ANY",
          allowedFunctionNames: ["analyze_pet"]
        }
      },
    };
    
    const raw = await generateContent(payload);
    const functionCall = raw.candidates?.[0]?.content?.parts?.[0]?.functionCall;
    
    if (!functionCall || functionCall.name !== 'analyze_pet' || !functionCall.args) {
      console.error("Gemini /analyze-pet error: No function call returned.", JSON.stringify(raw, null, 2));
      const reply = raw.candidates?.[0]?.content?.parts?.[0]?.text || "I'm not sure what to make of that image, but I'm here to chat!";
      return res.json({ ok: true, analysis: reply, petDetails: null });
    }

    const { friendlyMessage, petDetails: newPetDetails } = functionCall.args;

    // normalize types if present
    const savedPetTypes = (initialPetDetails || []).map(pet => (pet.type || "").toLowerCase());
    const newPetType = (newPetDetails.type || "").toLowerCase();

    // If user has saved pets and the new pet type isn't in saved list, return a tool call
    if (initialPetDetails.length > 0 && newPetType && !savedPetTypes.includes(newPetType)) {

      // Return the function call as a tool_call so frontend can render the add-pet card
      return res.json({
        ok: true,
        analysis: friendlyMessage || `I detected a ${newPetDetails.type}.`,
        petDetails: null,
        tool_calls: [
          {
            name: "show_add_pet_card",
            args: { newPet: newPetDetails }
          }
        ]
      });

    } else {
      // otherwise return analysis + pet details
      return res.json({
        ok: true,
        analysis: friendlyMessage,
        petDetails: newPetDetails,
      });
    }

  } catch (err) {
    console.error("Proxy /analyze-pet error:", err);
    return respondError(res, 500, err.message || "Internal proxy error");
  }
});

// Replace the existing /chat handler in assistant-proxy/server.js with this block
app.post("/chat", async (req, res) => {
  try {
    const { petDetails, history = [], message } = req.body || {};

    // Validate
    if (!history || !Array.isArray(history) || history.length === 0) {
      return respondError(res, 400, "history is required for chat");
    }

    // Step 1: Attempt to fetch user's saved pets from your backend /api/chat-context
    // Use the same Authorization header the frontend provided (if present).
    let savedPets = [];
    let chatContextUser = null;
    try {
      const authHeader = (req.headers.authorization || "").trim();
      if (authHeader) {
        // adapt backend host if needed; your frontend CHAT_CONFIG.apiBase is typically http://localhost:5000
        const BACKEND_API_BASE = process.env.BACKEND_API_BASE || "http://localhost:5000";
        const ctxResp = await fetch(`${BACKEND_API_BASE.replace(/\/$/, "")}/api/chat-context`, {
          method: "GET",
          headers: {
            "Authorization": authHeader,
            "Content-Type": "application/json",
          },
        });

        if (ctxResp && ctxResp.ok) {
          const ctxJson = await ctxResp.json().catch(() => null);
          if (ctxJson) {
            // tries multiple field names for compatibility
            savedPets = ctxJson.pets || ctxJson.items || ctxJson.pets_list || [];
            chatContextUser = ctxJson.user || null;
          }
        } else {
          // non-fatal: log and continue without savedPets
          console.warn("assistant-proxy: /chat - chat-context fetch returned", ctxResp && ctxResp.status);
        }
      } else {
        // no auth header — will act as guest
      }
    } catch (err) {
      console.warn("assistant-proxy: failed to fetch chat-context (non-fatal)", err);
      savedPets = [];
    }

    // Step 2: Build compact pet-summary for the system prompt (human readable)
    let petSummary = "";
    if (Array.isArray(savedPets) && savedPets.length > 0) {
      const lines = savedPets.map((p) => {
        // normalize fields
        const name = p.name || p.pet_name || p.pet_type || "Unnamed";
        const type = p.pet_type || p.type || "";
        const breed = p.breed || "";
        const age = p.age || p.age_years || "";
        const weight = p.weight ? `${p.weight}` : "";
        const extras = [];
        if (breed) extras.push(`breed: ${breed}`);
        if (age) extras.push(`age: ${age}`);
        if (weight) extras.push(`weight: ${weight}`);
        if (p.medical_conditions) extras.push(`medical_conditions: ${p.medical_conditions}`);
        if (p.dietary_restrictions) extras.push(`dietary_restrictions: ${p.dietary_restrictions}`);
        const extrasStr = extras.length ? ` (${extras.join("; ")})` : "";
        return `- ${type ? `${type}` : "Pet"} named ${name}${extrasStr}`;
      });
      petSummary = `User has these saved pets in their profile:\n${lines.join("\n")}\n\nUse this information only when relevant.`;
    } else {
      petSummary = "User has no saved pets in their profile (or this request could not fetch them).";
    }

    // Step 3: Make clear instruction that FRONTEND petDetails are authoritative for current session
    const frontendPetDetails = petDetails ? JSON.stringify(petDetails).slice(0, 2000) : "null";
    const petDetailsNote = `IMPORTANT: In addition to the saved profile above, the frontend also provided 'petDetails' for the current session. Do NOT overwrite or replace the frontend-provided 'petDetails'. Use the frontend 'petDetails' exactly as provided for any reasoning about the current session or the currently discussed pet.`;

    // Step 4: Final systemInstruction - append petSummary and the note to existing SYSTEM_PROMPT
    const combinedSystemInstruction = {
      parts: [
        {
          text: `${SYSTEM_PROMPT}\n\n${petSummary}\n\n${petDetailsNote}`
        }
      ]
    };

    // Step 5: Prepare payload for generateContent exactly as before, but with updated systemInstruction
    const geminiHistory = formatHistoryForGemini(history);
    const lastUserMessage = geminiHistory.pop();

    const payload = {
      contents: [...geminiHistory, lastUserMessage],
      tools: RAG_TOOLS,
      systemInstruction: combinedSystemInstruction
    };

    // Step 6: call your LLM proxy (generateContent) as before
    let raw = await generateContent(payload);
    let response = raw.candidates[0];

    // Step 7: If the model asked to call search_product_database, handle it (same logic you had)
    const functionCalls = response.content.parts.filter(p => p.functionCall).map(p => p.functionCall);
    if (functionCalls.length > 0) {
      const searchCall = functionCalls.find(call => call.name === "search_product_database");
      if (searchCall) {
        const { search_query } = searchCall.args || {};
        const query_vector = await getEmbedding(search_query);

        const pineconeResponse = await pineconeIndex.query({
          vector: query_vector,
          topK: 3,
          includeMetadata: true,
        });

        const productIds = pineconeResponse.matches.map(match => match.id);
        const products = await getProductsByIds(productIds);

        // Build a functionResponsePart to feed products back to the model and re-run
        const functionResponsePart = {
          role: "function",
          parts: [
            {
              functionResponse: {
                name: "search_product_database",
                response: { products: products }
              }
            }
          ]
        };

        const newPayload = {
          ...payload,
          contents: [
            ...payload.contents,
            response.content,
            functionResponsePart
          ]
        };

        raw = await generateContent(newPayload);
        response = raw.candidates[0];
      }
    }

    // Step 8: Extract final text & tool calls (unchanged)
    const finalParts = response.content.parts;
    const textReply = finalParts.find(part => part.text)?.text || null;
    const toolCalls = finalParts
      .filter(part => part.functionCall)
      .map(part => part.functionCall);

    const finalResponse = {
      ok: true,
      reply: textReply,
      tool_calls: toolCalls
    };

    return res.json(finalResponse);

  } catch (err) {
    console.error("Proxy /chat error:", err);
    return respondError(res, 500, err.message || "Internal proxy error");
  }
});

app.listen(PORT, () => {
  console.log(`[assistant-proxy] running on http://localhost:${PORT}`);
});
