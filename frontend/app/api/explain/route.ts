/**
 * One chapter of a full reading, or an explain button's text (docs/17), written by the agent
 * service and streamed back as plain text. On only when AGENT_URL is set, like the chat.
 *
 * A fixed route, like app/api/copilotkit: next.config.ts rewrites /api/* to the backend
 * before dynamic routes are matched.
 *
 * Chart and match chapters are part of a paid report (docs/18): the page sends the report it
 * shows, and the backend says whether this browser's account paid for it (lib/paidCheck.ts).
 * A paid report keeps each chapter from the first time it is written (lib/keptChapters.ts), so
 * fixed chapters stay the same. The two wedding-date readings follow the latest selection.
 */
import { addressOf } from "@/lib/chatLimits";
import { keepingStream, keptChapter } from "@/lib/keptChapters";
import { paidCheck } from "@/lib/paidCheck";
import { isReportChapter } from "@/lib/entitlements";
import { type ReportRequest } from "@/lib/report";
import { InvalidSelection, reportFacts } from "@/lib/reportFacts";

// A chapter takes a few seconds; an agent on a free host may first need to wake up.
export const maxDuration = 60;

// A full match result as the page sends it is about 6 KB, the report about 1 KB more.
const MAX_BODY = 50_000;

function bad(message: string, status = 400): Response {
  return new Response(message, { status, headers: { "Content-Type": "text/plain" } });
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
  const { id, language, facts, report } = (body ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || (language !== "en" && language !== "si") || !facts || typeof facts !== "object") {
    return bad("Needs id, language and facts.");
  }
  // The comparison of several matches has a route of its own (app/api/compare), which checks
  // that every match is paid for and builds the facts on the server. Never from here.
  if (id.startsWith("compare.")) return bad("Not a chapter of this page.", 404);
  const check = await paidCheck(request, id, report);
  if (check === "locked") return bad("Part of the full report.", 402);
  if (check === "invalid") return bad("Not a report.");
  if (check === "unavailable") return bad("The paid check is not answering.", 502);

  const asked = { request, id, language: String(language), report };
  const textHeaders = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  try {
    const kept = await keptChapter(asked);
    if (kept != null) return new Response(kept, { headers: textHeaders });
  } catch {
    // Not written again while the backend can't say what the report keeps.
    return bad("The paid check is not answering.", 502);
  }

  let verified = facts;
  if (isReportChapter(id) && report) {
    try {
      verified = await reportFacts(request, id, language, report as ReportRequest, facts);
    } catch (error) {
      if (error instanceof InvalidSelection) return bad("Invalid report or search options.");
      return bad("The report is not answering.", 502);
    }
  }

  // Staging uses the backend's key for the agent too, as the chat route does.
  const accessKey = process.env.AGENT_ACCESS_KEY || process.env.BACKEND_ACCESS_KEY;
  let upstream: Response;
  try {
    upstream = await fetch(`${agentUrl.replace(/\/+$/, "")}/explain`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessKey ? { "X-Access-Key": accessKey } : {}),
        // The free pages' explain buttons have a quiet ceiling per visitor (agent/app/guard.py).
        "X-Sidera-Visitor": addressOf(request),
      },
      // Only the three fields, so nothing else from the browser reaches the agent.
      body: JSON.stringify({ id, language, facts: verified }),
      signal: request.signal,
    });
  } catch {
    return bad("The assistant is not answering.", 502);
  }
  if (upstream.status === 429) return bad("Too many for now. Please try again later.", 429);
  if (!upstream.ok || !upstream.body) return bad("The assistant could not write this.", 502);
  return new Response(upstream.body.pipeThrough(keepingStream(asked)), { headers: textHeaders });
}
