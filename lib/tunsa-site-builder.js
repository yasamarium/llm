// lib/tunsa-site-builder.js — Multi-Stage Autonomous Static Site Builder (ASCloud)
// Pipeline:
//   Run 1: Architect & Design System Plan (structured JSON blueprint)
//   Run 2: Design System & Responsive Stylesheet (styles.css)
//   Run 3: Semantic Multi-Section Markup & Inline SVG Art (index.html linked to styles.css & app.js)
//   Run 4: Interactive Behavior & Micro-Interactions (app.js wired to exact HTML IDs/classes)
//   Run 5: Automated QA Audit + Auto-Repair + Live Multi-File Deploy (/site/<slug>/)

import { getGroqKey, GROQ_BASE } from "../api/chat.js";

const CANDIDATE_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];

function sanitizeSlugHint(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
}

function stripFences(raw, lang = "") {
  const s = String(raw || "").trim();
  const re = lang ? new RegExp("```(?:" + lang + ")?\\s*([\\s\\S]*?)```", "i") : /```[a-z]*\s*([\s\S]*?)```/i;
  const m = s.match(re);
  if (m && m[1].trim().length > 40) return m[1].trim();
  return s.replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/g, "").trim();
}

function extractJson(raw) {
  const s = String(raw || "").trim();
  const cands = [stripFences(s, "json"), s];
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) cands.push(s.slice(a, b + 1));
  for (const c of cands) {
    try {
      const o = JSON.parse(c);
      if (o && typeof o === "object") return o;
    } catch {}
  }
  return null;
}

async function callLLM(messages, { temperature = 0.55, maxTokens = 9000, timeoutMs = 28000, reasoningEffort = "low" } = {}) {
  const key = getGroqKey();
  for (const model of CANDIDATE_MODELS) {
    try {
      const payload = { model, messages, temperature, max_tokens: maxTokens };
      if (reasoningEffort && /^openai\/gpt-oss/i.test(model)) {
        payload.reasoning_effort = reasoningEffort;
      }
      let r = await fetch(`${GROQ_BASE}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(payload),
      });
      if (!r.ok && payload.reasoning_effort && r.status === 400) {
        delete payload.reasoning_effort;
        r = await fetch(`${GROQ_BASE}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify(payload),
        });
      }
      if (!r.ok) continue;
      const d = await r.json();
      const txt = String(d?.choices?.[0]?.message?.content || "").trim();
      if (txt) return txt;
    } catch {}
  }
  return "";
}

