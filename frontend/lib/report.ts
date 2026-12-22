import type { components } from "./api-types";
import { accountHeaders } from "./paid";
import { SEARCH_TIMEOUT_MS, ensureOk } from "./request";

export type ReportRequest =
  | components["schemas"]["HadahanReport-Input"]
  | components["schemas"]["PorondamReport"];

/** Fetch the gated conditions after an unlock. Leave the public and saved chart intact. */
export async function fetchMarsChecks(report: ReportRequest | null) {
  if (report?.kind !== "hadahan") throw new Error("Missing chart");
  const response = await ensureOk(await fetch("/api/v1/reports/result", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await accountHeaders()) },
    body: JSON.stringify(report),
    cache: "no-store",
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  }));
  const result = (await response.json()) as components["schemas"]["FullResult"];
  const checks = result.hadahan?.kuja?.cancellations;
  if (!checks?.length) throw new Error("Missing Mars checks");
  return checks;
}

/** What the PDF takes: a report request, plus the AI chapters already read (docs/17). */
export type PdfRequest = components["schemas"]["HadahanPdf"] | components["schemas"]["PorondamPdf"];

/**
 * The server works the report out again from these details, sent in a POST body. The sign in goes
 * with them: the server prints the full report only for the account that paid for it.
 */
export async function fetchReport(body: PdfRequest | ReportRequest): Promise<Blob> {
  const response = await fetch("/api/v1/reports/pdf", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await accountHeaders()) },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = new Error(`report failed: ${response.status}`) as Error & {
      status: number;
    };
    error.status = response.status;
    throw error;
  }
  return response.blob();
}

/** Hands a file to the browser's download, without putting anything in the page address. */
export function saveFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A name as a piece of a file name: its words joined by "-", nothing a file system refuses. */
function namePart(name: string | undefined): string {
  return (name ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join("-");
}

/**
 * The PDF's file name: sidera_{free|pro}_{hadahan|porondam}, then the name on a hadahan or the
 * bride's and groom's on a match. A name left blank is left out.
 */
export function reportFileName(body: ReportRequest, version: "free" | "pro"): string {
  const names = body.kind === "hadahan" ? [body.name] : [body.match.bride.name, body.match.groom.name];
  return [`sidera_${version}_${body.kind}`, ...names.map(namePart).filter(Boolean)].join("_") + ".pdf";
}
