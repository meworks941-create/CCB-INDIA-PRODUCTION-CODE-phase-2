# Cashfree integration contract

Official references checked on 11 December 2026. The adapter pins the subscription API and subscription-event schema to **2025-01-01**. Cashfree also documents newer and older versions. Changing either version requires replaying saved contract fixtures, confirming merchant webhook configuration and a separate authorized sandbox exercise. [Documentation index](https://www.cashfree.com/docs/) · [Subscription overview](https://www.cashfree.com/docs/payments/subscription) · [Subscriptions Dev Studio](https://www.cashfree.com/devstudio/subs)

## Request and response mapping

| Operation | Contract used |
|---|---|
| Create | Server POST to `https://sandbox.cashfree.com/pg/subscriptions`. Send merchant `subscription_id`, server-selected plan reference, customer contact, first charge time and allowlisted return URL configured by the deployment. Send a stable UUID in `x-idempotency-key`. Read merchant ID, `cf_subscription_id`, status and `subscription_session_id`. [Create](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/subscription/mandate/create) |
| Hosted checkout | An initialized sandbox Web SDK invokes `subscriptionsCheckout({subsSessionId, redirectTarget})`. Browser completion/return initiates a fresh server read. SDK loading and an authenticated session delivery endpoint belong to the merchant deployment. [Hosted checkout](https://www.cashfree.com/docs/payments/subscription/hosted-checkout) · [Checkout playground](https://www.cashfree.com/devstudio/preview/subs/web/checkout) |
| Mandate | GET `/pg/subscriptions/{subscription_id}`. Validate the merchant and provider references, plan ID and currency. ACTIVE permits mandate authorization only. CANCELLED and CUSTOMER_CANCELLED confirm cancellation. EXPIRED, LINK_EXPIRED and COMPLETED end the observed mandate. Other provider states do not create funded periods. [Fetch subscription](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/subscription/mandate/fetch) |
| Charges | GET `/pg/subscriptions/{subscription_id}/payments/{payment_id}` uses the merchant payment reference. The returned `cf_payment_id` identifies the financial attempt. GET the sibling `/payments` list for missing-delivery reconciliation. Response size is capped, processing is limited to 25 rows per service call. The provider list is sliced locally. [Individual payment](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/subscription/payment/fetch) · [Payment list](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/subscription/payment/fetch-payments-for-mandate) |
| Cancel | POST `/pg/subscriptions/{subscription_id}/manage` with action CANCEL. Persist the operation before sending. After uncertain delivery, fetch current state before reusing the reserved operation identity. Confirmation comes from subsequent retrieval. [Management API](https://www.cashfree.com/docs/api-reference/payments/previous/v2025-01-01/subscription/mandate/manage) |

All transport requests set the pinned API version and backend credential headers, use a five-second timeout, reject redirects, disable cache and bound response bytes. An unexpected response, malformed timestamp or transport failure returns a sanitized error. The server service records an uncertain operation or pending verification. A scheduler should back off on rate limits and transient failures. Configure sandbox keys only in an authorized Node environment. [Placeholder configuration](sandbox.env.example)

## Incoming evidence

Verify HMAC-SHA256 over the exact timestamp header immediately followed by the untouched request bytes. Compare the decoded Base64 signature in constant time before parsing JSON. The deployment selects the secret and schema, independently of request data. When present, the webhook-version header must agree. The local replay policy rejects malformed millisecond timestamps and timestamps over five minutes into the future. Older authentic deliveries are allowed for recovery, then deduplicated and corroborated with current provider state. [Webhook verification](https://www.cashfree.com/devstudio/preview/pg/tools/webhookVerification) · [Subscription event payloads](https://www.cashfree.com/docs/api-reference/payments/latest/subscription/webhooks)

| Event | Treatment |
|---|---|
| SUBSCRIPTION_AUTH_STATUS, SUBSCRIPTION_STATUS_CHANGED | Correlate references and retrieve current mandate. A stale notification cannot reopen a closed commitment. |
| SUBSCRIPTION_PAYMENT_NOTIFICATION_INITIATED | Observe pending collection. Independent retrieval may identify a later outcome. |
| SUBSCRIPTION_PAYMENT_SUCCESS | Compare the signed observation to the fetched payment. Only a matching CHARGE with correct amount, currency and schedule may allocate a cycle. AUTH remains an authorization observation. |
| SUBSCRIPTION_PAYMENT_FAILED, SUBSCRIPTION_PAYMENT_CANCELLED | Record the corresponding failed attempt when corroborated. Previously verified success is retained. |
| SUBSCRIPTION_REFUND_STATUS | Route financial evidence for reconciliation. Prior coverage, cash refunds and financial administration require explicit policies. |
| Other event types | Acknowledge the unsupported category; grant no access. |

The provider examples include nullable and unzoned schedule fields and payment responses without currency. Missing or ambiguous schedule data requires reconciliation. A missing lookup currency can be corroborated by a matching authenticated event and provider plan. A lookup alone with missing currency cannot allocate coverage. No inferred cycle from receipt time, implicit merchant timezone or conversion from another currency is used.

The tests use a synthetic HTTPS transport, simulator receipts, an independent HMAC vector and an injected webhook request handler. No merchant sandbox account, external payment latency, live authorization, cancellation or recurring debit was certified. Cashfree periodic execution and provider/merchant pre-debit communications must be verified before rollout. An E11 application notification is not evidence that a mandatory payment communication was delivered.
