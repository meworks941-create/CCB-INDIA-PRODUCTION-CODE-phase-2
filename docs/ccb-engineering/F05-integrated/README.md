# CCB India · F05 final integration

> **Earlier integration snapshot.** See the [F05 corrections report](../F05-corrections/README.md) for the updated owner preview, workspace diagnosis, test count and gallery. The separate private-insights tab described below has been replaced.

20 December 2026 · `internal-preview` · local working tree based on `0d3a111`

[Before and after gallery](gallery.html) · [Layout audit](ROUTES.md) · [Analytics handoff](DISCLOSURE.md) · [Verified database functions](FUNCTIONS.md) · [Exact GitHub commands](PUSH.md)

**The two saved switches on Creator 02 were both On.** The owner could view real audience and performance data under **View as Brand → My private insights** and on Sharing. A Brand and an Agency could open the profile, with zero commercial Instagram measurements in either response. The current commercial hold and migration 67's identity-only contract explain this result. No change to a creator's preferences is required to see their own authorized data. Enabling external measurements needs a separate decision and projection described in the [analytics handoff](DISCLOSURE.md).

## Scope and checks

The authorized internal project was `xwywyiinrwjelzcwwgyb`. The owner reported 13 of 13 verification checks passed. I reviewed the supplied preflight, installation and verification SQL, results and prior handoff. I found no separate F05 architecture archive among the supplied files. I independently matched the four installed function digests to the verification SQL and checked runtime execution grants. No helper invocation, migration, grant, RLS change or credential edit was made.

The application ran locally from a production build. The dedicated verification server used authenticated internal workspaces, the workspace reader and existing read flags. It omitted mutation, worker and provider credentials. No creator, campaign, relationship, permission or connection records were edited. Login sessions were used to read real data. No old production database, external disclosure, advertising, direct publishing, P17, commit, push or deployment was involved.

## Implementation

| Area | Result |
|---|---|
| Discovery | Both commercial roles use `f01_discovery`. The database applies eligibility before counts, facets and 20-row paging. The application checks population and row flags and fails closed on incompatible responses. Search, category, location, connection filters, ordering and results return are retained. Existing relationship, messaging and recipient routes remain separate. |
| Direct profiles | `f05_profile` now checks the target independently of the current directory page and search. Unavailable targets share one result. A profile needs neither an accepted relationship nor publication. A permitted Brand may additionally see a separately projected publication. Messaging requires a valid accepted relationship and current messaging authorization. |
| Active status | The three granted entry points use `f05_active_creator` internally. The restricted helper has no runtime execute grant. No direct connection-table probe or inference from a past relationship is used. |
| Matching and planning | `f01_plan_population` supplies the checked cohort. Existing scoring is retained. Off-page requested creator IDs are checked before returning details. Settings withheld by the database are protected from accidental overwrite in the UI and checked again before save. This preflight uses the separate reader and cannot make a later write atomic with concurrent revocations. Database write controls remain authoritative. |
| Creator preview | The owner uses the neutral database projection and the same card and full-profile components. Saved preferences are shown separately. Only authorized owners can request private insights. All 17 underlying selections remain intact. Group changes and permissions are covered by isolated tests. |
| Design | Updated the shared shell, type hierarchy, navigation, controls, focus, panels, metrics, charts, tables, dialogs and mobile layouts. Kept the official logo and existing functions. Compact monograms identify profiles without authorized photos. The design omits missing metrics and fabricated badges, handles or illustrative analytics. A small status line explains the hold. |
| Privacy and freshness | Responses are private and no-store. Workspace and feature checks precede reads. Background revalidation retains unchanged data for the same selection. Hidden pages, permission changes, target switches and failed reads clear or discard stale results. Private analytics stay outside commercial responses. |

## Verification evidence

