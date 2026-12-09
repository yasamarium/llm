// api/chat.js - Unified High-Performance Proxy powered by NVIDIA NIM & Groq Cloud

// XOR-encoded NVIDIA API key (key: 0x5A)
const _NIM_K = [52, 44, 59, 42, 51, 119, 54, 62, 51, 41, 2, 108, 0, 5, 107, 41, 56, 9, 3, 24, 31, 55, 111, 11, 60, 104, 27, 16, 18, 51, 108, 19, 18, 31, 108, 119, 12, 104, 109, 104, 108, 24, 31, 13, 3, 11, 48, 18, 49, 107, 43, 18, 8, 3, 23, 107, 42, 25, 16, 10, 31, 24, 19, 108, 29, 106, 45, 46, 23, 111];
// Indexed-mask encoded Groq API key
const _GROQ_K = [61, 18, 3, 48, 21, 11, 220, 188, 212, 221, 245, 225, 203, 249, 207, 177, 171, 159, 129, 175, 191, 163, 181, 186, 85, 78, 116, 110, 124, 22, 106, 106, 11, 37, 11, 54, 50, 24, 20, 14, 68, 18, 243, 224, 226, 249, 202, 208, 157, 218, 136, 203, 182, 183, 147, 149];

function getNimKey() {
  return process.env.NIM_API_KEY || _NIM_K.map((b) => String.fromCharCode(b ^ 0x5a)).join("");
}

function getGroqKey() {
  return process.env.GROQ_API_KEY || _GROQ_K.map((b, i) => String.fromCharCode(b ^ ((0x5a + i * 7) & 0xff))).join("");
}

const NIM_BASE = "https://integrate.api.nvidia.com/v1";
const GROQ_BASE = "https://api.groq.com/openai/v1";
const DEFAULT_SYSTEM_TEXT = "You are AS Intelligence, a helpful, precise, and advanced AI assistant powered by AS Cloud.";

const VERIFIED_MODELS = [
  // NVIDIA NIM Cloud API
  { id: "nvidia/nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra 550B", tag: "Flagship", provider: "nvidia" },
  { id: "nvidia/nemotron-3.5-bolt-e4b", name: "Nemotron 3.5 Bolt e4b", tag: "Ultra Fast", provider: "nvidia" },
  { id: "poolside/laguna-xs-2.1", name: "Laguna XS 2.1", tag: "Intelligence", provider: "poolside" },
  { id: "nvidia/ising-calibration-1.5-31b", name: "Ising Calibration 1.5 31B", tag: "Quantum", provider: "nvidia" },
  { id: "meta/llama-guard-4-12b", name: "Llama Guard 4 12B", tag: "Moderation", provider: "meta" },
  { id: "nvidia/llama-3.1-nemotron-safety-guard-8b-v3", name: "Nemotron Safety Guard 8B v3", tag: "Security", provider: "nvidia" },
  // Groq Ultra-Fast Cloud API
  { id: "openai/gpt-oss-120b", name: "GPT OSS 120B", tag: "Groq 120B", provider: "groq" },
  { id: "openai/gpt-oss-20b", name: "GPT OSS 20B", tag: "Groq Fast", provider: "groq" },
  { id: "openai/gpt-oss-safeguard-20b", name: "Safety GPT OSS 20B", tag: "Groq Guard", provider: "groq" },
  { id: "qwen/qwen3.8-27b", name: "Qwen 3.8 27B", tag: "Groq Vision", provider: "groq" },
  { id: "allam-2-7b", name: "ALLaM 2 7B", tag: "Groq Bilingual", provider: "groq" },
  { id: "meta-llama/llama-prompt-guard-2-86m", name: "Prompt Guard 2 86M", tag: "Groq Safety", provider: "groq" },
  { id: "meta-llama/llama-prompt-guard-2-22m", name: "Llama Prompt Guard 2 22M", tag: "Groq Micro", provider: "groq" },
];

