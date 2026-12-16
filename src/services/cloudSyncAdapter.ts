import type { SupabaseClient } from '@supabase/supabase-js';
import type { VaultHeader } from '../crypto/e2eeCore';

export interface CloudEncryptionKeyRow {
  user_id: string;
  wrapped_master_key: VaultHeader;
  key_derivation_metadata: {
    kdf: 'argon2id' | 'pbkdf2';
    version: number;
  };
  key_version: number;
  updated_at?: string;
}

export interface CloudDocumentRow {
  id: string;
  user_id: string;
  encrypted_content: string;
  encrypted_metadata: {
    iv?: string;
    algorithm?: string;
    schemaVersion?: number;
  };
  version: number;
  updated_at: string;
  deleted_at: string | null;
  last_device_id: string | null;
}

export interface CloudFolderRow {
  id: string;
  user_id: string;
  encrypted_name: string;
  encrypted_metadata: {
    iv?: string;
    algorithm?: string;
  };
  version: number;
  updated_at: string;
  deleted_at: string | null;
  last_device_id: string | null;
}

export interface CloudDeviceRow {
  user_id: string;
  device_id: string;
  device_name: string;
  platform: string;
  app_version: string;
  last_seen_at: string;
  revoked_at: string | null;
}

export type PushDocResult =
  | { status: 'ok'; row: CloudDocumentRow }
  | { status: 'conflict'; reason: string; serverRow: CloudDocumentRow | null };

export type PushFolderResult =
  | { status: 'ok'; row: CloudFolderRow }
  | { status: 'conflict'; reason: string; serverRow: CloudFolderRow | null };

export interface CloudSyncBackend {
  getEncryptionKey(userId: string): Promise<CloudEncryptionKeyRow | null>;
  upsertEncryptionKey(row: CloudEncryptionKeyRow): Promise<void>;
  fetchDocumentsSince(userId: string, sinceIso: string | null): Promise<CloudDocumentRow[]>;
  fetchFoldersSince(userId: string, sinceIso: string | null): Promise<CloudFolderRow[]>;
  pushDocument(params: {
    userId: string;
    id: string;
    encryptedContent: string;
    encryptedMetadata: Record<string, unknown>;
    expectedVersion: number;
    deletedAt: string | null;
    deviceId: string;
  }): Promise<PushDocResult>;
  pushFolder(params: {
    userId: string;
    id: string;
    encryptedName: string;
    encryptedMetadata: Record<string, unknown>;
    expectedVersion: number;
    deletedAt: string | null;
    deviceId: string;
  }): Promise<PushFolderResult>;
  upsertDevice(row: Omit<CloudDeviceRow, 'revoked_at'>): Promise<CloudDeviceRow>;
  listDevices(userId: string): Promise<CloudDeviceRow[]>;
  revokeDevice(userId: string, deviceId: string): Promise<void>;
}

