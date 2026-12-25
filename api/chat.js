// api/chat.js - Unified High-Performance Proxy powered by NVIDIA NIM & ASCloud

// XOR-encoded NVIDIA API key (key: 0x5A)
const _NIM_K = [52, 44, 59, 42, 51, 119, 54, 62, 51, 41, 2, 108, 0, 5, 107, 41, 56, 9, 3, 24, 31, 55, 111, 11, 60, 104, 27, 16, 18, 51, 108, 19, 18, 31, 108, 119, 12, 104, 109, 104, 108, 24, 31, 13, 3, 11, 48, 18, 49, 107, 43, 18, 8, 3, 23, 107, 42, 25, 16, 10, 31, 24, 19, 108, 29, 106, 45, 46, 23, 111];
// Indexed-mask encoded ASCloud key pool (env GROQ_API_KEYS / GROQ_API_KEY / GROQ_API_KEY_2 supported)
const _GROQ_KEYS = [
  [61, 18, 3, 48, 21, 11, 220, 188, 212, 221, 245, 225, 203, 249, 207, 177, 171, 159, 129, 175, 191, 163, 181, 186, 85, 78, 116, 110, 124, 22, 106, 106, 11, 37, 11, 54, 50, 24, 20, 14, 68, 18, 243, 224, 226, 249, 202, 208, 157, 218, 136, 203, 182, 183, 147, 149],
  [61, 18, 3, 48, 46, 25, 235, 223, 234, 234, 211, 146, 215, 128, 203, 241, 128, 164, 180, 234, 171, 130, 131, 186, 85, 78, 116, 110, 124, 22, 106, 106, 74, 7, 50, 2, 60, 30, 54, 34, 58, 60, 241, 204, 202, 226, 214, 145, 233, 217, 225, 254, 180, 180, 228, 191],
];

const _groqCooldown = new Map();
let _groqRR = 0;

function decodeGroqMask(arr) {
  return arr.map((b, i) => String.fromCharCode(b ^ ((0x5a + i * 7) & 0xff))).join("");
}

function getNimKey() {
  return process.env.NIM_API_KEY || _NIM_K.map((b) => String.fromCharCode(b ^ 0x5a)).join("");
}

export function getGroqKeys() {
  const envList = String(process.env.GROQ_API_KEYS || "")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const primaries = [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_2,
    ...envList,
    ..._GROQ_KEYS.map(decodeGroqMask),
  ].filter((k) => typeof k === "string" && k.trim().length > 10);
  return Array.from(new Set(primaries.map((k) => k.trim())));
}

function getOrderedGroqKeys() {
  const keys = getGroqKeys();
  if (keys.length <= 1) return keys;
  const start = (_groqRR++) % keys.length;
  const rotated = [...keys.slice(start), ...keys.slice(0, start)];
  const now = Date.now();
  const ready = rotated.filter((k) => (_groqCooldown.get(k) || 0) <= now);
  const cooling = rotated.filter((k) => (_groqCooldown.get(k) || 0) > now);
  return [...ready, ...cooling];
}

export function getGroqKey() {
  return getOrderedGroqKeys()[0] || "";
}

export async function groqFetch(path, { method = "POST", headers = {}, body = undefined, timeoutMs = 28000 } = {}) {
  const keys = getOrderedGroqKeys();
  if (!keys.length) throw new Error("No ASCloud API keys configured.");
  let lastRes = null;
  let lastErr = null;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    try {
      const res = await fetch(`${GROQ_BASE}${path}`, {
        method,
        headers: {
          ...headers,
          Authorization: `Bearer ${key}`,
        },
        signal: AbortSignal.timeout(timeoutMs),
        body,
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403 && res.status !== 429)) {
        _groqCooldown.delete(key);
        return res;
      }
      if (res.status === 429) {
        const ra = parseFloat(res.headers.get("retry-after") || "0");
        const cdMs = ra > 0 ? Math.min(Math.max(ra * 1000, 3000), 30000) : 12000;
        _groqCooldown.set(key, Date.now() + cdMs);
      } else if (res.status === 401 || res.status === 403) {
        _groqCooldown.set(key, Date.now() + 300000);
      } else {
        _groqCooldown.set(key, Date.now() + 5000);
      }
      lastRes = res;
    } catch (err) {
      _groqCooldown.set(key, Date.now() + 5000);
      lastErr = err;
    }
  }
  if (lastRes) return lastRes;
  throw lastErr || new Error("All ASCloud API keys failed.");
}

