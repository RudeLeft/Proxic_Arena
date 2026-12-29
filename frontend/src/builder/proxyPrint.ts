// The owner's choice: Print proxies:
// the plan of a deck's print sheet, the print job and its PDF.
//
// UI-free. The server reads the deck (a working deck's lines as the page
// holds them, or a Deck Depot deck with the printings picked for this PDF),
// counts what each set of ticks prints, makes the PDF and keeps it until the
// daily clean-up (server deck/print/ProxyRoutes.kt).

import { pathPart } from "../base/pathPart";
import { apiFetch } from "../account/auth";
import { asJson, type WorkingLine } from "./workingDecks";

interface PrintCount {
  name: string;
  copies: number;
}

interface PrintBrought {
  name: string;
  /** The cards that make it, named: "Krenko, Mob Boss". */
  makers: string;
  faces: number;
}

export interface NoPicture {
  cardName: string;
  setCode: string | null;
  collectorNumber: string | null;
  copies: number;
  /** Another printing of it has a picture: a click on one clears the block. */
  canPick: boolean;
}

export interface SheetLayout {
  main: boolean;
  side: boolean;
  brought: boolean;
  /** Each page's places: main deck, sideboard, brought. */
  pages: [number, number, number][];
  /** Each brought thing's copies, in the plan's order. */
  tokens: number[];
}

export interface PrintPlan {
  deckName: string;
  mainCards: number;
  mainProxies: number;
  twoFaced: PrintCount[];
  sideProxies: number;
  sideCards: PrintCount[];
  brought: PrintBrought[];
  noPicture: NoPicture[];
  leftOut: { name: string; why: string }[];
  /** One for each set of ticks. */
  layouts: SheetLayout[];
}

type PrintStage = "PICTURES" | "LAYOUT" | "READY" | "FAILED" | "CANCELLED";

export interface PrintJob {
  jobId: string;
  stage: PrintStage;
  done: number;
  total: number;
  current: string | null;
  pictures: number;
  pages: number;
  cards: number;
  main: number;
  side: number;
  brought: number;
  notFetched: string[];
  fileName: string;
  problem: string | null;
}

/** A printing picked in the window for this PDF: [cardName]'s lines in [fromSet] [fromNumber] print [setCode] [collectorNumber]. */
export interface PrintSwap {
  cardName: string;
  fromSet: string | null;
  fromNumber: string | null;
  setCode: string;
  collectorNumber: string;
}

/** Which deck prints: the open working deck with its lines as the page holds them, or a Deck Depot deck. */
export type PrintSource =
  { workingDeckId: string; lines: WorkingLine[] } | { deckId: string; swaps: PrintSwap[] };

export interface Ticks {
  main: boolean;
  side: boolean;
  brought: boolean;
}

const said = async (response: Response, fallback: string) => {
  try {
    return ((await response.json()) as { detail?: string }).detail ?? fallback;
  } catch {
    return fallback;
  }
};

/** The sheet's plan for [source]; null when the server did not answer or the deck is not the player's to print. */
export async function printPlan(
  source: PrintSource,
  fetchFn: typeof fetch = fetch,
): Promise<PrintPlan | null> {
  try {
    const response = await apiFetch("/api/print/plan", asJson("POST", source), fetchFn);
    return response.ok ? ((await response.json()) as PrintPlan) : null;
  } catch {
    return null;
  }
}

/** The layout of one set of ticks. */
export function layoutOf(plan: PrintPlan, ticks: Ticks): SheetLayout | undefined {
  return plan.layouts.find(
    (l) => l.main === ticks.main && l.side === ticks.side && l.brought === ticks.brought,
  );
}

const LOST = "The server did not answer. Try again.";

/** Start making the PDF; the job, or the server's words why not. */
export async function startPrint(
  source: PrintSource,
  ticks: Ticks,
  fetchFn: typeof fetch = fetch,
): Promise<{ job: PrintJob } | { problem: string }> {
  try {
    const response = await apiFetch(
      "/api/print/jobs",
      asJson("POST", { ...source, ...ticks }),
      fetchFn,
    );
    if (response.ok) return { job: (await response.json()) as PrintJob };
    return { problem: await said(response, LOST) };
  } catch {
    return { problem: LOST };
  }
}

/** How the job is getting on; "gone" when the server does not have it any more, null when it did not answer. */
export async function printJob(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<PrintJob | "gone" | null> {
  try {
    const response = await apiFetch(`/api/print/jobs/${pathPart(id)}`, {}, fetchFn);
    if (response.status === 404) return "gone";
    return response.ok ? ((await response.json()) as PrintJob) : null;
  } catch {
    return null;
  }
}

/** Stop the job; its partial files go. */
export async function cancelPrint(id: string, fetchFn: typeof fetch = fetch): Promise<void> {
  try {
    await apiFetch(`/api/print/jobs/${pathPart(id)}`, { method: "DELETE" }, fetchFn);
  } catch {
    // Not told, the server makes the PDF to its end; the daily clean-up takes it.
  }
}

/** The finished PDF's address: to download, or with [inline] to open in a new tab. */
export const pdfUrl = (id: string, inline = false) =>
  `/api/print/jobs/${pathPart(id)}/pdf${inline ? "?inline=1" : ""}`;

/**
 * A printing picked from Deck Depot, saved in the Depot deck (no new version:
 * the record stays). "saved", "notOwner" (used for this PDF only), or the
 * server's words why not.
 */
export async function saveDepotPrinting(
  deckId: string,
  swap: PrintSwap,
  fetchFn: typeof fetch = fetch,
): Promise<"saved" | "notOwner" | { problem: string }> {
  try {
    const response = await apiFetch(
      `/api/decks/${pathPart(deckId)}/printing`,
      asJson("POST", swap),
      fetchFn,
    );
    if (response.ok) return "saved";
    if (response.status === 409) return "notOwner";
    return { problem: await said(response, LOST) };
  } catch {
    return { problem: LOST };
  }
}
