import { Hono } from "hono";

const ai = new Hono();

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

// ── Core fetch wrapper — plain Node fetch, no SDK ──────────
async function askGroq(systemPrompt, userPrompt) {
    const apiKey = process.env.GROQ_API_KEY;

    const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: MODEL,
            temperature: 0.3,
            max_tokens: 300,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ]
        })
    });

    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Groq ${res.status}: ${err}`);
    }

    const json = await res.json();
    return json.choices[0]?.message?.content?.trim() ?? "";
}

// ── Safely parse JSON from AI response ────────────────────
function parseJson(text) {
    try {
        const clean = text.replace(/```json|```/gi, "").trim();
        return JSON.parse(clean);
    } catch {
        return null;
    }
}

// ── POST /ai/analyze ───────────────────────────────────────
// Body:    { code: string }
// Returns: { language, title, description, tags[] }
ai.post("/analyze", async c => {
    const body = await c.req.json();
    const { code } = body;

    if (!code?.trim()) {
        return c.json({ success: false, error: "Code is required" }, 400);
    }

    const systemPrompt = `
You are a senior developer assistant that analyzes code snippets.
Given a code snippet, respond ONLY with a valid JSON object — no explanation, no markdown.
The JSON must have exactly these fields:
{
  "language": "<programming language, lowercase, e.g. javascript>",
  "title": "<short descriptive title, max 6 words>",
  "description": "<one sentence explaining what this code does>",
  "tags": ["<tag1>", "<tag2>", "<tag3>"]
}
Tags must be lowercase relevant keywords like "async", "fetch", "sorting".
`.trim();

    const userPrompt = `Analyze this code:\n\n${code.slice(0, 2000)}`;

    try {
        const raw = await askGroq(systemPrompt, userPrompt);
        const result = parseJson(raw);

        if (!result?.language || !result?.title) {
            console.error("[AI analyze] bad format:", raw);
            return c.json(
                { success: false, error: "AI returned unexpected format" },
                502
            );
        }

        return c.json({ success: true, data: result });
    } catch (err) {
        console.error("[AI analyze error]", err.message);
        return c.json({ success: false, error: "AI request failed" }, 502);
    }
});

// ── POST /ai/explain ───────────────────────────────────────
// Body:    { code: string, language: string }
// Returns: { explanation: string }
ai.post("/explain", async c => {
    const body = await c.req.json();
    const { code, language = "code" } = body;

    if (!code?.trim()) {
        return c.json({ success: false, error: "Code is required" }, 400);
    }

    const systemPrompt = `
You are a helpful coding tutor. Explain code clearly and concisely.
Write for an intermediate developer. Use plain English.
Keep it under 120 words. No bullet points, no markdown headers — just clear paragraphs.
`.trim();

    const userPrompt = `Explain this ${language} snippet:\n\n${code.slice(
        0,
        2000
    )}`;

    try {
        const explanation = await askGroq(systemPrompt, userPrompt);
        return c.json({ success: true, data: { explanation } });
    } catch (err) {
        console.error("[AI explain error]", err.message);
        return c.json({ success: false, error: "AI request failed" }, 502);
    }
});

export default ai;
