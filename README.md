# @certilayer/web

**Passive behavioral biometrics for the browser — under 20KB, zero PII.**

CertiLayer's Web SDK silently observes how a real visitor types, moves the
mouse, scrolls, and navigates — then streams a compact behavioral feature
vector to your CertiLayer account so you can tell humans from bots without
a CAPTCHA, a fingerprinting library, or collecting a single byte of
personal data.

[![npm version](https://img.shields.io/npm/v/@certilayer/web.svg)](https://www.npmjs.com/package/@certilayer/web)
[![License](https://img.shields.io/badge/license-Proprietary-blue.svg)](#license)

---

## Why CertiLayer

- **No PII, by design.** Typed content is never captured. The keyboard
  collector records timing only (typing rhythm), never which keys were
  pressed. Password, email, phone and card fields are ignored entirely.
  The rest is behavioral patterns (mouse velocity, scroll depth,
  navigation timing).
- **Passive.** No challenges, no puzzles, no friction for real users.
- **Tiny footprint.** Under 20KB, pure DOM/browser APIs, no runtime
  dependencies (`tslib` only).
- **Reliable delivery.** Batches are retried with backoff and flushed when
  the page is hidden, so short sessions are not lost.
- **Framework-agnostic.** Drop in via `<script>` tag or install from npm.

---

## Installation

### npm

```bash
npm install @certilayer/web
```

```ts
import { init } from '@certilayer/web'

init({ apiKey: 'certilayer_live_pk_xxx' })
```

### Script tag

```html
<script src="https://unpkg.com/@certilayer/web/dist/certilayer.min.js"></script>
<script>
  CertiLayer.init({ apiKey: 'certilayer_live_pk_xxx' })
</script>
```

The SDK auto-starts capture on `init()` — no separate call needed.

---

## ⚠️ Public key only — never your secret key

`init()` must only ever receive your **public** key
(`certilayer_live_pk_...` or `certilayer_test_pk_...`). This SDK runs in
the visitor's browser, and anyone can view-source it — your secret key
(`certilayer_live_sk_...`) is for server-side use only (use
`@certilayer/node` or the Python SDK) and must never be embedded in
frontend code.

The SDK enforces this at runtime: `init()` with a `certilayer_live_sk_`
key throws immediately.

---

## Verifying the session on your server

The browser SDK only **captures**. To decide whether a visitor is human,
send the session ID to your backend and verify it there with your secret
key:

```ts
// browser
const sessionId = cl.getSessionId()
await fetch('/api/checkout', {
  method: 'POST',
  headers: { 'x-certilayer-session': sessionId },
})
```

```ts
// server (@certilayer/node)
app.post('/api/checkout', client.middleware.express(), checkoutHandler)
```

---

## Next.js (App Router)

Run `init()` in a client component only, never during SSR. Keep the
instance and call `getSessionId()` on it (the global `CertiLayer` object
exists only with the script tag).

```tsx
'use client'
import { useEffect } from 'react'
import { init, showBadge, hideBadge } from '@certilayer/web'

export function CertiLayerProvider() {
  useEffect(() => {
    const cl = init({ apiKey: process.env.NEXT_PUBLIC_CERTILAYER_PK! })
    showBadge({ position: 'bottom-right' })
    return () => {
      hideBadge()
      void cl.stop()
    }
  }, [])
  return null
}
```

This is safe under React Strict Mode (`stop()` followed immediately by
`init()` keeps the same session).

---

## Configuration

```ts
interface CertiLayerConfig {
  apiKey: string
  endpoint?: string
  flushInterval?: number
  batchSize?: number
  minFlushIntervalMs?: number
  maxBufferSize?: number
  idempotency?: boolean
  debug?: boolean
  banner?: boolean
}
```

| Option               | Default                         | Notes                                                                 |
| -------------------- | ------------------------------- | --------------------------------------------------------------------- |
| `apiKey`             | —                               | Required. Must start with `certilayer_`.                              |
| `endpoint`           | `https://ingest.certilayer.net` | Override only for self-hosted or on-prem gateways.                    |
| `flushInterval`      | `5000`                          | Milliseconds between automatic batch sends.                           |
| `batchSize`          | `50`                            | Max signals per batch. A full batch is also sent early.               |
| `minFlushIntervalMs` | `2000`                          | Minimum gap between size-triggered sends.                             |
| `maxBufferSize`      | `batchSize × 6`                 | Max signals held in memory; the oldest are dropped when full.         |
| `idempotency`        | `false`                         | Send an `Idempotency-Key` header so retried batches are de-duplicated. Requires `Idempotency-Key` in the gateway's CORS `Access-Control-Allow-Headers`. |
| `debug`              | `false`                         | Logs session lifecycle and delivery events to the console.            |
| `banner`             | `true`                          | Prints the CertiLayer banner to the browser console once per page load. Set `false` to disable it. |

---

## API reference

### `init(config): CertiLayerSDK`

Initializes the SDK, creates or resumes the session ID, and **auto-starts**
capture. Calling `init()` while already running is ignored (a warning is
logged and the existing instance is returned). After `await stop()` you
can call `init()` again to begin a new session.

### `sdk.start(): void`

Starts capture if it isn't running. Not usually needed — `init()` already
calls it. After `stop()`, `start()` begins a **new** session.

### `sdk.stop(): Promise<void>`

Stops all capture, flushes everything still buffered (including a batch
waiting for retry), removes listeners, and ends the session.

```ts
await cl.stop()
```

### `sdk.flush(): Promise<void>`

Forces an immediate send of the buffered signals, without waiting for the
next `flushInterval` tick.

### `sdk.getSessionId(): string`

Returns the current session ID (persisted in `sessionStorage` across page
loads in the same tab). Returns `''` when the SDK is not running.

### `sdk.setUserId(id: string | null): void`

Tells CertiLayer which end user is signed in, so behavioral signals can be
associated with a stable, pseudonymous identity.

- Pass an **opaque, stable id from your own system** (for example an
  internal user id). Never pass an email address or a phone number.
- The value must be a non-empty string of at most 256 characters;
  anything else is ignored.
- `setUserId(null)` (or `''`) clears it.
- It is held **in memory only**. It is never written to `sessionStorage`
  or `localStorage`, so call it after every page load once the user is
  known.
- It applies to batches built after the call. Batches that were already
  built are not changed.

The same function is also exported: `import { setUserId } from '@certilayer/web'`.

---

## Identifying signed-in users

The SDK starts before your user signs in, so the id is set separately
from `init()`:

```ts
let cl = init({ apiKey: 'certilayer_live_pk_xxx' })

// after login (and after every page load while the user is signed in)
cl.setUserId(currentUser.id)

// on logout: end the session, clear the id, start a new session
await cl.stop()
cl.setUserId(null)
cl = init({ apiKey: 'certilayer_live_pk_xxx' })
```

Always call `stop()` and then `init()` again on logout. Otherwise one
session would contain the behavior of two different people.

The id comes from the browser, so CertiLayer treats it as a hint, and
identity results are advisory. The gateway replaces the id with a keyed,
per-organization hash before anything is stored.

---

## Delivery

- A batch is built once and **kept until the server confirms it**; retries
  resend the identical payload.
- Failures are classified: network errors, timeouts, `429` and `5xx` are
  retried with jittered exponential backoff (honouring `Retry-After`, up
  to 6 attempts). Other `4xx` responses mean the batch itself was
  rejected, so it is dropped without retrying.
- Only one send runs at a time, and size-triggered sends are rate-limited
  by `minFlushIntervalMs`.
- When the tab is hidden or the page unloads, remaining data is sent with
  `navigator.sendBeacon`.

---

## Trust badge

An optional "Secured by CertiLayer" badge you can drop onto any page.

```ts
import { init, showBadge, hideBadge } from '@certilayer/web'

init({ apiKey: 'certilayer_live_pk_xxx' })
showBadge({ position: 'bottom-right', theme: 'auto' })

// later, if needed:
hideBadge()
```

```ts
interface BadgeOptions {
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' // default: 'bottom-right'
  theme?: 'dark' | 'light' | 'auto'  // default: 'auto'
  showPulse?: boolean                // default: true — animated "live" indicator
  zIndex?: number                    // default: 999999
}
```

`theme: 'auto'` follows the host site's light/dark mode (class or
`data-theme` on `<html>`/`<body>`), then the OS preference. The badge is
pure DOM with no external dependencies and opens `certilayer.net` in a
new tab when clicked.

---

## What gets captured

Four signal types, all behavioral — never content:

| Signal       | What's recorded                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| `keyboard`   | Inter-key interval and dwell time per keystroke, plus a boolean for Backspace. **Key identity is never recorded.** |
| `mouse`      | Position, velocity, and click duration                                                                  |
| `scroll`     | Delta, velocity, and page-depth ratio                                                                   |
| `navigation` | SPA route transitions, time spent per route, and tab visibility changes                                 |

Signals are batched, converted into a 34-dimension feature vector
client-side, and sent to your CertiLayer ingestion endpoint — raw signals
are retained only for audit purposes. See [Privacy](#privacy).

---

## Privacy

- **No key identity.** `event.key` and `event.code` are never placed in
  any payload. Each keystroke yields only dwell time, inter-key interval,
  and a Backspace flag.
- **End-user id is opt-in and memory-only.** Nothing identifies a user
  unless you call `setUserId()`. The id is never stored in the browser,
  and the gateway replaces it with a keyed, per-organization hash before
  storage. Use an opaque id, never an email address or a phone number.
- **Sensitive fields are skipped entirely:** `input[type=password]`,
  `type=email`, `type=tel`, `autocomplete=cc-*`,
  `autocomplete=one-time-code`.
- **Opt any element out** by adding `data-certilayer-ignore` to it or to
  an ancestor:

```html
<form data-certilayer-ignore> ... </form>
```

- **Upgrade note:** versions before 1.3.5 sent key values from regular
  text fields. Upgrade to 1.3.6 or later.

---

## Browser support

Targets modern evergreen browsers (Chrome, Firefox, Safari, Edge). Uses
`sessionStorage`, `fetch`/`sendBeacon`, and standard DOM event listeners —
no polyfills are bundled. If `sessionStorage` is unavailable (e.g. strict
incognito settings), the SDK falls back to an in-memory session ID.

---

## License

© CertiLayer. All rights reserved.

## Support

- Docs: [certilayer.net/docs](https://certilayer.net/docs)
- Issues: please contact [contact@certilayer.net](mailto:contact@certilayer.net)
