"use client";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  useQuery,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  FlaskConical,
  House,
  Gamepad2,
  ChartNoAxesColumn,
  UserRound,
  ArrowRight,
  ChevronRight,
  Timer,
  ScanLine,
} from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import {
  request,
  guest,
  Failure,
  names,
  skills,
  Entry,
  State,
  Run,
  Start,
  Practice,
  Stat,
  Row,
  download,
} from "./client";
import Play from "./Play";
import SkillMap from "./SkillMap";
import { provider, Simulator, Callback } from "./Host";
import type { LabHostBridge } from "../packages/host-bridge";
import dynamic from "next/dynamic";
const Studio = dynamic(() => import("./Studio"), {
  loading: () => <div className="skeleton" />,
});
const nav = [
  ["", "Home", House],
  ["arcade", "Arcade", Gamepad2],
  ["intelligence", "Insights", ChartNoAxesColumn],
  ["studio", "Studio", FlaskConical],
] as const;
export default function Lab() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Shell />
    </QueryClientProvider>
  );
}
function Shell() {
  const path = usePathname();
  const user = useQuery({
    queryKey: ["guest"],
    queryFn: guest,
    retry: (count, error) =>
      count < 2 && (!(error instanceof Failure) || error.code >= 500),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 3000),
  });
  if (user.error)
    return (
      <main>
        Connection lost.{" "}
        <button onClick={() => void user.refetch()}>Reconnect</button>
      </main>
    );
  if (!user.data)
    return (
      <main aria-busy="true">
        <div className="skeleton" />
      </main>
    );
  return <Screen key={path} path={path} user={user.data} />;
}
function Screen({
  path,
  user,
}: {
  path: string;
  user: Awaited<ReturnType<typeof guest>>;
}) {
  const [, root, entry, embeddedId] = path.split("/");
  const embedded = root === "embed";
  const page = embedded
      ? embeddedId
        ? entry === "game"
          ? "play"
          : entry
        : "embed"
      : root,
    id = embedded ? embeddedId : entry;
  const [bridge] = useState(() => provider(embedded, user.id));
  const [prefs, setPrefs] = useState({
    sound: false,
    reduced: false,
    timed: false,
    ...user.preferences,
  });
  const [timed, setTimed] = useState(!!prefs.timed);
  const [focus, setFocus] = useState("addition"),
    [count, setCount] = useState(8),
    [level, setLevel] = useState(0);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const run: Run = async (fn) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  function go(to: string) {
    void bridge.navigate(
      embedded && to !== "/"
        ? to.startsWith("/play/")
          ? to.replace("/play/", "/embed/game/")
          : to.startsWith("/review/")
            ? "/embed" + to
            : "/embed"
        : to,
    );
  }
  const historyQuery = useQuery({
    queryKey: ["history", path],
    queryFn: () => request<Entry[]>("sessions"),
    enabled: page !== "play",
  });
  const historyList =
    historyQuery.data?.filter((x) => x.provenance === "local") || [];
  const recent = historyList.find((x) => x.status === "completed"),
    active = historyList.find((x) => x.status === "active");
  const start: Start = (game, opts = {}) =>
    run(async () => {
      const s = await request<State>("sessions", {
        game_id: game,
        timed,
        fixture: embedded,
        ...opts,
      });
      go("/play/" + s.id);
    });
  const practice: Practice = (skill, opts = {}) =>
    run(async () => {
      const p = await request<{ id: string }>("practice/plans", {
        skill,
        timed,
        count,
        fixture: embedded,
        ...opts,
      });
      const s = await request<State>("practice/plans/" + p.id + "/start", {});
      go("/play/" + s.id);
    });
  const timer = (
    <label className="check">
      <Timer size={20} />
      Timed mode
      <input
        type="checkbox"
        checked={timed}
        onChange={(e) => setTimed(e.target.checked)}
      />
    </label>
  );
  const disclaimer = (
    <small>Unofficial concept · Not affiliated with Matiks</small>
  );
  const diagnostic = (
    <section className="diagnosticHero">
      <div>
        <strong>SKILL CHECK</strong>
        <h2>Find your skill level</h2>
        <p>12 questions · Solo math duel</p>
        <button className="primary" onClick={() => go("/diagnostic")}>
          Quick diagnostic <ArrowRight size={18} />
        </button>
      </div>
      <div className="scope">
        <ScanLine size={104} strokeWidth={1.3} />
        <b>±</b>
      </div>
    </section>
  );
  const list = (
    <div className="stack">
      {historyList.map((x) => (
        <button
          key={x.id}
          onClick={() =>
            go((x.status === "active" ? "/play/" : "/review/") + x.id)
          }
        >
          {names[x.game_id]}
          <small>
            {new Date(x.created_at).toLocaleDateString()} · {x.status}
          </small>
        </button>
      ))}
    </div>
  );
  let content: React.ReactNode;
  switch (page) {
    case "":
      content = (
        <>
          {active && (
            <button className="wide" onClick={() => go("/play/" + active.id)}>
              Resume {names[active.game_id]} <ChevronRight />
            </button>
          )}
          {diagnostic}
          <button className="daily" onClick={() => start("daily")}>
            <span>✦</span>
            <div>
              Daily mix<small>6 puzzles · Resets at midnight UTC</small>
            </div>
            <ArrowRight />
          </button>
          <div className="row">
            <h2>Arcade</h2>
            <button className="link" onClick={() => go("/arcade")}>
              View all <ChevronRight size={16} />
            </button>
          </div>
          <Arcade go={go} start={start} home />
          <h2>Keep learning</h2>
          <div className="pair">
            <button
              onClick={() => go(recent ? "/review/" + recent.id : "/embed")}
            >
              {recent ? "Review last game" : "Sample review · Simulated"}
              <ArrowRight />
            </button>
            <button onClick={() => go("/studio")}>
              Puzzle Studio <FlaskConical />
            </button>
          </div>
        </>
      );
      break;
    case "diagnostic":
      content = (
        <section className="stack">
          <strong>LOCAL MATH DUEL · SOLO</strong>
          <h1>Quick diagnostic</h1>
          <p>
            Three questions each on addition, subtraction, multiplication and
            exact division. Your first answer counts. Skip any question.
          </p>
          {timer}
          <small>
            {timed
              ? "90 seconds for the whole set"
              : "Untimed · Pause whenever you like"}
          </small>
          <button className="primary" onClick={() => start("diagnostic")}>
            Start diagnostic <ArrowRight />
          </button>
        </section>
      );
      break;
    case "embed":
      content = (
        <Simulator
          bridge={bridge}
          entry={entry}
          practice={practice}
          start={start}
          run={run}
        />
      );
      break;
    case "play":
      content = <Play id={id} go={go} sound={prefs.sound} />;
      break;
    case "review":
      content = (
        <Review
          bridge={bridge}
          id={id}
          go={go}
          practice={practice}
          start={start}
        />
      );
      break;
    case "arcade":
      content = (
        <>
          <h1>Arcade</h1>
          {timer}
          <Arcade go={go} start={start} game={id} />
        </>
      );
      break;
    case "practice":
      content = (
        <section className="stack">
          <h1>Practice</h1>
          <Skill value={focus} change={setFocus} />
          <label>
            Questions
            <select value={count} onChange={(e) => setCount(+e.target.value)}>
              {[8, 10, 12].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Level level={level} change={setLevel} />
          {timer}
          <button
            className="primary"
            onClick={() => practice(focus, { level: level || null })}
          >
            Begin practice
          </button>
        </section>
      );
      break;
    case "intelligence":
      content = (
        <>
          <div className="row">
            <h1>Insights</h1>
            <button className="link" onClick={() => go("/embed/review")}>
              Simulated example
            </button>
          </div>
          {timer}
          <Level level={level} change={setLevel} all />
          <Insights timed={timed} level={level} practice={practice} go={go} />
          <h2>Recent sessions</h2>
          {list}
        </>
      );
      break;
    case "studio":
      content = (
        <Studio inspect={id} run={run} busy={busy} practice={practice} />
      );
      break;
    case "privacy":
    case "profile":
      content = (
        <>
          <h1>Guest {user.id.slice(0, 6)}</h1>
          <section className="stack">
            {(["sound", "reduced", "timed"] as const).map((k, i) => (
              <label className="check" key={k}>
                {["Sound effects", "Reduce motion", "Timed by default"][i]}
                <input
                  type="checkbox"
                  checked={prefs[k]}
                  onChange={() =>
                    run(async () => {
                      const next = { ...prefs, [k]: !prefs[k] };
                      await request("me/preferences", next, "PATCH");
                      Object.assign(user.preferences, next);
                      setPrefs(next);
                    })
                  }
                />
              </label>
            ))}
          </section>
          <h2>Privacy & about</h2>
          {disclaimer}
          <p>
            Local guest games, answers, server timings, settings and Studio
            batches are stored for 30 days. Expired data is cleared on guest
            creation. No third-party trackers. Reset creates a fresh guest.
          </p>
          <button
            onClick={() =>
              run(async () =>
                download(await request("me/export"), "lab-history"),
              )
            }
          >
            Export history
          </button>
          <button
            onClick={() => {
              if (confirm("Delete all guest data and reset?"))
                run(async () => {
                  await request("me", undefined, "DELETE");
                  history.replaceState(null, "", "/");
                  location.reload();
                });
            }}
          >
            Delete guest & reset
          </button>
          <button onClick={() => go("/embed")}>Host simulator</button>
          {list}
        </>
      );
      break;
    default:
      content = <button onClick={() => go("/")}>Return home</button>;
  }
  const full = page === "play" || embedded;
  return (
    <MotionConfig reducedMotion={prefs.reduced ? "always" : "user"}>
      <div className={(full ? "full " : "") + (prefs.reduced ? "reduced" : "")}>
        {!full && (
          <nav>
            <h2>
              <FlaskConical /> Matiks Lab
            </h2>
            {nav.map(([key, label, Icon]) => (
              <button
                className={page === key ? "current" : ""}
                key={key}
                onClick={() => go("/" + key)}
              >
                <Icon size={22} />
                {label}
              </button>
            ))}
          </nav>
        )}
        <main>
          {embedded && (
            <div className="row">
              <strong>Simulated Matiks host</strong>
              <button onClick={() => go("/")}>Close</button>
            </div>
          )}
          {!full && (
            <header>
              <div>
                <h1>
                  <FlaskConical /> Matiks <em>Lab</em>
                </h1>
                {disclaimer}
              </div>
              <button aria-label="Profile" onClick={() => go("/profile")}>
                <UserRound size={21} />
              </button>
            </header>
          )}
          {error || historyQuery.error ? (
            <div role="alert">
              {error || "History unavailable"}{" "}
              <button onClick={() => location.reload()}>Reload</button>
            </div>
          ) : null}
          <motion.div
            className="stack"
            initial={{ opacity: 0.86, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            aria-busy={busy}
          >
            {content}
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
function Skill({
  value,
  change,
}: {
  value: string;
  change: (x: string) => void;
}) {
  return (
    <label>
      Focus skill
      <select value={value} onChange={(e) => change(e.target.value)}>
        {skills.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Level({
  level,
  change,
  all,
}: {
  level: number;
  change: (x: number) => void;
  all?: boolean;
}) {
  return (
    <label>
      Difficulty
      <select value={level} onChange={(e) => change(+e.target.value)}>
        <option value="0">{all ? "All levels" : "Adaptive"}</option>
        {[1, 2, 3, 4, 5].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Scale({ stat: x }: { stat: Stat }) {
  return x.n ? (
    <>
      <b>
        {x.score} / 100 · {x.evidence}
      </b>
      <small>
        Model interval {x.interval.join("–")} · {x.correct}/{x.n} first try{" "}
        {x.median_ms != null
          ? "· Median " + (x.median_ms / 1000).toFixed(1) + "s"
          : ""}
      </small>
    </>
  ) : (
    <small>Not measured</small>
  );
}
function Insights({
  timed,
  level,
  practice,
  go,
}: {
  timed: boolean;
  level: number;
  practice: Practice;
  go: (p: string) => void;
}) {
  const [selected, select] = useState("");
  const suffix = "?timed=" + timed + "&level=" + level;
  const q = useQuery({
    queryKey: ["profile", suffix],
    queryFn: () =>
      request<{
        stats: Record<string, Stat>;
        suggested: string;
        timeouts: number;
        insights: {
          skill: string;
          calibration: (Stat & { difficulty: number })[];
        }[];
      }>("intelligence/profile" + suffix),
  });
  if (!q.data)
    return q.error ? (
      <button onClick={() => q.refetch()}>Retry</button>
    ) : (
      <div className="skeleton" />
    );
  const { stats } = q.data;
  const suggested = selected || q.data.suggested;
  const active = suggested || skills.find((k) => stats[k].n) || skills[0];
  return (
    <>
      <small>
        Local · Unassisted first answers · Estimates use a model-based 80%
        interval. Timing includes network delay. Timeouts excluded ·{" "}
        {q.data.timeouts}
      </small>
      <SkillMap stats={stats} selected={active} onSelect={select} />
      {suggested ? (
        <button className="primary" onClick={() => practice(suggested)}>
          Practice {suggested} · Level {stats[suggested].level}
        </button>
      ) : (
        <button onClick={() => go("/diagnostic")}>
          Build a baseline · Quick diagnostic
        </button>
      )}
      {suggested && (
        <small>
          Level {stats[suggested].level} is closest to a 75% target. Estimated
          success {stats[suggested].predicted}% ·{" "}
          {stats[suggested].predicted < 65 || stats[suggested].predicted > 85
            ? "Outside the 65–85% band"
            : "Within the 65–85% band"}
        </small>
      )}
      <Progression suffix={suffix} />
      <div className="pair">
        {skills.map((k) => (
          <section key={k}>
            <h3>{k}</h3>
            <Scale stat={stats[k]} />
            {stats[k].n > 0 && (
              <details>
                <summary>Evidence by difficulty</summary>
                {q.data.insights
                  .find((x) => x.skill === k)
                  ?.calibration.map((row) => (
                    <small key={row.difficulty}>
                      L{row.difficulty} · {row.correct}/{row.n} correct{" "}
                      {row.median_ms != null
                        ? "· " + (row.median_ms / 1000).toFixed(1) + "s median"
                        : ""}
                    </small>
                  ))}
              </details>
            )}
            {!!stats[k].n && (
              <progress
                aria-label={k + " accuracy"}
                value={stats[k].correct}
                max={stats[k].n}
              />
            )}
          </section>
        ))}
      </div>
    </>
  );
}
function Review({
  id,
  go,
  practice,
  start,
  bridge,
}: {
  bridge: LabHostBridge;
  id: string;
  go: (p: string) => void;
  practice: Practice;
  start: Start;
}) {
  const q = useQuery({
    queryKey: ["review", id],
    queryFn: () => request<State>("sessions/" + id + "/review"),
  });
  const [selected, set] = useState("");
  if (!q.data)
    return q.error ? (
      <button onClick={() => go("/play/" + id)}>Check session</button>
    ) : (
      <div className="skeleton" />
    );
  const s = q.data,
    skill = selected || s.suggested || "addition";
  return (
    <>
      <strong>
        {s.provenance} · {s.mode} · {s.status}
      </strong>
      <h1>
        {s.game_id === "diagnostic" ? "Post-duel review" : names[s.game_id]}
      </h1>
      {bridge.kind === "fixture-host" && <Callback bridge={bridge} s={s} />}
      <section>
        <h2>
          {s.outcome ||
            s.correct + " correct · " + (s.answered - s.correct) + " incorrect"}
        </h2>
        <p>
          {s.answered} answered of {s.total} · {s.score} points
        </p>
        {s.game_id === "nexus" && s.board && (
          <p>
            Captured {s.board.filter((t) => t.owner === 1).length - 1} tiles in{" "}
            {s.index} turns against the {s.bot} bot.
          </p>
        )}
        {s.game_id === "diagnostic" && (
          <small>
            Skills with fewer than 5 answers have limited evidence.{" "}
            {skills
              .slice(0, 4)
              .filter((k) => !s.stats[k].n)
              .map((k) => k + " not measured")
              .join(" · ")}
          </small>
        )}
        {s.before && s.after && (
          <>
            <h3>Before</h3>
            <Scale stat={s.before} />
            <h3>After</h3>
            <Scale stat={s.after} />
          </>
        )}
        {skills
          .filter((k) => s.stats[k]?.n)
          .map((k) => (
            <div key={k}>
              <h3>{k}</h3>
              <Scale stat={s.stats[k]} />
            </div>
          ))}
      </section>
      {s.game_id === "diagnostic" && (
        <SkillMap diagnostic stats={s.stats} selected={skill} onSelect={set} />
      )}
      <section className="stack">
        <h2>Train next</h2>
        <Skill value={skill} change={set} />
        <small>
          {s.stats[skill]?.n
            ? s.stats[skill].correct +
              " of " +
              s.stats[skill].n +
              " unassisted first answers correct. "
            : ""}
          Small samples are tentative. Try 8 fresh questions.
        </small>
        <button
          className="primary"
          onClick={() =>
            practice(skill, {
              source_session_id: id,
              timed: s.mode === "timed",
            })
          }
        >
          Practice this skill <ArrowRight />
        </button>
      </section>
      <Replay id={id} />
      <h2>Timeline</h2>
      {s.rows.map((x: Row, i) => (
        <section key={i}>
          <small>
            {i + 1} · {x.skill} · L{x.level} ·{" "}
            {(x.elapsed_ms / 1000).toFixed(1)}s · {x.attempts} tries · {x.hints}{" "}
            hints
          </small>
          <h3>{x.prompt}</h3>
          <b className={x.correct ? "good" : "bad"}>
            {x.status === "answered"
              ? x.correct
                ? "✓ Correct"
                : "× Incorrect"
              : x.status}{" "}
            · {x.answer ?? "No answer"}
          </b>
          <p>{x.solution}</p>
          {bridge.kind === "local-web" && (
            <button onClick={() => go("/studio/" + id + "~" + x.puzzle_id)}>
              Inspect in Studio
            </button>
          )}
        </section>
      ))}
      {s.game_id !== "drill" && (
        <button onClick={() => start(s.game_id, { timed: s.mode === "timed" })}>
          Play again
        </button>
      )}
      <button onClick={() => go("/intelligence")}>
        {bridge.kind === "local-web"
          ? "Review another session"
          : "Host simulator"}
      </button>
    </>
  );
}
import Arcade from "./Arcade";

function Replay({ id }: { id: string }) {
  const [pos, step] = useState(0),
    [playing, toggle] = useState(false);
  const q = useQuery({
    queryKey: ["events", id],
    queryFn: () =>
      request<
        {
          event_type: string;
          actor: string;
          created_at: string;
          payload: {
            type?: string;
            tile?: number;
            correct?: boolean;
            answer?: string;
          };
        }[]
      >("sessions/" + id + "/replay"),
  });
  const rows = q.data || [],
    x = rows[pos];
  useEffect(() => {
    if (playing && pos < rows.length - 1) {
      const t = setTimeout(() => step(pos + 1), 800);
      return () => clearTimeout(t);
    }
  }, [pos, playing, rows.length]);
  if (!x)
    return q.error ? (
      <button onClick={() => q.refetch()}>Retry replay</button>
    ) : null;
  return (
    <section className="stack">
      <h2>
        Replay · {pos + 1}/{rows.length}
      </h2>
      <small>
        +
        {(
          (Date.parse(x.created_at) - Date.parse(rows[0].created_at)) /
          1000
        ).toFixed(1)}
        s · {x.actor}
      </small>
      <b>
        {x.payload.type || x.event_type.replace("lab.", "")}{" "}
        {x.payload.tile != null ? "tile " + (x.payload.tile + 1) : ""}{" "}
        {x.payload.answer}{" "}
        {x.payload.correct == null ? "" : x.payload.correct ? "✓" : "×"}
      </b>
      <div className="row">
        <button disabled={!pos} onClick={() => step(pos - 1)}>
          Back
        </button>
        <button
          onClick={() => {
            if (pos === rows.length - 1) {
              step(0);
              toggle(true);
            } else toggle(!playing);
          }}
        >
          {pos === rows.length - 1 ? "Replay" : playing ? "Pause" : "Play"}
        </button>
        <button
          disabled={pos === rows.length - 1}
          onClick={() => step(pos + 1)}
        >
          Step
        </button>
      </div>
    </section>
  );
}
function Progression({ suffix }: { suffix: string }) {
  const q = useQuery({
    queryKey: ["progress", suffix],
    queryFn: () => request<Row[]>("intelligence/history" + suffix),
  });
  const rows =
    q.data?.filter((x) => x.status === "answered" && !x.assisted).reverse() ||
    [];
  const groups = Object.values(
    Object.groupBy(rows, (x) => x.session_id),
  ).filter((x): x is Row[] => !!x);
  return groups.length ? (
    <section>
      <h3>First-try accuracy</h3>
      <small>Last 150 observations · Oldest first</small>
      {groups.slice(-8).map((g) => (
        <div className="row" key={g[0].session_id}>
          <small>{new Date(g[0].at * 1000).toLocaleDateString()}</small>
          <progress
            aria-label="Accuracy"
            max={g.length}
            value={g.filter((x) => x.first).length}
          />
          <b>
            {Math.round((100 * g.filter((x) => x.first).length) / g.length)}%
          </b>
        </div>
      ))}
    </section>
  ) : null;
}
