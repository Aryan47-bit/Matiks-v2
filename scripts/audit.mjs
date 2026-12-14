import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 70,
    downloadThroughput: 1500000,
    uploadThroughput: 375000,
  });
  const started = performance.now();
  await page.goto("http://localhost:3000/diagnostic");
  await page.getByText("Start diagnostic").click();
  await page.locator(".pad").waitFor();
  const playable = performance.now() - started;
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  const ms = await page.evaluate(async () => {
    const request = async (path, body) => {
      const r = await fetch("/api/lab/" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error(await r.text());
      return r.json();
    };
    const times = [];
    for (let i = 0; i < 3; i++) {
      let s = await request("sessions", { game_id: "diagnostic" });
      for (let j = 0; j < 12; j++) {
        const start = performance.now();
        s = await request("sessions/" + s.id + "/actions", {
          client_action_id: crypto.randomUUID(),
          expected_version: s.version,
          action: {
            type: "submit_answer",
            answer: "1",
            challenge_id: s.challenge_id,
          },
        });
        times.push(performance.now() - start);
      }
    }
    return times.sort((a, b) => a - b);
  });
  const result = {
    time: new Date().toISOString(),
    browser: browser.version(),
    viewport: "390x844",
    simulation:
      "Local warm server, new context, 70ms latency, 1.5MB/s down, 0.375MB/s up, native CPU",
    diagnostic_navigation_to_keypad_ms: Math.round(playable),
    unthrottled_local_proxy_actions: ms.length,
    p95_ms: ms[Math.ceil(0.95 * ms.length) - 1],
    median_ms: ms[18],
  };
  console.log(result);
  await writeFile(
    "benchmarks/browser.json",
    JSON.stringify(result, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
