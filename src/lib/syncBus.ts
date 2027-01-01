import type { Response } from 'express';

export type SyncScope = 'catalog' | 'settings' | 'orders' | 'reviews' | 'customers' | 'all';

export interface SyncEventPayload {
  version: number;
  scope: SyncScope;
  reason: string;
  entityId?: string;
  updatedAt: string;
}

type SyncListener = (event: SyncEventPayload) => void;

const sseClients = new Set<Response>();
const internalListeners = new Set<SyncListener>();

// Seed version with epoch ms so a server restart always moves forward
let currentVersion = Date.now();
let lastUpdatedAt = new Date(currentVersion).toISOString();
let lastScope: SyncScope = 'all';
let lastReason = 'init';

export function getCurrentSyncState(): SyncEventPayload {
  return {
    version: currentVersion,
    scope: lastScope,
    reason: lastReason,
    updatedAt: lastUpdatedAt,
  };
}

export function onSyncEvent(listener: SyncListener): () => void {
  internalListeners.add(listener);
  return () => {
    internalListeners.delete(listener);
  };
}

export function emitSyncEvent(scope: SyncScope, reason: string, entityId?: string): SyncEventPayload {
  currentVersion = Math.max(currentVersion + 1, Date.now());
  lastUpdatedAt = new Date().toISOString();
  lastScope = scope;
  lastReason = reason;

  const payload: SyncEventPayload = {
    version: currentVersion,
    scope,
    reason,
    entityId,
    updatedAt: lastUpdatedAt,
  };

  for (const listener of internalListeners) {
    try {
      listener(payload);
    } catch {
      // Never let a subscriber break a DB mutation
    }
  }

  const serialized = `event: sync\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of Array.from(sseClients)) {
    try {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      client.write(serialized);
    } catch {
      sseClients.delete(client);
    }
  }

  return payload;
}

export function attachSseClient(res: Response): () => void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  // Send immediate current snapshot so newly opened devices sync right away
  res.write(`event: sync\ndata: ${JSON.stringify(getCurrentSyncState())}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      clearInterval(heartbeat);
      sseClients.delete(res);
      return;
    }
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);

  return () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  };
}
