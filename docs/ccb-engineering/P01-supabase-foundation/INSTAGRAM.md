# Optional internal Instagram configuration

All Instagram variables may remain empty during P01. Enter credentials only in the private server environment. Configure each professional Instagram account independently. Slot 01 maps to the canonical public Creator ID `ccb-demo-creator01`, with the same numbering through 04. Selecting a different slot changes the intended owner. Identity verification must succeed before a future import.

| Variable | Owner input and source |
| --- | --- |
| INSTAGRAM_APP_ID | Instagram App ID under Meta App Dashboard → Instagram → API setup with Instagram login → Business login settings |
| INSTAGRAM_APP_SECRET | Instagram App Secret from the same settings. Server only |
| INSTAGRAM_REDIRECT_URI | Exact approved HTTPS callback URL registered under OAuth redirect URIs, including the trailing slash when present. Register the actual P09 callback at deployment |
| INSTAGRAM_API_VERSION | Set to `v27.0` for the reviewed integration |
| INSTAGRAM_TEST_01_ACCOUNT_ID through INSTAGRAM_TEST_04_ACCOUNT_ID | The app-scoped Instagram professional account ID from authorized Meta evidence for that slot |
| INSTAGRAM_TEST_01_ACCESS_TOKEN through INSTAGRAM_TEST_04_ACCESS_TOKEN | The corresponding authorized Instagram user access token obtained through Instagram Login or the app dashboard's authorized internal tester flow |

Unused pairs stay empty. Bootstrap accepts sparse slots and rejects half-configured pairs, duplicate IDs or tokens. Optional settings are read only by the server integration, outside application startup. For future bootstrap verification, configure the app ID and pinned version. The server must resolve the Creator handle to its canonical participant and verify the provider account ID, issuing app, granted scopes and expiry. The binding adapter must atomically enforce unique provider ownership. An account without a validated connection has no imported observations.

Use Business Login for Instagram with the authorization code flow. Request only `instagram_business_basic` and `instagram_business_manage_insights`. Use a one-use server-bound OAuth state and the identical registered redirect for authorization and code exchange. Standard Access applies to managed professional accounts added in the dashboard. Advanced Access applies when serving external professional accounts. [Meta Business Login and redirect settings](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) · [Meta insights permissions](https://developers.facebook.com/documentation/instagram-platform/insights) · [Meta Graph API versions](https://developers.facebook.com/docs/graph-api/changelog/v27.0)

The P09 adapter must exchange credentials server-side, keep encrypted secrets in protected storage, and persist only vault references in the database. Refresh a valid long-lived token after at least 24 hours and before its expiry. Rotate using the current connection generation and revoke on disconnect. A late refresh must fail after revocation. Bootstrap tokens and login passwords have no place in browser storage or account projections. P01 verifies the contract with controlled evidence. Authorization callbacks, provider calls, refresh workers, synchronization and historical intelligence remain P09–P11 work.
