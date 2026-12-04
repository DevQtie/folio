import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import type { DocumentItem } from '../types.ts';

interface UploadModalProps {
  activeDocument: DocumentItem | null;
  onClose: () => void;
  onUpload: (params: {
    file: File;
    mode: 'create' | 'insert';
    targetDocumentId?: string;
  }) => Promise<void>;
}

const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.docx'];

function isSupportedFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadModal({
  activeDocument,
  onClose,
  onUpload,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'create' | 'insert'>('create');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canInsertIntoActive = Boolean(
    activeDocument && activeDocument.accessRole !== 'viewer',
  );

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!isSupportedFile(file.name)) {
      setSelectedFile(null);
      setError(
        'Unsupported file type. Please choose a .txt, .md, or .docx file.',
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSelectedFile(null);
      setError('File exceeds the 5 MB upload limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePick(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setError(null);
    setUploading(true);
    try {
      await onUpload({
        file: selectedFile,
        mode,
        targetDocumentId:
          mode === 'insert' && activeDocument ? activeDocument.id : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="upload-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Import file
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Supported file types: <span className="font-mono text-slate-700">.txt</span>,{' '}
              <span className="font-mono text-slate-700">.md</span>, and{' '}
              <span className="font-mono text-slate-700">.docx</span> (max 5 MB).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
              dragging
                ? 'border-blue-600 bg-blue-50/50'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.docx"
              className="sr-only"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
            />

            {selectedFile ? (
              <div className="flex flex-col items-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-600">
                  <FileText className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  {selectedFile.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {formatFileSize(selectedFile.size)}
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 text-xs font-medium text-blue-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  Choose a different file
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-800">
                  Drop a file here, or browse from your computer
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Preserves headings, emphasis, and lists for .md and .docx files
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Select file
                </button>
              </div>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">
              Import destination
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                  mode === 'create'
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="upload-mode"
                  value="create"
                  checked={mode === 'create'}
                  onChange={() => setMode('create')}
                  className="mt-0.5 accent-blue-600"
                />
                <div>
                  <span className="block text-sm font-medium text-slate-900">
                    New document
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Create an editable draft titled from the file
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                  !canInsertIntoActive
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-50'
                    : mode === 'insert'
                      ? 'cursor-pointer border-blue-600 bg-blue-50/40'
                      : 'cursor-pointer border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="upload-mode"
                  value="insert"
                  disabled={!canInsertIntoActive}
                  checked={mode === 'insert'}
                  onChange={() => setMode('insert')}
                  className="mt-0.5 accent-blue-600"
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-slate-900">
                    Insert into current draft
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {canInsertIntoActive
                      ? activeDocument?.title
                      : 'Select an editable document first'}
                  </span>
                </div>
              </label>
            </div>
          </fieldset>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="h-9 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? 'Importing...' : 'Import file'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
