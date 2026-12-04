import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { db, type DocumentRow, type UserRecord } from './server/db.ts';
import {
  createSessionToken,
  requireAuth,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  countWords,
  docxBufferToSafeHtml,
  extractPlainTextPreview,
  markdownToSafeHtml,
  plainTextToSafeHtml,
  sanitizeRichHtml,
} from './server/sanitize.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.txt', '.md', '.docx']);

interface ShareView {
  userId: string;
  name: string;
  email: string;
  initials: string;
  accentColor: string;
  permission: 'viewer' | 'editor';
}

interface DocumentView {
  id: string;
  title: string;
  contentHtml: string;
  previewText: string;
  wordCount: number;
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
  isOwned: boolean;
  accessRole: 'owner' | 'editor' | 'viewer';
  owner: {
    id: string;
    name: string;
    email: string;
    initials: string;
    accentColor: string;
  };
  sharedWith: ShareView[];
}

const selectAllUsers = db.prepare(
  'SELECT id, name, email, role, initials, accent_color as accentColor FROM users ORDER BY name ASC',
);

const selectUserById = db.prepare(
  'SELECT id, name, email, role, initials, accent_color as accentColor FROM users WHERE id = ?',
);

const selectUserByEmail = db.prepare(
  'SELECT id, name, email, role, initials, accent_color as accentColor FROM users WHERE LOWER(email) = LOWER(?)',
);

const selectAccessibleDocuments = db.prepare(`
  SELECT d.*
  FROM documents d
  LEFT JOIN document_shares s
    ON s.document_id = d.id AND s.user_id = ?
  WHERE d.owner_id = ? OR s.user_id IS NOT NULL
  ORDER BY d.updated_at DESC
`);

const selectDocumentById = db.prepare('SELECT * FROM documents WHERE id = ?');

const selectShareForUser = db.prepare(
  'SELECT permission FROM document_shares WHERE document_id = ? AND user_id = ?',
);

const selectSharesForDocument = db.prepare(`
  SELECT
    u.id as userId,
    u.name as name,
    u.email as email,
    u.initials as initials,
    u.accent_color as accentColor,
    s.permission as permission
  FROM document_shares s
  JOIN users u ON u.id = s.user_id
  WHERE s.document_id = ?
  ORDER BY u.name ASC
`);

function getAccessRole(
  doc: DocumentRow,
  userId: string,
): 'owner' | 'editor' | 'viewer' | null {
  if (doc.owner_id === userId) {
    return 'owner';
  }
  const share = selectShareForUser.get(doc.id, userId) as
    | { permission: 'viewer' | 'editor' }
    | undefined;
  return share ? share.permission : null;
}

function buildDocumentView(
  doc: DocumentRow,
  currentUserId: string,
): DocumentView | null {
  const accessRole = getAccessRole(doc, currentUserId);
  if (!accessRole) return null;

  const owner = selectUserById.get(doc.owner_id) as UserRecord | undefined;
  if (!owner) return null;

  const sharedWith = selectSharesForDocument.all(doc.id) as ShareView[];
  const preview = extractPlainTextPreview(doc.content_html);

  return {
    id: doc.id,
    title: doc.title,
    contentHtml: doc.content_html,
    previewText: preview.slice(0, 140),
    wordCount: countWords(doc.content_html),
    sourceFileName: doc.source_file_name,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
    isOwned: accessRole === 'owner',
    accessRole,
    owner: {
      id: owner.id,
      name: owner.name,
      email: owner.email,
      initials: owner.initials,
      accentColor: owner.accentColor,
    },
    sharedWith,
  };
}

