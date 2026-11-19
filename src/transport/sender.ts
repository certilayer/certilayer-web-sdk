// Layer:  L1 -- Web SDK
// File:   transport/sender.ts
// Role:   Sends event batches to the L2 Ingestion Gateway.
//         Classifies failures so the caller knows whether a retry makes
//         sense (same contract as the React Native SDK).
// Author: Youssef Emad

import { EventBatch } from '../types';
import { log, warn } from '../utils/logger';

/** Result of a send attempt. */
export interface SendResult {
  ok: boolean;
  status?: number;
  /** true for network errors, timeouts, 429 and 5xx */
  retryable: boolean;
  /** parsed Retry-After (capped), when the server sent one and CORS exposes it */
  retryAfterMs?: number | undefined;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RETRY_AFTER_MS = 60_000;
/** Browsers cap keepalive request bodies at 64KB. */
const KEEPALIVE_MAX_BYTES = 60_000;

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const secs = Number(value);
  if (!Number.isNaN(secs)) return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, secs * 1000));
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, date - Date.now()));
}

/**
 * Send a batch to the L2 Ingestion Gateway via fetch.
 *
 * @param idempotencyKey - sent as `Idempotency-Key` when provided
 */
export async function sendBatch(
  endpoint: string,
  apiKey: string,
  batch: EventBatch,
  idempotencyKey?: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<SendResult> {
  const body = JSON.stringify(batch);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      // The L2 Ingestion Gateway authenticates via X-API-Key, NOT
      // Authorization: Bearer (that's the L8 API).
      'X-API-Key': apiKey,
    };
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

    const response = await fetch(`${endpoint}/v1/ingest`, {
      method: 'POST',
      headers,
      body,
      redirect: 'error', // fail fast
      signal: ctrl.signal,
      // lets an in-flight send survive page navigation
      keepalive: body.length < KEEPALIVE_MAX_BYTES,
    });

    log(`Batch sent — status ${response.status}`, { signals: batch.signals.length });

    if (response.ok) return { ok: true, status: response.status, retryable: false };
    if (response.status === 429) {
      return {
        ok: false,
        status: 429,
        retryable: true,
        retryAfterMs: parseRetryAfter(response.headers.get('Retry-After')),
      };
    }
    if (response.status >= 500) return { ok: false, status: response.status, retryable: true };
    // Other 4xx: the batch itself is rejected, retrying will not help.
    return { ok: false, status: response.status, retryable: false };
  } catch (err) {
    warn(`Failed to send batch: ${String(err)}`);
    return { ok: false, retryable: true }; // network error or timeout
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Send a batch using navigator.sendBeacon — used when the page is hidden
 * or unloading. Fire-and-forget; returns true if the browser accepted it.
 */
export function sendBeacon(
  endpoint: string,
  apiKey: string,
  batch: EventBatch,
): boolean {
  if (typeof navigator === 'undefined' || !navigator.sendBeacon) return false;

  const body = new Blob([JSON.stringify(batch)], { type: 'application/json' });
  const url  = `${endpoint}/v1/ingest?key=${encodeURIComponent(apiKey)}`;

  try {
    return navigator.sendBeacon(url, body);
  } catch {
    return false;
  }
}
