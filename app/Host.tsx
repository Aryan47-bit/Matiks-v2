import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  FixtureHostProvider,
  LocalWebProvider,
  LabHostBridge,
  Outbound,
} from "../packages/host-bridge";
import { request, State, Practice, Start, Run } from "./client";
import sample from "../packages/contracts/duel.json";
function navigate(to: string) {
  history.pushState(null, "", to);
  window.scrollTo(0, 0);
}
export function provider(embedded: boolean, subject: string): LabHostBridge {
  if (embedded) return new FixtureHostProvider(navigate);
  return new LocalWebProvider(subject, navigate, async (id) => {
    const s = await request<State>("sessions/" + id + "/review");
    if (s.game_id !== "diagnostic" || s.provenance !== "local") return null;
    return {
      type: "duel.completed",
      game_kind: "math_duel",
      schema_version: "1.0",
      event_id: id,
      subject_ref: subject,
      source: "local",
      duel_id: id,
      completed_at: new Date(s.ended * 1000).toISOString(),
      summary: { answered: s.answered, correct: s.correct },
      observations: s.rows
        .filter((x) => x.status === "answered")
        .map((x) => ({
          item_ref: x.puzzle_id,
          skill: x.skill,
          difficulty_level: x.level,
          correct: x.correct,
          elapsed_ms: x.elapsed_ms,
          hints_used: x.hints,
        })),
      coverage: { observations_complete: true },
    };
  });
}
export function Simulator({
  bridge,
  entry,
  practice,
  start,
  run,
}: {
  bridge: LabHostBridge;
  entry: string;
  practice: Practice;
  start: Start;
  run: Run;
}) {
  const [focus, set] = useState("");
  const q = useQuery({
    queryKey: ["host", entry],
    queryFn: async () => {
      const duel = await bridge.getCompletedDuel(sample.duel_id);
      if (!duel) throw Error("Missing event");
      const result = await request<{ id: string }>("host/fixture/events", duel);
      return { duel, id: result.id };
    },
  });
  if (q.error)
    return (
      <button onClick={() => q.refetch()}>Demo unavailable · Retry</button>
    );
  if (!q.data) return <div className="skeleton" />;
  const { duel, id } = q.data;
  const skill =
    focus || duel.observations.find((x) => !x.correct)?.skill || "addition";
  return (
    <>
      <h1>Host simulator</h1>
      <small>
        {bridge.kind} · Synthetic example · Excluded from your Insights
      </small>
      {entry === "review" || entry === "practice" ? (
        <section className="stack">
          <h2>Post-duel review</h2>
          <b>
            {duel.summary.correct} correct of {duel.summary.answered} answered
          </b>
          <small>
            Partial coverage · {duel.observations.length} item records supplied.
            Other answers unknown.
          </small>
          {duel.observations.map((x) => (
            <button
              aria-pressed={skill === x.skill}
              key={x.item_ref}
              onClick={() => set(x.skill)}
            >
              {x.skill} · {x.correct ? "Correct" : "Missed"} ·{" "}
              {x.elapsed_ms ? x.elapsed_ms / 1000 + "s" : "Time unknown"}
            </button>
          ))}
          <button
            className="primary"
            onClick={() => practice(skill, { import_id: id })}
          >
            Practice {skill}
          </button>
        </section>
      ) : (
        <>
          <button
            className="primary"
            onClick={() => run(() => bridge.navigate("/embed/review"))}
          >
            Open sample Math Duel
          </button>
          <button onClick={() => start("nexus")}>
            Play simulated host game
          </button>
        </>
      )}
      <details>
        <summary>Incoming event</summary>
        <pre>{JSON.stringify(duel, null, 2)}</pre>
      </details>
    </>
  );
}
export function Callback({ bridge, s }: { bridge: LabHostBridge; s: State }) {
  const q = useQuery({
    queryKey: ["callback", s.id],
    queryFn: async () => {
      const payload: Outbound = {
        schema_version: "1.0",
        event_id: s.id,
        correlation_id: s.plan ? sample.duel_id : s.id,
        occurred_at: new Date(s.ended * 1000).toISOString(),
        type: s.plan ? "lab.practice.completed" : "lab.session.completed",
        payload: {
          plan_id: s.plan || null,
          answered: s.answered,
          correct: s.correct,
          skill: s.suggested,
          hints: s.rows.reduce((a, x) => a + x.hints, 0),
          provenance: "fixture",
          model_version: "grid1",
        },
      };
      return { event: payload, ack: await bridge.publish(payload) };
    },
    enabled: s.status === "completed" && s.provenance === "fixture",
  });
  return q.data ? (
    <section>
      <h2>Host callback · {q.data.ack.status}</h2>
      <pre>{JSON.stringify(q.data, null, 2)}</pre>
    </section>
  ) : q.error ? (
    <button onClick={() => q.refetch()}>Retry callback</button>
  ) : null;
}
