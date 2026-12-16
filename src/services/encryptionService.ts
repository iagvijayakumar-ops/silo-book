import type { JSONContent } from '@tiptap/core';
import type { VaultHeader } from '../crypto/e2eeCore';
import {
  workerChangePassphrase,
  workerDecryptDoc,
  workerDecryptEnvelope,
  workerEncryptDoc,
  workerEncryptEnvelope,
  workerHasCryptoKey,
  workerInitVault,
  workerLockVault,
  workerRecoverVault,
  workerUnlockVault,
} from '../workers/workerClient';

export interface CloudDocumentEnvelope {
  title: string;
  content: JSONContent;
  folderId: string | null;
  wordCount: number;
  schemaVersion: number;
}

export interface CloudFolderEnvelope {
  name: string;
}

export interface EncryptionProvider {
  initMasterKey: (passphrase: string) => Promise<{ header: VaultHeader; recoveryKey: string }>;
  unlockWithPassphrase: (passphrase: string, header: VaultHeader) => Promise<void>;
  recoverWithKey: (
    recoveryKey: string,
    newPassphrase: string,
    header: VaultHeader,
  ) => Promise<{ header: VaultHeader }>;
  changePassphrase: (
    currentPassphrase: string,
    newPassphrase: string,
    header: VaultHeader,
  ) => Promise<{ header: VaultHeader; recoveryKey: string }>;
  lock: () => Promise<void>;
  hasActiveKey: () => Promise<boolean>;
  encryptLocalDoc: (
    docId: string,
    schemaVersion: number,
    content: JSONContent,
  ) => Promise<{ iv: string; ciphertext: string }>;
  decryptLocalDoc: (
    docId: string,
    schemaVersion: number,
    iv: string,
    ciphertext: string,
  ) => Promise<JSONContent>;
  encryptCloudDoc: (
    docId: string,
    payload: CloudDocumentEnvelope,
  ) => Promise<{ serializedCipher: string; metadata: { iv: string; algorithm: 'AES-256-GCM'; schemaVersion: number } }>;
  decryptCloudDoc: (
    docId: string,
    serializedCipher: string,
    schemaVersion: number,
  ) => Promise<CloudDocumentEnvelope>;
  encryptCloudFolder: (
    folderId: string,
    name: string,
  ) => Promise<{ serializedCipher: string; metadata: { iv: string; algorithm: 'AES-256-GCM' } }>;
  decryptCloudFolder: (folderId: string, serializedCipher: string) => Promise<CloudFolderEnvelope>;
}

export function createWorkerEncryptionProvider(): EncryptionProvider {
  return {
    initMasterKey: (passphrase) => workerInitVault(passphrase),
    unlockWithPassphrase: (passphrase, header) => workerUnlockVault(passphrase, header),
    recoverWithKey: (recoveryKey, newPassphrase, header) =>
      workerRecoverVault(recoveryKey, newPassphrase, header),
    changePassphrase: (currentPassphrase, newPassphrase, header) =>
      workerChangePassphrase(currentPassphrase, newPassphrase, header),
    lock: () => workerLockVault(),
    hasActiveKey: () => workerHasCryptoKey(),
    encryptLocalDoc: (docId, schemaVersion, content) =>
      workerEncryptDoc(docId, schemaVersion, content),
    decryptLocalDoc: (docId, schemaVersion, iv, ciphertext) =>
      workerDecryptDoc(docId, schemaVersion, iv, ciphertext),
    async encryptCloudDoc(docId, payload) {
      const aad = `silo-cloud-doc:${docId}:v${payload.schemaVersion}`;
      const { iv, ciphertext } = await workerEncryptEnvelope(aad, payload);
      return {
        serializedCipher: JSON.stringify({ v: 1, iv, ciphertext }),
        metadata: { iv, algorithm: 'AES-256-GCM', schemaVersion: payload.schemaVersion },
      };
    },
    async decryptCloudDoc(docId, serializedCipher, schemaVersion) {
      const parsed = JSON.parse(serializedCipher) as { iv: string; ciphertext: string };
      const aad = `silo-cloud-doc:${docId}:v${schemaVersion}`;
      return workerDecryptEnvelope<CloudDocumentEnvelope>(aad, parsed.iv, parsed.ciphertext);
    },
    async encryptCloudFolder(folderId, name) {
      const aad = `silo-cloud-folder:${folderId}:v1`;
      const { iv, ciphertext } = await workerEncryptEnvelope<CloudFolderEnvelope>(aad, { name });
      return {
        serializedCipher: JSON.stringify({ v: 1, iv, ciphertext }),
        metadata: { iv, algorithm: 'AES-256-GCM' },
      };
    },
    async decryptCloudFolder(folderId, serializedCipher) {
      const parsed = JSON.parse(serializedCipher) as { iv: string; ciphertext: string };
      const aad = `silo-cloud-folder:${folderId}:v1`;
      return workerDecryptEnvelope<CloudFolderEnvelope>(aad, parsed.iv, parsed.ciphertext);
    },
  };
}

export const encryptionService = createWorkerEncryptionProvider();
