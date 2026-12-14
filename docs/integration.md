# Proposed integration contract v1.0

Unofficial concept · Not affiliated with Matiks

This interface belongs to Lab. No Matiks credentials, external endpoints, host code or assets are used. The two proposed touchpoints are a completed Math Duel as evidence and a Post Duel Review as the launch surface for practice.

## Try it

Open `/embed`, choose **Open sample Math Duel**, inspect the inbound event and select **Practice division**. Complete eight items. The review shows a locally validated callback and acknowledgment. Close the simulator and open Insights. Fixture observations do not enter the local model.

| Entry | Purpose |
| --- | --- |
| /embed/review | Summary, two supplied item records and skill selection |
| /embed/practice | Same context and skill launch controls |
| /embed/game | Host simulator game launch |
| /embed/game/{id} | Shell-free gameplay using the standalone renderer |
| /embed/review/{id} | Completed game, replay and callback |
| /review/{id} | Local review and exact Studio inspection |

```mermaid
sequenceDiagram
  participant F as Fixture provider
  participant V as Embedded views
  participant A as Lab API
  F->>V: duel.completed v1.0
  V->>A: Validate known fixture and deduplicate
  A-->>V: Scoped import ID
  V->>A: Create plan with import ID and skill
  V->>A: Start and submit versioned actions
  A-->>V: Completed review
  V->>F: lab.practice.completed
  F-->>V: Local event acknowledgment
```

[Bridge code](../packages/host-bridge/index.ts) defines context, capabilities, lookup, navigation, subscriptions, publication and acknowledgments. LocalWebProvider uses a caller-supplied lookup and browser navigation. Local session and practice events persist in the API. FixtureHostProvider reads the checked-in example and records outbound messages in memory. The fixture callback never leaves the browser. Reload can reconstruct it. [Backend provider](../api/host.py) accepts only the exact checked-in event when DEMO_MODE is enabled.

[Example](../packages/contracts/duel.json) and [input schema](../packages/contracts/duel.schema.json) show 12 answers, eight correct and two individual observations. Unknown times stay unknown. Aggregate and item counts are cross-checked in Python and TypeScript. Runtime checks include conditions that JSON Schema alone cannot encode. An absent observation list implies aggregate-only coverage unless the total is zero. A missing capability should suppress the corresponding action. The current demo exercises a fixed subset. The callback carries event ID, correlation, contract version, UTC timestamp, counts, hints, skill, plan, model version and provenance. The fixture ID is scoped by guest and source. Treat event IDs as idempotency keys. A replay with different content is a conflict. Reject unsupported versions. Version the HTTP API, host contract and puzzle rules independently.

## Transport and authority

Use [generated HTTP types](../packages/contracts/api.ts) and [OpenAPI](../packages/contracts/openapi.json). The Next route checks method, path, Origin and body size, replaces internal headers and stores the opaque cookie. The API validates the internal proxy secret and HMAC of the guest token. Neither a subject reference nor a session UUID grants access. Query parameters and bridge messages cannot set a player identity. Never use the demo cookie to authenticate a real Matiks account.

A sample request in the same-origin browser console after guest initialization is

```js
const session = await fetch('/api/lab/sessions', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({game_id: 'diagnostic', timed: false})
}).then(r => r.json())
const command = {
  client_action_id: crypto.randomUUID(),
  expected_version: session.version,
  action: {type: 'submit_answer', challenge_id: session.challenge_id, answer: '12'}
}
await fetch('/api/lab/sessions/' + session.id + '/actions', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify(command)
})
```

Reuse an identical command on ambiguous failure. A 409 requires reconciliation. Foreign objects return 404. Active solutions are private. The sandbox has separate owned batches. Studio accepts developer seeds, while play uses private seeds.

## Authorized work remaining

1. Obtain written product, privacy, branding and technical approval. Confirm supported SDK, identity owner, retention, fields and rights. Host owns accounts, navigation, policy, feature flags, consent, entitlements and ratings.
2. Choose WebView for React reuse, native UI against Lab API for host-owned controls, or engine-only integration for an existing frontend.
3. Map authorized external subjects and duel IDs to scoped records after authentication. Use short-lived one-time audience-bound exchange over TLS. Never put credentials in links or messages. Preserve host-owned ratings verbatim, map unsupported skills to unknown and never infer missing per-item facts.
4. Add a new authorized provider only against the approved sandbox. Verify origins, sender, channel, size, schema, correlation and capabilities. Allow only approved frame ancestors. The public concept denies framing. Implement safe-area, theme allowlisting, locale, connectivity, back, pause and resume hooks for that runtime.
5. Add durable outbound delivery with event-ID deduplication, retries and acknowledgments. Test missing permissions, malformed events, stale sessions, offline recovery, accessibility and erasure. Coordinate schema migration with both teams.
6. Roll out behind a host-owned feature flag. Disable the flag and stop delivery on errors. Retain the previous contract during rollback, revoke the exchange credential and reconcile pending callbacks before resuming.
