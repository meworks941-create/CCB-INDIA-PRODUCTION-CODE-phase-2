# Live Instagram sync diagnosis

14 December 2026 · Internal test only · No credential values recorded

## Finding

The Creator Sync button calls the authenticated Next server action syncInstagram(workspace) in app/instagram/actions.ts. The action verifies the signed-in subject and Creator workspace, then requestSync resolves the test slot through ccb_private.p09_slot, validates the provider token and app identity, binds a generation-scoped job, retrieves the first page synchronously, persists it through the restricted P09 worker, and schedules any remaining pages using Next after.

Credential-safe execution against the authorized internal project established:

| Check | Observed |
| --- | --- |
| Internal project guard | Enabled for the approved project |
| Testing credential pairs | One configured slot |
| Slot-to-Creator mapping | Slot 01 resolves to ccb-demo-creator01 |
| Default API version | v27.0, with the optional setting unset |
| Version status | Meta's Graph API changelog identifies v27.0 as the latest version on this verification date. See the [official changelog](https://developers.facebook.com/docs/graph-api/changelog/v27.0). |
| Live provider check | One authenticated token-inspection call, 420 ms network time |
| Provider result | Token rejected as expired |
| Sync job | No job was created. Credential validation occurs before job binding. |
| Account identity and scopes | Not verifiable with the expired token. No live profile, media, insight, or analytics request proceeded. |
| Live persistence / calculations | Not reached. Existing database records were not changed by this failed attempt. |

The repeated bootstrap diagnostic also found one configured slot but returned a generic failure. A narrower, read-only diagnostic then distinguished the expired-token response without printing the token, request URL, provider response body, account ID, handle, app ID, or database credentials. An authenticated Creator browser click took 2.742 seconds end to end, displayed the sanitized expiry guidance, and left zero active sync jobs.

**Root cause: the configured slot's access token has expired.** This is confirmed by the Meta token-inspection response classification, not an inferred API version mismatch. INSTAGRAM_API_VERSION is optional in the internal configuration and defaults to v27.0; leaving it blank did not block credential resolution. The installed version is supported by the official current changelog.

## Corrections

- The Creator action already existed. Its button and server action are connected. The button now announces its active state as “Checking Instagram…” and exposes aria-busy.
- Server output now records sanitized sync stages and elapsed milliseconds under [instagram-sync]: request authentication, workspace authorization, credential resolution, authorization proof, job creation, first page, background continuation and classified failure. Logs never include credentials, provider bodies, job identifiers, account IDs or user identifiers.
- A safe read-only diagnostic is available as node --env-file=.env.local scripts/p09-diagnose.mjs. It reports configured slot count, mapping state, version source, token error class, provider call count and rounded network duration only.
- The internal worker uses the restricted ccb_p09_worker database role. The first page runs in the Creator action. Continuation pages are scheduled with Next after, which is request-lifecycle processing rather than a permanently running worker process. No sync job can be claimed while token inspection fails.

## To resume a live retrieval

Replace only the expired INSTAGRAM_TEST_01_ACCESS_TOKEN with a current token from the same approved app and assigned professional account in the local ignored .env.local, then restart the Next server. Do not send the token in chat or paste it into a browser. Keep the existing account ID, and verify the token issuer, matching provider subject, expiry and both required scopes through the diagnostic. Then click Sync Instagram Data while signed in as Creator 01. Re-run the read-only diagnostic and inspect the Creator dashboard. A token refresh cannot be demonstrated from this result because the current token is already expired.

## Limitations

This execution did not retrieve live profile data, media, insights or persist an observation. It did not run analytics calculations or demonstrate dashboard changes because the provider refused the expired credential before those stages. Therefore no live sync duration or retrieved record counts can be reported. The 420 ms figure is token-inspection network time, and 2.742 s is the failed browser action duration. Refreshing the token is necessary to complete the requested live verification.

The earlier configuration validator requires exactly instagram_business_basic and instagram_business_manage_insights. Actual grants could not be inspected after expiry. No API endpoint beyond token inspection was reached. No mock or fixture was substituted, no data was fabricated, and publishing and advertising remain disabled.

The complete automated regression and production build are rerun after this diagnostic instrumentation. P17 has not started.
