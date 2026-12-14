import { z } from "zod";
import example from "../contracts/duel.json";
const count = z.number().int().nonnegative();
export const duel = z
  .object({
    schema_version: z.literal("1.0"),
    event_id: z.string(),
    type: z.literal("duel.completed"),
    source: z.enum(["fixture_host", "local"]),
    subject_ref: z.string(),
    duel_id: z.string(),
    game_kind: z.literal("math_duel"),
    completed_at: z.iso.datetime({ offset: true }),
    summary: z.object({ answered: count, correct: count }),
    observations: z
      .array(
        z.object({
          item_ref: z.string(),
          skill: z.string(),
          difficulty_level: count.min(1).max(5),
          correct: z.boolean(),
          elapsed_ms: count.nullable(),
          hints_used: count,
        }),
      )
      .max(500)
      .default([]),
    coverage: z.object({ observations_complete: z.boolean() }),
  })
  .refine((x) => {
    const n = x.observations.length,
      hits = x.observations.filter((y) => y.correct).length;
    return (
      new Set(x.observations.map((y) => y.item_ref)).size === n &&
      hits <= x.summary.correct &&
      n - hits <= x.summary.answered - x.summary.correct &&
      (!x.coverage.observations_complete || n === x.summary.answered)
    );
  });
export const context = z.object({
  schema_version: z.literal("1.0"),
  locale: z.string(),
  subject_ref: z.string(),
  capabilities: z.object({
    completed_duel_summary: z.boolean(),
    per_item_observations: z.boolean(),
    practice_completion_callback: z.boolean(),
    host_navigation: z.boolean(),
  }),
});
export const event = z
  .object({
    schema_version: z.literal("1.0"),
    event_id: z.string().min(1),
    correlation_id: z.string().min(1),
    occurred_at: z.iso.datetime(),
    type: z.enum([
      "lab.practice.started",
      "lab.practice.completed",
      "lab.session.completed",
      "lab.navigation.requested",
    ]),
    payload: z
      .object({
        plan_id: z.string().nullable(),
        skill: z.string(),
        answered: count,
        correct: count,
        hints: count,
        provenance: z.enum(["fixture", "local"]),
        model_version: z.literal("grid1"),
      })
      .strict(),
  })
  .strict()
  .refine((x) => x.payload.correct <= x.payload.answered);
export const ack = z.object({
  event_id: z.string(),
  status: z.enum(["accepted", "duplicate", "unsupported"]),
});
export type Duel = z.infer<typeof duel>;
export type Outbound = z.infer<typeof event>;
type Handler = (value: Duel) => void;
export interface LabHostBridge {
  readonly kind: "local-web" | "fixture-host" | "authorized-host";
  getContext(): Promise<z.infer<typeof context>>;
  getCompletedDuel(id: string): Promise<Duel | null>;
  navigate(path: string): Promise<void>;
  publish(e: Outbound): Promise<z.infer<typeof ack>>;
  subscribe(handler: Handler): () => void;
}
export class LocalWebProvider implements LabHostBridge {
  readonly kind: "local-web" | "fixture-host" = "local-web";
  readonly log = new Map<string, Outbound>();
  private handlers = new Set<Handler>();
  constructor(
    private subject: string,
    private route: (path: string) => void,
    private lookup: (id: string) => Promise<unknown>,
    private callbacks = true,
  ) {}
  async getContext() {
    return context.parse({
      schema_version: "1.0",
      subject_ref: this.subject,
      locale: "en",
      capabilities: {
        completed_duel_summary: true,
        per_item_observations: true,
        practice_completion_callback: this.callbacks,
        host_navigation: true,
      },
    });
  }
  async getCompletedDuel(id: string) {
    const data = await this.lookup(id);
    if (!data) return null;
    const d = duel.parse(data);
    this.handlers.forEach((h) => h(d));
    return d;
  }
  async navigate(path: string) {
    if (!/^\/[a-z0-9/~_-]*$/i.test(path) || path.includes("//"))
      throw Error("Unknown destination");
    this.route(path);
  }
  async publish(input: Outbound) {
    const e = event.parse(input),
      prior = this.log.get(e.event_id);
    if (prior && JSON.stringify(prior) !== JSON.stringify(e))
      throw Error("Event conflict");
    if (this.callbacks) this.log.set(e.event_id, e);
    return ack.parse({
      event_id: e.event_id,
      status: !this.callbacks
        ? "unsupported"
        : prior
          ? "duplicate"
          : "accepted",
    });
  }
  subscribe(h: Handler) {
    this.handlers.add(h);
    return () => {
      this.handlers.delete(h);
    };
  }
}
export class FixtureHostProvider extends LocalWebProvider {
  readonly kind = "fixture-host" as const;
  constructor(route: (p: string) => void) {
    super(example.subject_ref, route, async (id) =>
      id === example.duel_id ? example : null,
    );
  }
}