- **Tests** — The 1,008-test baseline passed before the final integration. The final run passed 1,013 of 1,013 with zero skipped, failed or cancelled. Coverage includes malformed populations, missing and mismatched profiles, consent combinations and partial grants, owner feature access, withheld settings, pinned IDs, relationship gates and private responses. The permitted-policy test uses an isolated module. The actual release flag remains false.
- **Build** — Windows Next.js production build and `tsc --noEmit` passed. A new Linux directory without local credentials used Node 24.24.0, pnpm 12.3.4, a frozen offline install, `pnpm build` with the Vercel environment check and `pnpm typecheck`. All passed. WSL printed an existing configuration warning. Node reported module-type warnings. Git reported line-ending normalization warnings and no whitespace errors.
- **Live discovery** — Two eligible creators appeared for each primary commercial viewer. Direct lookups of four creator IDs for each role matched list eligibility even with a mismatched search and offset 100. Both roles could open an unconnected profile. Message appeared for permitted connected pairs and Connect appeared for unconnected pairs. The disconnected Creator 03 showed the Instagram connection prompt and an unlisted preview. No OAuth flow or connection change was performed.
- **Filters and recommendations** — Verified name search, result restoration, reverse order, connections-only membership and no-match category and location filters on both roles. The real sample had no populated category or location facet. The empty location string is the all-locations sentinel. Selection of a populated category or city and multiple live result pages remain unverified. Two eligible recommendation rows and two campaign-fit rows appeared on each role using existing briefs. Unknown attributes remained explicitly unknown.
- **Creator and Trends** — Verified Off/Off and On/On against the saved owner summary, actual switches and private charts. Mixed combinations and grant changes were tested in isolation. Content Studio showed the Google Trends India feed in both connected accounts on fresh sessions. One earlier request returned access unavailable and the cause was not established. Live ingestion and external provider requests were outside this read-only run.
- **Layout** — The integration sweep opened 51 Creator, 40 Brand and 41 Agency destinations at 1440, 820 and 375 px. All 396 page-width checks passed. This sweep preceded the last refresh and owner permission refinements. Focused flows were checked again on the updated build. The gallery contains 21 screens at four viewport and theme combinations, including eight paired views. Chrome decoded all 116 images and checked gallery width at three sizes. Images are from real internal accounts, including their genuine test-account descriptions.
- **Limitations** — The local server omitted provider setup, so its disconnected page can show an incomplete setup message. Disconnect, reconnect, OAuth callbacks, worker changes, private revocation, campaign edits and sending messages were left to isolated checks. The suite includes callback, disconnect, identity, expiry, generation and revocation tests. A hosted Preview, provider callbacks and real record changes still require separate authorized verification. Page-width checks cannot validate every button, nested scroll region or asynchronous workflow.

## Performance observations

| Check | Observed result |
|---|---|
| Three rapid search inputs | One directory read in each primary commercial workspace after a 240 ms debounce |
| Brand directory for 28 seconds | Two reads including initial load and scheduled revalidation, zero visible card removals |
| Focus after idle | Zero additional reads |
| Page hide and simulated persisted restore | Cards cleared, then one fresh read restored them. The local server also logged connection resets during this check. |
| Brand profile / return | Earlier 739 / 497 ms, final 738 / 636 ms |
| Agency profile / return | Earlier 586 / 532 ms, final 620 / 649 ms |

These timings are individual local browser resource samples. They do not establish a general latency improvement. Concurrent checks produced multi-second outliers. The changes reduce redundant work and interruptions. A shared refresh stream avoids a second initial read, a normal polling tick no longer cancels an in-flight directory read, and unchanged data keeps its rendered identity. Hard invalidation still cancels the browser request. It cannot guarantee cancellation of an already executing query. A successful preference save reuses its confirmed owner read unless the workspace, version or retry has changed. Connection recovery, authorization checks, synchronization and notification handling remain in place.

## Review and release

Open `gallery.html` locally, or extract the full private ZIP and open `docs/ccb-engineering/F05-integrated/gallery.html`. Keep these screenshots and catalog exports private. Both sides of each comparison used the already installed migration. The earlier side shows the app before this final integration pass. The separate F05-review folder is historical.

The [PowerShell commands](PUSH.md) stage only the application and test files. The review package stays local. No files were staged. Review the staged diff after approval and before committing.