// ---------------------------------------------------------------------------
// RUN 1 — Architect & Design System Blueprint
// ---------------------------------------------------------------------------
export async function runSitePlan(spec) {
  const sys = `You are a Principal Product Architect designing a static website blueprint.
Return STRICT JSON ONLY (no markdown fences, no commentary) matching this schema:
{
  "title": "Brand Name (2-4 words)",
  "slug": "brand-slug",
  "tagline": "Sharp 5-8 word positioning line",
  "summary": "1 concise sentence describing the finished site",
  "aesthetic": "e.g. Warm editorial espresso-and-ivory luxury",
  "palette": {
    "bg": "#0b0a09",
    "surface": "#151311",
    "surface2": "#1f1b18",
    "text": "#f4efe8",
    "muted": "#a89f94",
    "accent": "#e07a47",
    "accentSoft": "rgba(224,122,71,0.14)",
    "border": "rgba(255,235,215,0.10)"
  },
  "fonts": {
    "display": "Instrument Serif",
    "body": "Plus Jakarta Sans",
    "mono": "JetBrains Mono",
    "googleHref": "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
  },
  "navLinks": ["Label1:#sec1", "Label2:#sec2", "Label3:#sec3", "Label4:#sec4"],
  "sections": [
    { "id": "hero", "title": "Hero", "layout": "split 2-col with rich glass showcase card & 3 KPI stats" },
    { "id": "sec1", "title": "Section Name", "layout": "filterable 3-col card grid" },
    { "id": "sec2", "title": "Section Name", "layout": "asymmetric bento grid" },
    { "id": "sec3", "title": "Section Name", "layout": "testimonials or story split" },
    { "id": "sec4", "title": "Section Name", "layout": "FAQ accordion + contact/booking form" }
  ],
  "interactiveFeatures": [
    "Mobile hamburger nav drawer",
    "Category filter tabs (single active pill)",
    "FAQ accordion",
    "Validated form with animated toast confirmation",
    "Scroll-reveal animations"
  ],
  "cssClasses": ["nav", "nav-links", "nav-toggle", "hero", "hero-grid", "hero-showcase", "stats-row", "section", "filter-bar", "filter-btn", "card-grid", "card", "bento", "faq-item", "form-card", "toast", "footer", "reveal"]
}
Tailor every color, font pairing, section title, and interactive feature deeply to the exact prompt. Never use garish neon cyan/yellow raw bars unless explicitly asked. Never mention third-party AI vendors or GitHub.`;

  const raw = await callLLM(
    [
      { role: "system", content: sys },
      { role: "user", content: `Plan a flagship multi-section static website for:\n${spec}` },
    ],
    { temperature: 0.55, maxTokens: 2000, timeoutMs: 22000 }
  );

  const parsed = extractJson(raw);
  if (parsed && parsed.title && parsed.palette) {
    parsed.slug = sanitizeSlugHint(parsed.slug || parsed.title) || "site";
    parsed.title = String(parsed.title).slice(0, 56);
    parsed.summary = String(parsed.summary || "").slice(0, 220);
    return parsed;
  }

  // Deterministic clean fallback blueprint so pipeline never stalls
  const titleWords = String(spec || "Studio").replace(/\b(build|create|make|design|a|an|the|for|me|called|website|site|landing|page|static|sleek|minimal|dark|modern|portfolio)\b/gi, " ").trim().split(/\s+/).slice(0, 3).join(" ") || "Atelier Studio";
  const title = titleWords.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 48);
  return {
    title,
    slug: sanitizeSlugHint(title) || "studio",
    tagline: "Crafted with precision, built for modern teams.",
    summary: `Multi-section responsive static website for ${title}.`,
    aesthetic: "Refined nocturnal editorial dark with warm accent highlights",
    palette: {
      bg: "#0b0a09", surface: "#141210", surface2: "#1e1a17",
      text: "#f3ede6", muted: "#a49a90", accent: "#e06a46",
      accentSoft: "rgba(224,106,70,0.14)", border: "rgba(255,235,215,0.10)",
    },
    fonts: {
      display: "Instrument Serif", body: "Plus Jakarta Sans", mono: "JetBrains Mono",
      googleHref: "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
    },
    navLinks: ["Overview:#overview", "Features:#features", "Stories:#stories", "Contact:#contact"],
    sections: [
      { id: "hero", title: "Hero", layout: "split 2-col with layered glass showcase card & KPI strip" },
      { id: "overview", title: "Highlights", layout: "filterable 3-col showcase grid" },
      { id: "features", title: "Craft & Details", layout: "asymmetric bento grid" },
      { id: "stories", title: "Voices", layout: "3-col testimonial strip" },
      { id: "contact", title: "FAQ & Inquiry", layout: "accordion + validated form" },
    ],
    interactiveFeatures: ["Mobile nav drawer", "Filter tabs", "FAQ accordion", "Form validation + toast", "Scroll reveal"],
    cssClasses: ["nav", "nav-links", "nav-toggle", "hero", "hero-grid", "hero-showcase", "stats-row", "section", "filter-bar", "filter-btn", "card-grid", "card", "bento", "faq-item", "form-card", "toast", "footer", "reveal"],
  };
}

