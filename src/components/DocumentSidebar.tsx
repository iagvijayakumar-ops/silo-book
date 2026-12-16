import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CloudCheck,
  CloudUpload,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DOC_TEMPLATES, type DocTemplate } from '../editor/core/templates';
import type { FolderRecord, StoredDocumentRecord } from '../storage/db';
import { formatBytes } from '../storage/persistence';
import { useAuthSyncStore, useVaultStore, useWorkspaceStore } from '../state/useStores';

interface DocumentSidebarProps {
  documents: StoredDocumentRecord[];
  folders: FolderRecord[];
  onSelectDoc: (id: string) => void;
  onCreateDoc: (template: DocTemplate, folderId?: string | null) => void;
  onRenameDoc: (id: string, title: string) => void;
  onDuplicateDoc: (id: string) => void;
  onDeleteDoc: (id: string) => void;
  onRestoreDoc: (id: string) => void;
  onPermanentDeleteDoc: (id: string) => void;
  onMoveDocToFolder: (docId: string, folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onOpenSecurityModel: () => void;
  onOpenBackup: () => void;
}

export const DocumentSidebar: React.FC<DocumentSidebarProps> = ({
  documents,
  folders,
  onSelectDoc,
  onCreateDoc,
  onRenameDoc,
  onDuplicateDoc,
  onDeleteDoc,
  onRestoreDoc,
  onPermanentDeleteDoc,
  onMoveDocToFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenSecurityModel,
  onOpenBackup,
}) => {
  const {
    activeDocId,
    activeFolderFilter,
    setActiveFolderFilter,
    sidebarOpen,
    setSidebarOpen,
    zenMode,
    storageInfo,
    unlockedTextIndex,
  } = useWorkspaceStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { authMode } = useAuthSyncStore();

  const [search, setSearch] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderName, setRenameFolderName] = useState('');

  const activeFolders = useMemo(
    () => folders.filter((f) => !f.deletedAt).sort((a, b) => a.name.localeCompare(b.name)),
    [folders],
  );

  const trashCount = useMemo(
    () => documents.filter((d) => Boolean(d.deletedAt)).length,
    [documents],
  );

  const activeDocCount = useMemo(
    () => documents.filter((d) => !d.deletedAt).length,
    [documents],
  );

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const scoped = documents.filter((doc) => {
      if (activeFolderFilter === 'trash') {
        return Boolean(doc.deletedAt);
      }
      if (doc.deletedAt) return false;
      if (activeFolderFilter === 'all') return true;
      return (doc.folderId ?? null) === activeFolderFilter;
    });

