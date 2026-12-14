# Architecture

The root Next App Router uses a catch-all page and shared client shell. TanStack Query handles server reads. Play manages transient keypad input and sends versioned commands. The same shell renders embedded views. The approved paths in the [route handler](../app/api/lab/%5B...path%5D/route.ts) terminate browser cookies and check mutation origins. FastAPI is the scoring authority.

```mermaid
flowchart LR
  UI[Web or simulator] --> Bridge[Navigation and host events]
  UI --> Proxy[Same-origin BFF]
  Proxy --> API[FastAPI]
  API --> Game[Session service]
  Game --> Rules[Nexus and item transitions]
  Game --> Skills[Grid estimates]
  Game --> Engine[Generation and validation]
  API --> Studio --> Engine
  Game --> DB[(PostgreSQL)]
  Studio --> DB
```

## Storage and replay

SQLAlchemy Core runs synchronous statements inside a request transaction. The guest row and session lock serialize commands. SQLite uses BEGIN IMMEDIATE for local runs. The session version is the latest event sequence. A command may create several events. The action UUID and content hash distinguish retries from conflicts. Exceptions roll back the transaction. A late action can receive reconciled expired state. Deadlines and bot availability use persisted UTC epoch seconds. Refresh or the next request advances a due transition. The server records presentation, attempts, hints, skips, captures through answer events, automatic passes and completion. Replay is a step-through timeline.

[Schema v1](../api/schema1.py) uses UUID strings, ownership foreign keys, JSONB on PostgreSQL, composite uniqueness for commands, observations and imports, and cascading guest deletion. Game-specific deadlines, outcomes and first-response details live in versioned payloads. The normalized observation references a storage UUID. Generated puzzle IDs in Studio are reproducible content IDs. Skill summaries are rebuilt from observations to avoid a divergent snapshot cache. Plan config stores the initial evidence and generated puzzle IDs. Player deletion invalidates the cookie and removes owned rows. Guest lifetime is 30 days from creation. Expired rows are pruned when a guest is issued. Schedule separate cleanup if retention deadlines must be strict.

## Engine v1

The [engine](../api/mathlab.py) dispatches three deterministic generators. An item seed hashes the batch seed, position, retry index and version. Independent local RNGs prevent request interference. Canonical fingerprints ignore order where the operation commutes. Batch counts describe attempts, including rejected duplicates. Web batches are limited to 1,000 attempts and 12 seconds checked between candidates. Two global slots and the guest lock limit concurrency per process. SQLite serializes writes. Individual generation can overrun the batch budget by one candidate.

- Arithmetic constructs exact division from divisor and quotient. A separate Fraction computation checks results. Complexity sums operand digits, carry or borrow events and two extra points for multiplication or division, then subtracts one.
- Target expression uses distinct token IDs and subset DP. One canonical witness survives per reachable value per mask. Commutative operands use stable ordering. Both subtraction and division orders are explored. An independent precedence parser consumes every token once. Solution count is a lower bound of one. A complete search describes reachable values. Magnitudes over 4,000,000 or denominators over 200,000 cause a bounded label. Search stops at 45,000 pairs or the periodic 550 ms check. Timeouts mean unknown. Heuristic complexity adds twice the number of tokens above three, operator variety and an indicator for fractional intermediates.
- Sequences provide six terms. Algebraic inference determines all matching parameters from the first terms and checks the rest. Differences and alternating strides have absolute value at most 12, second differences at most 6, ratios 2 or 3. Outputs fit ±9,999. The answer must agree across all configured matches. This makes no universal uniqueness claim. Heuristic complexity uses family rank 1–4 plus one for a large answer.

Heuristic levels clamp to 1–5. Configured generation levels determine practice and item difficulty for the model. Studio reports the additional feature-derived estimate. Neither has human calibration. Use the observed difficulty breakdown to compare them before changing the mapping.

## Games and evidence

Nexus rotates the first 12 generated tiles around a fixed center. Only orthogonal neutral neighbors qualify. Both sides get 12 turns. The comparison uses points then captures. Beginner and Balanced add seeded utility noise of 7 and 0.6. Expert subtracts 75% of the best immediate reply utility. Correctness probability is 0.72, 0.91 or 1.04 minus 0.09 per tile level. These are design parameters. The simulated delay defaults to 0.65 seconds. Timed turns last 20 seconds including tile choice.

Rush uses five rounds. Shift uses ten. Speed rounds allow 60 seconds each. The solo diagnostic shuffles three questions for each arithmetic operation and allows 90 seconds for the whole set in timed mode. Daily mix derives from UTC date and the API secret. Mode, provenance and first valid response are persisted independently of final result.

[Skill estimates](../api/skills.py) use 81 grid points from −4 through 4 with Gaussian prior SD 1.5. Each eligible observation adds log likelihood under a logistic curve centered at 0.8 × (level − 3). Subtracting maximum log weight stabilizes normalization. The displayed scale is 100 times the sigmoid of posterior mean and interval endpoints use the 10th and 90th percentiles. Empty data stays unmeasured. Fewer than five samples is limited, fewer than fifteen tentative. Only local answered items without pre-answer assistance update the model. Timeouts and skips remain separate. A plan targets posterior predictive success nearest 75%, starts at level two without data and moves at most one level per new item. It checks 150 recent fingerprints with bounded retries. Review suggestions can use sparse session evidence. Insights waits for five responses.

## Implementation references

[Next route handlers](https://nextjs.org/docs/app/getting-started/route-handlers), [FastAPI dependency lifetime](https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/), [SQLAlchemy transactions](https://docs.sqlalchemy.org/en/20/core/connections.html), [Motion configuration](https://motion.dev/docs/react-motion-config).
