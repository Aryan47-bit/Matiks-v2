import type { components } from "../packages/contracts/api";
import { z } from "zod";
export const skills = [
  "addition",
  "subtraction",
  "multiplication",
  "division",
  "expression",
  "pattern",
];
export const names: Record<string, string> = {
  diagnostic: "Quick diagnostic",
  drill: "Focused practice",
  rush: "Equation Rush",
  nexus: "Number Nexus",
  shift: "Sequence Shift",
  daily: "Daily mix",
};
export type Pref = { sound: boolean; reduced: boolean; timed: boolean };
export type Stat = {
  n: number;
  correct: number;
  score: number;
  interval: number[];
  median_ms: number | null;
  evidence: string;
  level: number;
  predicted: number;
};
export type Row = {
  puzzle_id: string;
  first: boolean;
  correct: boolean;
  status: string;
  skill: string;
  prompt: string;
  answer: string;
  solution: string;
  elapsed_ms: number;
  level: number;
  attempts: number;
  hints: number;
  assisted: boolean;
  session_id: string;
  at: number;
};
export type Entry = {
  id: string;
  game_id: string;
  status: string;
  mode: string;
  created_at: string;
  provenance: string;
};
export type Tile = { owner: number; level: number; op: string };
export type State = Entry &
  components["schemas"]["PublicState"] & {
    ended: number;
    plan?: string;
    timed: boolean;
    phase: string;
    total: number;
    index: number;
    level: number;
    version: number;
    challenge_id: string;
    deadline: number;
    server_time: number;
    score: number;
    question?: {
      prompt: string;
      terms?: number[];
      choices?: number[];
      tokens?: Record<string, number>;
      ops: string;
    };
    feedback?: Row & { message?: string };
    hint?: string;
    hints: number;
    attempts: number;
    board?: Tile[];
    legal: number[];
    selected: number;
    bot: string;
    opponent: number;
    outcome: string;
    bot_move: string;
    side: number;
    before?: Stat;
    after?: Stat;
    rows: Row[];
    stats: Record<string, Stat>;
    suggested: string;
    answered: number;
    correct: number;
  };
export class Failure extends Error {
  constructor(
    public code: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function request<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const r = await fetch("/api/lab/" + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  const text = await r.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Failure(
        r.status || 502,
        "Lab is temporarily unavailable. Retry shortly.",
      );
    }
  }
  if (!r.ok) {
    const msg =
      data && typeof data === "object" && "message" in data
        ? String((data as { message?: unknown }).message || "Retry request")
        : "Retry request";
    throw new Failure(r.status, msg);
  }
  return z
    .union([z.record(z.string(), z.unknown()), z.array(z.unknown())])
    .parse(data) as T;
}
let boot: Promise<{ id: string; preferences: Partial<Pref> }> | undefined;
export function guest() {
  return (boot ??= request<{ id: string; preferences: Partial<Pref> }>("me")
    .catch(async (e) => {
      if (!(e instanceof Failure) || e.code !== 401) throw e;
      await request("guests", {});
      return request<{ id: string; preferences: Partial<Pref> }>("me");
    })
    .catch((e) => {
      boot = undefined;
      throw e;
    }));
}
export function download(o: unknown, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(o, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export type Run = (fn: () => Promise<void>) => void;
export type Start = (game: string, opts?: Record<string, unknown>) => void;
export type Practice = (skill: string, opts?: Record<string, unknown>) => void;
