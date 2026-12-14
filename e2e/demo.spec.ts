import { test, expect, Page } from "@playwright/test";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
test("diagnostic and practice", async ({ page: p }) => {
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("/");
  await click(p, "Quick diagnostic");
  await click(p, "Start diagnostic");
  const counts: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    await expect(p.locator("progress")).toHaveAttribute("value", String(i));
    const [left, op, right] = (await p.locator(".prompt").innerText()).split(
      " ",
    );
    counts[op] = (counts[op] || 0) + 1;
    const a = Number(left),
      b = Number(right);
    const target =
      op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b;
    const correct =
      op === "+" || op === "×" || counts[op] <= (op === "−" ? 2 : 1);
    for (const digit of String(target + (correct ? 0 : 1)))
      await click(p, digit);
    await click(p, "Submit");
  }
  const map = p.locator(".skillMap");
  await expect(map.locator(".radar button")).toHaveCount(4);
  await expect(map.locator(".radar circle")).toHaveCount(4);
  await map.getByRole("button", { name: /^Division/ }).click();
  await expect(p.getByLabel("Focus skill")).toHaveValue("division");
  const score = Number(
    await map.locator("button[aria-pressed=true] b").innerText(),
  );
  await map.getByRole("slider").press("End");
  await expect(
    map.getByText(new RegExp(100 - score + " points to goal")),
  ).toBeVisible();
  await map.getByRole("slider").press("ArrowLeft");
  await map.getByRole("slider").evaluate((el) => el.blur());
  await map.screenshot({ path: "docs/screenshots/skill-map-390.png" });
  await click(p, "Practice this skill");
  for (let i = 0; i < 8; i++) {
    await click(p, "1");
    await click(p, "Submit");
    if (i < 7) await click(p, "Next question");
  }
  await expect(p.getByText("After", { exact: true })).toBeVisible();
  await click(p, "Insights");
  await expect(map.locator(".radar button")).toHaveCount(6);
  await p.setViewportSize({ width: 320, height: 640 });
  await expect(map.locator(".radar button").first()).toBeVisible();
  expect(
    await map.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await expect(map.locator(".radar circle")).toHaveCount(4);
  await map.getByRole("button", { name: /^Pattern recognition/ }).click();
  await expect(map.getByText("No unassisted answers here yet.")).toBeVisible();
  await expect(p.getByText(/of 11|\/11 first/).first()).toBeVisible();
});

test("Nexus complete match", async ({ page: p }) => {
  await p.goto("/arcade/nexus");
  await click(p, "Tutorial");
  await click(p, "+ 2");
  await click(p, "8");
  await click(p, "Pass");
  await click(p, "Finish");
  await click(p, "Start game");
  await p.locator(".board button:enabled").first().click();
  await p.getByText(/Play tile/).click();
  await expect(p.locator(".prompt")).toBeVisible();
  await p.reload();
  await click(p, "1");
  await click(p, "Submit");
  for (let i = 1; i < 12; i++) {
    const pass = p.getByRole("button", { name: "Pass", exact: true });
    await expect(pass.or(p.getByText(/Bot wins|Draw|You win/))).toBeVisible();
    if (!(await pass.isVisible())) break;
    await pass.click();
  }
  await expect(p.getByText(/Bot wins|Draw|You win/)).toBeVisible({
    timeout: 10000,
  });
  await click(p, "Play again");
  await expect(p.locator(".board")).toBeVisible();
});
test("Rush and Shift", async ({ page: p }) => {
  await p.goto("/arcade/rush");
  await click(p, "Start game");
  await click(p, "Submit");
  await expect(p.getByRole("alert").first()).toContainText(
    "Invalid expression",
  );
  await click(p, "Hint");
  await expect(p.getByText(/Try ending/)).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await click(p, "Skip");
    if (i < 4) await click(p, "Next question");
  }
  await expect(p.getByText("Timeline")).toBeVisible();
  await p.goto("/arcade/shift");
  await click(p, "Start game");
  for (let i = 0; i < 10; i++) {
    await p.locator(".choices button").first().click();
    if (i < 9) await click(p, "Next question");
  }
  await expect(p.getByText("Timeline")).toBeVisible();
});