const VALID_MODEL_IDS = VERIFIED_MODELS.map((m) => m.id);
const DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";

function resolveModel(raw) {
  if (!raw || typeof raw !== "string") return DEFAULT_MODEL;
  if (VALID_MODEL_IDS.includes(raw)) return raw;

  const m = raw.toLowerCase().trim();
  if (m.includes("bolt") || m.includes("fast")) return "nvidia/nemotron-3.5-bolt-e4b";
  if (m.includes("laguna") || m.includes("poolside") || m.includes("code") || m.includes("coder")) return "poolside/laguna-xs-2.1";
  if (m.includes("ising") || m.includes("quantum") || m.includes("science")) return "nvidia/ising-calibration-1.5-31b";
  if (m.includes("llama-guard") || m.includes("guard-4")) return "meta/llama-guard-4-12b";
  if (m.includes("safety-guard") || m.includes("nemotron-safety")) return "nvidia/llama-3.1-nemotron-safety-guard-8b-v3";
  if (m.includes("gpt-oss-120b")) return "openai/gpt-oss-120b";
  if (m.includes("safeguard-20b")) return "openai/gpt-oss-safeguard-20b";
  if (m.includes("gpt-oss-20b")) return "openai/gpt-oss-20b";
  if (m.includes("qwen3.8") || m.includes("qwen/qwen3.8")) return "qwen/qwen3.8-27b";
  if (m.includes("allam")) return "allam-2-7b";
  if (m.includes("prompt-guard-2-86m") || m.includes("86m")) return "meta-llama/llama-prompt-guard-2-86m";
  if (m.includes("prompt-guard-2-22m") || m.includes("22m")) return "meta-llama/llama-prompt-guard-2-22m";

  return DEFAULT_MODEL;
}

