# F02 · Studio implementation

[17 December restoration, live measurements and verification boundaries](restoration/README.md)

14 December 2026 · The owner selected **D**, taking Studio as the base, Signal for analytical detail and Edition for typography and spacing. The deployed target for verification was the optimized internal app on loopback.

[Implementation and verification](IMPLEMENTATION.md) · [Meta permission and recording plan](META-REVIEW.md) · [Changed files](implementation-files.csv) · [Live page matrix](authenticated-pages.csv)

## Original concept study

14 December 2026 · Sections 1–7 · Internal design study

Open [the comparison gallery](compare.html) locally. Pick a screen, toggle mobile and open any image at full resolution. Use [the working prototype](index.html) to switch concept, workspace and screen. Its dark top strip is the review toolbar, separate from the proposed product. The phone button on desktop previews a 390 px layout. In a mobile browser use the page menu or More. Reloading clears local examples.

**Recommendation — A, Studio.** It gives a Creator one concrete thing to do now and a reason to open analytics. Brand and Agent can see deadlines alongside campaign progress. The labeled rail fits the existing information architecture, supports the extra Agent directory and can accommodate the full grouped navigation with less relearning. For commercial pages, I would borrow Signal's compact progress rows and move approvals ahead of decorative art. Keep a single visual language across roles. The owner subsequently selected the combined approach.

## A · Studio

[Creator](verification/A-creator.png) · [Brand](verification/A-brand.png) · [Agent](verification/A-agent.png) · [Mobile discovery](verification/A-directory-mobile.png)

An approachable working space for daily planning. A light permanent rail, violet action color, original illustrated landscape and one concise priority lead into a metric strip, trend and calendar. Profile cards help people recognize creators. A zero-based line chart links to daily values. On the phone the image drops below the action, figures pair up and navigation moves to the bottom. Long text and high zoom need an image-free fallback. Large covers cost vertical space. The production version should reserve them for genuine context and use simple asset-free states elsewhere. Reuses Geist, existing icons and the grouped shell. Moderate implementation effort. Keep the illustration set small and static to limit rendering cost.

## B · Edition

[Creator](verification/B-creator.png) · [Campaign](verification/B-campaign.png) · [Agent](verification/B-agent.png) · [Mobile privacy](verification/B-privacy-mobile.png)

A daily briefing for professionals who start with the brief and then check progress. A horizontal masthead gives a full-width canvas. A serif lead, warm paper, vermilion actions, dark green bars and ruled lists distinguish work from commentary. This has the clearest narrative for portfolios and reports. On narrow screens the lead is read before secondary figures. A long briefing can push analysis below the first screen. Small uppercase labels, long names and multilingual type need particular review. Production navigation would need labeled group menus and a page index. System typography and a small number of surfaces are inexpensive. A separate editorial type scale needs consistent maintenance.

## C · Signal

[Creator](verification/C-creator.png) · [Brand](verification/C-brand.png) · [Agent](verification/C-agent.png) · [Mobile campaign](verification/C-campaign-mobile.png)

A compact operations desk for managing simultaneous campaigns. A narrow labeled rail, dark graphite surfaces, lime controls and teal columns prioritize fast comparison. Parallel work and decision queues keep the next deadline visible beside delivery progress. The ring includes the actual numerator and denominator. On phones the multi-column desk becomes a single stream with a compact two-column summary. The density may tire occasional users. A production rollout needs generous touch spacing and separate contrast tests for every chart, input, overlay and financial status. Native SVG and CSS are sufficient. A complete dark surface system across existing modules carries the highest maintenance cost.

## What to try

1. Switch between the three overviews while keeping the role fixed. Compare Creator and Agent. Brand and Agent use the same commercial views, with Discover brands available to Agent.
2. On Creator analytics change periods, open the daily figures and try missing data. In finance filter unpaid amounts and inspect a row. The monthly summary remains labeled and separate.
3. On Discover creators search Kochi, inspect a profile and try the saved filter. On mobile open a thread and type a sample reply. Open privacy details and inspect the separate controls.
4. Choose A, B or C, specify a combination, or describe the change you want before deciding.

## Study boundaries

The samples are intentionally fictional and limited to representative screens. They demonstrate layout, hierarchy and interaction choices. They do not read or write application state. Original vector artwork and avatars are local. The Lucide license is embedded in the generated HTML. The preview reuses the existing local build's Geist font when available, with system fallbacks. Run `node docs/ccb-engineering/F02-product-design/build.mjs` from the project to rebuild the standalone HTML after editing the sources. No package installation or app server is required to open either HTML file.

See [design audit](AUDIT.md), [layout checks](preview-checks.json) and [inventory](inventory.csv). This original study predates the authenticated implementation. No external submission has been made. P17 has not started.