export function createSupabaseSyncBackend(client: SupabaseClient): CloudSyncBackend {
  return {
    async getEncryptionKey(userId) {
      const { data, error } = await client
        .from('user_encryption_keys')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as CloudEncryptionKeyRow | null) ?? null;
    },

    async upsertEncryptionKey(row) {
      const { error } = await client.from('user_encryption_keys').upsert(
        {
          user_id: row.user_id,
          wrapped_master_key: row.wrapped_master_key,
          key_derivation_metadata: row.key_derivation_metadata,
          key_version: row.key_version,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (error) throw new Error(error.message);
    },

    async fetchDocumentsSince(userId, sinceIso) {
      let query = client
        .from('documents')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: true });
      if (sinceIso) {
        query = query.gte('updated_at', sinceIso);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data as CloudDocumentRow[]) ?? [];
    },

    async fetchFoldersSince(userId, sinceIso) {
      let query = client
        .from('folders')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: true });
      if (sinceIso) {
        query = query.gte('updated_at', sinceIso);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data as CloudFolderRow[]) ?? [];
    },

    async pushDocument(params) {
      const { data, error } = await client.rpc('push_encrypted_document', {
        p_id: params.id,
        p_encrypted_content: params.encryptedContent,
        p_encrypted_metadata: params.encryptedMetadata,
        p_expected_version: params.expectedVersion,
        p_deleted_at: params.deletedAt,
        p_device_id: params.deviceId,
      });
      if (error) throw new Error(error.message);
      const res = data as {
        status: 'ok' | 'conflict';
        reason?: string;
        row?: CloudDocumentRow;
        server_row?: CloudDocumentRow | null;
      };
      if (res.status === 'ok' && res.row) {
        return { status: 'ok', row: res.row };
      }
      return {
        status: 'conflict',
        reason: res.reason ?? 'version_mismatch',
        serverRow: res.server_row ?? null,
      };
    },

    async pushFolder(params) {
      const { data, error } = await client.rpc('push_encrypted_folder', {
        p_id: params.id,
        p_encrypted_name: params.encryptedName,
        p_encrypted_metadata: params.encryptedMetadata,
        p_expected_version: params.expectedVersion,
        p_deleted_at: params.deletedAt,
        p_device_id: params.deviceId,
      });
      if (error) throw new Error(error.message);
      const res = data as {
        status: 'ok' | 'conflict';
        reason?: string;
        row?: CloudFolderRow;
        server_row?: CloudFolderRow | null;
      };
      if (res.status === 'ok' && res.row) {
        return { status: 'ok', row: res.row };
      }
      return {
        status: 'conflict',
        reason: res.reason ?? 'version_mismatch',
        serverRow: res.server_row ?? null,
      };
    },

    async upsertDevice(row) {
      const { data, error } = await client
        .from('user_devices')
        .upsert(row, { onConflict: 'user_id,device_id' })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as CloudDeviceRow;
    },

    async listDevices(userId) {
      const { data, error } = await client
        .from('user_devices')
        .select('*')
        .eq('user_id', userId)
        .order('last_seen_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data as CloudDeviceRow[]) ?? [];
    },

    async revokeDevice(userId, deviceId) {
      const { error } = await client
        .from('user_devices')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('device_id', deviceId);
      if (error) throw new Error(error.message);
    },
  };
}

/**
 * Deterministic in-memory Supabase cloud backend simulator for automated
 * multi-device, offline-reconnect, conflict-detection, and RLS isolation tests.
 */
