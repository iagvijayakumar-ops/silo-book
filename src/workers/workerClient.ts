import type { JSONContent } from '@tiptap/core';
import type { VaultHeader } from './crypto.worker';

let fontWorker: Worker | null = null;
let cryptoWorker: Worker | null = null;
let exportWorker: Worker | null = null;

let registeredSlotFaces: FontFace[] = [];

function nextId(): string {
  return crypto.randomUUID();
}

function getFontWorker(): Worker {
  if (!fontWorker) {
    fontWorker = new Worker(new URL('./font-shuffler.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return fontWorker;
}

export function getCryptoWorker(): Worker {
  if (!cryptoWorker) {
    cryptoWorker = new Worker(new URL('./crypto.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return cryptoWorker;
}

function getExportWorker(): Worker {
  if (!exportWorker) {
    exportWorker = new Worker(new URL('./export.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return exportWorker;
}

let cachedBaseRegular: ArrayBuffer | null = null;
let cachedBaseBold: ArrayBuffer | null = null;

async function fetchBaseFonts(): Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> {
  if (!cachedBaseRegular || !cachedBaseBold) {
    const [regRes, bldRes] = await Promise.all([
      fetch('/assets/fonts/JetBrainsMono-Regular.ttf'),
      fetch('/assets/fonts/JetBrainsMono-Bold.ttf'),
    ]);
    if (!regRes.ok || !bldRes.ok) {
      throw new Error('Failed to load base tabular fonts for visual privacy');
    }
    cachedBaseRegular = await regRes.arrayBuffer();
    cachedBaseBold = await bldRes.arrayBuffer();
  }
  // Clone buffers because postMessage transfers ownership
  return {
    regular: cachedBaseRegular.slice(0),
    bold: cachedBaseBold.slice(0),
  };
}

/**
 * Generates and registers 4 independent CSPRNG-shuffled FontFace families
 * ('PrivacySlot0' .. 'PrivacySlot3') for both 400 and 700 weights.
 */
export async function initializeShuffledPrivacyFonts(): Promise<number> {
  const start = performance.now();
  const { regular, bold } = await fetchBaseFonts();
  const worker = getFontWorker();
  const requestId = nextId();

  const result = await new Promise<{ regularSlots: ArrayBuffer[]; boldSlots: ArrayBuffer[] }>(
    (resolve, reject) => {
      const handler = (ev: MessageEvent) => {
        const d = ev.data;
        if (!d || d.requestId !== requestId) return;
        worker.removeEventListener('message', handler);
        if (d.type === 'FONTS_SHUFFLED') {
          resolve({ regularSlots: d.regularSlots, boldSlots: d.boldSlots });
        } else {
          reject(new Error(d.error || 'Font shuffling failed'));
        }
      };
      worker.addEventListener('message', handler);
      worker.postMessage(
        {
          type: 'SHUFFLE_FONTS',
          requestId,
          regularBuffer: regular,
          boldBuffer: bold,
          slots: 4,
        },
        [regular, bold],
      );
    },
  );

  // Remove previously registered ephemeral privacy fonts if re-shuffling
  for (const face of registeredSlotFaces) {
    document.fonts.delete(face);
  }
  registeredSlotFaces = [];

  const loadPromises: Promise<FontFace>[] = [];
  for (let i = 0; i < 4; i++) {
    const family = `PrivacySlot${i}`;
    const regFace = new FontFace(family, result.regularSlots[i], {
      weight: '400',
      style: 'normal',
      display: 'swap',
    });
    const bldFace = new FontFace(family, result.boldSlots[i], {
      weight: '700',
      style: 'normal',
      display: 'swap',
    });
    document.fonts.add(regFace);
    document.fonts.add(bldFace);
    registeredSlotFaces.push(regFace, bldFace);
    loadPromises.push(regFace.load(), bldFace.load());
  }

  await Promise.all(loadPromises);
  return Math.round(performance.now() - start);
}

function callCryptoWorker<T>(
  message: Record<string, unknown>,
  expectedType: string,
  transferables: Transferable[] = [],
): Promise<T> {
  const worker = getCryptoWorker();
  const requestId = nextId();
  return new Promise<T>((resolve, reject) => {
    const handler = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || d.requestId !== requestId) return;
      worker.removeEventListener('message', handler);
      if (d.type === expectedType) {
        resolve(d as T);
      } else if (d.type === 'CRYPTO_ERROR') {
        reject(new Error(d.error || 'Crypto worker error'));
      } else {
        reject(new Error(`Unexpected crypto response: ${d.type}`));
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage({ ...message, requestId }, transferables);
  });
}

function isConstrainedDevice(): boolean {
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  return typeof mem === 'number' && mem <= 4;
}

export async function workerInitVault(passphrase: string): Promise<{
  header: VaultHeader;
  recoveryKey: string;
}> {
  return callCryptoWorker(
    { type: 'INIT_VAULT', passphrase, isConstrainedDevice: isConstrainedDevice() },
    'VAULT_INITIALIZED',
  );
}

export async function workerUnlockVault(passphrase: string, header: VaultHeader): Promise<void> {
  await callCryptoWorker({ type: 'UNLOCK_VAULT', passphrase, header }, 'VAULT_UNLOCKED');
}

export async function workerRecoverVault(
  recoveryKey: string,
  newPassphrase: string,
  header: VaultHeader,
): Promise<{ header: VaultHeader }> {
  return callCryptoWorker(
    {
      type: 'RECOVER_VAULT',
      recoveryKey,
      newPassphrase,
      header,
      isConstrainedDevice: isConstrainedDevice(),
    },
    'VAULT_RECOVERED',
  );
}

export async function workerLockVault(): Promise<void> {
  await callCryptoWorker({ type: 'LOCK_VAULT' }, 'VAULT_LOCKED');
}

export async function workerHasCryptoKey(): Promise<boolean> {
  const res = await callCryptoWorker<{ unlocked: boolean }>({ type: 'HAS_KEY' }, 'HAS_KEY_RESULT');
  return res.unlocked;
}

export async function workerChangePassphrase(
  currentPassphrase: string,
  newPassphrase: string,
  header: VaultHeader,
): Promise<{ header: VaultHeader; recoveryKey: string }> {
  return callCryptoWorker(
    {
      type: 'CHANGE_PASSPHRASE',
      currentPassphrase,
      newPassphrase,
      header,
      isConstrainedDevice: isConstrainedDevice(),
    },
    'PASSPHRASE_CHANGED',
  );
}

export async function workerEncryptDoc(
  docId: string,
  schemaVersion: number,
  jsonContent: JSONContent,
): Promise<{ iv: string; ciphertext: string }> {
  const bytes = new TextEncoder().encode(JSON.stringify(jsonContent));
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return callCryptoWorker(
    { type: 'ENCRYPT_DOC', docId, schemaVersion, plaintext: buf },
    'DOC_ENCRYPTED',
    [buf],
  );
}

export async function workerDecryptDoc(
  docId: string,
  schemaVersion: number,
  iv: string,
  ciphertext: string,
): Promise<JSONContent> {
  const res = await callCryptoWorker<{ plaintext: ArrayBuffer }>(
    { type: 'DECRYPT_DOC', docId, schemaVersion, iv, ciphertext },
    'DOC_DECRYPTED',
  );
  const text = new TextDecoder().decode(res.plaintext);
  return JSON.parse(text) as JSONContent;
}

export async function workerEncryptEnvelope<T>(
  aad: string,
  payload: T,
): Promise<{ iv: string; ciphertext: string }> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return callCryptoWorker(
    { type: 'ENCRYPT_ENVELOPE', aad, plaintext: buf },
    'ENVELOPE_ENCRYPTED',
    [buf],
  );
}

export async function workerDecryptEnvelope<T>(
  aad: string,
  iv: string,
  ciphertext: string,
): Promise<T> {
  const res = await callCryptoWorker<{ plaintext: ArrayBuffer }>(
    { type: 'DECRYPT_ENVELOPE', aad, iv, ciphertext },
    'ENVELOPE_DECRYPTED',
  );
  const text = new TextDecoder().decode(res.plaintext);
  return JSON.parse(text) as T;
}

export async function workerEncryptBackup(payloadJson: string, passphrase?: string): Promise<string> {
  const bytes = new TextEncoder().encode(payloadJson);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const res = await callCryptoWorker<{ archive: string }>(
    { type: 'ENCRYPT_BACKUP', payload: buf, passphrase },
    'BACKUP_ENCRYPTED',
    [buf],
  );
  return res.archive;
}

export async function workerDecryptBackup(archiveJson: string, passphrase?: string): Promise<string> {
  const res = await callCryptoWorker<{ payload: ArrayBuffer }>(
    { type: 'DECRYPT_BACKUP', archiveJson, passphrase },
    'BACKUP_DECRYPTED',
  );
  return new TextDecoder().decode(res.payload);
}

export async function workerExportDocument(
  format: 'pdf' | 'txt',
  title: string,
  doc: JSONContent,
): Promise<Blob> {
  const worker = getExportWorker();
  const requestId = nextId();
  return new Promise<Blob>((resolve, reject) => {
    const handler = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || d.requestId !== requestId) return;
      worker.removeEventListener('message', handler);
      if (d.type === 'EXPORT_READY') {
        resolve(new Blob([d.buffer], { type: d.mime }));
      } else {
        reject(new Error(d.error || 'Export failed'));
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage({
      type: format === 'pdf' ? 'EXPORT_PDF' : 'EXPORT_TXT',
      requestId,
      title,
      doc,
    });
  });
}