const NIM_BASE = "https://integrate.api.nvidia.com/v1";
export const GROQ_BASE = "https://api.groq.com/openai/v1";
const DEFAULT_SYSTEM_TEXT = "You are AS Intelligence, a helpful, precise, and advanced AI assistant powered by AS Cloud.";

const VERIFIED_MODELS = [
  // NVIDIA NIM Cloud API
  { id: "nvidia/nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra 550B", tag: "Flagship", provider: "nvidia" },
  { id: "nvidia/nemotron-3.5-bolt-e4b", name: "Nemotron 3.5 Bolt e4b", tag: "Ultra Fast", provider: "nvidia" },
  { id: "poolside/laguna-xs-2.1", name: "Laguna XS 2.1", tag: "Intelligence", provider: "poolside" },
  { id: "nvidia/ising-calibration-1.5-31b", name: "Ising Calibration 1.5 31B", tag: "Quantum", provider: "nvidia" },
  { id: "meta/llama-guard-4-12b", name: "Llama Guard 4 12B", tag: "Moderation", provider: "meta" },
  { id: "nvidia/llama-3.1-nemotron-safety-guard-8b-v3", name: "Nemotron Safety Guard 8B v3", tag: "Security", provider: "nvidia" },
  // ASCloud Ultra-Fast API
  { id: "openai/gpt-oss-120b", name: "GPT OSS 120B", tag: "ASCloud 120B", provider: "groq" },
  { id: "openai/gpt-oss-20b", name: "GPT OSS 20B", tag: "ASCloud Fast", provider: "groq" },
  { id: "qwen/qwen3.8-27b", name: "Qwen 3.8 27B", tag: "ASCloud Vision", provider: "groq" },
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
  if (m.includes("gpt-oss-20b")) return "openai/gpt-oss-20b";
  if (m.includes("qwen3.8") || m.includes("qwen/qwen3.8")) return "qwen/qwen3.8-27b";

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
      owned_by: m.provider === "groq" ? "ascloud" : m.provider,
    }));
    return res.status(200).json({ object: "list", data: list });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed." } });
  }

  const action = String(req.query?.action || req.body?.action || "").trim();

  // ---------------------------------------------------------------------------
  // IQ Test Generator (20 Fresh MCQ Questions incl. Visual Specs via Groq)
  // ---------------------------------------------------------------------------
  if (action === "iq_generate") {
    const rawAge = Number(req.body?.age || 20);
    const age = Number.isFinite(rawAge) ? Math.min(99, Math.max(5, Math.round(rawAge))) : 20;
    const seed = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const ageTier =
      age < 13 ? `child/pre-teen (age ${age}, clear concrete patterns & foundational logic)` :
      age < 18 ? `teenager (age ${age}, standardized Raven-style matrices & high-school quantitative logic)` :
      age <= 45 ? `adult (age ${age}, rigorous Mensa-grade Raven matrices, multi-step sequences & formal deduction)` :
      `mature adult (age ${age}, rigorous fluid & crystal reasoning calibrated for age ${age})`;

    const systemInstruction = `You are a strict psychometric test author. Generate EXACTLY 20 brand-new, unambiguous, 4-option multiple-choice IQ questions calibrated for a ${ageTier}. Random seed: ${seed}.
Return ONLY valid JSON: { "questions": [ ...20 items... ] }.

Distribution across the 20 questions:
- 7 Visual Pattern questions (categories: "Visual Matrix" or "Spatial Reasoning") using our structured "visual" JSON renderer:
  1) "matrix_3x3": { "type": "matrix_3x3", "cells": [8 cell objects + null at index 8] } AND "optionVisuals": [4 cell objects matching options A..D]. Each cell object: { "shape": "circle"|"square"|"triangle"|"diamond"|"hex"|"cross"|"star", "fill": "solid"|"outline"|"striped", "rot": 0|45|90|135|180|270, "count": 1|2|3|4, "dot": true|false }.
  2) "sequence": { "type": "sequence", "steps": [4 cell objects] } AND "optionVisuals": [4 cell objects].
  3) "grid_pattern": { "type": "grid_pattern", "grids": [3 arrays of 9 binary ints (0 or 1) representing 3x3 dot grids] } AND "optionVisuals": [4 arrays of 9 binary ints].
  4) "odd_one_out": { "type": "odd_one_out", "items": [4 cell objects corresponding to options A, B, C, D] }.
  IMPORTANT: For visual questions, the rule MUST be 100% mathematically/geometrically deterministic (row-wise XOR, rotation +90deg per step, count progression +1 within 1..4, fill cycle solid->outline->striped).
  STRICT UNIQUENESS RULES:
  - "count" MUST ONLY be 1, 2, 3, or 4 (NEVER 5, 6, 8, 16, etc.).
  - ALL 4 options ("options" and "optionVisuals") MUST be 100% visually and textually distinct. NEVER make two options look identical (e.g. do NOT differentiate options by rotating a circle, and do NOT repeat the same shape+fill+count+dot). There must be ONLY ONE unambiguous right answer.
- 5 "Numerical Logic" questions (multi-step sequences, primes, squares/cubes, interleaved patterns, algebraic grids; visual: null).
- 4 "Deductive Reasoning" questions (syllogisms, truth-tellers/liars, ordering constraints, formal logic; visual: null).
- 4 "Abstract Analogy" questions (conceptual & structural analogies; visual: null).

Each item MUST have:
{
  "id": 1..20,
  "category": "Visual Matrix" | "Spatial Reasoning" | "Numerical Logic" | "Deductive Reasoning" | "Abstract Analogy",
  "difficulty": 1..5,
  "question": "Clear concise question prompt",
  "visual": null | { ...visual spec... },
  "optionVisuals": null | [4 visual items for A,B,C,D],
  "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
  "correctIndex": 0 | 1 | 2 | 3,
  "explanation": "1-2 sentence exact logical proof"
}`;

    const modelsToTry = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
    let questions = [];

    for (const mId of modelsToTry) {
      try {
        const gRes = await groqFetch("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          timeoutMs: 45000,
          body: JSON.stringify({
            model: mId,
            response_format: { type: "json_object" },
            temperature: 0.85,
            max_tokens: 7500,
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: `Generate 20 fresh IQ questions for age ${age}. Seed: ${seed}` },
            ],
          }),
        });
        if (!gRes.ok) continue;
        const gData = await gRes.json();
        const rawText = gData?.choices?.[0]?.message?.content || "";
        const parsed = JSON.parse(rawText);
        const visualRenderKey = (cell) => {
          if (!cell) return "null";
          if (Array.isArray(cell)) return "g:" + cell.slice(0, 9).map((v) => (v ? 1 : 0)).join("");
          const shape = String(cell.shape || "circle");
          const fill = String(cell.fill || "outline");
          const count = Math.min(9, Math.max(1, Number(cell.count) || 1));
          const dot = Boolean(cell.dot) ? 1 : 0;
          let rot = ((Number(cell.rot) || 0) % 360 + 360) % 360;
          if (fill === "striped") rot = rot % 180;
          else if (count === 1) {
            if (shape === "circle") rot = 0;
            else if (shape === "square" || shape === "cross") rot = rot % 90;
            else if (shape === "diamond") rot = rot % 180;
            else if (shape === "hex") rot = rot % 60;
          } else if (count === 2) rot = rot % 180;
          else if (count === 4) rot = rot % 90;
          return `${shape}|${fill}|${count}|${dot}|${rot}`;
        };

        const dedupeVisuals = (arr, correctIdx) => {
          if (!Array.isArray(arr) || arr.length !== 4) return arr;
          const shapesPool = ["triangle", "square", "diamond", "hex", "cross", "star", "circle"];
          const fillsPool = ["solid", "outline", "striped"];
          const out = arr.map((x) => (Array.isArray(x) ? [...x] : x ? { ...x } : x));
          const used = new Set([visualRenderKey(out[correctIdx])]);
          for (let i = 0; i < 4; i++) {
            if (i === correctIdx) continue;
            let k = visualRenderKey(out[i]);
            if (!used.has(k)) {
              used.add(k);
              continue;
            }
            if (Array.isArray(out[i])) {
              for (let bit = 0; bit < 9 && used.has(k); bit++) {
                const cand = [...out[i]];
                cand[bit] = cand[bit] ? 0 : 1;
                const ck = visualRenderKey(cand);
                if (!used.has(ck)) {
                  out[i] = cand;
                  k = ck;
                }
              }
            } else if (out[i] && typeof out[i] === "object") {
              outer: for (const f of fillsPool) {
                for (const c of [1, 2, 3, 4]) {
                  for (const sh of shapesPool) {
                    for (const d of [false, true]) {
                      const cand = { ...out[i], fill: f, count: c, shape: sh, dot: d };
                      const ck = visualRenderKey(cand);
                      if (!used.has(ck)) {
                        out[i] = cand;
                        k = ck;
                        break outer;
                      }
                    }
                  }
                }
              }
            }
            used.add(k);
          }
          return out;
        };

        const list = Array.isArray(parsed?.questions) ? parsed.questions : [];
        const valid = list
          .filter((q) => {
            if (
              !q ||
              typeof q.question !== "string" ||
              !Array.isArray(q.options) ||
              q.options.length !== 4 ||
              !Number.isInteger(q.correctIndex) ||
              q.correctIndex < 0 ||
              q.correctIndex > 3
            ) {
              return false;
            }
            const hasVisualOpts =
              (Array.isArray(q.optionVisuals) && q.optionVisuals.length === 4) ||
              (q.visual?.type === "odd_one_out" && Array.isArray(q.visual.items) && q.visual.items.length === 4);
            if (!hasVisualOpts) {
              const normOpts = q.options.map((o) => String(o).trim().toLowerCase());
              if (new Set(normOpts).size !== 4) return false;
            }
            return true;
          })
          .map((q) => {
            if (Array.isArray(q.optionVisuals) && q.optionVisuals.length === 4) {
              q.optionVisuals = dedupeVisuals(q.optionVisuals, q.correctIndex);
            }
            if (q.visual?.type === "odd_one_out" && Array.isArray(q.visual.items) && q.visual.items.length === 4) {
              q.visual.items = dedupeVisuals(q.visual.items, q.correctIndex);
            }
            return q;
          });
        if (valid.length >= 15) {
          questions = valid.slice(0, 20);
          break;
        }
      } catch (_) {}
    }

    if (questions.length < 15) {
      return res.status(502).json({ error: { message: "Could not generate a complete 20-question IQ test right now. Please try again." } });
    }

    // If Groq returned 15-19 valid questions, top up cleanly to exactly 20 with deterministic fresh visual/numeric items
    const shapes = ["circle", "square", "triangle", "diamond", "hex", "cross", "star"];
    const fills = ["solid", "outline", "striped"];
    while (questions.length < 20) {
      const idx = questions.length;
      const baseRot = (idx * 90) % 360;
      const s = shapes[idx % shapes.length];
      const f = fills[idx % fills.length];
      if (idx % 2 === 0) {
        const steps = [0, 1, 2, 3].map((k) => ({ shape: s, fill: f, rot: (baseRot + k * 90) % 360, count: 1, dot: k % 2 === 0 }));
        const ansRot = (baseRot + 4 * 90) % 360;
        const ansObj = { shape: s, fill: f, rot: ansRot, count: 1, dot: true };
        const d1 = { shape: s, fill: fills[(idx + 1) % 3], rot: (ansRot + 90) % 360, count: 1, dot: false };
        const d2 = { shape: s, fill: f, rot: (ansRot + 180) % 360, count: 2, dot: true };
        const d3 = { shape: shapes[(idx + 2) % shapes.length], fill: f, rot: ansRot, count: 1, dot: false };
        questions.push({
          id: idx + 1,
          category: "Visual Matrix",
          difficulty: 3,
          question: "Which figure completes the visual sequence?",
          visual: { type: "sequence", steps },
          optionVisuals: [d1, ansObj, d2, d3],
          options: ["Option A", "Option B", "Option C", "Option D"],
          correctIndex: 1,
          explanation: "The figure rotates 90° per step and toggles the center dot.",
        });
      } else {
        const a = 3 + (idx % 5);
        const seq = [1, 2, 3, 4, 5].map((n) => n * n + a);
        const ans = 36 + a;
        questions.push({
          id: idx + 1,
          category: "Numerical Logic",
          difficulty: 3,
          question: `Find the next number in the sequence: ${seq.join(", ")}, ?`,
          visual: null,
          optionVisuals: null,
          options: [String(ans - 2), String(ans), String(ans + 4), String(ans + 7)],
          correctIndex: 1,
          explanation: `Pattern is n² + ${a}; 6² + ${a} = ${ans}.`,
        });
      }
    }

    const normalized = questions.slice(0, 20).map((q, i) => ({
      id: i + 1,
      category: String(q.category || "Logical Reasoning"),
      difficulty: Math.min(5, Math.max(1, Number(q.difficulty) || 3)),
      question: q.question,
      visual: q.visual || null,
      optionVisuals: Array.isArray(q.optionVisuals) && q.optionVisuals.length === 4 ? q.optionVisuals : null,
      options: q.options.map((o) => String(o)),
      correctIndex: q.correctIndex,
      explanation: String(q.explanation || ""),
    }));

    return res.status(200).json({ success: true, age, seed, questions: normalized });
  }

  // ---------------------------------------------------------------------------
  // Brutally Honest IQ Evaluation Critique via Groq
  // ---------------------------------------------------------------------------
  if (action === "iq_evaluate") {
    const { age = 20, iq = 100, rawScore = 0, total = 20, timeSeconds = 0, breakdown = {} } = req.body || {};
    const promptText = `User completed a 20-question MCQ IQ test.
Age: ${age}
Age-Adjusted IQ Score: ${iq}
Raw Score: ${rawScore}/${total}
Time Taken: ${timeSeconds}s
Category Breakdown: ${JSON.stringify(breakdown)}

Write a brutally honest, zero-sugarcoating 3-4 sentence cognitive assessment. Do NOT flatter or inflate weak results. Directly state what the score means for age ${age}, highlight their weakest cognitive area, and give 1 concrete takeaway.`;

    try {
      const gRes = await groqFetch("/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        timeoutMs: 15000,
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          temperature: 0.5,
          max_tokens: 300,
          messages: [
            { role: "system", content: "You are a blunt, objective psychometrician. Never sugarcoat low or average scores. Never mention Groq." },
            { role: "user", content: promptText },
          ],
        }),
      });
      if (gRes.ok) {
        const d = await gRes.json();
        const verdict = d?.choices?.[0]?.message?.content?.trim();
        if (verdict) return res.status(200).json({ success: true, verdict });
      }
    } catch (_) {}

    return res.status(200).json({
      success: true,
      verdict: `At age ${age}, scoring ${rawScore}/${total} yields an age-adjusted IQ of ${iq}. Review the missed items below to see exactly where your pattern recognition or deductive rigor broke down.`,
    });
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
    const providerLabel = isGroq ? "ASCloud" : "NVIDIA NIM Cloud";
    const greetingText = `Hello! I am **${modelDisplayName}**, running on **${providerLabel}**. How can I assist you today?`;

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

    if (isGroq) {
      cappedMaxTokens = Math.min(Math.max(cappedMaxTokens, 2048), 8192);
      if (modelMeta) {
        const identityPrompt = `Identity rule: You are ${modelMeta.name} (${modelMeta.id}), hosted and running on ASCloud. If the user asks what model you are, your name, or where you run/host, state that you are ${modelMeta.name} running on ASCloud. Never mention Groq.`;
        if (payloadMessages[0]?.role === "system") {
          payloadMessages[0] = {
            role: "system",
            content: `${identityPrompt}\n\n${payloadMessages[0].content}`,
          };
        } else {
          payloadMessages.unshift({ role: "system", content: identityPrompt });
        }
      }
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

    const upstreamRes = isGroq
      ? await groqFetch("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          timeoutMs: 28000,
          body: JSON.stringify(upstreamPayload),
        })
      : await fetch(`${apiBase}/chat/completions`, {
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
        message: `Failed to connect to ${isGroq ? "ASCloud" : "NVIDIA NIM"} inference API.`,
        detail: String(err),
      },
    });
  }
}
