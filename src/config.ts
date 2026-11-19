// Layer:  L1 -- Web SDK
// File:   src/config.ts
// Role:   SDK constants and default configuration values.
// Author: Youssef Emad

/** L2 Ingestion Gateway endpoint */
export const DEFAULT_ENDPOINT               = 'https://ingest.certilayer.net'
/** Flush interval in ms — matches L2 worker batch window */
export const DEFAULT_FLUSH_INTERVAL_MS      = 5_000
/** Max signals per batch — keeps payloads under 50KB */
export const DEFAULT_BATCH_SIZE             = 50
/** Min gap between size-triggered sends (ms) */
export const DEFAULT_MIN_FLUSH_INTERVAL_MS  = 2_000
/** Buffer holds batchSize x this many signals */
export const BUFFER_CAPACITY_FACTOR         = 6
/** Delivery policy — same as the React Native SDK */
export const MAX_ATTEMPTS                   = 6
export const BASE_DELAY_MS                  = 1_000
export const MAX_DELAY_MS                   = 60_000
/** Batches sent in one forced flush (stop / page hide) */
export const MAX_FORCE_ROUNDS               = 10
/** sessionStorage key for persisting session ID across page loads */
export const SESSION_STORAGE_KEY            = '__cl_sid'
/** Public key prefix — safe to embed in browser/mobile code */
export const PUBLIC_KEY_PREFIX              = 'certilayer_live_pk_'
/** Secret key prefix — server-side only, never in browser */
export const SECRET_KEY_PREFIX              = 'certilayer_live_sk_'
/** Test public key prefix */
export const TEST_PUBLIC_KEY_PREFIX         = 'certilayer_test_pk_'
/** Any valid key must start with one of these */
export const API_KEY_PREFIX                 = 'certilayer_'
/** Mouse move throttle — emit at most once per this interval (ms) */
export const MOUSE_THROTTLE_MS              = 50
/** Minimum scroll delta to emit a signal (px) — filters micro-jitter */
export const SCROLL_MIN_DELTA_PX            = 5
