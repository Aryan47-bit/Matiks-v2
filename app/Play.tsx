import { useEffectEvent, useEffect, useState, useRef } from "react";
import { request, State, names, Failure } from "./client";
import { X, Pause, Delete } from "lucide-react";
export default function Play({
  id,
  go,
  sound,
}: {
  id: string;
  go: (p: string) => void;
  sound: boolean;
}) {
  const [s, set] = useState<State>(),
    [input, write] = useState<string[]>([]),
    [err, error] = useState(""),
    [busy, lock] = useState(false),
    [left, tick] = useState(0);
  const [pending, retry] = useState<unknown>(null),
    working = useRef(false);
  const url = "sessions/" + id;
  function accept(v: State) {
    if (v.status !== "active") {
      go("/review/" + id);
      return;
    }
    set((old) => (old && old.version > v.version ? old : v));
  }
  async function refresh() {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const latest = await request<State>(url);
        accept(latest);
        if (latest.phase !== "answer") write([]);
        error("");
        return;
      } catch (e) {
        if (attempt === 0 && (!(e instanceof Failure) || e.code >= 500)) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        error("Could not reconnect.");
      }
    }
  }
  const sync = useEffectEvent(() => refresh());
  useEffect(() => {
    const handle = setTimeout(() => void sync(), 0);
    return () => clearTimeout(handle);
  }, [id]);
  useEffect(() => {
    if (!s?.deadline) return;
    const end = Date.now() + 1000 * (s.deadline - s.server_time);
    function update() {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      tick(remaining);
      if (!remaining && !working.current) void sync();
    }
    update();
    const handle = setInterval(update, 500);
    return () => clearInterval(handle);
  }, [s]);
  async function send(type: string, extra: object = {}) {
    if (!s || working.current || (pending && type !== "retry")) return;
    working.current = true;
    lock(true);
    error("");
    const body = pending ?? {
      expected_version: s.version,
      client_action_id: crypto.randomUUID(),
      action: { type, challenge_id: s.challenge_id, ...extra },
    };
    try {
      const v = await request<State>(url + "/actions", body);
      retry(null);
      accept(v);
      if (v.challenge_id !== s.challenge_id || v.phase !== "answer") write([]);
      if (
        sound &&
        type === "submit_answer" &&
        typeof AudioContext !== "undefined"
      ) {
        const a = new AudioContext(),
          o = a.createOscillator(),
          gain = a.createGain();
        gain.gain.value = 0.035;
        o.frequency.value = v.score > s.score ? 680 : 230;
        o.connect(gain).connect(a.destination);
        o.start();
        o.stop(a.currentTime + 0.12);
        o.onended = () => void a.close();
      }
    } catch (e) {
      if (e instanceof Failure && e.code === 409) {
        await refresh();
        write([]);
      }
      retry(e instanceof Failure && e.code < 500 ? null : body);
      error((e as Error).message);
    } finally {
      working.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    if (s?.phase !== "bot") return;
    const handle = setTimeout(() => void sync(), 750);
    return () => clearTimeout(handle);
  }, [s]);
  const [tile, pick] = useState<number>();
  const q = s?.question;
  function press(x: string) {
    if (busy || pending) return;
    if (x === "Enter" && !q?.tokens && !input.length) return;
    if (x === "Enter")
      void send("submit_answer", {
        answer: q?.tokens ? input : input.join(""),
      });
    else if (x === "Backspace") write(input.slice(0, -1));
    else if (x === "±")
      write(input[0] === "-" ? input.slice(1) : ["-", ...input]);
    else if (x === "Clear") write([]);
    else if (input.length < (q?.tokens ? 39 : 8)) write([...input, x]);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (!q || q.choices || e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (
        q.tokens &&
        /^Digit[1-5]$/.test(e.code) &&
        e.shiftKey &&
        e.altKey === false &&
        !["(", ")", "*", "+"].includes(k)
      ) {
        const key = "n" + (+e.code.slice(-1) - 1);
        if (q.tokens[key] && !input.includes(key)) press(key);
        return;
      }
      if (
        k === "Enter" &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(":focus-visible")
      )
        return;
      if (["Enter", "Backspace"].includes(k)) press(k);
      else if (q.tokens) {
        const t = Object.keys(q.tokens).find(
          (x) => String(q.tokens![x]) === k && !input.includes(x),
        );
        if (t) press(t);
        else if (k.length === 1 && (q.ops + "()").includes(k)) press(k);
      } else if (k === "-") press("±");
      else if (/^[0-9]$/.test(k)) press(k);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  if (!s)
    return err ? (
      <button onClick={refresh}>Reconnect</button>
    ) : (
      <div className="skeleton" />
    );
  return (
    <div className={"game stack " + s.game_id}>
      <div className="row gameTitle">
        <button
          aria-label="Quit"
          onClick={() => {
            if (confirm("End this game?")) void send("abandon");
          }}
        >
          <X />
        </button>
        <h2>{names[s.game_id]}</h2>
        {s.deadline ? (
          <b>{left}s</b>
        ) : s.phase === "answer" ? (
          <button aria-label="Pause" onClick={() => send("pause")}>
            <Pause />
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
      <div className="row">
        <b>
          {s.index} / {s.total}
        </b>
        <small>
          {s.provenance} · {s.board && !q ? "Territory" : "L" + s.level}
        </small>
        <b>{s.score} pts</b>
      </div>
      <progress
        aria-label="Questions completed"
        max={s.total}
        value={s.index}
      />
      {err && (
        <div role="alert">
          {err}
          {err === "Could not reconnect." && (
            <button onClick={refresh}>Reconnect</button>
          )}
          {pending != null && (
            <button onClick={() => send("retry")}>Retry last move</button>
          )}
        </div>
      )}
      {s.board && s.phase !== "paused" && (
        <div className={q ? "mini" : "stack"}>
          <div className="row">
            <b className="you">● You {s.score}</b>
            <small>{12 - s.index} turns left</small>
            <b className="bot">◆ Bot {s.opponent}</b>
          </div>
          {!q && (
            <>
              <small>
                {s.bot} bot · Simulated · Tiles{" "}
                {s.board.filter((x) => x.owner === 1).length} vs{" "}
                {s.board.filter((x) => x.owner === 2).length}
              </small>
              <div className="board" aria-label="Territory board" role="group">
                {s.board.map((t, i) => (
                  <button
                    key={i}
                    className={
                      "owner" + t.owner + (tile === i ? " picked" : "")
                    }
                    aria-label={
                      "Row " +
                      (1 + Math.floor(i / 5)) +
                      " column " +
                      ((i % 5) + 1) +
                      " " +
                      ["neutral", "you", "bot"][t.owner] +
                      " " +
                      t.op +
                      " " +
                      t.level +
                      " points"
                    }
                    disabled={!s.legal.includes(i) || busy}
                    onClick={() => pick(i)}
                  >
                    {t.owner
                      ? ["", "●", "◆"][t.owner]
                      : (
                          { "/": "÷", "*": "×", "-": "−", "+": "+" } as Record<
                            string,
                            string
                          >
                        )[t.op]}{" "}
                    <b>{t.level}</b>
                  </button>
                ))}
              </div>
              <small>
                Outlined tiles are reachable. Numbers show points. Highest score
                wins, then most tiles.
              </small>
              <div aria-live="polite">
                {s.phase === "bot" ? (
                  "Bot thinking…"
                ) : (
                  <>
                    {s.bot_move || "Your turn · Select a tile"}
                    {s.feedback && (
                      <div className={s.feedback.correct ? "good" : "bad"}>
                        {s.feedback.correct
                          ? "Captured"
                          : s.feedback.status === "answered"
                            ? "Missed"
                            : s.feedback.status}{" "}
                        · {s.feedback.solution}
                      </div>
                    )}
                  </>
                )}
              </div>
              {s.phase === "select" && (
                <div className="row">
                  <button disabled={busy} onClick={() => send("pass")}>
                    Pass
                  </button>
                  {tile != null && s.legal.includes(tile) && (
                    <button
                      className="primary"
                      onClick={() => {
                        void send("select_tile", { tile_id: tile });
                        pick(undefined);
                      }}
                    >
                      Play tile {tile + 1} · {s.board[tile].level} pts
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {q && (
            <small>
              Tile {s.selected + 1} locked · {s.level} points · One attempt
            </small>
          )}
        </div>
      )}
      {s.phase === "paused" && (
        <button onClick={() => send("resume")}>Resume</button>
      )}
      {s.phase === "feedback" && (
        <section className="stack" aria-live="polite">
          <h2 className={s.feedback?.correct ? "good" : "bad"}>
            {s.feedback?.correct
              ? "Correct!"
              : s.feedback?.status === "answered"
                ? "Incorrect"
                : s.feedback?.status}
          </h2>
          {s.feedback?.solution}
          <button
            disabled={busy}
            className="primary"
            onClick={() => send("next")}
          >
            Next question
          </button>
        </section>
      )}
      {q?.tokens && (
        <small>
          Use all numbers once
          <span className="keyhelp"> · Shift + 1–5 selects a chip</span> ·{" "}
          {s.attempts} attempts · {s.hints} hints
        </small>
      )}
      {q && (
        <fieldset disabled={busy || pending != null} className="stack">
          {q.terms ? (
            <div className="terms series">
              {[...q.terms, "?"].map((x, i) => (
                <b key={i}>{x}</b>
              ))}
            </div>
          ) : (
            <div className="prompt">{q.prompt}</div>
          )}
          {q.choices ? (
            <div className="choices">
              {q.choices.map((x) => (
                <button
                  key={x}
                  onClick={() => send("submit_answer", { answer: String(x) })}
                >
                  {x}
                </button>
              ))}
            </div>
          ) : (
            <>
              {!q.tokens && s.provenance === "studio" && (
                <button onClick={() => press("±")}>± Change sign</button>
              )}
              <output aria-label="Your answer">
                {input
                  .map((x) => q.tokens?.[x] ?? x)
                  .join(q.tokens ? " " : "") || "?"}
              </output>
              <div className={q.tokens ? "tokens" : "pad"}>
                {(q.tokens
                  ? [
                      ...Object.keys(q.tokens),
                      ...q.ops,
                      "(",
                      ")",
                      "Clear",
                      "Backspace",
                    ]
                  : [
                      "1",
                      "2",
                      "3",
                      "4",
                      "5",
                      "6",
                      "7",
                      "8",
                      "9",
                      "Clear",
                      "0",
                      "Backspace",
                    ]
                ).map((x) => (
                  <button
                    key={x}
                    className={q.tokens?.[x] ? "numberChip" : undefined}
                    aria-label={
                      x === "Backspace"
                        ? "Undo"
                        : x === "*" || x === "/"
                          ? x
                          : undefined
                    }
                    disabled={!!q.tokens?.[x] && input.includes(x)}
                    onClick={() => press(x)}
                  >
                    {x === "Backspace" ? (
                      <Delete />
                    ) : (
                      (q.tokens?.[x] ?? (x === "*" ? "×" : x === "/" ? "÷" : x))
                    )}
                  </button>
                ))}
              </div>
              {s.feedback?.message && (
                <div role="alert">{s.feedback.message}</div>
              )}
              {s.hint && <b>{s.hint}</b>}
            </>
          )}
          <div className="row">
            {q.tokens && s.hints < 2 && (
              <button onClick={() => send("hint")}>Hint</button>
            )}
            <button onClick={() => send(s.board ? "pass" : "skip")}>
              {s.board ? "Pass" : "Skip"}
            </button>
            {!q.choices && (
              <button
                className="primary"
                disabled={!q.tokens && !input.length}
                onClick={() => press("Enter")}
              >
                Submit
              </button>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}
