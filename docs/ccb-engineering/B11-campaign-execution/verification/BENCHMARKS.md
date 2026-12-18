# B11 measured performance

Node v24.12.0, win32-x64. Recorded 2026-12-10T07:06:38.816Z (UTC). Each warm measurement uses five warmups and 15 repetitions with nearest-rank p95.

The operational pool uses 25 assignments per agreement. The analytical pool uses one published association, one metadata row and consecutive cumulative snapshots. The revocation case rejects analytics before observation processing. Preparation includes fixture creation and indexing.

| Relevant rows | Operation | Preparation ms | Median ms | p95 ms |
| ---: | --- | ---: | ---: | ---: |
| 100 | Data and index preparation | 2.525 | — | — |
| 100 | Cold identity indexes on prepared source rows | — | 0.002 | 0.003 |
| 100 | Warm indexed context lookup | — | 0.0004 | 0.0053 |
| 100 | Agreement and deliverable resolution across the pool | — | 0.1401 | 0.3265 |
| 100 | Execution projection across the pool | — | 0.588 | 1.7436 |
| 100 | Submission mutation in a 25-unit collaboration | — | 0.0686 | 0.1298 |
| 100 | Review mutation in a 25-unit collaboration | — | 0.0404 | 0.3667 |
| 100 | Revision validation across the pool | — | 0.0086 | 0.0099 |
| 100 | Deadline classification across the pool | — | 0.6681 | 1.3031 |
| 100 | Progress and bottlenecks across the pool | — | 0.1838 | 0.3179 |
| 100 | Completion validation across fulfilled assignments | — | 0.1774 | 0.4525 |
| 100 | Scoped performance qualification and cumulative snapshot selection | — | 0.4037 | 0.6875 |
| 100 | Permission revocation refresh with unavailable analytics | — | 0.0805 | 0.1666 |
| 1000 | Data and index preparation | 10.951 | — | — |
| 1000 | Cold identity indexes on prepared source rows | — | 0.0189 | 0.0299 |
| 1000 | Warm indexed context lookup | — | 0.0003 | 0.0013 |
| 1000 | Agreement and deliverable resolution across the pool | — | 1.1434 | 1.9453 |
| 1000 | Execution projection across the pool | — | 4.3728 | 9.4014 |
| 1000 | Submission mutation in a 25-unit collaboration | — | 0.0382 | 0.051 |
| 1000 | Review mutation in a 25-unit collaboration | — | 0.0284 | 0.1065 |
| 1000 | Revision validation across the pool | — | 0.0511 | 0.28 |
| 1000 | Deadline classification across the pool | — | 7.6052 | 11.3144 |
| 1000 | Progress and bottlenecks across the pool | — | 1.4102 | 1.897 |
| 1000 | Completion validation across fulfilled assignments | — | 1.8321 | 3.3289 |
| 1000 | Scoped performance qualification and cumulative snapshot selection | — | 2.8071 | 5.4257 |
| 1000 | Permission revocation refresh with unavailable analytics | — | 0.066 | 0.0897 |
| 10000 | Data and index preparation | 121.619 | — | — |
| 10000 | Cold identity indexes on prepared source rows | — | 0.1196 | 0.1581 |
| 10000 | Warm indexed context lookup | — | 0.0003 | 0.0006 |
| 10000 | Agreement and deliverable resolution across the pool | — | 11.3577 | 14.9094 |
| 10000 | Execution projection across the pool | — | 43.1246 | 61.6152 |
| 10000 | Submission mutation in a 25-unit collaboration | — | 0.0391 | 0.0802 |
| 10000 | Review mutation in a 25-unit collaboration | — | 0.0266 | 0.0315 |
| 10000 | Revision validation across the pool | — | 0.5366 | 1.0941 |
| 10000 | Deadline classification across the pool | — | 74.971 | 85.605 |
| 10000 | Progress and bottlenecks across the pool | — | 14.2161 | 23.5551 |
| 10000 | Completion validation across fulfilled assignments | — | 14.9699 | 22.1221 |
| 10000 | Scoped performance qualification and cumulative snapshot selection | — | 27.1542 | 32.7292 |
| 10000 | Permission revocation refresh with unavailable analytics | — | 0.0906 | 0.0932 |
