import type { JSONContent } from '@tiptap/core';
import {
  changePassphraseCore,
  decryptJsonEnvelopeCore,
  encryptJsonEnvelopeCore,
  initVaultCore,
  recoverVaultCore,
  unlockVaultCore,
  type VaultHeader,
} from '../../src/crypto/e2eeCore';
import type {
  CloudDocumentEnvelope,
  CloudFolderEnvelope,
  EncryptionProvider,
} from '../../src/services/encryptionService';

export function createTestEncryptionProvider(): EncryptionProvider {
  let masterKey: CryptoKey | null = null;

  return {
    async initMasterKey(passphrase: string) {
      const res = await initVaultCore(passphrase, { isConstrainedDevice: true });
      masterKey = res.masterKey;
      return { header: res.header, recoveryKey: res.recoveryKey };
    },
    async unlockWithPassphrase(passphrase: string, header: VaultHeader) {
      masterKey = await unlockVaultCore(passphrase, header);
    },
    async recoverWithKey(recoveryKey: string, newPassphrase: string, header: VaultHeader) {
      const res = await recoverVaultCore(recoveryKey, newPassphrase, header, {
        isConstrainedDevice: true,
      });
      masterKey = res.masterKey;
      return { header: res.header };
    },
    async changePassphrase(currentPassphrase: string, newPassphrase: string, header: VaultHeader) {
      const res = await changePassphraseCore(currentPassphrase, newPassphrase, header, {
        isConstrainedDevice: true,
      });
      masterKey = res.masterKey;
      return { header: res.header, recoveryKey: res.recoveryKey };
    },
    async lock() {
      masterKey = null;
    },
    async hasActiveKey() {
      return masterKey !== null;
    },
    async encryptLocalDoc(docId: string, schemaVersion: number, content: JSONContent) {
      if (!masterKey) throw new Error('Key locked');
      return encryptJsonEnvelopeCore(masterKey, `doc:${docId}:v${schemaVersion}`, content);
    },
    async decryptLocalDoc(docId: string, schemaVersion: number, iv: string, ciphertext: string) {
      if (!masterKey) throw new Error('Key locked');
      return decryptJsonEnvelopeCore<JSONContent>(
        masterKey,
        `doc:${docId}:v${schemaVersion}`,
        iv,
        ciphertext,
      );
    },
    async encryptCloudDoc(docId: string, payload: CloudDocumentEnvelope) {
      if (!masterKey) throw new Error('Key locked');
      const aad = `silo-cloud-doc:${docId}:v${payload.schemaVersion}`;
      const { iv, ciphertext } = await encryptJsonEnvelopeCore(masterKey, aad, payload);
      return {
        serializedCipher: JSON.stringify({ v: 1, iv, ciphertext }),
        metadata: { iv, algorithm: 'AES-256-GCM' as const, schemaVersion: payload.schemaVersion },
      };
    },
    async decryptCloudDoc(docId: string, serializedCipher: string, schemaVersion: number) {
      if (!masterKey) throw new Error('Key locked');
      const parsed = JSON.parse(serializedCipher) as { iv: string; ciphertext: string };
      const aad = `silo-cloud-doc:${docId}:v${schemaVersion}`;
      return decryptJsonEnvelopeCore<CloudDocumentEnvelope>(
        masterKey,
        aad,
        parsed.iv,
        parsed.ciphertext,
      );
    },
    async encryptCloudFolder(folderId: string, name: string) {
      if (!masterKey) throw new Error('Key locked');
      const aad = `silo-cloud-folder:${folderId}:v1`;
      const { iv, ciphertext } = await encryptJsonEnvelopeCore(masterKey, aad, { name });
      return {
        serializedCipher: JSON.stringify({ v: 1, iv, ciphertext }),
        metadata: { iv, algorithm: 'AES-256-GCM' as const },
      };
    },
    async decryptCloudFolder(folderId: string, serializedCipher: string) {
      if (!masterKey) throw new Error('Key locked');
      const parsed = JSON.parse(serializedCipher) as { iv: string; ciphertext: string };
      const aad = `silo-cloud-folder:${folderId}:v1`;
      return decryptJsonEnvelopeCore<CloudFolderEnvelope>(
        masterKey,
        aad,
        parsed.iv,
        parsed.ciphertext,
      );
    },
  };
}
