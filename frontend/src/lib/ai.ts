// FR6 closed loop on the client: GET /api/ai/check and approve / dismiss a proposal.
// The backend sends codes and numbers; the text is built here so it follows the TR/EN switch.
import { api } from "./apiClient";
import type { MessageKey } from "./i18n/messages";

export type ProposalCode = "HIGH_FATIGUE" | "MISSED_STREAK" | "FAILED_REPS" | "PLATEAU";
export interface Proposal {
  id: string;
  code: ProposalCode;
  action: "DELOAD" | "REDUCE_VOLUME" | "REDUCE_LOAD" | "SWAP_EXERCISE";
  params: { pct?: number; sessions?: number; missed?: number; exerciseName?: string; replacementName?: string };
  evidence: { avgRpe?: number[]; gainPct?: number; failedShare?: number[]; pickedBy?: string };
  trigger: string;
  createdAt: string;
}

export const getProposals = () => api<{ proposals: Proposal[] }>("/api/ai/check").then((r) => r.proposals);
export const approveProposal = (id: string) =>
  api<{ applied: string; sessionsUpdated: number }>(`/api/ai/proposals/${encodeURIComponent(id)}/approve`, { method: "POST" });
export const dismissProposal = (id: string) => api(`/api/ai/proposals/${encodeURIComponent(id)}/dismiss`, { method: "POST" });

type T = (k: MessageKey, v?: Record<string, string | number>) => string;
type Num = (n: number, digits?: number) => string;

/** The question shown on the home screen. */
export function proposalText(p: Proposal, t: T, num: Num) {
  const v = {
    n: p.params.missed ?? p.params.sessions ?? 2, pct: p.params.pct ?? 0,
    rpe: (p.evidence.avgRpe ?? []).map((r) => num(r, 1)).join(" / "), ex: p.params.exerciseName ?? "", to: p.params.replacementName ?? "",
  };
  return t(`ai.${p.code}` as MessageKey, v);
}

/** The rule that fired, for the "Why?" line. */
export const proposalRule = (p: Proposal, t: T, num: Num) => t(`ai.rule.${p.code}` as MessageKey, { gain: num(p.evidence.gainPct ?? 0, 1) });

/** WorkoutSession.adaptationNotes is "ACTION:pct:exercise:replacement" (set when a proposal is approved). */
export function adaptationNote(note: string | null | undefined, t: T) {
  if (!note) return null;
  const [action, pct, ex, to] = note.split(":");
  if (!["DELOAD", "REDUCE_VOLUME", "REDUCE_LOAD", "SWAP_EXERCISE"].includes(action ?? "")) return note;
  return t(`ai.note.${action}` as MessageKey, { pct: pct ?? "", ex: ex ?? "", to: to ?? "" });
}
