import crypto from 'node:crypto';
import type { PlatformEventRecord } from '../../shared/types';
import { novaBus, type NovaEventMap } from '../state/eventBus';

type TopicHandler = (event: PlatformEventRecord, rawPayload: unknown) => void;

const MAX_EVENT_HISTORY = 200;
const eventRingBuffer: PlatformEventRecord[] = [];
const topicListeners = new Map<string, Set<TopicHandler>>();
let deadLetterCount = 0;

function matchPattern(pattern: string, topic: string): boolean {
  if (pattern === '*' || pattern === topic) return true;
  if (pattern.endsWith('*')) {
    return topic.startsWith(pattern.slice(0, -1));
  }
  return false;
}

export function publishPlatformEvent(
  topic: string,
  source: string,
  payload: unknown = {}
): PlatformEventRecord {
  const cleanTopic = topic.trim() || 'system:info';
  const summaryRaw =
    typeof payload === 'string'
      ? payload
      : (() => {
          try {
            return JSON.stringify(payload);
          } catch {
            return String(payload);
          }
        })();

  const record: PlatformEventRecord = {
    id: `evt-${crypto.randomUUID().slice(0, 10)}`,
    topic: cleanTopic,
    source: source.trim() || 'platform',
    payloadSummary: summaryRaw.slice(0, 280),
    timestamp: new Date().toISOString(),
  };

  eventRingBuffer.unshift(record);
  if (eventRingBuffer.length > MAX_EVENT_HISTORY) {
    eventRingBuffer.length = MAX_EVENT_HISTORY;
  }

  let matchedHandlers = 0;
  for (const [pattern, handlers] of topicListeners.entries()) {
    if (!matchPattern(pattern, cleanTopic)) continue;
    for (const fn of handlers) {
      matchedHandlers += 1;
      try {
        fn(record, payload);
      } catch {
        deadLetterCount += 1;
      }
    }
  }

  if (matchedHandlers === 0 && cleanTopic.startsWith('dlq:')) {
    deadLetterCount += 1;
  }

  if (
    cleanTopic === 'state:updated' ||
    cleanTopic === 'audit:appended' ||
    cleanTopic === 'telegram:notify' ||
    cleanTopic === 'mission:progress' ||
    cleanTopic === 'nightshift:completed'
  ) {
    try {
      novaBus.emitEvent(
        cleanTopic as keyof NovaEventMap,
        payload as NovaEventMap[keyof NovaEventMap]
      );
    } catch {
      // ignore typed mismatch from ad-hoc emit
    }
  }

  return record;
}

export function subscribePlatformEvent(pattern: string, handler: TopicHandler): () => void {
  const clean = pattern.trim() || '*';
  let set = topicListeners.get(clean);
  if (!set) {
    set = new Set();
    topicListeners.set(clean, set);
  }
  set.add(handler);
  return () => {
    set?.delete(handler);
    if (set && set.size === 0) {
      topicListeners.delete(clean);
    }
  };
}

export function getPlatformEventBusSnapshot(limit = 50): {
  events: PlatformEventRecord[];
  activeSubscriptions: number;
  deadLetterCount: number;
} {
  let subCount = 0;
  for (const set of topicListeners.values()) subCount += set.size;
  return {
    events: eventRingBuffer.slice(0, Math.max(1, Math.min(MAX_EVENT_HISTORY, limit))),
    activeSubscriptions: subCount,
    deadLetterCount,
  };
}

export function resetPlatformEventBusForTests(): void {
  eventRingBuffer.length = 0;
  topicListeners.clear();
  deadLetterCount = 0;
}
