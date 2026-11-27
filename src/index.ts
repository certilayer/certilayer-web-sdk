// Layer:  L1 -- Web SDK
// File:   src/index.ts
// Role:   CertiLayer Web SDK public API entry point.
//         Capture -> buffer -> batch -> reliable delivery.
//         Delivery policy is identical to the React Native SDK:
//         a batch is built once, kept until the server confirms, retried
//         with jittered exponential backoff (honouring Retry-After),
//         single-flight, rate-limited, flushed when the page is hidden.
// Author: Youssef Emad
//
// Usage:
//   <script src="certilayer.min.js"></script>
//   <script>
//     CertiLayer.init({ apiKey: 'certilayer_live_pk_xxx' }) // PUBLIC key only
//   </script>

import { printBanner } from './banner';
import type { CertiLayerConfig, CertiLayerSDK, RawSignal, EventBatch } from './types';
import {
  DEFAULT_ENDPOINT,
  DEFAULT_FLUSH_INTERVAL_MS,
  DEFAULT_BATCH_SIZE,
  DEFAULT_MIN_FLUSH_INTERVAL_MS,
  BUFFER_CAPACITY_FACTOR,
  MAX_ATTEMPTS,
  BASE_DELAY_MS,
  MAX_DELAY_MS,
  MAX_FORCE_ROUNDS,
  SESSION_STORAGE_KEY,
  API_KEY_PREFIX,
  SECRET_KEY_PREFIX,
} from './config';
import { startKeyboardCapture,  stopKeyboardCapture  } from './capture/keyboard';
import { startMouseCapture,     stopMouseCapture     } from './capture/mouse';
import { startScrollCapture,    stopScrollCapture    } from './capture/scroll';
import { startNavigationCapture,stopNavigationCapture} from './capture/navigation';
import { EventBuffer } from './buffer/event_buffer';
import { sendBatch, sendBeacon } from './transport/sender';
import { uuidv4 } from './utils/uuid';
import { setDebug, log, warn } from './utils/logger';
import { computeFeatureVector } from './normalizer/index';
import { showBadge, hideBadge } from './badge';

// ── Internal state ────────────────────────────────────────────────────────────

interface PendingBatch {
  payload:  EventBatch // built once, resent byte-identical on retry
  id:       string     // sent as Idempotency-Key (when enabled)
  attempts: number
}

let _config: Required<CertiLayerConfig> | null = null;
let _sessionId  = '';
let _buffer: EventBuffer | null = null;
let _flushTimer: ReturnType<typeof setInterval> | null = null;
let _running    = false;
let _sessionStartTs = 0;
let _userId     = '';

let _pending: PendingBatch | null = null; // kept until the server confirms
let _retryAt    = 0;
let _lastSendAt = 0;
let _flushing: Promise<void> | null = null; // single-flight guard

// ── Session ID ────────────────────────────────────────────────────────────────

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const id = uuidv4();
    sessionStorage.setItem(SESSION_STORAGE_KEY, id);
    return id;
  } catch {
    // sessionStorage blocked (e.g. incognito with strict settings)
    return uuidv4();
  }
}

function clearStoredSessionId(): void {
  try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch { /* ignore */ }
}

// ── Signal emitter ────────────────────────────────────────────────────────────

function emit(signal: RawSignal): void {
  if (!_running || !_buffer) return;
  _buffer.push(signal);
  flushIfFull();
}

/** Send as soon as a full batch is buffered; rate-limited and backoff-aware. */
function flushIfFull(): void {
  const cfg = _config;
  if (!cfg || !_buffer || _flushing) return;
  if (_buffer.size < cfg.batchSize) return;
  const now = Date.now();
  if (now < _retryAt || now - _lastSendAt < cfg.minFlushIntervalMs) return;
  void flush();
}

// ── End-user id + device class ────────────────────────────────────────────────

const MAX_USER_ID_LENGTH = 256;

/**
 * Opaque, stable id of the signed-in end user. Memory only: never written to
 * sessionStorage/localStorage and never logged.
 */
function applyUserId(id: string | null): void {
  if (id === null || id === '') {
    _userId = '';
    return;
  }
  if (typeof id !== 'string' || id.trim() === '' || id.length > MAX_USER_ID_LENGTH) {
    warn(`setUserId ignored: expected a non-empty string up to ${MAX_USER_ID_LENGTH} chars`);
    return;
  }
  _userId = id;
}

