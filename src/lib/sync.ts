import type { AppState } from '../types';

const SYNC_KEY_STORAGE = 'hearth_sync_meta_v2';
const LEGACY_SYNC_KEY_STORAGE = 'hearthquest_sync_meta_v1';

export interface SyncMeta {
  syncCode: string;
  lastSyncedAt?: string;
}

export class SyncConflictError extends Error {
  serverUpdatedAt: string;
  constructor(message: string, serverUpdatedAt: string) {
    super(message);
    this.name = 'SyncConflictError';
    this.serverUpdatedAt = serverUpdatedAt;
  }
}

export function loadSyncMeta(): SyncMeta {
  if (typeof window === 'undefined') return { syncCode: '' };
  try {
    const raw =
      window.localStorage.getItem(SYNC_KEY_STORAGE) ??
      window.localStorage.getItem(LEGACY_SYNC_KEY_STORAGE);
    if (!raw) return { syncCode: '' };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      syncCode: typeof parsed.syncCode === 'string' ? parsed.syncCode : '',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return { syncCode: '' };
  }
}

export function saveSyncMeta(meta: SyncMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYNC_KEY_STORAGE, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

/**
 * Generates a high-entropy, human-readable Sync Code (~16B+ combinations using Web Crypto).
 */
export function generateSyncCode(): string {
  const words = [
    'hearth', 'sage', 'lantern', 'ember', 'moss', 'quill', 'pine', 'brook',
    'clover', 'amber', 'cedar', 'birch', 'pebble', 'meadow', 'linen', 'stone',
  ];
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const w1 = words[bytes[0] % words.length];
  const w2 = words[bytes[1] % words.length];
  const hex = Array.from(bytes.slice(2))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${w1}-${w2}-${hex}`;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function encryptPayload(plaintext: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext)
  );
  return JSON.stringify({
    v: 1,
    encrypted: true,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipher)),
  });
}

async function decryptPayload(raw: string, passphrase: string): Promise<string> {
  const parsed = JSON.parse(raw) as {
    encrypted?: boolean;
    salt?: string;
    iv?: string;
    data?: string;
  };
  if (!parsed.encrypted) {
    return raw;
  }
  if (!passphrase) {
    throw new Error('This sync vault is encrypted. Enter your passphrase to restore it.');
  }
  const salt = base64ToBytes(parsed.salt || '');
  const iv = base64ToBytes(parsed.iv || '');
  const cipher = base64ToBytes(parsed.data || '');
  const key = await deriveKey(passphrase, salt);
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('Passphrase did not match this encrypted sync vault.');
  }
}

export async function pushSyncState(
  syncCode: string,
  state: AppState,
  passphrase: string,
  options?: { expectedUpdatedAt?: string; force?: boolean }
): Promise<{ updatedAt: string }> {
  const cleaned = syncCode.trim().toLowerCase();
  if (!cleaned) throw new Error('Enter or generate a Sync Code first.');

  const serialized = JSON.stringify(state);
  const payload =
    passphrase.trim() && typeof crypto !== 'undefined' && crypto.subtle
      ? await encryptPayload(serialized, passphrase.trim())
      : serialized;

  const meta = loadSyncMeta();
  const expectedUpdatedAt =
    options?.force
      ? undefined
      : options?.expectedUpdatedAt ?? (meta.syncCode === cleaned ? meta.lastSyncedAt : undefined);

  const res = await fetch(`/api/sync/${encodeURIComponent(cleaned)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, expectedUpdatedAt }),
  });
  const data = await res.json();

  if (res.status === 409) {
    throw new SyncConflictError(
      data?.error || 'A newer snapshot exists on another device. Pull it first or force overwrite.',
      String(data?.serverUpdatedAt || '')
    );
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Could not save sync snapshot.');
  }
  const updatedAt = String(data.updatedAt || new Date().toISOString());
  saveSyncMeta({ syncCode: cleaned, lastSyncedAt: updatedAt });
  return { updatedAt };
}

export async function pullSyncState(
  syncCode: string,
  passphrase: string
): Promise<{ state: AppState; updatedAt: string }> {
  const cleaned = syncCode.trim().toLowerCase();
  if (!cleaned) throw new Error('Enter your Sync Code first.');

  const res = await fetch(`/api/sync/${encodeURIComponent(cleaned)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not find a saved vault for that Sync Code.');
  }
  const plain = await decryptPayload(String(data.payload || ''), passphrase.trim());
  const parsed = JSON.parse(plain) as Record<string, unknown>;
  const hasNewShape = Boolean(parsed?.profile && Array.isArray(parsed?.tasks));
  const hasLegacyShape = Boolean(parsed?.hero && Array.isArray(parsed?.quests));
  if (!hasNewShape && !hasLegacyShape) {
    throw new Error('Synced data had an unexpected format.');
  }
  const updatedAt = String(data.updatedAt || new Date().toISOString());
  saveSyncMeta({ syncCode: cleaned, lastSyncedAt: updatedAt });
  return { state: parsed as unknown as AppState, updatedAt };
}
