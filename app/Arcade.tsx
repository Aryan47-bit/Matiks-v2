import { useState } from "react";
import { names, Start } from "./client";
import { ArrowRight, Play } from "lucide-react";
const games: Record<string, string[]> = {
  nexus: [
    "Strategy",
    "Capture tiles with quick math.",
    "Start at ●. Pick an outlined neighbor and confirm. Solve once to claim its points. A miss or pass ends your turn. After 12 turns each, most points wins, then most tiles. Timed turns include selection (20s).",
  ],
  rush: [
    "Math",
    "Build an expression. Hit the target.",
    "Use each number once. Tap operators and brackets in order. Undo restores a chip. Only your first valid answer counts toward accuracy. Hints before it exclude the item. Five rounds, 60 seconds each if timed.",
  ],
  shift: [
    "Logic",
    "Find the next number.",
    "Look for a fixed step, ratio, changing gaps or alternating lanes. Other rules can fit finite lists. Choose one of four answers under these rules. Ten rounds, 60 seconds each if timed.",
  ],
};
function Art({ game }: { game: string }) {
  const values =
    game === "nexus"
      ? ["●", "2", "+", "1", "×", "3", "−", "1", "◆"]
      : game === "rush"
        ? ["7", "+", "5", "×", "2", "=", "24"]
        : ["3", "6", "12", "?"];
  return (
    <svg className="art" viewBox="0 0 140 116" aria-hidden="true">
      <g transform="rotate(-12 70 58)">
        {values.map((v, i) => {
          const [x, y] =
            game === "shift"
              ? [6 + 30 * i, 74 - 18 * i]
              : [20 + 34 * (i % 3), 8 + 34 * Math.floor(i / 3)];
          return (
            <g key={i} transform={"translate(" + x + " " + y + ")"}>
              <rect
                width={game === "rush" && i === 6 ? 98 : 30}
                height="30"
                rx="7"
                fill="currentColor"
                opacity={i % 3 === 0 || i === values.length - 1 ? 1 : 0.42}
              />
              <text
                x={game === "rush" && i === 6 ? 49 : 15}
                y="22"
                fontFamily="Barlow Condensed"
                fontWeight="700"
                fontSize="21"
                textAnchor="middle"
                fill="#191919"
              >
                {v}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
function Tutorial({ game, close }: { game: string; close: () => void }) {
  const [step, next] = useState(0);
  const lessons: Record<string, string[][]> = {
    nexus: [
      ["● owns the corner. Select its right neighbor.", "+ 2"],
      ["Solve 5 + 3 to capture two points.", "8"],
      ["Captured! You can also give up a turn.", "Pass"],
      ["Most points wins. Ties go to most tiles.", "Finish"],
    ],
    rush: [
      ["Make 14. Start with 3.", "3"],
      ["Add the other number.", "+"],
      ["Complete the sum.", "11"],
      ["3 + 11 = 14. Use each token once.", "Finish"],
    ],
    shift: [
      ["3, 7, 11, ? Add 4.", "15"],
      ["2, 6, 18, ? Multiply by 3.", "54"],
      ["Also check changing gaps and alternating lanes.", "Finish"],
    ],
  };
  const steps = lessons[game],
    last = step === steps.length - 1;
  return (
    <section className="stack">
      <strong>
        Tutorial · {step + 1}/{steps.length}
      </strong>
      {game === "nexus" && (
        <div className="terms">
          <b>●</b>
          {step === 0 ? (
            <button onClick={() => next(1)}>+ 2</button>
          ) : (
            <b>{step > 1 ? "●" : "?"}</b>
          )}
          <b>× 3</b>
        </div>
      )}
      <p>{steps[step][0]}</p>
      {(step !== 0 || game !== "nexus") && (
        <button
          className="primary"
          onClick={() => (last ? close() : next(step + 1))}
        >
          {steps[step][1]}
        </button>
      )}
      <button onClick={close}>Skip tutorial</button>
    </section>
  );
}
export default function Arcade({
  go,
  start,
  game,
  home,
}: {
  go: (p: string) => void;
  start: Start;
  game?: string;
  home?: boolean;
}) {
  const [tutorial, show] = useState(false),
    [bot, set] = useState("Balanced"),
    [level, change] = useState(2);
  if (game && games[game])
    return tutorial ? (
      <Tutorial game={game} close={() => show(false)} />
    ) : (
      <section className={"stack " + game}>
        <Art game={game} />
        <h1>{names[game]}</h1>
        <b>{games[game][1]}</b>
        <p>{games[game][2]}</p>
        {game === "nexus" ? (
          <label>
            Simulated bot
            <select value={bot} onChange={(e) => set(e.target.value)}>
              {["Beginner", "Balanced", "Expert"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Level
            <select value={level} onChange={(e) => change(+e.target.value)}>
              {[1, 2, 3, 4, 5].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <button className="primary" onClick={() => start(game, { bot, level })}>
          Start game
        </button>
        <button onClick={() => show(true)}>Tutorial</button>
        <button onClick={() => start(game, { bot, level, timed: false })}>
          Untimed practice
        </button>
      </section>
    );
  return (
    <>
      {!home && (
        <div className="tabs">
          <b>Play</b>
          <button onClick={() => go("/practice")}>Practice</button>
        </div>
      )}
      <div className="cards">
        {Object.entries(games).map(([k, [tag, desc]]) => (
          <section className={"card " + k} key={k}>
            <button className="detail" onClick={() => go("/arcade/" + k)}>
              <div>
                <strong>
                  {tag} · {k === "nexus" ? "Bot" : "Solo"}
                </strong>
                <h2>{names[k]}</h2>
                <small>{desc}</small>
              </div>
              <Art game={k} />
            </button>
            <div className="row">
              <button className="quick" onClick={() => start(k)}>
                <Play size={15} fill="currentColor" /> Play
              </button>
              <button className="link" onClick={() => go("/arcade/" + k)}>
                Rules <ArrowRight size={16} />
              </button>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
