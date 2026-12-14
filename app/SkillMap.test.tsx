// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import SkillMap from "./SkillMap";
import { skills, Stat } from "./client";

it("closes the estimate polygon only with evidence for every axis", () => {
  const select = vi.fn();
  const values: Record<string, Stat> = Object.fromEntries(
    skills.map((k, i) => [
      k,
      {
        score: 65 + i,
        n: i === 5 ? 0 : 7,
        correct: 4,
        evidence: "tentative",
        interval: [35, 80],
        median_ms: 3100,
        level: 2,
        predicted: 77,
      },
    ]),
  );
  const props = { stats: values, selected: "addition", onSelect: select };
  const view = render(<SkillMap {...props} />);
  expect(view.container.querySelectorAll("circle")).toHaveLength(5);
  expect(view.container.querySelector("polygon[fill]")).toBeNull();
  expect(screen.getByText(/15 points to goal/)).toBeTruthy();
  fireEvent.change(screen.getByRole("slider"), { target: { value: "60" } });
  expect(screen.getByText(/Goal reached/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: /Pattern recognition, unmeasured/ }),
  );
  expect(select).toHaveBeenCalledWith("pattern");
  view.rerender(
    <SkillMap
      {...props}
      stats={{ ...values, pattern: { ...values.pattern, n: 7 } }}
    />,
  );
  expect(
    view.container
      .querySelector("polygon[fill]")
      ?.getAttribute("points")
      ?.split(" "),
  ).toHaveLength(6);
});