// ---------------------------------------------------------------------------
// RUN 2 — Design System & Responsive Stylesheet (styles.css)
// ---------------------------------------------------------------------------
export async function runSiteCss(spec, plan) {
  const sys = `You are a Principal CSS Design Engineer. Output ONLY clean, complete, production-ready CSS for styles.css — NO markdown fences, NO explanations, NO <style> tags.

BUILD A GORGEOUS, COHESIVE DESIGN SYSTEM:
1. Define :root custom properties from the exact palette & fonts in the blueprint (--bg, --surface, --surface-2, --text, --muted, --accent, --accent-soft, --border, --font-display, --font-body, --font-mono, --radius, --ease).
2. Subtle atmospheric background (layered radial glows + faint grid/noise texture, zero distracting neon).
3. Complete polished styles for EVERY component class listed in the blueprint:
   - Sticky translucent glass navbar (.nav, .nav-inner, .brand, .nav-links, .nav-toggle, .mobile-drawer.open)
   - Buttons (.btn, .btn-primary, .btn-ghost, .btn-sm) with crisp tactile hover/active transitions & focus-visible rings
   - Commanding Hero (.hero, .hero-grid, .eyebrow, .hero-title with clamp(), .hero-sub, .cta-row, .stats-row, .stat, .hero-showcase layered glass card with .showcase-ring / .showcase-item / .showcase-metric)
   - Sections (.section, .container, .section-head, .section-kicker, .section-title, .section-sub)
   - Filter bar & cards (.filter-bar, .filter-btn, .filter-btn.active, .card-grid, .card, .card.hidden, .card-icon, .card-meta, .card-price, .card-tag)
   - Bento grid (.bento, .bento-item, .bento-wide)
   - Testimonials / story split (.split, .quote-grid, .quote-card, .quote-author)
   - FAQ accordion (.faq-list, .faq-item, .faq-q, .faq-a, .faq-item.open .faq-a smooth grid/max-height animation!)
   - Form card (.form-card, .field, .field label, .field input/textarea/select, .form-err, .form-ok)
   - Floating toast (.toast, .toast.show)
   - Footer (.footer, .footer-grid, .footer-bottom)
   - Scroll reveal (.reveal defaults to opacity:1! Only .reveal.js-ready starts at opacity:0 translateY(18px), and .reveal.js-ready.visible animates smoothly to opacity:1 translateY(0) so content is NEVER stuck invisible!)
4. Full responsive @media (max-width: 900px) and @media (max-width: 640px) rules + custom thin scrollbar + smooth scroll + prefers-reduced-motion.
5. Aim for 7,000–12,000 characters of spotless CSS.`;

  const raw = await callLLM(
    [
      { role: "system", content: sys },
      { role: "user", content: `Site brief: ${spec}\n\nBlueprint:\n${JSON.stringify(plan, null, 2)}` },
    ],
    { temperature: 0.5, maxTokens: 9000, timeoutMs: 28000 }
  );

  const css = stripFences(raw, "css").replace(/<\/?style[^>]*>/gi, "").trim();
  if (css.length < 1800) {
    throw new Error("CSS generation came back too short. Please retry.");
  }
  return css;
}

// ---------------------------------------------------------------------------
// RUN 3 — Semantic Multi-Section HTML + Inline SVG Showcase (index.html)
// ---------------------------------------------------------------------------
export async function runSiteHtml(spec, plan, css) {
  // Extract defined class names so HTML matches styles.css with 100% precision!
  const classMatches = Array.from(new Set((String(css || "").match(/\.([a-zA-Z][a-zA-Z0-9_-]{1,32})/g) || []).map((x) => x.slice(1)))).slice(0, 90);

  const sys = `You are a Principal Front-End Engineer writing index.html linked to ./styles.css and ./app.js.
Output ONLY the COMPLETE raw HTML document starting with <!doctype html> and ending with </html>. NO markdown fences, NO explanations, NO inline <style> dump (use ./styles.css classes!).

RULES:
1. <head>: charset utf-8, viewport meta, crisp <title>, meta description, Google Fonts <link href="${plan.fonts?.googleHref || ""}" rel="stylesheet">, <link rel="stylesheet" href="./styles.css">, and <script src="./app.js" defer></script>.
2. Match the EXACT class names available in styles.css (listed below). Use data-filter="..." on .filter-btn and data-category="..." on .card items (remember: ONLY "All" starts with class="filter-btn active").
3. Zero Broken Images: Do NOT put any external <img> URLs or empty <img src="">! Build rich bespoke visual focal art in .hero-showcase using layered HTML cards, subtle metrics, live-looking micro rows, and crisp inline <svg> logo mark & icons!
4. Rich Realistic Copy: Write authentic, domain-specific headlines, descriptions, realistic prices/metrics, authentic customer quotes, 4 real FAQ Q&As, and a complete interactive form (name, email, select/message, submit button). ZERO lorem ipsum! ZERO empty placeholder sections!
5. Wire clean IDs for app.js:
   - #navToggle (hamburger button), #mobileDrawer (mobile menu)
   - #contactForm (validated form), #toast (toast notification div with role="status")
   - .faq-item / .faq-q buttons for accordion
   - .reveal on main content blocks/cards
6. Aim for 7,000–14,000 characters of clean semantic HTML5.`;

  const raw = await callLLM(
    [
      { role: "system", content: sys },
      {
        role: "user",
        content: `Site brief: ${spec}\n\nBlueprint:\n${JSON.stringify(plan, null, 2)}\n\nAvailable styles.css classes:\n${classMatches.join(", ")}`,
      },
    ],
    { temperature: 0.6, maxTokens: 9500, timeoutMs: 30000 }
  );

  let html = stripFences(raw, "html");
  const docMatch = html.match(/(<!doctype\s+html[\s\S]*?<\/html>)/i) || html.match(/(<html[\s\S]*?<\/html>)/i);
  if (docMatch) {
    html = docMatch[1].trim();
  } else if (/<!doctype\s+html|<html/i.test(html) && html.length >= 2000) {
    if (!/<\/body>/i.test(html)) html += "\n</body>";
    if (!/<\/html>/i.test(html)) html += "\n</html>";
  } else {
    throw new Error("HTML generation was incomplete. Please retry.");
  }
  return html;
}

