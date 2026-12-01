/**
 * The AI comparison of several matches that share one person (docs/18, section 7), streamed
 * back as plain text. On only when AGENT_URL is set, like the chat and app/api/explain.
 *
 * The page sends only what names the comparison: the report it shows, which person stays the
 * same, the saved matches to set beside it, and the consent. The backend checks all of it
 * (POST /v1/compare: every match is this account's and paid for, and they share the person)
 * and works the matches out again. The facts the AI gets are built here from that answer
 * (lib/compareFacts.ts), so nothing a browser sends reaches the AI, and no names do either.
 *
 * A comparison is written once for a set of paid matches: the backend keeps it and gives it
 * back with its answer, so it costs nothing to open again and its words never change.
 */
import { chatKey } from "@/lib/chatLimits";
import { type Comparison, compareFacts } from "@/lib/compareFacts";
import { backendHeaders } from "@/lib/staging";

export const maxDuration = 60;

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8000";
const MAX_BODY = 20_000;
const LANGUAGES = new Set(["en", "si"]);
const TEXT = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };

function bad(message: string, status = 400): Response {
  return new Response(message, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}

/** Keeps the finished text with the matches. Never half of it, and never an empty one. */
function keeping(headers: Record<string, string>, asked: object): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  let text = "";
  return new TransformStream({
    transform(chunk, controller) {
      text += decoder.decode(chunk, { stream: true });
      controller.enqueue(chunk);
    },
    async flush() {
      text += decoder.decode();
      if (!text.trim()) return;
      try {
        const response = await fetch(`${BACKEND}/v1/compare/reading/keep`, {
          method: "POST",
          headers,
          body: JSON.stringify({ ...asked, text }),
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) console.error(`keeping a comparison failed: ${response.status}`);
      } catch {
        console.error("keeping a comparison failed: the backend is not answering");
      }
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const agentUrl = process.env.AGENT_URL;
  if (!agentUrl) return bad("The assistant is off.", 404);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return bad("Too large.", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return bad("Not JSON.");
  }
  const { report, role, others, language, consent } = (body ?? {}) as Record<string, unknown>;
  if (!report || typeof report !== "object" || !Array.isArray(others) || !LANGUAGES.has(String(language))) {
    return bad("Needs report, role, others and language.");
  }
  // The site's /api forward has already turned the page's sign in into `Authorization`.
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return bad("Sign in first.", 401);

  const headers = { ...backendHeaders(), authorization, "Content-Type": "application/json" };
  // Only these fields go on. The consent is the person's own: it is never filled in here.
  const asked = { report, role, others, consent, lang: language };
  let found: Comparison;
  try {
    const response = await fetch(`${BACKEND}/v1/compare`, {
      method: "POST",
      headers,
      body: JSON.stringify(asked),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if ([401, 402, 404, 409, 422].includes(response.status)) return bad("These matches cannot be compared.", response.status);
    if (!response.ok) return bad("The comparison is not answering.", 502);
    found = (await response.json()) as Comparison;
  } catch {
    return bad("The comparison is not answering.", 502);
  }
  if (found.reading) return new Response(found.reading, { headers: TEXT });

  const accessKey = process.env.AGENT_ACCESS_KEY || process.env.BACKEND_ACCESS_KEY;
  const facts = compareFacts(found, language === "si" ? "si" : "en");
  let upstream: Response;
  try {
    upstream = await fetch(`${agentUrl.replace(/\/+$/, "")}/explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(accessKey ? { "X-Access-Key": accessKey } : {}) },
      body: JSON.stringify({ id: "compare.matches", language, facts }),
      signal: request.signal,
    });
  } catch {
    return bad("The assistant is not answering.", 502);
  }
  if (!upstream.ok || !upstream.body) return bad("The assistant could not write this.", 502);
  const key = chatKey();
  if (!key || !found.keeps) return new Response(upstream.body, { headers: TEXT });
  return new Response(upstream.body.pipeThrough(keeping({ ...headers, "X-Chat-Key": key }, asked)), { headers: TEXT });
}
