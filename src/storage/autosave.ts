import type { JSONContent } from '@tiptap/core';
import { isQuotaExceededError, saveDocumentCrashSafe, type DocumentPageSetup } from './db';
import { workerEncryptDoc } from '../workers/workerClient';

export interface AutosavePayload {
  docId: string;
  title: string;
  createdAt: number;
  wordCount: number;
  content: JSONContent;
  encrypted: boolean;
  starred?: boolean;
  pageSetup?: DocumentPageSetup;
  folderId?: string | null;
}

type SaveListener = (status: 'saving' | 'saved' | 'error', errorMessage?: string) => void;
type SavedCallback = (docId: string) => void;

const IDLE_DEBOUNCE_MS = 1200;
const MAX_WAIT_MS = 5000;

export class AutosaveController {
  private idleTimer: number | null = null;
  private maxWaitTimer: number | null = null;
  private pending: AutosavePayload | null = null;
  private inflight: Promise<void> | null = null;
  private listener: SaveListener | null = null;
  private onSavedHook: SavedCallback | null = null;

  setListener(listener: SaveListener | null) {
    this.listener = listener;
  }

  setOnSavedHook(cb: SavedCallback | null) {
    this.onSavedHook = cb;
  }

  schedule(payload: AutosavePayload) {
    this.pending = payload;

    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
    }
    this.idleTimer = window.setTimeout(() => {
      void this.flush();
    }, IDLE_DEBOUNCE_MS);

    if (this.maxWaitTimer === null) {
      this.maxWaitTimer = window.setTimeout(() => {
        void this.flush();
      }, MAX_WAIT_MS);
    }
  }

  cancel() {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      window.clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
    this.pending = null;
  }

  async flush(): Promise<void> {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      window.clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }

    const payload = this.pending;
    if (!payload) return;
    this.pending = null;

    if (this.inflight) {
      await this.inflight;
    }

    this.listener?.('saving');

    const run = async () => {
      try {
        const schemaVersion = 1;
        const now = Date.now();

        if (payload.encrypted) {
          const { iv, ciphertext } = await workerEncryptDoc(
            payload.docId,
            schemaVersion,
            payload.content,
          );
          await saveDocumentCrashSafe({
            id: payload.docId,
            title: payload.title,
            createdAt: payload.createdAt,
            updatedAt: now,
            wordCount: payload.wordCount,
            encrypted: true,
            schemaVersion,
            iv,
            ciphertext,
            starred: payload.starred,
            pageSetup: payload.pageSetup,
            folderId: payload.folderId,
            syncStatus: 'local-only',
          });
        } else {
          await saveDocumentCrashSafe({
            id: payload.docId,
            title: payload.title,
            createdAt: payload.createdAt,
            updatedAt: now,
            wordCount: payload.wordCount,
            encrypted: false,
            schemaVersion,
            plainContent: payload.content,
            starred: payload.starred,
            pageSetup: payload.pageSetup,
            folderId: payload.folderId,
            syncStatus: 'local-only',
          });
        }
        this.listener?.('saved');
        this.onSavedHook?.(payload.docId);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          this.listener?.(
            'error',
            'Device storage is full. Download a Safe Backup file right away.',
          );
        } else {
          this.listener?.(
            'error',
            err instanceof Error ? err.message : 'Save failed — download a Safe Backup file.',
          );
        }
      }
    };

    this.inflight = run();
    await this.inflight;
    this.inflight = null;

    if (this.pending) {
      await this.flush();
    }
  }
}

export const autosaveController = new AutosaveController();