/** Coarse pointer => touch device. Hint only; the gateway validates it. */
function detectDeviceClass(): 'desktop' | 'mobile' | 'unknown' {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return 'unknown';
    }
    return window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  } catch {
    return 'unknown';
  }
}

// ── Batch building + delivery ─────────────────────────────────────────────────

function backoffMs(attempt: number): number {
  const exp = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
  return exp / 2 + Math.random() * (exp / 2); // jitter
}

function buildBatch(signals: RawSignal[]): EventBatch {
  // Compute the 34-dim feature vector — the L2 Gateway expects `features`;
  // raw signals are kept for audit only.
  const sessionDurationMs = _sessionStartTs > 0 ? Date.now() - _sessionStartTs : 0;
  return {
    session_id:  _sessionId,
    org_id:      '', // resolved server-side from API key
    sdk_type:    'web',
    captured_at: new Date().toISOString(),
    signals,
    features:    computeFeatureVector(signals, sessionDurationMs),
    device_class: detectDeviceClass(),
    ...(_userId ? { user_id: _userId } : {}),
  };
}

async function doFlush(force: boolean): Promise<void> {
  const cfg = _config;
  if (!cfg) return;
  const rounds = force ? MAX_FORCE_ROUNDS : 1;

  for (let i = 0; i < rounds; i++) {
    if (!_pending) {
      if (!_buffer || _buffer.isEmpty) return;
      const signals = _buffer.drain(cfg.batchSize);
      if (signals.length === 0) return;
      if (_buffer.dropped > 0) log(`${_buffer.dropped} signals dropped so far (buffer full)`);
      _pending = { payload: buildBatch(signals), id: uuidv4(), attempts: 0 };
    }
    if (!force && Date.now() < _retryAt) return;

    const pending = _pending;
    _lastSendAt = Date.now();
    const res = await sendBatch(
      cfg.endpoint,
      cfg.apiKey,
      pending.payload,
      cfg.idempotency ? pending.id : undefined,
    );

    if (res.ok) {
      _pending = null;
      _retryAt = 0;
      continue;
    }

    if (res.retryable) {
      pending.attempts += 1;
      if (pending.attempts >= MAX_ATTEMPTS) {
        warn('dropping batch after max retries');
        _pending = null;
        _retryAt = 0;
      } else {
        _retryAt = Date.now() + (res.retryAfterMs !== undefined
          ? res.retryAfterMs * (1 + Math.random() * 0.2)
          : backoffMs(pending.attempts));
      }
    } else {
      warn(`batch rejected, not retrying (status ${res.status})`);
      _pending = null;
      _retryAt = 0;
    }
    return;
  }
}

/** Single-flight: concurrent callers share the in-progress flush. */
function flush(force = false): Promise<void> {
  if (_flushing) return _flushing;
  _flushing = doFlush(force).finally(() => {
    _flushing = null;
  });
  return _flushing;
}

// ── Page hide / unload: beacon flush ──────────────────────────────────────────

/**
 * Best-effort synchronous flush for when the page is hidden or unloading.
 * A batch currently in flight via fetch(keepalive) is left alone to avoid
 * sending it twice; a batch waiting for retry is sent through the beacon.
 */
