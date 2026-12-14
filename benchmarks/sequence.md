# sequence

```json
{
  "schema_version": "1.0",
  "generator_version": "1",
  "config": {
    "template": "sequence",
    "seed": "lab",
    "level": 3,
    "count": 1000,
    "ops": "+-*/",
    "signed": false,
    "low": 1,
    "high": null,
    "tokens": null,
    "family": "mixed"
  },
  "seed": "lab",
  "requested_count": 1000,
  "attempted_count": 1000,
  "accepted_count": 664,
  "rejected_count": 336,
  "reasons": {
    "range": 93,
    "duplicate": 243
  },
  "duplicate_count": 243,
  "unknown_count": 0,
  "unattempted_count": 0,
  "status": "partial",
  "elapsed_ms": 55.56330000399612,
  "rate": 17997.491148439345,
  "p50_ms": 0.04700000863522291,
  "p95_ms": 0.08430000161752105,
  "witness_failures": 0,
  "completeness": [
    "configured families"
  ],
  "engine_sha256": "73bc6bf2fcbce8ec956b3706deb021e869cba6dd3af1cfc1f0939c0a1c7860ee",
  "platform": "Windows-11-10.0.26300-SP0",
  "python": "3.14.10",
  "cpu": "Intel64 Family 6 Model 186 Stepping 2, GenuineIntel",
  "utc": "2026-12-14T09:03:54.433262+00:00",
  "commit": "9512b99704c05d128184d89edf49dc2103c3d044",
  "command": "python -m api.benchmark --template sequence --level 3 --count 1000 --seed lab --output benchmarks/sequence"
}
```
