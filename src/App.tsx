import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FilePlus2,
  FileText,
  Menu,
  Pencil,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  createDocument,
  deleteDocument,
  fetchDocuments,
  fetchUsers,
  grantDocumentShare,
  revokeDocumentShare,
  saveDocument,
  startUserSession,
  uploadDocumentFile,
} from './api.ts';
import { RichTextEditor } from './components/RichTextEditor.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { UploadModal } from './components/UploadModal.tsx';
import type { DocumentItem, SharePermission, User } from './types.ts';

type OwnershipFilter = 'all' | 'owned' | 'shared';

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function formatUpdatedClock(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [filter, setFilter] = useState<OwnershipFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('<p></p>');
  const [externalRevision, setExternalRevision] = useState(0);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSavedNotice, setLastSavedNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [showShareModal, setShowShareModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);

  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renameSidebarValue, setRenameSidebarValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);

  const activeDocument = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? null,
    [documents, activeDocId],
  );

  const loadWorkspaceForUser = useCallback(
    async (targetUserId?: string, preferredDocId?: string | null) => {
      setLoadingWorkspace(true);
      setErrorBanner(null);
      try {
        const [allUsers, session] = await Promise.all([
          fetchUsers(),
          startUserSession(targetUserId),
        ]);
        setUsers(allUsers);
        setCurrentUser(session.user);

        const docs = await fetchDocuments();
        setDocuments(docs);

        const nextSelected =
          (preferredDocId && docs.find((d) => d.id === preferredDocId)) ||
          docs[0] ||
          null;

        if (nextSelected) {
          setActiveDocId(nextSelected.id);
          setDraftTitle(nextSelected.title);
          setDraftHtml(nextSelected.contentHtml);
          setExternalRevision((r) => r + 1);
        } else {
          setActiveDocId(null);
          setDraftTitle('');
          setDraftHtml('<p></p>');
        }
        setHasUnsavedChanges(false);
        setConfirmDeleteId(null);
        setRenamingDocId(null);
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to load workspace.',
        );
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadWorkspaceForUser();
  }, [loadWorkspaceForUser]);

  const selectDocument = useCallback(
    (doc: DocumentItem) => {
      setActiveDocId(doc.id);
      setDraftTitle(doc.title);
      setDraftHtml(doc.contentHtml);
      setExternalRevision((r) => r + 1);
      setHasUnsavedChanges(false);
      setErrorBanner(null);
      setLastSavedNotice(null);
      setConfirmDeleteId(null);
      setSidebarOpenMobile(false);
    },
    [],
  );

  const handleSaveCurrent = useCallback(async () => {
    if (!activeDocument || activeDocument.accessRole === 'viewer' || saving) {
      return;
    }
    setSaving(true);
    setErrorBanner(null);
    try {
      const updated = await saveDocument(activeDocument.id, {
        title: draftTitle,
        contentHtml: draftHtml,
      });
      setDocuments((prev) =>
        prev
          .map((d) => (d.id === updated.id ? updated : d))
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          ),
      );
      setDraftTitle(updated.title);
      setDraftHtml(updated.contentHtml);
      setHasUnsavedChanges(false);
      setLastSavedNotice(`Saved at ${formatUpdatedClock(updated.updatedAt)}`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to save document.',
      );
    } finally {
      setSaving(false);
    }
  }, [activeDocument, draftTitle, draftHtml, saving]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveCurrent();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveCurrent]);

  const handleCreateDocument = async () => {
    setErrorBanner(null);
    try {
      const created = await createDocument('Untitled Document', '<p></p>');
      setDocuments((prev) => [created, ...prev]);
      selectDocument(created);
      setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 40);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to create document.',
      );
    }
  };

  const handleCommitSidebarRename = async (doc: DocumentItem) => {
    const nextTitle = renameSidebarValue.trim();
    setRenamingDocId(null);
    if (!nextTitle || nextTitle === doc.title) return;
    try {
      const updated = await saveDocument(doc.id, { title: nextTitle });
      setDocuments((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d)),
      );
      if (activeDocId === updated.id) {
        setDraftTitle(updated.title);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to rename document.',
      );
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    setErrorBanner(null);
    try {
      await deleteDocument(docId);
      const remaining = documents.filter((d) => d.id !== docId);
      setDocuments(remaining);
      setConfirmDeleteId(null);
      if (activeDocId === docId) {
        if (remaining[0]) {
          selectDocument(remaining[0]);
        } else {
          setActiveDocId(null);
          setDraftTitle('');
          setDraftHtml('<p></p>');
          setHasUnsavedChanges(false);
        }
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to delete document.',
      );
    }
  };

  const handleGrantShare = async (
    email: string,
    permission: SharePermission,
  ) => {
    if (!activeDocument) return;
    const updated = await grantDocumentShare(
      activeDocument.id,
      email,
      permission,
    );
    setDocuments((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d)),
    );
  };

  const handleRevokeShare = async (userId: string) => {
    if (!activeDocument) return;
    const updated = await revokeDocumentShare(activeDocument.id, userId);
    setDocuments((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d)),
    );
  };

  const handleUploadFile = async (params: {
    file: File;
    mode: 'create' | 'insert';
    targetDocumentId?: string;
  }) => {
    if (
      params.mode === 'insert' &&
      params.targetDocumentId &&
      activeDocument &&
      hasUnsavedChanges
    ) {
      await saveDocument(activeDocument.id, {
        title: draftTitle,
        contentHtml: draftHtml,
      });
    }

    const result = await uploadDocumentFile(params);
    const updatedDoc = result.document;

    if (result.mode === 'insert') {
      setDocuments((prev) =>
        prev
          .map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          ),
      );
      setActiveDocId(updatedDoc.id);
      setDraftTitle(updatedDoc.title);
      setDraftHtml(updatedDoc.contentHtml);
      setExternalRevision((r) => r + 1);
      setHasUnsavedChanges(false);
      setLastSavedNotice(`Imported into draft`);
    } else {
      setDocuments((prev) => [updatedDoc, ...prev]);
      selectDocument(updatedDoc);
      setLastSavedNotice(`Imported from ${updatedDoc.sourceFileName}`);
    }
  };

  const ownedCount = useMemo(
    () => documents.filter((d) => d.isOwned).length,
    [documents],
  );
  const sharedCount = useMemo(
    () => documents.filter((d) => !d.isOwned).length,
    [documents],
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter === 'owned' && !doc.isOwned) return false;
      if (filter === 'shared' && doc.isOwned) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.owner.name.toLowerCase().includes(q) ||
        doc.previewText.toLowerCase().includes(q)
      );
    });
  }, [documents, filter, searchQuery]);

  const canEditActive = Boolean(
    activeDocument && activeDocument.accessRole !== 'viewer',
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900">
      {sidebarOpenMobile && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={() => setSidebarOpenMobile(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[296px] shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Folio
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCreateDocument()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New document
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpenMobile(false)}
              aria-label="Close sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Active account
            </span>
            <span className="text-xs text-slate-400">Switch user</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {users.map((user) => {
              const selected = currentUser?.id === user.id;
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    if (!selected) {
                      void loadWorkspaceForUser(user.id, activeDocId);
                    }
                  }}
                  title={`${user.name} (${user.email})`}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                    style={{ backgroundColor: user.accentColor }}
                  >
                    {user.initials}
                  </span>
                  <span className="truncate">{user.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
          {currentUser && (
            <p className="mt-2 truncate text-xs text-slate-500">
              {currentUser.name} · {currentUser.email}
            </p>
          )}
        </div>

        <div className="border-b border-slate-200 px-4 py-3 space-y-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter documents..."
              aria-label="Filter documents"
              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Document ownership filter"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors tabular-nums whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({documents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'owned'}
              onClick={() => setFilter('owned')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors tabular-nums whitespace-nowrap ${
                filter === 'owned'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Owned ({ownedCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'shared'}
              onClick={() => setFilter('shared')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors tabular-nums whitespace-nowrap ${
                filter === 'shared'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shared ({sharedCount})
            </button>
          </div>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
          aria-label="Documents list"
        >
          {loadingWorkspace ? (
            <div className="space-y-2 px-1">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="animate-pulse rounded-lg border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="h-3.5 w-3/4 rounded bg-slate-200" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <FileText className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs font-medium text-slate-700">
                No documents match this view
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a new document or import a .txt, .md, or .docx file.
              </p>
            </div>
          ) : (
            filteredDocuments.map((doc) => {
              const isSelected = doc.id === activeDocId;
              const isRenaming = renamingDocId === doc.id;
              const isConfirmingDelete = confirmDeleteId === doc.id;

              return (
                <div
                  key={doc.id}
                  className={`group rounded-lg border px-3 py-2.5 transition-colors ${
                    isSelected
                      ? 'border-blue-200 bg-blue-50/60'
                      : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleCommitSidebarRename(doc);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameSidebarValue}
                        onChange={(e) => setRenameSidebarValue(e.target.value)}
                        onBlur={() => void handleCommitSidebarRename(doc)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setRenamingDocId(null);
                          }
                        }}
                        aria-label="Rename document"
                        className="h-7 flex-1 rounded border border-blue-400 bg-white px-2 text-xs font-medium text-slate-900 focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Confirm rename"
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-blue-600 text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => selectDocument(doc)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-sm font-medium ${
                              isSelected ? 'text-blue-950' : 'text-slate-900'
                            }`}
                          >
                            {doc.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          {doc.isOwned ? (
                            <>
                              <span className="font-medium text-slate-700">
                                Owned
                              </span>
                              {doc.sharedWith.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-blue-700">
                                    <Users className="h-3 w-3" />
                                    {doc.sharedWith.length}
                                  </span>
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="font-medium text-teal-700">
                                Shared by {doc.owner.name.split(' ')[0]}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {doc.accessRole === 'editor'
                                  ? 'Editor'
                                  : 'Viewer'}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(doc.updatedAt)}</span>
                        </div>
                      </button>

                      {doc.isOwned && (
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingDocId(doc.id);
                              setRenameSidebarValue(doc.title);
                            }}
                            aria-label={`Rename ${doc.title}`}
                            title="Rename"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-800"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(
                                isConfirmingDelete ? null : doc.id,
                              )
                            }
                            aria-label={`Delete ${doc.title}`}
                            title="Delete"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {isConfirmingDelete && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs">
                      <span className="text-slate-600">Delete draft?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded px-2 py-0.5 text-slate-600 hover:bg-slate-200/60"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDocument(doc.id)}
                          className="rounded bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>

        <div className="border-t border-slate-200 px-4 py-3">
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Upload className="h-3.5 w-3.5" />
            Import .txt, .md, or .docx
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-6 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile(true)}
              aria-label="Open documents sidebar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {activeDocument ? (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={draftTitle}
                    readOnly={!canEditActive}
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    onBlur={() => {
                      if (
                        canEditActive &&
                        draftTitle.trim() &&
                        draftTitle.trim() !== activeDocument.title
                      ) {
                        void handleSaveCurrent();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canEditActive) {
                        e.currentTarget.blur();
                      }
                    }}
                    aria-label="Document title"
                    className={`w-full max-w-lg truncate rounded px-1.5 py-0.5 text-base font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      canEditActive
                        ? 'hover:bg-slate-100/80 focus:bg-white'
                        : 'cursor-default'
                    }`}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 px-1.5 text-xs text-slate-500 tabular-nums">
                  <span>
                    {activeDocument.isOwned
                      ? 'Owned by you'
                      : `Shared by ${activeDocument.owner.name} · ${
                          activeDocument.accessRole === 'editor'
                            ? 'Editor'
                            : 'View only'
                        }`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeDocument.wordCount}{' '}
                    {activeDocument.wordCount === 1 ? 'word' : 'words'}
                  </span>
                  {activeDocument.sourceFileName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Imported from {activeDocument.sourceFileName}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      hasUnsavedChanges
                        ? 'font-medium text-amber-700'
                        : 'text-slate-500'
                    }
                  >
                    {saving
                      ? 'Saving...'
                      : hasUnsavedChanges
                        ? 'Unsaved changes'
                        : lastSavedNotice ||
                          `Saved ${formatRelativeTime(activeDocument.updatedAt)}`}
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-sm font-medium text-slate-500">
                Select or create a document
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>

            {activeDocument && (
              <>
                <button
                  type="button"
                  onClick={() => setShowShareModal(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                  {activeDocument.sharedWith.length > 0 && (
                    <span className="text-slate-400 tabular-nums">
                      ({activeDocument.sharedWith.length})
                    </span>
                  )}
                </button>

                {canEditActive && (
                  <button
                    type="button"
                    disabled={saving || !hasUnsavedChanges}
                    onClick={() => void handleSaveCurrent()}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 whitespace-nowrap shrink-0 ${
                      hasUnsavedChanges
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'border border-slate-200 bg-slate-50 text-slate-500 cursor-default'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {saving
                      ? 'Saving...'
                      : hasUnsavedChanges
                        ? 'Save'
                        : 'Saved'}
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 border-b border-red-200 bg-red-50 px-6 py-2.5 text-xs font-medium text-red-700"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded px-2 py-0.5 hover:bg-red-100"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[820px]">
            {loadingWorkspace ? (
              <div className="min-h-[520px] animate-pulse rounded-xl border border-slate-200 bg-white p-10">
                <div className="h-8 w-2/5 rounded bg-slate-100" />
                <div className="mt-6 h-4 w-full rounded bg-slate-100" />
                <div className="mt-3 h-4 w-5/6 rounded bg-slate-100" />
                <div className="mt-3 h-4 w-4/6 rounded bg-slate-100" />
              </div>
            ) : activeDocument ? (
              <RichTextEditor
                documentId={activeDocument.id}
                initialHtml={draftHtml}
                externalRevision={externalRevision}
                editable={canEditActive}
                onChangeHtml={(nextHtml) => {
                  setDraftHtml(nextHtml);
                  setHasUnsavedChanges(true);
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-8 py-20 text-center">
                <FileText className="h-10 w-10 text-slate-300" />
                <h1 className="mt-4 text-xl font-semibold text-slate-900">
                  No document open
                </h1>
                <p className="mt-1.5 max-w-sm text-sm text-slate-500">
                  Start a blank document or import a .txt, .md, or .docx file to
                  begin writing and sharing.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCreateDocument()}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    New document
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(true)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4" />
                    Import file
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {showShareModal && activeDocument && currentUser && (
        <ShareModal
          document={activeDocument}
          allUsers={users}
          currentUser={currentUser}
          onClose={() => setShowShareModal(false)}
          onGrantShare={handleGrantShare}
          onRevokeShare={handleRevokeShare}
        />
      )}

      {showUploadModal && (
        <UploadModal
          activeDocument={activeDocument}
          onClose={() => setShowUploadModal(false)}
          onUpload={handleUploadFile}
        />
      )}
    </div>
  );
}