function beaconFlush(): void {
  const cfg = _config;
  if (!cfg) return;

  if (_pending && !_flushing) {
    if (!sendBeacon(cfg.endpoint, cfg.apiKey, _pending.payload)) return;
    _pending = null;
    _retryAt = 0;
  }

  for (let i = 0; i < MAX_FORCE_ROUNDS && _buffer && !_buffer.isEmpty; i++) {
    const signals = _buffer.drain(cfg.batchSize);
    if (signals.length === 0) return;
    const payload = buildBatch(signals);
    if (!sendBeacon(cfg.endpoint, cfg.apiKey, payload)) {
      // Page may come back (tab switch) — keep it for the normal retry path.
      if (!_pending) _pending = { payload, id: uuidv4(), attempts: 0 };
      return;
    }
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') beaconFlush();
}

function onPageHide(): void {
  beaconFlush();
}

// ── Public API ────────────────────────────────────────────────────────────────

const sdk: CertiLayerSDK = {
  start(): void {
    if (_running) {
      warn('CertiLayer already running');
      return;
    }
    if (!_config) {
      warn('CertiLayer not initialized — call CertiLayer.init() first');
      return;
    }

    // Fresh runtime state. After stop() the stored session id was cleared,
    // so stop() + start() begins a NEW session (same as the RN SDK).
    _sessionId      = getOrCreateSessionId();
    _sessionStartTs = Date.now();
    _buffer         = new EventBuffer(_config.maxBufferSize);
    _pending        = null;
    _retryAt        = 0;
    _lastSendAt     = 0;
    _running        = true;

    log('Starting capture', { sessionId: _sessionId });

    startKeyboardCapture(emit);
    startMouseCapture(emit);
    startScrollCapture(emit);
    startNavigationCapture(emit);

    // Periodic flush
    _flushTimer = setInterval(() => {
      void flush();
    }, _config.flushInterval);

    // Registered after the navigation capture so the final 'focus' (hidden)
    // signal is already in the buffer when we beacon.
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
  },

  async stop(): Promise<void> {
    if (!_running) return;
    _running = false; // emit() stops accepting signals
    try {

      stopKeyboardCapture();
      stopMouseCapture();
      stopScrollCapture();
      stopNavigationCapture();

      if (_flushTimer !== null) {
        clearInterval(_flushTimer);
        _flushTimer = null;
      }

      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);

      if (_flushing) await _flushing;
      await flush(true);

      // Next start()/init() gets a brand-new session. Skip the reset if
      // start() already ran again while we were flushing (React Strict Mode
      // does stop() + init() back to back) — it must not wipe the new session.
      if (!_running) {
        clearStoredSessionId();
        _sessionId = '';
        _pending   = null;
        _retryAt   = 0;
      }
      log('Stopped');
    } finally {
      // skip if start()/init() ran again while we were flushing (Strict Mode)
      if (!_running) _userId = '';
    }
  },

  getSessionId(): string {
    return _running ? _sessionId : '';
  },

  async flush(): Promise<void> {
    await flush(true);
  },

  setUserId(id: string | null): void {
    applyUserId(id);
  },
};

// ── init() ────────────────────────────────────────────────────────────────────

/**
 * Initialize the CertiLayer SDK.
 *
 * Only ever pass your PUBLIC key here — this SDK runs in the visitor's
 * browser and anyone can view-source it. Never pass your secret key
 * (certilayer_live_sk_...); that key is server-side only.
 *
 * Calling init() while already running is ignored. After `await stop()`
 * you can call init() again to start a new session.
 *
 * @example
 * const cl = CertiLayer.init({ apiKey: 'certilayer_live_pk_xxx' })
 */
export function init(config: CertiLayerConfig): CertiLayerSDK {
  if (config.apiKey.startsWith(SECRET_KEY_PREFIX)) {
    throw new Error(
      'CertiLayer: refusing to initialize with a SECRET key in the browser. ' +
      'This SDK runs in the visitor\'s browser and anyone can view-source it. ' +
      'Use your PUBLIC key (certilayer_live_pk_...) instead — the secret key ' +
      '(certilayer_live_sk_...) must only ever be used server-side.'
    );
  }

  if (_running) {
    warn('init() called more than once — ignoring.');
    return sdk;
  }

  if (!config.apiKey.startsWith(API_KEY_PREFIX)) {
    warn(`API key must start with "${API_KEY_PREFIX}"`);
  }

  setDebug(config.debug ?? false);

  const batchSize = config.batchSize ?? DEFAULT_BATCH_SIZE;
  _config = {
    apiKey:             config.apiKey,
    endpoint:           config.endpoint           ?? DEFAULT_ENDPOINT,
    flushInterval:      config.flushInterval      ?? DEFAULT_FLUSH_INTERVAL_MS,
    batchSize,
    minFlushIntervalMs: config.minFlushIntervalMs ?? DEFAULT_MIN_FLUSH_INTERVAL_MS,
    maxBufferSize:      config.maxBufferSize      ?? batchSize * BUFFER_CAPACITY_FACTOR,
    idempotency:        config.idempotency        ?? false,
    debug:              config.debug              ?? false,
    banner:             config.banner             ?? true,
  };

  log('Initialized', { endpoint: _config.endpoint });

  // Branded console banner: browser only, once per page load, opt out with banner: false
  if (_config.banner) printBanner();

  // Auto-start
  sdk.start();

  return sdk;
}

export type { CertiLayerConfig, CertiLayerSDK, RawSignal };
export { applyUserId as setUserId };

// ── Trust Badge ────────────────────────────────────────────────────────────
export { showBadge, hideBadge };
