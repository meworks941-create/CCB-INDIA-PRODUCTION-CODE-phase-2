# Local computation benchmark

Run corepack.cmd pnpm bench:growth on Node 24.12.0, Windows x64, Intel Core i5-1155G7 at 2.50 GHz. The script constructs independent account fixtures outside the timer, warms one batch, then measures five sequential batches with performance.now(). Each account has 189 records spanning 60 days. The timed work includes normalization, full-window statistics and explanation generation.

| Accounts per batch | Median ms | Heap change across five runs, MiB |
|---:|---:|---:|
| 1 | 1.40 | +0.93 |
| 100 | 104.13 | −2.21 |
| 1,000 | 1,020.77 | −18.32 |

Heap deltas reflect garbage collection and do not measure peak allocation. These figures exclude database reads, network calls, scheduling and rendering. Reruns vary with machine load.
