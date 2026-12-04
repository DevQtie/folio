import { useState, type FormEvent } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import type { DocumentItem, SharePermission, User } from '../types.ts';

interface ShareModalProps {
  document: DocumentItem;
  allUsers: User[];
  currentUser: User;
  onClose: () => void;
  onGrantShare: (email: string, permission: SharePermission) => Promise<void>;
  onRevokeShare: (userId: string) => Promise<void>;
}

export function ShareModal({
  document,
  allUsers,
  currentUser,
  onClose,
  onGrantShare,
  onRevokeShare,
}: ShareModalProps) {
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<SharePermission>('editor');
  const [submitting, setSubmitting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = document.owner.id === currentUser.id;
  const availableTeammates = allUsers.filter(
    (u) =>
      u.id !== document.owner.id &&
      !document.sharedWith.some((s) => s.userId === u.id),
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !isOwner) return;
    setError(null);
    setSubmitting(true);
    try {
      await onGrantShare(email.trim(), permission);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (userId: string) => {
    if (!isOwner) return;
    setError(null);
    setRevokingId(userId);
    try {
      await onRevokeShare(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke access.');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Share document
            </h2>
            <p className="mt-1 truncate text-sm text-slate-500">
              {document.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isOwner ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="share-email" className="sr-only">
                  Collaborator email
                </label>
                <input
                  id="share-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter teammate email (e.g. liam@folio.app)"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  required
                />
              </div>
              <label htmlFor="share-permission" className="sr-only">
                Permission level
              </label>
              <select
                id="share-permission"
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as SharePermission)
                }
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <option value="editor">Can edit</option>
                <option value="viewer">Can view</option>
              </select>
              <button
                type="submit"
                disabled={submitting || !email.trim()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                {submitting ? 'Sharing...' : 'Share'}
              </button>
            </div>

            {availableTeammates.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Workspace teammates:</span>
                {availableTeammates.map((teammate) => (
                  <button
                    key={teammate.id}
                    type="button"
                    onClick={() => setEmail(teammate.email)}
                    className="font-medium text-blue-600 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    {teammate.name} ({teammate.email})
                  </button>
                ))}
              </div>
            )}
          </form>
        ) : (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Only the document owner ({document.owner.name}) can add or remove
            collaborators.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-6 border-t border-slate-200 pt-4">
          <h3 className="text-xs font-semibold text-slate-500">
            People with access
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            <li className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: document.owner.accentColor }}
                >
                  {document.owner.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {document.owner.name}
                    {document.owner.id === currentUser.id ? ' (you)' : ''}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {document.owner.email}
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Owner
              </span>
            </li>

            {document.sharedWith.map((share) => (
              <li
                key={share.userId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: share.accentColor }}
                  >
                    {share.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {share.name}
                      {share.userId === currentUser.id ? ' (you)' : ''}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {share.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                    {share.permission === 'editor' ? 'Editor' : 'Viewer'}
                  </span>
                  {isOwner && (
                    <button
                      type="button"
                      disabled={revokingId === share.userId}
                      onClick={() => void handleRevoke(share.userId)}
                      aria-label={`Remove ${share.name}`}
                      title={`Remove ${share.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
