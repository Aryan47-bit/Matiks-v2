import { useState } from "react";
import { skills, Stat } from "./client";

const short = ["Add", "Subtract", "Multiply", "Divide", "Build", "Patterns"];
const titles = [
  "Addition",
  "Subtraction",
  "Multiplication",
  "Division",
  "Expression building",
  "Pattern recognition",
];
type Props = {
  stats: Record<string, Stat>;
  selected: string;
  onSelect: (skill: string) => void;
  diagnostic?: boolean;
};

export default function SkillMap({
  stats,
  selected,
  onSelect,
  diagnostic = false,
}: Props) {
  const [goal, setGoal] = useState(80);
  const topics = diagnostic ? skills.slice(0, 4) : skills;
  const active = topics.includes(selected) ? selected : topics[0];
  const stat = stats[active];
  const measured = topics.filter((k) => stats[k]?.n > 0);
  const axes = topics.map((key, i) => {
    const angle = (i * 2 * Math.PI) / topics.length;
    const point = (score: number) => [
      150 + Math.sin(angle) * score * 0.91,
      150 - Math.cos(angle) * score * 0.91,
    ];
    const label = point(diagnostic ? 134 : 140);
    return {
      key,
      point,
      label,
      score: stats[key]?.n ? stats[key].score : null,
    };
  });
  const ring = (r: number) => axes.map((a) => a.point(r).join(",")).join(" ");
  const complete = measured.length === topics.length;
  return (
    <section className="skillMap">
      <div className="row">
        <h2>Skill map</h2>
        <small>
          {diagnostic ? "This test" : "Your history"} · {measured.length}/
          {topics.length}
        </small>
      </div>
      <div className="mapLayout">
        <div
          className="radar"
          role="group"
          aria-label="Choose a topic to explore"
        >
          <svg aria-hidden="true" viewBox="0 0 300 300" fill="none">
            {[25, 50, 75, 100].map((r) => (
              <polygon
                key={r}
                points={ring(r)}
                stroke={r === 100 ? "#656565" : "#444"}
              />
            ))}
            {axes.map((a) => (
              <line
                key={a.key}
                x1="150"
                y1="150"
                x2={a.point(100)[0]}
                y2={a.point(100)[1]}
                stroke="#505050"
              />
            ))}
            <polygon
              points={ring(goal)}
              stroke="var(--lime)"
              strokeWidth="1.8"
              strokeDasharray="5 4"
            />
            {complete && (
              <polygon
                points={axes.map((a) => a.point(a.score!).join(",")).join(" ")}
                fill="var(--purple)"
                fillOpacity=".18"
                stroke="var(--purple)"
                strokeWidth="2.5"
              />
            )}
            {axes.map((a, i) => {
              if (a.score === null) return null;
              const [x, y] = a.point(a.score),
                next = axes[(i + 1) % axes.length];
              return (
                <g key={a.key}>
                  {!complete && next.score !== null && (
                    <line
                      x1={x}
                      y1={y}
                      x2={next.point(next.score)[0]}
                      y2={next.point(next.score)[1]}
                      stroke="var(--purple)"
                      strokeWidth="2.5"
                    />
                  )}
                  <line
                    x1="150"
                    y1="150"
                    x2={x}
                    y2={y}
                    stroke="var(--purple)"
                    strokeWidth={active === a.key ? 3 : 1.5}
                  />
                  {active === a.key && a.score < goal && (
                    <line
                      x1={x}
                      y1={y}
                      x2={a.point(goal)[0]}
                      y2={a.point(goal)[1]}
                      stroke="var(--lime)"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={active === a.key ? 6 : 4}
                    stroke="#222"
                    strokeWidth="2"
                    fill={active === a.key ? "white" : "var(--purple)"}
                  />
                </g>
              );
            })}
          </svg>
          {axes.map(({ key, label, score }, i) => (
            <button
              key={key}
              style={{ left: label[0] / 3 + "%", top: label[1] / 3 + "%" }}
              aria-label={titles[i] + ", " + (score ?? "unmeasured")}
              aria-pressed={key === active}
              onClick={() => onSelect(key)}
            >
              {short[i]}
              <b>{score ?? "—"}</b>
            </button>
          ))}
        </div>
        <div className="mapDetail">
          <div className="mapLegend">
            <span>Estimate</span>
            <span>Goal · {goal}</span>
          </div>
          <div aria-live="polite">
            <h3>{titles[skills.indexOf(active)]}</h3>
            {stat?.n ? (
              <>
                <b>
                  {stat.score}/100 ·{" "}
                  {stat.score >= goal
                    ? "Goal reached"
                    : goal - stat.score + " points to goal"}
                </b>
                <small>
                  {stat.n} unassisted {stat.n === 1 ? "answer" : "answers"} ·{" "}
                  {stat.evidence} evidence
                </small>
              </>
            ) : (
              <small>No unassisted answers here yet.</small>
            )}
          </div>
          <label>
            Practice goal{" "}
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={goal}
              onChange={(e) => setGoal(+e.target.value)}
            />
          </label>
          <small>
            Scores estimate performance on these puzzles. The gap measures
            distance to your goal. Actual progress may vary.
            {!complete && " A dash means no data."}
          </small>
        </div>
      </div>
    </section>
  );
}