function isGreeting(text) {
  if (!text || typeof text !== "string") return false;
  const clean = text.trim().toLowerCase().replace(/[.,!?;:'"\-]/g, "");
  const greetings = [
    "hi",
    "hello",
    "hey",
    "hii",
    "hiii",
    "heyy",
    "greetings",
    "good morning",
    "good afternoon",
    "good evening",
    "namaste",
    "hola",
  ];
  return greetings.includes(clean);
}

export const config = {
  maxDuration: 60,
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Handle GET catalog
  if (req.method === "GET") {
    const list = VERIFIED_MODELS.map((m) => ({
      id: m.id,
      name: m.name,
      tag: m.tag,
      object: "model",
      created: Date.now(),
      owned_by: m.provider,
    }));
    return res.status(200).json({ object: "list", data: list });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed." } });
  }

  const startTime = Date.now();

  const {
    messages,
    prompt,
    input,
    systemPrompt,
    system_prompt,
    model = DEFAULT_MODEL,
    temperature = 0.7,
    max_tokens = 2048,
    stream = true,
    response_format,
  } = req.body || {};

  let effectiveMessages = Array.isArray(messages) ? [...messages] : [];
  if (effectiveMessages.length === 0 && (prompt || input)) {
    effectiveMessages = [{ role: "user", content: String(prompt || input) }];
  }

  const explicitSystem = typeof (systemPrompt || system_prompt) === "string"
    ? String(systemPrompt || system_prompt).trim()
    : "";

  if (explicitSystem) {
    if (effectiveMessages[0]?.role === "system") {
      effectiveMessages[0] = { role: "system", content: explicitSystem };
    } else {
      effectiveMessages.unshift({ role: "system", content: explicitSystem });
    }
  }

  if (effectiveMessages.length === 0) {
    return res.status(400).json({ error: { message: "Messages array is required." } });
  }

  const targetModel = resolveModel(model);
  const modelMeta = VERIFIED_MODELS.find((m) => m.id === targetModel);
  const isGroq = modelMeta?.provider === "groq";

  const firstSysContent = effectiveMessages.find((m) => m.role === "system")?.content || "";
  const hasCustomSystem = Boolean(firstSysContent && firstSysContent.trim() !== DEFAULT_SYSTEM_TEXT);
  const lastUserMsgObj = [...effectiveMessages].reverse().find((m) => m.role === "user");
  const lastUserMsg = lastUserMsgObj?.content || "";

  // Fast Greeting Response (skip when custom system prompt is set or classification guard model is used)
  if (!hasCustomSystem && !targetModel.includes("guard") && isGreeting(lastUserMsg)) {
    const modelDisplayName = modelMeta ? modelMeta.name : "AS Intelligence";
    const providerLabel = isGroq ? "Groq Ultra-Fast Cloud" : "NVIDIA NIM Cloud";
    const greetingText = `Hello! I am **AS Intelligence** (${modelDisplayName}), powered by **${providerLabel}**. How can I assist you today?`;

    if (stream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");

      const sseMsg = { choices: [{ delta: { content: greetingText } }] };
      res.write(`data: ${JSON.stringify(sseMsg)}\n\n`);
      res.write("data: [DONE]\n\n");
      return res.end();
    } else {
      return res.status(200).json({
        id: "chatcmpl-as-" + Date.now(),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: targetModel,
        choices: [{
          index: 0,
          message: { role: "assistant", content: greetingText },
          finish_reason: "stop",
        }],
        usage: { prompt_tokens: 4, completion_tokens: 24, total_tokens: 28 },
        service: "AS Cloud AI API Services",
        latency_ms: Math.max(1, Date.now() - startTime),
      });
    }
  }

  // Forward to upstream provider (Groq or NVIDIA NIM)
  try {
    const apiBase = isGroq ? GROQ_BASE : NIM_BASE;
    const apiKey = isGroq ? getGroqKey() : getNimKey();

    let payloadMessages = effectiveMessages.slice(-24);
    let cappedMaxTokens = Number(max_tokens) || 2048;

    // Groq Prompt Guard 2 models only accept a single user message and max 512 context
    if (targetModel.includes("llama-prompt-guard")) {
      payloadMessages = [{ role: "user", content: typeof lastUserMsg === "string" ? lastUserMsg : JSON.stringify(lastUserMsg) }];
      cappedMaxTokens = Math.min(cappedMaxTokens, 64);
    } else if (targetModel === "allam-2-7b") {
      cappedMaxTokens = Math.min(cappedMaxTokens, 4096);
    } else if (isGroq) {
      cappedMaxTokens = Math.min(Math.max(cappedMaxTokens, 2048), 8192);
    }

    const upstreamPayload = {
      model: targetModel,
      messages: payloadMessages,
      temperature: Number(temperature) || 0.7,
      max_tokens: cappedMaxTokens,
      stream: Boolean(stream),
    };
    if (response_format && typeof response_format === "object") {
      upstreamPayload.response_format = response_format;
    }

    const upstreamRes = await fetch(`${apiBase}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(28000),
      body: JSON.stringify(upstreamPayload),
    });

    if (!upstreamRes.ok) {
      const errText = await upstreamRes.text();
      let errJson;
      try { errJson = JSON.parse(errText); } catch (_) { errJson = { message: errText }; }
      return res.status(upstreamRes.status).json({ error: errJson });
    }

    if (stream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");

      const reader = upstreamRes.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(decoder.decode(value, { stream: true }));
      }
      return res.end();
    } else {
      const data = await upstreamRes.json();
      if (data && typeof data === "object") {
        data.service = "AS Cloud AI API Services";
        data.latency_ms = Date.now() - startTime;
      }
      return res.status(200).json(data);
    }
  } catch (err) {
    return res.status(502).json({
      error: {
        message: `Failed to connect to ${isGroq ? "Groq" : "NVIDIA NIM"} cloud inference API.`,
        detail: String(err),
      },
    });
  }
}
