// Layer:  L1 -- Web SDK
// File:   buffer/event_buffer.ts
// Role:   Ring buffer — accumulates signals and flushes in batches.
//         Drops the oldest signal when full and counts the drops.
// Author: Youssef Emad

import { RawSignal } from '../types';
import { DEFAULT_BATCH_SIZE } from '../config';

const MAX_BUFFER_SIZE = DEFAULT_BATCH_SIZE * 2;

export class EventBuffer {
  private buffer: RawSignal[] = [];
  private readonly maxSize: number;
  private _dropped = 0;

  constructor(maxSize = MAX_BUFFER_SIZE) {
    this.maxSize = maxSize;
  }

  /** Add a signal. Drops the oldest if at capacity (prefer recent data). */
  push(signal: RawSignal): void {
    if (this.buffer.length >= this.maxSize) {
      this.buffer.shift();
      this._dropped += 1;
    }
    this.buffer.push(signal);
  }

  /** Drain up to `count` signals from the buffer and return them. */
  drain(count: number = DEFAULT_BATCH_SIZE): RawSignal[] {
    return this.buffer.splice(0, count);
  }

  get size(): number { return this.buffer.length; }
  /** Signals discarded because the buffer was full. */
  get dropped(): number { return this._dropped; }
  get isEmpty(): boolean { return this.buffer.length === 0; }
  clear(): void { this.buffer = []; }
}
