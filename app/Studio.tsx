import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Practice, request, download, Run } from "./client";
import { Shuffle, Download } from "lucide-react";
type Puzzle = {
  public_payload: {
    prompt: string;
    tokens?: Record<string, number>;
    choices?: number[];
  };
  primary_skill: string;
  solution: { worked: string };
  features: Record<string, unknown>;
  estimated_level: number;
  validation: string;
};
type Batch = {
  rejected_count: number;
  duplicate_count: number;
  unknown_count: number;
  unattempted_count: number;
  id: string;
  items: Puzzle[];
  requested_count: number;
  accepted_count: number;
  attempted_count: number;
  status: string;
  rate: number;
  p50_ms: number;
  p95_ms: number;
  elapsed_ms: number;
  completeness: string[];
  reasons: Record<string, number>;
};
export function Candidate({ p }: { p: Puzzle }) {
  const [show, reveal] = useState(false);
  return (
    <section className="stack">
      <strong>
        ✓ {p.validation} · {p.primary_skill}
      </strong>
      <h2>{p.public_payload.prompt}</h2>
      {p.public_payload.tokens && (
        <div className="terms">
          {Object.values(p.public_payload.tokens).map((x, i) => (
            <b key={i}>{x}</b>
          ))}
        </div>
      )}
      {p.public_payload.choices?.join(" · ")}
      <button onClick={() => reveal(!show)}>
        {show ? "Hide solution" : "Reveal solution"}
      </button>
      {show && (
        <>
          <b>{p.solution.worked}</b>
          <small>Heuristic level {p.estimated_level} · Rubric 1</small>
          <details>
            <summary>Solver & generation details</summary>
            <pre>{JSON.stringify(p, null, 2)}</pre>
          </details>
        </>
      )}
    </section>
  );
}
export default function Studio({
  practice,
  run,
  busy,
  inspect,
}: {
  practice: Practice;
  run: Run;
  busy: boolean;
  inspect?: string;
}) {
  const [template, set] = useState("arithmetic"),
    [seed, write] = useState("lab-42"),
    [level, change] = useState(2),
    [count, size] = useState(10),
    [ops, pick] = useState("+-*/"),
    [high, bound] = useState(""),
    [low, min] = useState(1),
    [tokens, num] = useState(""),
    [signed, sign] = useState(false),
    [family, rule] = useState("mixed");
  const [batch, store] = useState<Batch>();
  const q = useQuery({
    queryKey: ["inspect", inspect],
    enabled: !!inspect,
    queryFn: () =>
      request<Puzzle>("sessions/" + inspect?.replace("~", "/puzzles/")),
  });
  function generate(preview: boolean) {
    run(async () => {
      const config = {
        template,
        seed,
        count: preview ? 1 : count,
        level,
        ops,
        high: high ? +high : null,
        low,
        tokens: tokens ? +tokens : null,
        signed,
        family,
      };
      if (
        !z
          .object({
            seed: z.string().min(1).max(80),
            count: z.number().int().min(1).max(1000),
            ops: z.string().min(1),
          })
          .safeParse(config).success ||
        (high && +high < low)
      )
        throw Error("Check seed, range, operators and count (1–1,000).");
      store(
        await request<Batch>(
          "studio/" + (preview ? "preview" : "batches"),
          config,
        ),
      );
    });
  }
  return (
    <>
      <h1>Puzzle Studio</h1>
      <small>Developer sandbox · Excluded from estimates</small>
      {inspect &&
        (q.data ? (
          <Candidate p={q.data} />
        ) : q.error ? (
          <button onClick={() => q.refetch()}>Retry inspection</button>
        ) : (
          <div className="skeleton" />
        ))}
      <div className="studio">
        <section>
          <fieldset className="stack" disabled={busy}>
            <label>
              Template
              <select
                value={template}
                onChange={(e) => {
                  set(e.target.value);
                  bound("");
                  min(1);
                  pick("+-*/");
                  sign(false);
                }}
              >
                <option value="arithmetic">Arithmetic</option>
                <option value="target_expression">Target expression</option>
                <option value="sequence">Sequence</option>
              </select>
            </label>
            <label>
              Seed
              <div className="row">
                <input
                  value={seed}
                  maxLength={80}
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  aria-label="New seed"
                  onClick={() => write(crypto.randomUUID().slice(0, 10))}
                >
                  <Shuffle />
                </button>
              </div>
            </label>
            <div className="row">
              <label>
                Preset
                <select value={level} onChange={(e) => change(+e.target.value)}>
                  {["Beginner", "Easy", "Balanced", "Hard", "Advanced"].map(
                    (x, i) => (
                      <option key={x} value={i + 1}>
                        {i + 1} · {x}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Count
                <input
                  type="number"
                  value={count}
                  min="1"
                  max="1000"
                  onChange={(e) => size(+e.target.value)}
                />
              </label>
            </div>
            {template !== "sequence" ? (
              <>
                <div className="row">
                  {[..."+-*/"].map((x) => (
                    <button
                      key={x}
                      aria-pressed={ops.includes(x)}
                      onClick={() =>
                        pick(ops.includes(x) ? ops.replace(x, "") : ops + x)
                      }
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <div className="row">
                  <label>
                    Minimum
                    <input
                      type="number"
                      value={low}
                      onChange={(e) => min(+e.target.value)}
                    />
                  </label>
                  <label>
                    Maximum
                    <input
                      type="number"
                      placeholder="Auto"
                      value={high}
                      onChange={(e) => bound(e.target.value)}
                    />
                  </label>
                </div>
              </>
            ) : (
              <label>
                Rule family
                <select value={family} onChange={(e) => rule(e.target.value)}>
                  {[
                    "mixed",
                    "arithmetic",
                    "geometric",
                    "quadratic",
                    "alternating",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
            {template === "target_expression" ? (
              <label>
                Tokens (1–20)
                <select value={tokens} onChange={(e) => num(e.target.value)}>
                  <option value="">Automatic</option>
                  {[3, 4, 5].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="check">
                Allow negatives
                <input
                  type="checkbox"
                  checked={signed}
                  onChange={() => sign(!signed)}
                />
              </label>
            )}
            <button onClick={() => generate(true)}>Preview & validate</button>
            <button className="primary" onClick={() => generate(false)}>
              Generate batch
            </button>
          </fieldset>
        </section>
        <div className="stack">
          {busy ? (
            <div className="skeleton" />
          ) : batch ? (
            <>
              <section className="stack">
                <strong>Current run · {batch.status}</strong>
                <h2>
                  {batch.accepted_count} / {batch.requested_count} accepted
                </h2>
                <small>
                  {batch.attempted_count} attempted ·{" "}
                  {batch.elapsed_ms.toFixed(1)} ms · {batch.rate.toFixed(1)}/s
                </small>
                <small>
                  Generation + validation · p50 {batch.p50_ms.toFixed(2)} ms ·
                  p95 {batch.p95_ms.toFixed(2)} ms
                </small>
                <small>
                  {batch.rejected_count} rejected · {batch.duplicate_count}{" "}
                  duplicates · {batch.unknown_count} solver limits ·{" "}
                  {batch.unattempted_count} unattempted
                </small>
                <div>{batch.completeness.join(", ")}</div>
                {Object.entries(batch.reasons).map(([k, v]) => (
                  <div key={k}>
                    {k} × {v}
                  </div>
                ))}
                <button
                  onClick={() =>
                    run(async () =>
                      download(
                        await request("studio/batches/" + batch.id + "/export"),
                        "lab-batch",
                      ),
                    )
                  }
                >
                  <Download /> Export JSON
                </button>
                {!!batch.items.length && (
                  <button
                    className="primary"
                    onClick={() =>
                      practice(batch.items[0].primary_skill, {
                        batch_id: batch.id,
                        timed: false,
                      })
                    }
                  >
                    Play first puzzle
                  </button>
                )}
              </section>
              <small>
                Showing {batch.items.length} accepted items · Export includes
                all solutions
              </small>
              {batch.items.map((p, i) => (
                <Candidate p={p} key={batch.id + i} />
              ))}
            </>
          ) : (
            <section>
              <h2>How validation works</h2>
              <p>
                Arithmetic uses exact fractions to check integer results.
                Expressions use subset search, then an independent parser.
                Sequences must agree across matching configured families.
              </p>
              <small>
                Levels are heuristics. Duplicates, out-of-range candidates and
                resource limits can reduce yield.
              </small>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