test("Studio export", async ({ page: p }) => {
  await p.goto("/studio");
  await click(p, "Preview & validate");
  await click(p, "Reveal solution");
  await click(p, "Generate batch");
  await expect(p.getByText(/10 attempted/)).toBeVisible();
  const file = p.waitForEvent("download");
  await click(p, "Export JSON");
  const data = JSON.parse(
    (await import("node:fs")).readFileSync(await (await file).path(), "utf8"),
  );
  expect(data.items.length).toBe(data.accepted_count);
  await click(p, "Play first puzzle");
  await expect(p.locator(".prompt")).toHaveText(
    data.items[0].public_payload.prompt,
  );
});

test("isolated fixture callback", async ({ page: p }) => {
  await p.goto("/embed");
  await click(p, "Open sample Math Duel");
  await click(p, "Practice division");
  for (let i = 0; i < 8; i++) {
    await expect(p.locator("progress")).toHaveAttribute("value", String(i));
    await click(p, "2");
    await expect(p.locator("output")).toHaveText("2");
    await click(p, "Submit");
    if (i < 7) await click(p, "Next question");
  }
  await expect(p.getByText(/Host callback/)).toBeVisible({ timeout: 12000 });
  await click(p, "Close");
  await click(p, "Insights");
  await expect(p.getByText("Not measured")).toHaveCount(6);
});
test("guest isolation, deletion and csrf", async ({ browser }) => {
  const a = await browser.newPage(),
    b = await browser.newPage();
  await a.goto("/diagnostic");
  await click(a, "Start diagnostic");
  await expect(a.locator(".prompt")).toBeVisible();
  await b.goto("/profile");
  await expect(b.getByText("Export history")).toBeVisible();
  const url = "/api/lab/sessions/" + a.url().split("/").pop();
  expect(
    await b.evaluate(async (path) => (await fetch(path)).status, url),
  ).toBe(404);
  expect(
    (
      await b.request.post("http://localhost:3000/api/lab/sessions", {
        headers: { origin: "https://other.invalid" },
      })
    ).status(),
  ).toBe(403);
  const saved = await a.context().cookies();
  await a.goto("/profile");
  a.on("dialog", (d) => d.accept());
  await Promise.all([a.waitForEvent("load"), click(a, "Delete guest & reset")]);
  await expect(a.getByText("Quick diagnostic")).toBeVisible();
  await a.context().addCookies(saved);
  expect(
    await a.evaluate(async (path) => (await fetch(path)).status, url),
  ).toBe(401);
  await a.close();
  await b.close();
});
test("mobile and desktop layout", async ({ page: p }) => {
  for (const [width, height] of [
    [320, 640],
    [360, 800],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    await p.context().clearCookies();
    await p.setViewportSize({ width, height });
    for (const [route, selector] of [
      ["/", ".card"],
      ["/studio", ".studio"],
      ["/diagnostic", ".check"],
    ]) {
      await p.goto(route);
      await p.locator(selector).first().waitFor();
      if (route === "/diagnostic") {
        await click(p, "Start diagnostic");
        await p.locator(".pad").waitFor();
        const areas = await p
          .locator(".gameTitle, .prompt, output, .pad, .game fieldset > .row")
          .evaluateAll((elements) =>
            elements.map((e) => e.getBoundingClientRect().toJSON()),
          );
        expect(areas.length).toBe(5);
        for (let i = 1; i < areas.length; i++)
          expect(areas[i].top).toBeGreaterThanOrEqual(areas[i - 1].bottom);
        expect(areas[4].bottom).toBeLessThanOrEqual(height);
        expect(areas[3].width).toBeGreaterThanOrEqual(260);
        await p.keyboard.press("1");
        await expect(p.locator("output")).toHaveText("1");
      }
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(300);
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (width > 320)
        await p.screenshot({
          path:
            "docs/screenshots/" +
            (route === "/" ? "home" : route.slice(1)) +
            "-" +
            width +
            ".png",
          fullPage: route !== "/",
        });
    }
  }
});

test("expression alternate grouping, refresh and review inspection", async ({
  page: p,
}) => {
  await p.goto("/arcade/rush");
  await click(p, "Start game");
  const chips = p.locator(".tokens button");
  await expect(chips.first()).toBeVisible();
  const ns = (await chips.allTextContents()).slice(0, 3).map(Number);
  const goal = Number((await p.locator(".prompt").innerText()).split(" ")[1]);
  const calc = (x: number, op: string, y: number) =>
    op === "+" ? x + y : op === "-" ? x - y : x * y;
  let answer: string[] = [],
    wrong: string[] = [];
  for (const i of [0, 1, 2])
    for (const j of [0, 1, 2])
      if (j !== i)
        for (const a of "+-*")
          for (const b of "+-*") {
            const k = 3 - i - j;
            const x = ns[i],
              y = ns[j],
              z = ns[k];
            for (const [value, tokens] of [
              [
                calc(calc(x, a, y), b, z),
                ["(", String(i), a, String(j), ")", b, String(k)],
              ],
              [
                calc(x, a, calc(y, b, z)),
                [String(i), a, "(", String(j), b, String(k), ")"],
              ],
            ] as const) {
              if (value === goal) answer = [...tokens];
              else wrong = [...tokens];
            }
          }
  expect(answer.length).toBeGreaterThan(0);
  async function enter(seq: string[]) {
    for (const t of seq)
      if (/^\d$/.test(t)) await chips.nth(Number(t)).click();
      else await click(p, t);
    await click(p, "Submit");
  }
  await enter(wrong);
  await expect(p.getByText(/That makes/)).toBeVisible();
  await click(p, "Hint");
  await expect(p.getByText(/Try ending/)).toBeVisible();
  await p.reload();
  await expect(p.getByText(/Try ending/)).toBeVisible();
  await enter(["(", ...answer, ")"]);
  await expect(p.getByText("Correct!", { exact: true })).toBeVisible();
  await click(p, "Next question");
  for (let i = 1; i < 5; i++) {
    await click(p, "Skip");
    if (i < 4) await click(p, "Next question");
  }
  await p.getByText("Inspect in Studio").first().click();
  await expect(p.getByText("Puzzle Studio", { exact: true })).toBeVisible();
  await expect(
    p.locator("h2").filter({ hasText: "Make " + goal }),
  ).toBeVisible();
  await click(p, "Reveal solution");
  await expect(p.getByText("Solver & generation details")).toBeVisible();
});

test("touch game layouts and keyboard at narrow widths", async ({
  page: p,
}) => {
  for (const game of ["nexus", "rush", "shift"]) {
    await p.goto("/arcade/" + game);
    await p.getByRole("button", { name: "Start game", exact: true }).tap();
    const selector = { nexus: ".board", rush: ".tokens", shift: ".terms" }[
      game
    ]!;
    await p.locator(selector).waitFor();
    for (const [width, height] of [
      [320, 640],
      [360, 800],
      [390, 844],
      [768, 1024],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(260);
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (width > 320)
        await p.screenshot({
          path: "docs/screenshots/" + game + "-" + width + ".png",
        });
    }
    if (game === "rush") {
      await p.keyboard.press("Shift+Digit1");
      await expect(p.locator(".tokens button").first()).toBeDisabled();
      await p.keyboard.press("Backspace");
      await expect(p.locator(".tokens button").first()).toBeEnabled();
    }
  }
});
