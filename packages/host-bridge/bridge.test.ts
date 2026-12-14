import { expect, it } from "vitest";
import { FixtureHostProvider, LocalWebProvider, duel, event } from "./index";
import fixture from "../contracts/duel.json";
it("checks version, aggregate bounds and coverage", () => {
  expect(duel.parse(fixture).coverage.observations_complete).toBe(false);
  for (const patch of [
    { schema_version: "2" },
    { coverage: { observations_complete: true } },
    { summary: { answered: 2, correct: 4 } },
  ])
    expect(duel.safeParse({ ...fixture, ...patch }).success).toBe(false);
  expect(
    duel.parse({ ...fixture, observations: undefined }).observations,
  ).toEqual([]);
});
it("deduplicates callback and honors capability", async () => {
  const host = new FixtureHostProvider(() => {});
  const e = event.parse({
    event_id: "a",
    correlation_id: "b",
    occurred_at: new Date().toISOString(),
    schema_version: "1.0",
    type: "lab.practice.completed",
    payload: {
      model_version: "grid1",
      answered: 1,
      correct: 1,
      hints: 0,
      plan_id: null,
      skill: "division",
      provenance: "fixture",
    },
  });
  expect((await host.publish(e)).status).toBe("accepted");
  expect((await host.publish(e)).status).toBe("duplicate");
  expect(
    (
      await new LocalWebProvider(
        "id",
        () => {},
        async () => null,
        false,
      ).publish(e)
    ).status,
  ).toBe("unsupported");
  await expect(host.navigate("//foreign")).rejects.toThrow();
});
