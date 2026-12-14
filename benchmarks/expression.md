# target_expression

```json
{
  "schema_version": "1.0",
  "generator_version": "1",
  "config": {
    "template": "target_expression",
    "seed": "lab",
    "level": 3,
    "count": 500,
    "ops": "+-*/",
    "signed": false,
    "low": 1,
    "high": null,
    "tokens": null,
    "family": "mixed"
  },
  "seed": "lab",
  "requested_count": 500,
  "attempted_count": 500,
  "accepted_count": 500,
  "rejected_count": 0,
  "reasons": {},
  "duplicate_count": 0,
  "unknown_count": 0,
  "unattempted_count": 0,
  "status": "complete",
  "elapsed_ms": 3316.2219999940135,
  "rate": 150.7739831654523,
  "p50_ms": 6.225150005775504,
  "p95_ms": 10.897099986323155,
  "witness_failures": 0,
  "completeness": [
    "exhaustive values"
  ],
  "engine_sha256": "73bc6bf2fcbce8ec956b3706deb021e869cba6dd3af1cfc1f0939c0a1c7860ee",
  "platform": "Windows-11-10.0.26300-SP0",
  "python": "3.14.10",
  "cpu": "Intel64 Family 6 Model 186 Stepping 2, GenuineIntel",
  "utc": "2026-12-14T09:03:53.871009+00:00",
  "commit": "9512b99704c05d128184d89edf49dc2103c3d044",
  "command": "python -m api.benchmark --template target_expression --level 3 --count 500 --seed lab --output benchmarks/expression"
}
```