export function createInMemoryCloudBackend(): CloudSyncBackend & {
  _keys: Map<string, CloudEncryptionKeyRow>;
  _docs: Map<string, CloudDocumentRow>;
  _folders: Map<string, CloudFolderRow>;
  _devices: Map<string, CloudDeviceRow>;
  _failNextPush: boolean;
} {
  const keys = new Map<string, CloudEncryptionKeyRow>();
  const docs = new Map<string, CloudDocumentRow>();
  const folders = new Map<string, CloudFolderRow>();
  const devices = new Map<string, CloudDeviceRow>();
  let clockCounter = 0;
  const nextIso = () => new Date(1_760_000_000_000 + ++clockCounter * 1000).toISOString();

  const backend = {
    _keys: keys,
    _docs: docs,
    _folders: folders,
    _devices: devices,
    _failNextPush: false,

    async getEncryptionKey(userId: string) {
      return keys.get(userId) ?? null;
    },

    async upsertEncryptionKey(row: CloudEncryptionKeyRow) {
      keys.set(row.user_id, { ...row, updated_at: nextIso() });
    },

    async fetchDocumentsSince(userId: string, sinceIso: string | null) {
      const out: CloudDocumentRow[] = [];
      for (const row of docs.values()) {
        if (row.user_id !== userId) continue;
        if (sinceIso && row.updated_at < sinceIso) continue;
        out.push({ ...row });
      }
      return out.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    },

    async fetchFoldersSince(userId: string, sinceIso: string | null) {
      const out: CloudFolderRow[] = [];
      for (const row of folders.values()) {
        if (row.user_id !== userId) continue;
        if (sinceIso && row.updated_at < sinceIso) continue;
        out.push({ ...row });
      }
      return out.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    },

    async pushDocument(params: {
      userId: string;
      id: string;
      encryptedContent: string;
      encryptedMetadata: Record<string, unknown>;
      expectedVersion: number;
      deletedAt: string | null;
      deviceId: string;
    }): Promise<PushDocResult> {
      if (backend._failNextPush) {
        backend._failNextPush = false;
        throw new Error('Simulated network upload error');
      }
      const devKey = `${params.userId}:${params.deviceId}`;
      const dev = devices.get(devKey);
      if (dev?.revoked_at) {
        throw new Error('Device access has been revoked');
      }

      const key = `${params.userId}:${params.id}`;
      const existing = docs.get(key);
      if (!existing) {
        if (params.expectedVersion > 0) {
          return { status: 'conflict', reason: 'missing_on_server', serverRow: null };
        }
        const saved: CloudDocumentRow = {
          id: params.id,
          user_id: params.userId,
          encrypted_content: params.encryptedContent,
          encrypted_metadata: params.encryptedMetadata as CloudDocumentRow['encrypted_metadata'],
          version: 1,
          updated_at: nextIso(),
          deleted_at: params.deletedAt,
          last_device_id: params.deviceId,
        };
        docs.set(key, saved);
        return { status: 'ok', row: { ...saved } };
      }

      if (existing.version !== params.expectedVersion) {
        return { status: 'conflict', reason: 'version_mismatch', serverRow: { ...existing } };
      }

      const saved: CloudDocumentRow = {
        ...existing,
        encrypted_content: params.encryptedContent,
        encrypted_metadata: params.encryptedMetadata as CloudDocumentRow['encrypted_metadata'],
        version: existing.version + 1,
        updated_at: nextIso(),
        deleted_at: params.deletedAt,
        last_device_id: params.deviceId,
      };
      docs.set(key, saved);
      return { status: 'ok', row: { ...saved } };
    },

    async pushFolder(params: {
      userId: string;
      id: string;
      encryptedName: string;
      encryptedMetadata: Record<string, unknown>;
      expectedVersion: number;
      deletedAt: string | null;
      deviceId: string;
    }): Promise<PushFolderResult> {
      const key = `${params.userId}:${params.id}`;
      const existing = folders.get(key);
      if (!existing) {
        const saved: CloudFolderRow = {
          id: params.id,
          user_id: params.userId,
          encrypted_name: params.encryptedName,
          encrypted_metadata: params.encryptedMetadata as CloudFolderRow['encrypted_metadata'],
          version: 1,
          updated_at: nextIso(),
          deleted_at: params.deletedAt,
          last_device_id: params.deviceId,
        };
        folders.set(key, saved);
        return { status: 'ok', row: { ...saved } };
      }
      if (existing.version !== params.expectedVersion) {
        return { status: 'conflict', reason: 'version_mismatch', serverRow: { ...existing } };
      }
      const saved: CloudFolderRow = {
        ...existing,
        encrypted_name: params.encryptedName,
        encrypted_metadata: params.encryptedMetadata as CloudFolderRow['encrypted_metadata'],
        version: existing.version + 1,
        updated_at: nextIso(),
        deleted_at: params.deletedAt,
        last_device_id: params.deviceId,
      };
      folders.set(key, saved);
      return { status: 'ok', row: { ...saved } };
    },

    async upsertDevice(row: Omit<CloudDeviceRow, 'revoked_at'>) {
      const key = `${row.user_id}:${row.device_id}`;
      const existing = devices.get(key);
      const next: CloudDeviceRow = {
        ...row,
        revoked_at: existing?.revoked_at ?? null,
      };
      devices.set(key, next);
      return next;
    },

    async listDevices(userId: string) {
      const out: CloudDeviceRow[] = [];
      for (const d of devices.values()) {
        if (d.user_id === userId) out.push({ ...d });
      }
      return out;
    },

    async revokeDevice(userId: string, deviceId: string) {
      const key = `${userId}:${deviceId}`;
      const existing = devices.get(key);
      if (existing) {
        devices.set(key, { ...existing, revoked_at: nextIso() });
      }
    },
  };

  return backend;
}
