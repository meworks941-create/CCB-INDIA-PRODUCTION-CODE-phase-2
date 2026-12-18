# B10 measured performance

Measured 2026-12-10T04:42:58.506Z on v24.12.0 (win32-x64). Preparation is reported separately from warm operations. Each operation includes 10 warm-up calls and 20–60 timed repetitions; values are medians and nearest-rank p95 in milliseconds.

| Relevant records | Operation | Preparation ms | Warm repetitions | Median ms | p95 ms |
| ---: | --- | ---: | ---: | ---: | ---: |
| 100 | indexed application lookup | — | 60 | 0.0003 | 0.0009 |
| 100 | indexed canonical negotiation lookup | — | 60 | 0.0003 | 0.0003 |
| 100 | current offer resolution | — | 60 | 0.0003 | 0.0004 |
| 100 | invitation lookup and validation | — | 60 | 0.0063 | 0.0109 |
| 100 | offer normalization and exact monetary total | — | 60 | 0.0693 | 0.1299 |
| 100 | counteroffer creation | — | 60 | 0.0749 | 0.1177 |
| 100 | acceptance validation | — | 60 | 0.004 | 0.0101 |
| 100 | capacity conflict assessment | — | 60 | 0.5131 | 0.7225 |
| 100 | budget commitment aggregation | — | 60 | 0.0175 | 0.0352 |
| 100 | agreement confirmation | — | 60 | 0.0257 | 0.0404 |
| 100 | owner-scoped summary construction | — | 60 | 0.0512 | 0.1029 |
| 100 | dataset preparation, indexes and preflight checks | 7.219 | 1 | — | — |
| 1000 | indexed application lookup | — | 35 | 0.0004 | 0.0007 |
| 1000 | indexed canonical negotiation lookup | — | 35 | 0.0002 | 0.0004 |
| 1000 | current offer resolution | — | 35 | 0.0002 | 0.0004 |
| 1000 | invitation lookup and validation | — | 35 | 0.0191 | 0.0392 |
| 1000 | offer normalization and exact monetary total | — | 35 | 0.0614 | 0.0909 |
| 1000 | counteroffer creation | — | 35 | 0.0734 | 0.2022 |
| 1000 | acceptance validation | — | 35 | 0.0036 | 0.004 |
| 1000 | capacity conflict assessment | — | 35 | 4.8373 | 6.4052 |
| 1000 | budget commitment aggregation | — | 35 | 0.2205 | 0.3685 |
| 1000 | agreement confirmation | — | 35 | 0.2171 | 0.2814 |
| 1000 | owner-scoped summary construction | — | 35 | 0.4978 | 1.1067 |
| 1000 | dataset preparation, indexes and preflight checks | 48.526 | 1 | — | — |
| 10000 | indexed application lookup | — | 20 | 0.0005 | 0.0013 |
| 10000 | indexed canonical negotiation lookup | — | 20 | 0.0004 | 0.0006 |
| 10000 | current offer resolution | — | 20 | 0.0003 | 0.0008 |
| 10000 | invitation lookup and validation | — | 20 | 0.1468 | 0.1617 |
| 10000 | offer normalization and exact monetary total | — | 20 | 0.0844 | 0.1364 |
| 10000 | counteroffer creation | — | 20 | 0.0849 | 0.1572 |
| 10000 | acceptance validation | — | 20 | 0.0036 | 0.0049 |
| 10000 | capacity conflict assessment | — | 20 | 48.2182 | 51.9503 |
| 10000 | budget commitment aggregation | — | 20 | 6.9332 | 10.3064 |
| 10000 | agreement confirmation | — | 20 | 6.8106 | 8.1786 |
| 10000 | owner-scoped summary construction | — | 20 | 9.2181 | 10.5398 |
| 10000 | dataset preparation, indexes and preflight checks | 483.647 | 1 | — | — |

The fixture contains canonical C13 records with confirmed-demo agreements built from the exact INR 31,000 offer. These local measurements characterize single-process demo operations only; they do not establish database, multi-tenant, network or production concurrency guarantees.
