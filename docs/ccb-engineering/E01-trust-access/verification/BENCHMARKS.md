# Local E01 performance

Measured with Node 24.12 using `node scripts/benchmark-trust-access.mjs`. Each cell is the median of 31 timed repetitions following a warm-up. Small operations use 100 calls per repetition, normalized to one operation. Preparation and filtered pagination use one invocation per repetition. Fixtures contain distinct organization/request IDs, deterministic dates, two queue states and mixed matching/nonmatching business names. Eligibility alternates an applicable exception and a pending candidate. The projection sample contains one history entry.

| Operation, milliseconds | 100 | 1,000 | 10,000 | Complexity |
| --- | ---: | ---: | ---: | --- |
| Generate fixtures and prepare index | 0.3041 | 3.6753 | 37.8843 | O(n log n) time, O(n) auxiliary space |
| Email classification | 0.002872 | 0.002912 | 0.001758 | Bounded by address length; disposable suffix checks can copy O(L²) characters for many labels |
| Brand eligibility | 0.005740 | 0.003660 | 0.003963 | Indexed membership, organization, proof and grant; bounded address parsing |
| Membership lookup | 0.000167 | 0.000087 | 0.000105 | Expected O(1) |
| Duplicate-context lookup | 0.000493 | 0.000217 | 0.000280 | Expected O(1) with bounded identifiers |
| Filter by name/status and project page two | 0.0082 | 0.0933 | 0.5635 | O(n) for bounded texts, O(matches + page size) temporary space |
| Validate an approval | 0.013368 | 0.006181 | 0.006436 | Constant-size transition matrix, bounded fields and current identity reads |
| Project applicant status/history | 0.000347 | 0.000055 | 0.000138 | O(h) history rows |
| Construct narrow request summary | 0.000057 | 0.000026 | 0.000023 | O(1) |

The measured operations run in memory. Browser serialization, quota, network, row policies and database latency require separate measurements. The smallest durations are sensitive to JIT optimization and timer resolution; compare scaling trends rather than interpreting individual sub-microsecond samples as production targets. [Recorded measurements](benchmark.json)

