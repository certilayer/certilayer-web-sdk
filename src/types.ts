// Layer:  L1 -- Web SDK
// File:   src/types.ts
// Role:   All TypeScript types for the CertiLayer Web SDK.
// Author: Youssef Emad

/**
 * Configuration passed to CertiLayer.init().
 * Use your PUBLIC key here (certilayer_live_pk_...).
 * Never use your secret key in browser code.
 */
export interface CertiLayerConfig {
  apiKey:        string
  endpoint?:     string
  /** How often (ms) buffered signals are flushed. @default 5000 */
  flushInterval?: number
  /** Max signals per batch. @default 50 */
  batchSize?:    number
  /** Min gap (ms) between size-triggered sends. @default 2000 */
  minFlushIntervalMs?: number
  /** Max signals held in memory. @default batchSize * 6 */
  maxBufferSize?: number
  /**
   * Send an Idempotency-Key header so retried batches are de-duplicated.
   * Requires `Idempotency-Key` in the gateway's CORS Access-Control-Allow-Headers.
   * @default false
   */
  idempotency?:  boolean
  debug?:        boolean
  /**
   * Print the CertiLayer banner to the browser console once per page load.
   * Set to false to disable it.
   * @default true
   */
  banner?:       boolean
}

/** Public SDK surface returned by init() */
export interface CertiLayerSDK {
  start(): void
  stop(): Promise<void>
  /** Current session ID, or '' when no session is running. */
  getSessionId(): string
  flush(): Promise<void>
  /**
   * Tell CertiLayer which end user is signed in. Use an opaque, stable id
   * from your own system (e.g. an internal user id), never an email or phone
   * number. Held in memory only; call it after every page load once the user
   * is known, and `setUserId(null)` on logout.
   */
  setUserId(id: string | null): void
}

/** A single captured behavioral signal */
export interface RawSignal {
  kind:  'keyboard' | 'mouse' | 'scroll' | 'navigation' | 'focus'
  ts_ms: number
  data:  Record<string, unknown>
}

/** Keyboard event signal — timing only. Never contains key identity. */
export interface KeyboardSignal {
  backspace: boolean
  down_ts: number
  up_ts:   number
  iki_ms:  number
}

/** Mouse movement + click signal — velocity derived from position delta */
export interface MouseSignal {
  x:                 number
  y:                 number
  velocity:          number
  button:            number   // -1 = move, 0 = left, 1 = middle, 2 = right
  click_duration_ms: number
}

/** Scroll signal — delta, velocity, and page depth ratio */
export interface ScrollSignal {
  delta_y:     number
  delta_x:     number
  velocity:    number
  depth_ratio: number   // 0.0 – 1.0
}

/** Navigation signal — SPA page transitions and dwell duration */
export interface NavigationSignal {
  from_path:   string
  to_path:     string
  duration_ms: number
}

/**
 * Batch of signals sent to the L2 Ingestion Gateway.
 * org_id is resolved server-side from the API key.
 */
export interface EventBatch {
  session_id:  string
  org_id:      string
  sdk_type:    'web'
  captured_at: string
  signals:     RawSignal[]
  features:    number[]
  /** Opaque end-user id set via setUserId(); omitted when not set. */
  user_id?:    string
  /** Hint only; the gateway validates it. */
  device_class?: 'desktop' | 'mobile' | 'tablet' | 'unknown'
}