// ---------------------------------------------------------------------------
// RUN 4 — Interactive JavaScript (app.js wired to exact index.html DOM!)
// ---------------------------------------------------------------------------
export async function runSiteJs(spec, plan, html) {
  const ids = Array.from(new Set((String(html || "").match(/\bid="([^"]{1,40})"/g) || []).map((x) => x.slice(4, -1)))).slice(0, 60);
  const dataAttrs = Array.from(new Set((String(html || "").match(/\bdata-[a-z-]+(?:="[^"]{1,30}")?/g) || []))).slice(0, 40);

  const sys = `You are a Senior JavaScript Engineer writing clean vanilla ES2020 code for app.js (loaded with defer).
Output ONLY raw JavaScript code — NO markdown fences, NO <script> tags, NO explanations.

WIRE EVERY INTERACTIVE FEATURE cleanly with null-safety (if (!el) return;):
1. Toast helper showToast(msg) toggling .show on #toast (fallback: create #toast if absent).
2. Mobile hamburger menu toggle (#navToggle toggling .open on #mobileDrawer, closing when any drawer link is clicked or Escape pressed).
3. Sticky navbar scroll polish (subtle scrolled state on .nav when window.scrollY > 24).
4. Filter tabs (.filter-btn click: CLEAR .active from ALL sibling .filter-btn FIRST, add .active ONLY to clicked button, smoothly filter .card items by data-category matching data-filter or "all"!).
5. FAQ accordion (.faq-q click toggles .open on parent .faq-item and updates aria-expanded).
6. Validated interactive form (#contactForm submit: preventDefault, validate name/email cleanly, show inline error or reset form + fire showToast("...") confirmation!).
7. Smooth scroll-reveal (add .js-ready to .reveal elements, observe with IntersectionObserver threshold 0.08 to add .visible, PLUS immediate safety timer adding .visible to all after 1200ms so nothing EVER stays hidden!).
8. Smooth interactive polish tailored to the site (e.g., pricing toggle, modal quick-view, counter animation, active nav link highlighting).
9. ZERO external CDN deps, ZERO eval, ZERO innerHTML with unsanitized input.`;

  const raw = await callLLM(
    [
      { role: "system", content: sys },
      {
        role: "user",
        content: `Site: ${plan.title} — ${spec}\nInteractive plan: ${JSON.stringify(plan.interactiveFeatures || [])}\n\nExact HTML IDs:\n${ids.join(", ")}\n\nExact data attributes:\n${dataAttrs.join(", ")}\n\nHTML excerpt for selectors:\n${String(html || "").slice(0, 6000)}`,
      },
    ],
    { temperature: 0.4, maxTokens: 4500, timeoutMs: 22000 }
  );

  const js = stripFences(raw, "js|javascript").replace(/<\/?script[^>]*>/gi, "").trim();
  if (js.length < 300) {
    // Clean minimal working JS fallback
    return `(() => {
  const toast = document.getElementById('toast');
  const showToast = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 3000);
  };
  const toggle = document.getElementById('navToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (toggle && drawer) {
    toggle.addEventListener('click', () => drawer.classList.toggle('open'));
    drawer.querySelectorAll('a').forEach(a => a.addEventListener('click', () => drawer.classList.remove('open')));
  }
  const btns = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('[data-category]');
  btns.forEach(btn => btn.addEventListener('click', () => {
    btns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const f = (btn.dataset.filter || 'all').toLowerCase();
    cards.forEach(c => c.classList.toggle('hidden', f !== 'all' && (c.dataset.category || '').toLowerCase() !== f));
  }));
  document.querySelectorAll('.faq-q').forEach(q => q.addEventListener('click', () => q.closest('.faq-item')?.classList.toggle('open')));
  const form = document.getElementById('contactForm');
  if (form) form.addEventListener('submit', (e) => {
    e.preventDefault();
    form.reset();
    showToast('Thanks — your message has been received.');
  });
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    reveals.forEach(el => el.classList.add('js-ready'));
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
    }), { threshold: 0.08 });
    reveals.forEach(el => io.observe(el));
    setTimeout(() => reveals.forEach(el => el.classList.add('visible')), 1200);
  }
})();`;
  }
  return js;
}

// ---------------------------------------------------------------------------
// RUN 5 — Automated Static QA Audit & Auto-Wiring Repair
// ---------------------------------------------------------------------------
export function runSiteQaAudit({ html, css, js, plan }) {
  const issuesFixed = [];
  let outHtml = String(html || "").trim();
  let outCss = String(css || "").trim();
  let outJs = String(js || "").trim();

  // 1. Ensure <!doctype html> and closing tags
  if (!/^<!doctype\s+html/i.test(outHtml)) {
    outHtml = "<!doctype html>\n" + outHtml;
    issuesFixed.push("added doctype");
  }
  if (!/<\/body>/i.test(outHtml)) { outHtml += "\n</body>"; issuesFixed.push("closed body"); }
  if (!/<\/html>/i.test(outHtml)) { outHtml += "\n</html>"; issuesFixed.push("closed html"); }

  // 2. Strip empty or broken src="" <img> tags
  const emptyImgRe = /<img\b[^>]*\bsrc\s*=\s*(?:""|'')[^>]*>/gi;
  if (emptyImgRe.test(outHtml)) {
    outHtml = outHtml.replace(emptyImgRe, "");
    issuesFixed.push("removed empty img tags");
  }

  // 3. Ensure viewport meta, Google Fonts link, styles.css link, and app.js script tag exist
  if (!/name=["']viewport["']/i.test(outHtml) && /<\/head>/i.test(outHtml)) {
    outHtml = outHtml.replace(/<\/head>/i, `  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n</head>`);
    issuesFixed.push("added viewport");
  }
  if (plan?.fonts?.googleHref && !/fonts\.googleapis\.com/i.test(outHtml) && /<\/head>/i.test(outHtml)) {
    outHtml = outHtml.replace(/<\/head>/i, `  <link rel="stylesheet" href="${plan.fonts.googleHref}">\n</head>`);
    issuesFixed.push("linked fonts");
  }
  if (!/href=["'](?:\.\/)?styles\.css["']/i.test(outHtml) && /<\/head>/i.test(outHtml)) {
    outHtml = outHtml.replace(/<\/head>/i, `  <link rel="stylesheet" href="./styles.css">\n</head>`);
    issuesFixed.push("linked styles.css");
  }
  if (!/src=["'](?:\.\/)?app\.js["']/i.test(outHtml)) {
    outHtml = outHtml.replace(/<\/body>/i, `  <script src="./app.js" defer></script>\n</body>`);
    issuesFixed.push("linked app.js");
  }

  // 4. Verify JS parses cleanly without syntax errors; wrap/fallback if broken
  try {
    // eslint-disable-next-line no-new-func
    new Function(outJs);
  } catch {
    issuesFixed.push("repaired JS syntax");
    outJs = `(() => {
  const btns = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('[data-category]');
  btns.forEach(b => b.addEventListener('click', () => {
    btns.forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    const f = (b.dataset.filter || 'all').toLowerCase();
    cards.forEach(c => c.classList.toggle('hidden', f !== 'all' && (c.dataset.category || '').toLowerCase() !== f));
  }));
  document.querySelectorAll('.faq-q').forEach(q => q.addEventListener('click', () => q.closest('.faq-item')?.classList.toggle('open')));
  const form = document.getElementById('contactForm');
  const toast = document.getElementById('toast');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault(); form.reset();
    if (toast) { toast.textContent = 'Submitted successfully!'; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2800); }
  });
  const toggle = document.getElementById('navToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (toggle && drawer) toggle.addEventListener('click', () => drawer.classList.toggle('open'));
})();`;
  }

  // 5. Guarantee baseline agency polish rules in CSS (no stray bullets, desktop hamburger hidden, clean form errors, filter & FAQ layout!)
  const polishRules = [];
  if (!/\.hidden\s*\{/.test(outCss)) {
    polishRules.push(`.hidden { display: none !important; }`);
    issuesFixed.push("added .hidden util");
  }
  if (!/\.reveal\.js-ready/.test(outCss) && /\.reveal\s*\{/.test(outCss)) {
    polishRules.push(`.reveal { opacity: 1 !important; transform: none !important; }`);
    issuesFixed.push("safe reveal rule");
  }
  polishRules.push(
    `.nav-links, .nav ul, .footer ul, .footer-grid ul, .mobile-drawer ul { list-style: none !important; margin: 0; padding: 0; }`,
    `@media (min-width: 901px) { .nav-toggle, #navToggle { display: none !important; } }`,
    `.form-err { display: none; } .form-err.show { display: block; }`,
    `.filter-btn { cursor: pointer; } .filter-btn:not(.active) { background: rgba(255,255,255,0.05) !important; color: inherit !important; opacity: 0.85; }`,
    `.faq-q { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left; }`,
    `.card-icon svg { width: 24px; height: 24px; display: block; }`
  );
  outCss += `\n/* QA Polish Baseline */\n${polishRules.join("\n")}\n`;
  issuesFixed.push("baseline CSS polish");

  const totalBytes = Buffer.byteLength(outHtml, "utf8") + Buffer.byteLength(outCss, "utf8") + Buffer.byteLength(outJs, "utf8");
  return {
    files: {
      "index.html": outHtml,
      "styles.css": outCss,
      "app.js": outJs,
    },
    sizeKb: Number((totalBytes / 1024).toFixed(1)),
    issuesFixed,
  };
}

// ---------------------------------------------------------------------------
// Server-Side Full Multi-Stage Orchestrator (used when called via single API call)
// ---------------------------------------------------------------------------
export async function runFullMultiStageBuild(spec) {
  const steps = [];
  let t = Date.now();
  const plan = await runSitePlan(spec);
  steps.push({ label: "Architected site blueprint", detail: `${(plan.sections || []).length} sections`, ms: Date.now() - t, status: "done" });

  t = Date.now();
  const css = await runSiteCss(spec, plan);
  steps.push({ label: "Built design system (styles.css)", detail: `${(Buffer.byteLength(css, "utf8") / 1024).toFixed(1)} KB`, ms: Date.now() - t, status: "done" });

  t = Date.now();
  const html = await runSiteHtml(spec, plan, css);
  steps.push({ label: "Built semantic markup (index.html)", detail: `${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KB`, ms: Date.now() - t, status: "done" });

  t = Date.now();
  const js = await runSiteJs(spec, plan, html);
  steps.push({ label: "Wired interactivity (app.js)", detail: `${(Buffer.byteLength(js, "utf8") / 1024).toFixed(1)} KB`, ms: Date.now() - t, status: "done" });

  t = Date.now();
  const qa = runSiteQaAudit({ html, css, js, plan });
  steps.push({
    label: "Ran QA & syntax audit",
    detail: qa.issuesFixed.length ? `${qa.issuesFixed.length} auto-fixed` : "clean",
    ms: Math.max(20, Date.now() - t),
    status: "done",
  });

  return { plan, files: qa.files, sizeKb: qa.sizeKb, steps };
}

// ---------------------------------------------------------------------------
// Multi-File Editor Parser (supports editing both 3-file and legacy 1-file sites!)
// ---------------------------------------------------------------------------
export function parseMultiFileEditOutput(raw, existingFiles = {}) {
  const str = String(raw || "").trim();
  const titleMatch = str.match(/<!--\s*TITLE\s*:\s*([^>-]{1,64}?)\s*-->/i);
  const sumMatch = str.match(/<!--\s*SUMMARY\s*:\s*([^>]{1,220}?)\s*-->/i);
  const out = {};
  const fileRe = /<!--\s*FILE\s*:\s*([a-zA-Z0-9._/-]+)\s*-->\s*([\s\S]*?)(?=<!--\s*FILE\s*:|$)/gi;
  let m;
  while ((m = fileRe.exec(str)) !== null) {
    const fname = m[1].trim();
    if (!/^(index\.html|styles\.css|app\.js|script\.js)$/i.test(fname)) continue;
    const body = stripFences(m[2].trim());
    if (body.length > 30) out[fname] = body;
  }

  // Fallback for single-file HTML responses
  if (!Object.keys(out).length) {
    const doc = str.match(/(<!doctype\s+html[\s\S]*?<\/html>)/i) || str.match(/(<html[\s\S]*?<\/html>)/i);
    if (doc) out["index.html"] = doc[1].trim();
  }

  // Preserve unchanged existing files
  for (const [k, v] of Object.entries(existingFiles)) {
    if (!out[k] && /^(index\.html|styles\.css|app\.js|script\.js)$/i.test(k)) {
      out[k] = v;
    }
  }

  return {
    title: titleMatch?.[1]?.trim()?.slice(0, 56) || "",
    summary: sumMatch?.[1]?.trim()?.slice(0, 220) || "",
    files: out,
  };
}