function normalizeTitle(rawTitle: unknown, fallback = 'Untitled Document'): string {
  if (typeof rawTitle !== 'string') return fallback;
  const cleaned = rawTitle.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 160);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/users', (_req, res) => {
    const users = selectAllUsers.all() as UserRecord[];
    res.json({ users });
  });

  app.post('/api/auth/session', (req, res) => {
    const requestedId =
      typeof req.body?.userId === 'string' && req.body.userId.trim()
        ? req.body.userId.trim()
        : 'user-maya';

    const user = selectUserById.get(requestedId) as UserRecord | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const token = createSessionToken(user.id);
    res.json({ user, token });
  });

  app.get('/api/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const rows = selectAccessibleDocuments.all(user.id, user.id) as DocumentRow[];
    const documents = rows
      .map((row) => buildDocumentView(row, user.id))
      .filter((doc): doc is DocumentView => doc !== null);

    res.json({ documents });
  });

  app.get('/api/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const docId = String(req.params.id || '');
    const row = selectDocumentById.get(docId) as DocumentRow | undefined;

    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const view = buildDocumentView(row, user.id);
    if (!view) {
      res.status(403).json({ error: 'You do not have access to this document.' });
      return;
    }

    res.json({ document: view });
  });

  app.post('/api/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const title = normalizeTitle(req.body?.title, 'Untitled Document');
    const contentHtml = sanitizeRichHtml(
      typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : '<p></p>',
    );
    const id = `doc-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `
      INSERT INTO documents (id, title, content_html, owner_id, source_file_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(id, title, contentHtml, user.id, null, now, now);

    const created = selectDocumentById.get(id) as DocumentRow;
    res.status(201).json({ document: buildDocumentView(created, user.id) });
  });

  app.put('/api/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const docId = String(req.params.id || '');
    const existing = selectDocumentById.get(docId) as DocumentRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const role = getAccessRole(existing, user.id);
    if (!role) {
      res.status(403).json({ error: 'You do not have access to this document.' });
      return;
    }
    if (role === 'viewer') {
      res.status(403).json({
        error: 'Viewers cannot modify this document. Request editor access from the owner.',
      });
      return;
    }

    const nextTitle =
      req.body?.title !== undefined
        ? normalizeTitle(req.body.title, existing.title)
        : existing.title;
    const nextHtml =
      typeof req.body?.contentHtml === 'string'
        ? sanitizeRichHtml(req.body.contentHtml)
        : existing.content_html;
    const now = new Date().toISOString();

    db.prepare(
      'UPDATE documents SET title = ?, content_html = ?, updated_at = ? WHERE id = ?',
    ).run(nextTitle, nextHtml, now, existing.id);

    const updated = selectDocumentById.get(existing.id) as DocumentRow;
    res.json({ document: buildDocumentView(updated, user.id) });
  });

  app.delete('/api/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const docId = String(req.params.id || '');
    const existing = selectDocumentById.get(docId) as DocumentRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (existing.owner_id !== user.id) {
      res.status(403).json({ error: 'Only the document owner can delete this document.' });
      return;
    }

    db.prepare('DELETE FROM documents WHERE id = ?').run(existing.id);
    res.json({ deletedId: existing.id });
  });

  app.post(
    '/api/documents/:id/shares',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const docId = String(req.params.id || '');
      const existing = selectDocumentById.get(docId) as DocumentRow | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (existing.owner_id !== user.id) {
        res
          .status(403)
          .json({ error: 'Only the document owner can manage sharing permissions.' });
        return;
      }

      const rawEmail =
        typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const permission =
        req.body?.permission === 'viewer' ? 'viewer' : 'editor';

      if (!rawEmail) {
        res.status(400).json({ error: 'Recipient email is required.' });
        return;
      }

      const targetUser = selectUserByEmail.get(rawEmail) as UserRecord | undefined;
      if (!targetUser) {
        res.status(404).json({
          error:
            'No workspace account found for that email. Try maya@folio.app, liam@folio.app, or clara@folio.app.',
        });
        return;
      }

      if (targetUser.id === existing.owner_id) {
        res.status(400).json({ error: 'You already own this document.' });
        return;
      }

      const shareId = `share-${crypto.randomUUID()}`;
      const now = new Date().toISOString();

      db.prepare(
        `
        INSERT INTO document_shares (id, document_id, user_id, permission, created_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(document_id, user_id)
        DO UPDATE SET permission = excluded.permission
      `,
      ).run(shareId, existing.id, targetUser.id, permission, now);

      const refreshed = selectDocumentById.get(existing.id) as DocumentRow;
      res.json({ document: buildDocumentView(refreshed, user.id) });
    },
  );

  app.delete(
    '/api/documents/:id/shares/:targetUserId',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const docId = String(req.params.id || '');
      const targetUserId = String(req.params.targetUserId || '');
      const existing = selectDocumentById.get(docId) as DocumentRow | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (existing.owner_id !== user.id) {
        res
          .status(403)
          .json({ error: 'Only the document owner can revoke access.' });
        return;
      }

      db.prepare(
        'DELETE FROM document_shares WHERE document_id = ? AND user_id = ?',
      ).run(existing.id, targetUserId);

      const refreshed = selectDocumentById.get(existing.id) as DocumentRow;
      res.json({ document: buildDocumentView(refreshed, user.id) });
    },
  );

  app.post(
    '/api/documents/upload',
    requireAuth,
    upload.single('file'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const user = req.currentUser!;
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'Please select a file to upload.' });
          return;
        }

        const safeFileName = path.basename(file.originalname || 'upload.txt');
        const ext = path.extname(safeFileName).toLowerCase();

        if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
          res.status(400).json({
            error:
              'Unsupported file type. Supported formats are .txt, .md, and .docx.',
          });
          return;
        }

        let importedHtml = '<p></p>';
        if (ext === '.txt') {
          importedHtml = plainTextToSafeHtml(file.buffer.toString('utf8'));
        } else if (ext === '.md') {
          importedHtml = markdownToSafeHtml(file.buffer.toString('utf8'));
        } else if (ext === '.docx') {
          importedHtml = await docxBufferToSafeHtml(file.buffer);
        }

        const mode = req.body?.mode === 'insert' ? 'insert' : 'create';
        const targetDocumentId =
          typeof req.body?.targetDocumentId === 'string'
            ? req.body.targetDocumentId.trim()
            : '';

        if (mode === 'insert' && targetDocumentId) {
          const target = selectDocumentById.get(targetDocumentId) as
            | DocumentRow
            | undefined;
          if (!target) {
            res.status(404).json({ error: 'Target document not found.' });
            return;
          }
          const role = getAccessRole(target, user.id);
          if (!role || role === 'viewer') {
            res.status(403).json({
              error: 'You need editor or owner access to insert into this draft.',
            });
            return;
          }

          const mergedHtml = sanitizeRichHtml(
            `${target.content_html}<hr />${importedHtml}`,
          );
          const now = new Date().toISOString();
          db.prepare(
            'UPDATE documents SET content_html = ?, updated_at = ? WHERE id = ?',
          ).run(mergedHtml, now, target.id);

          const updated = selectDocumentById.get(target.id) as DocumentRow;
          res.json({
            mode: 'insert',
            document: buildDocumentView(updated, user.id),
          });
          return;
        }

        const baseTitle = safeFileName.slice(
          0,
          Math.max(1, safeFileName.length - ext.length),
        );
        const title = normalizeTitle(baseTitle, 'Imported Document');
        const id = `doc-${crypto.randomUUID()}`;
        const now = new Date().toISOString();

        db.prepare(
          `
          INSERT INTO documents (id, title, content_html, owner_id, source_file_name, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        ).run(id, title, importedHtml, user.id, safeFileName, now, now);

        const created = selectDocumentById.get(id) as DocumentRow;
        res.status(201).json({
          mode: 'create',
          document: buildDocumentView(created, user.id),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: Response,
      next: NextFunction,
    ): void => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            error: 'File is too large. Maximum allowed upload size is 5 MB.',
          });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof Error) {
        console.error('Server error:', err.message);
        res.status(500).json({ error: 'Unable to process request.' });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio workspace running at http://localhost:${PORT}`);
  });
}

void startServer();
