import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import snippetsRouter from "./routes/snippets.js";
import aiRouter from "./routes/ai.js";

const app = new Hono();

// ── Middleware ─────────────────────────────────────────────
app.use("*", logger());
app.use("*", cors());

// ── Routes ─────────────────────────────────────────────────
app.route("/snippets", snippetsRouter);
app.route("/ai", aiRouter);

// ── Health Check ───────────────────────────────────────────
app.get("/", c =>
    c.json({
        status: "SnipAI backend running ✅",
        ai: process.env.GROQ_API_KEY ? "Groq connected ✅" : "No API key ⚠️"
    })
);

app.notFound(c => c.json({ error: "Route not found" }, 404));

// ── Start ──────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

serve({ fetch: app.fetch, port: PORT }, () => {
    console.log(`\n🚀 SnipAI running at http://localhost:${PORT}`);
    console.log(
        `🤖 AI: ${process.env.GROQ_API_KEY ? "Groq ready" : "No API key set"}\n`
    );
});