    const sorted = [...scoped].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((doc) => {
      if (doc.title.toLowerCase().includes(q)) return true;
      const body = unlockedTextIndex[doc.id];
      return body ? body.toLowerCase().includes(q) : false;
    });
  }, [documents, search, unlockedTextIndex, activeFolderFilter]);

  if (!sidebarOpen || zenMode) return null;

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const targetCreateFolderId =
    activeFolderFilter !== 'all' && activeFolderFilter !== 'trash' ? activeFolderFilter : null;

  const submitNewFolder = () => {
    const clean = newFolderName.trim();
    if (clean) {
      onCreateFolder(clean);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 lg:static lg:z-auto shrink-0">
        {/* Top Create + Close */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <div className="flex">
                <button
                  type="button"
                  onClick={() => onCreateDoc(DOC_TEMPLATES[0], targetCreateFolderId)}
                  disabled={vaultEnabled && !unlocked}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-l-lg bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-45 transition-opacity whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Note
                </button>
                <button
                  type="button"
                  onClick={() => setTemplatesOpen((v) => !v)}
                  disabled={vaultEnabled && !unlocked}
                  aria-label="Create from template"
                  title="Templates"
                  className="rounded-r-lg border-l border-slate-700 dark:border-slate-300 bg-slate-900 dark:bg-slate-100 px-2 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-45 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {templatesOpen && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-lg">
                  {DOC_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onCreateDoc(tpl, targetCreateFolderId);
                        setTemplatesOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden rounded-lg p-2 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search local documents..."
              aria-label="Search documents"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Folders & Trash Filter */}
        <div className="border-b border-slate-200 dark:border-slate-800 px-2 py-2 space-y-1">
          <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <span>Folders</span>
            <button
              type="button"
              onClick={() => setCreatingFolder((v) => !v)}
              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              title="New folder"
              aria-label="New folder"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {creatingFolder && (
            <div className="flex items-center gap-1 px-1 py-1">
              <input
                type="text"
                value={newFolderName}
                autoFocus
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitNewFolder();
                  if (e.key === 'Escape') {
                    setCreatingFolder(false);
                    setNewFolderName('');
                  }
                }}
                placeholder="Folder name..."
                className="flex-1 min-w-0 rounded border border-indigo-400 bg-white dark:bg-slate-900 px-2 py-1 text-xs focus:outline-none"
              />
              <button
                type="button"
                onClick={submitNewFolder}
                className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 cursor-pointer"
              >
                Add
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActiveFolderFilter('all')}
            className={`w-full flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeFolderFilter === 'all'
                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <FileText className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>All Notes</span>
            </span>
            <span className="tabular-nums text-[11px] text-slate-400">{activeDocCount}</span>
          </button>

          {activeFolders.map((folder) => {
            const count = documents.filter(
              (d) => !d.deletedAt && d.folderId === folder.id,
            ).length;
            const isRenamingF = renamingFolderId === folder.id;

            return (
              <div
                key={folder.id}
                className={`group flex items-center justify-between rounded-md px-2 py-1 text-xs transition-colors ${
                  activeFolderFilter === folder.id
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
                }`}
              >
                {isRenamingF ? (
                  <input
                    type="text"
                    value={renameFolderName}
                    autoFocus
                    onChange={(e) => setRenameFolderName(e.target.value)}
                    onBlur={() => {
                      if (renameFolderName.trim()) {
                        onRenameFolder(folder.id, renameFolderName.trim());
                      }
                      setRenamingFolderId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (renameFolderName.trim()) {
                          onRenameFolder(folder.id, renameFolderName.trim());
                        }
                        setRenamingFolderId(null);
                      }
                      if (e.key === 'Escape') setRenamingFolderId(null);
                    }}
                    className="flex-1 min-w-0 rounded border border-indigo-400 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs focus:outline-none"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveFolderFilter(folder.id)}
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
                    >
                      <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="tabular-nums text-[11px] text-slate-400 group-hover:hidden">
                        {count}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(folder.id);
                            setRenameFolderName(folder.name);
                          }}
                          className="rounded px-1 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                          title="Rename folder"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFolder(folder.id);
                            if (activeFolderFilter === folder.id) {
                              setActiveFolderFilter('all');
                            }
                          }}
                          className="rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Delete folder"
                          aria-label="Delete folder"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setActiveFolderFilter('trash')}
            className={`w-full flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeFolderFilter === 'trash'
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Trash2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>Trash</span>
            </span>
            <span className="tabular-nums text-[11px] text-slate-400">{trashCount}</span>
          </button>
        </div>

        {/* Document List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredDocs.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {search
                ? 'No matching documents found.'
                : activeFolderFilter === 'trash'
                  ? 'Trash is empty.'
                  : 'No documents in this view.'}
            </div>
          ) : (
            filteredDocs.map((doc) => {
              const isActive = doc.id === activeDocId;
              const isRenaming = renamingId === doc.id;
              const isTrashed = Boolean(doc.deletedAt);

              return (
                <div
                  key={doc.id}
                  className={`group rounded-lg px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/50 text-slate-900 dark:text-slate-100'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
                  }`}
                >
                  {isRenaming ? (
                    <input
                      type="text"
                      value={renameText}
                      autoFocus
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => {
                        if (renameText.trim()) onRenameDoc(doc.id, renameText.trim());
                        setRenamingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (renameText.trim()) onRenameDoc(doc.id, renameText.trim());
                          setRenamingId(null);
                        }
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="w-full rounded border border-indigo-400 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs font-medium focus:outline-none"
                    />
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isTrashed) {
                              onSelectDoc(doc.id);
                              if (window.innerWidth < 1024) setSidebarOpen(false);
                            }
                          }}
                          className={`flex-1 min-w-0 text-left ${isTrashed ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <div className="flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            <span className="truncate text-xs font-semibold">
                              {doc.title || 'Untitled Document'}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pl-5">
                            <span className="tabular-nums">{formatDate(doc.updatedAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{doc.wordCount} words</span>
                            {doc.encrypted && (
                              <>
                                <span aria-hidden="true">·</span>
                                <Lock
                                  className="w-3 h-3 text-emerald-600 dark:text-emerald-400"
                                  aria-label="Encrypted"
                                />
                              </>
                            )}
                            {authMode === 'authenticated' && doc.syncStatus && doc.syncStatus !== 'local-only' && (
                              <>
                                <span aria-hidden="true">·</span>
                                {doc.syncStatus === 'synced' ? (
                                  <span title="Synced">
                                    <CloudCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  </span>
                                ) : doc.syncStatus === 'conflict' || doc.syncStatus === 'failed' ? (
                                  <span title={doc.syncStatus === 'conflict' ? 'Conflict' : 'Sync pending retry'}>
                                    <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                  </span>
                                ) : (
                                  <span title="Queued for sync">
                                    <CloudUpload className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </button>

                        {!isTrashed ? (
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(doc.id);
                                setRenameText(doc.title);
                              }}
                              className="rounded p-1 text-[11px] text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              title="Rename"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateDoc(doc.id)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              title="Duplicate"
                              aria-label="Duplicate document"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDoc(doc.id)}
                              className="rounded p-1 text-slate-500 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                              title="Move to Trash"
                              aria-label="Move document to Trash"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRestoreDoc(doc.id)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                              title="Restore note"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => onPermanentDeleteDoc(doc.id)}
                              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              title="Delete permanently from local storage"
                            >
                              Purge
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Folder assignment selector shown on hover/active when folders exist */}
                      {!isTrashed && activeFolders.length > 0 && (
                        <div className="pl-5 hidden group-hover:block focus-within:block">
                          <select
                            value={doc.folderId ?? ''}
                            onChange={(e) =>
                              onMoveDocToFolder(doc.id, e.target.value ? e.target.value : null)
                            }
                            aria-label="Move document to folder"
                            className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 focus:outline-none cursor-pointer"
                          >
                            <option value="">No folder</option>
                            {activeFolders.map((f) => (
                              <option key={f.id} value={f.id}>
                                Folder: {f.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Storage Safety, Safari Eviction Mitigation & Security Model */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2.5 text-xs">
          {storageInfo?.isSafariTabRisk && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Safari Tab Eviction Risk</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                Safari deletes browser-tab storage after 7 inactive days. Install silo-book to your
                Home Screen or Dock, enable encrypted sync, or export .privdoc backups regularly.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5" />
              <span>
                {storageInfo?.persisted ? 'Persistent Storage' : 'Local IndexedDB'}
              </span>
            </span>
            {storageInfo && storageInfo.usageBytes > 0 && (
              <span className="tabular-nums text-[11px]">
                {formatBytes(storageInfo.usageBytes)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenBackup}
              className="flex-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              Backup (.privdoc)
            </button>
            <button
              type="button"
              onClick={onOpenSecurityModel}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors whitespace-nowrap cursor-pointer"
              title="View honest security boundaries"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Security</span>
            </button>
          </div>

          <div className="pt-0.5 text-[10px] text-slate-400 dark:text-slate-500 flex items-center justify-between">
            <span className="font-semibold text-slate-500 dark:text-slate-400">silo-book</span>
            <span>Your world. Your words.</span>
          </div>
        </div>
      </aside>
    </>
  );
};
