import React, { useMemo, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  AlertTriangle,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  ListTree,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { DOC_TEMPLATES, type DocTemplate } from '../editor/core/templates';
import type { FolderRecord, StoredDocumentRecord } from '../storage/db';
import { useVaultStore, useWorkspaceStore } from '../state/useStores';

interface DocumentSidebarProps {
  editor: Editor | null;
  documents: StoredDocumentRecord[];
  folders: FolderRecord[];
  onSelectDoc: (id: string) => void;
  onCreateDoc: (template: DocTemplate, folderId?: string | null) => void;
  onRenameDoc: (id: string, title: string) => void;
  onDuplicateDoc: (id: string) => void;
  onToggleStarDoc: (id: string) => void;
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
  editor,
  documents,
  folders,
  onSelectDoc,
  onCreateDoc,
  onRenameDoc,
  onDuplicateDoc,
  onToggleStarDoc,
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
    sidebarTab,
    setSidebarTab,
    sidebarOpen,
    setSidebarOpen,
    zenMode,
    outlineHeadings,
    storageInfo,
    unlockedTextIndex,
  } = useWorkspaceStore();
  const { vaultEnabled, unlocked } = useVaultStore();

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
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

  const starredCount = useMemo(
    () => documents.filter((d) => !d.deletedAt && Boolean(d.starred)).length,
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
      if (activeFolderFilter === 'starred') {
        return Boolean(doc.starred);
      }
      if (selectedFolderId) {
        return (doc.folderId ?? null) === selectedFolderId;
      }
      return true;
    });

    const sorted = [...scoped].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((doc) => {
      if (doc.title.toLowerCase().includes(q)) return true;
      const body = unlockedTextIndex[doc.id];
      return body ? body.toLowerCase().includes(q) : false;
    });
  }, [documents, search, unlockedTextIndex, activeFolderFilter, selectedFolderId]);

  if (!sidebarOpen || zenMode) return null;

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const submitNewFolder = () => {
    const clean = newFolderName.trim();
    if (clean) {
      onCreateFolder(clean);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleSelectOutlineHeading = (pos: number) => {
    if (!editor) return;
    editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  return (
    <>
      {/* Mobile / tablet drawer backdrop */}
      <div
        className="fixed inset-0 z-30 bg-neutral-950/45 lg:hidden"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] lg:static lg:z-auto shrink-0">
        {/* Top Tabs: My Documents vs Outline */}
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 px-2.5 pt-2">
          <div className="flex items-center gap-1 flex-1" role="tablist" aria-label="Sidebar tabs">
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === 'docs'}
              onClick={() => setSidebarTab('docs')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                sidebarTab === 'docs'
                  ? 'border-indigo-700 text-neutral-950 dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>My Documents</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === 'outline'}
              onClick={() => setSidebarTab('outline')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                sidebarTab === 'outline'
                  ? 'border-indigo-700 text-neutral-950 dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              <ListTree className="w-3.5 h-3.5" />
              <span>Outline</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sidebarTab === 'outline' ? (
          <div className="flex-1 overflow-y-auto p-3">
            {outlineHeadings.length === 0 ? (
              <div className="py-10 px-3 text-center text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Headings (H1, H2, H3) you add in this document will appear here for quick jumping.
              </div>
            ) : (
              <nav aria-label="Document outline" className="space-y-1">
                {outlineHeadings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectOutlineHeading(h.pos)}
                    style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                    className="w-full flex items-center gap-2 py-2 pr-2 text-left text-xs text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[10px] text-neutral-400 shrink-0">
                      H{h.level}
                    </span>
                    <span className={`truncate ${h.level === 1 ? 'font-semibold' : 'font-normal'}`}>
                      {h.text}
                    </span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        ) : (
          <>
            {/* Top Create + Search */}
            <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="relative">
                <div className="flex border border-neutral-950 dark:border-white">
                  <button
                    type="button"
                    onClick={() => onCreateDoc(DOC_TEMPLATES[0], selectedFolderId)}
                    disabled={vaultEnabled && !unlocked}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 bg-neutral-950 dark:bg-white px-3 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-45 transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Document
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen((v) => !v)}
                    disabled={vaultEnabled && !unlocked}
                    aria-label="Create from template"
                    title="Templates"
                    className="border-l border-neutral-700 dark:border-neutral-300 bg-neutral-950 dark:bg-white px-2.5 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-45 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {templatesOpen && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] py-1 shadow-sm">
                    {DOC_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          onCreateDoc(tpl, selectedFolderId);
                          setTemplatesOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search documents..."
                  aria-label="Search documents"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 pl-8 pr-3 py-1.5 text-xs text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-indigo-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Filters & Folders */}
            <div className="border-b border-neutral-200 dark:border-neutral-800 px-2 py-2 space-y-1">
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolderFilter('all');
                    setSelectedFolderId(null);
                  }}
                  className={`flex items-center justify-center gap-1 border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                    activeFolderFilter === 'all' && !selectedFolderId
                      ? 'border-indigo-700/40 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 font-semibold'
                      : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <span>All</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-70">
                    {activeDocCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolderFilter('starred');
                    setSelectedFolderId(null);
                  }}
                  className={`flex items-center justify-center gap-1 border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                    activeFolderFilter === 'starred'
                      ? 'border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold'
                      : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Star className="w-3 h-3 text-amber-500" />
                  <span>Starred</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-70">
                    {starredCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolderFilter('trash');
                    setSelectedFolderId(null);
                  }}
                  className={`flex items-center justify-center gap-1 border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                    activeFolderFilter === 'trash'
                      ? 'border-rose-700/40 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold'
                      : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Trash</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-70">{trashCount}</span>
                </button>
              </div>

              <div className="flex items-center justify-between px-1.5 pt-1 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                <span>Folders</span>
                <button
                  type="button"
                  onClick={() => setCreatingFolder((v) => !v)}
                  className="p-0.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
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
                    className="flex-1 min-w-0 border border-indigo-700 bg-white dark:bg-neutral-900 px-2 py-1 text-xs text-neutral-950 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={submitNewFolder}
                    className="bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              {activeFolders.map((folder) => {
                const count = documents.filter(
                  (d) => !d.deletedAt && d.folderId === folder.id,
                ).length;
                const isRenamingF = renamingFolderId === folder.id;
                const isSelected = activeFolderFilter === 'all' && selectedFolderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    className={`group flex items-center justify-between border px-2 py-1 text-xs transition-colors ${
                      isSelected
                        ? 'border-indigo-700/35 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 font-semibold'
                        : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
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
                        className="flex-1 min-w-0 border border-indigo-700 bg-white dark:bg-neutral-900 px-1.5 py-0.5 text-xs focus:outline-none"
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFolderFilter('all');
                            setSelectedFolderId((prev) => (prev === folder.id ? null : folder.id));
                          }}
                          className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{folder.name}</span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono tabular-nums text-[11px] text-neutral-500 group-hover:hidden">
                            {count}
                          </span>
                          <div className="hidden group-hover:flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFolderId(folder.id);
                                setRenameFolderName(folder.name);
                              }}
                              className="px-1 py-0.5 text-[10px] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteFolder(folder.id);
                                if (selectedFolderId === folder.id) {
                                  setSelectedFolderId(null);
                                }
                              }}
                              className="p-0.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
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
            </div>

            {/* Trash Auto-Purge Notice */}
            {activeFolderFilter === 'trash' && (
              <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                Items in Trash are permanently removed after 7 days.
              </div>
            )}

            {/* Document List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredDocs.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  {search
                    ? 'No matching documents found.'
                    : activeFolderFilter === 'trash'
                      ? 'Trash is empty.'
                      : activeFolderFilter === 'starred'
                        ? 'No starred documents yet.'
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
                      className={`group border px-2.5 py-2 transition-colors ${
                        isActive
                          ? 'border-neutral-900 dark:border-neutral-600 bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white'
                          : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-900/70'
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
                          className="w-full border border-indigo-700 bg-white dark:bg-neutral-950 px-1.5 py-0.5 text-xs font-medium focus:outline-none"
                        />
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-1.5">
                            {!isTrashed && (
                              <button
                                type="button"
                                onClick={() => onToggleStarDoc(doc.id)}
                                className="mt-0.5 p-0.5 text-neutral-400 hover:text-amber-500 shrink-0 cursor-pointer"
                                aria-label={doc.starred ? 'Remove star' : 'Star document'}
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    doc.starred ? 'fill-amber-400 text-amber-500' : ''
                                  }`}
                                />
                              </button>
                            )}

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
                                <span className="truncate text-xs font-semibold">
                                  {doc.title || 'Untitled Document'}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                                <span className="font-mono tabular-nums">
                                  {formatDate(doc.updatedAt)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {doc.wordCount} words
                                </span>
                                {doc.encrypted && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <Lock
                                      className="w-3 h-3 text-emerald-700 dark:text-emerald-400"
                                      aria-label="Protected by password"
                                    />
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
                                  className="p-1 text-[11px] text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                                  title="Rename"
                                >
                                  Rename
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDuplicateDoc(doc.id)}
                                  className="p-1 text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                                  title="Make a copy"
                                  aria-label="Make a copy"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteDoc(doc.id)}
                                  className="p-1 text-neutral-500 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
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
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Restore
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPermanentDeleteDoc(doc.id)}
                                  className="px-1.5 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                >
                                  Delete Forever
                                </button>
                              </div>
                            )}
                          </div>

                          {!isTrashed && activeFolders.length > 0 && (
                            <div className="pl-5 hidden group-hover:block focus-within:block">
                              <select
                                value={doc.folderId ?? ''}
                                onChange={(e) =>
                                  onMoveDocToFolder(doc.id, e.target.value ? e.target.value : null)
                                }
                                aria-label="Move document to folder"
                                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-1.5 py-0.5 text-[11px] text-neutral-700 dark:text-neutral-300 focus:outline-none cursor-pointer"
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
          </>
        )}

        {/* Bottom Storage Status, Backup & Privacy Guide */}
        <div className="border-t border-neutral-200 dark:border-neutral-800 p-3 space-y-2.5 text-xs">
          {storageInfo?.isSafariTabRisk && (
            <div className="border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 p-2.5 text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Safari Tip</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                Safari may clear browser tab data after 7 inactive days. Add to Home Screen or Save
                Safe Backup files occasionally.
              </p>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>
              {storageInfo?.persisted ? 'Protected on this device' : 'Saved on this device'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenBackup}
              className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              Save Safe Backup
            </button>
            <button
              type="button"
              onClick={onOpenSecurityModel}
              className="inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1.5 font-medium text-indigo-700 dark:text-indigo-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap cursor-pointer"
              title="Open Privacy Guide"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Guide</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
