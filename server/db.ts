import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  accentColor: string;
}

export interface DocumentRow {
  id: string;
  title: string;
  content_html: string;
  owner_id: string;
  source_file_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentShareRow {
  id: string;
  document_id: string;
  user_id: string;
  permission: 'viewer' | 'editor';
  created_at: string;
}

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'folio.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    initials TEXT NOT NULL,
    accent_color TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content_html TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_file_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS document_shares (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission TEXT NOT NULL CHECK(permission IN ('viewer', 'editor')),
    created_at TEXT NOT NULL,
    UNIQUE(document_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
  CREATE INDEX IF NOT EXISTS idx_shares_doc ON document_shares(document_id);
  CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id);
`);

function seedInitialData(): void {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email, role, initials, accent_color)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const seedUsers: UserRecord[] = [
    {
      id: 'user-maya',
      name: 'Maya Lin',
      email: 'maya@folio.app',
      role: 'Product Lead',
      initials: 'ML',
      accentColor: '#2563EB',
    },
    {
      id: 'user-liam',
      name: 'Liam Vance',
      email: 'liam@folio.app',
      role: 'Staff Engineer',
      initials: 'LV',
      accentColor: '#0D9488',
    },
    {
      id: 'user-clara',
      name: 'Clara Moreau',
      email: 'clara@folio.app',
      role: 'Design Director',
      initials: 'CM',
      accentColor: '#7C3AED',
    },
  ];

  for (const user of seedUsers) {
    insertUser.run(
      user.id,
      user.name,
      user.email,
      user.role,
      user.initials,
      user.accentColor,
    );
  }

  const countRow = db
    .prepare('SELECT COUNT(*) as count FROM documents')
    .get() as { count: number };

  if (countRow.count > 0) {
    return;
  }

  const now = Date.now();
  const iso = (offsetMinutes: number) =>
    new Date(now - offsetMinutes * 60_000).toISOString();

  const insertDoc = db.prepare(`
    INSERT INTO documents (id, title, content_html, owner_id, source_file_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertShare = db.prepare(`
    INSERT INTO document_shares (id, document_id, user_id, permission, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertDoc.run(
    'doc-q4-brief',
    'Q4 Architecture & Product Brief',
    [
      '<h1>Q4 Architecture &amp; Product Brief</h1>',
      '<p>This brief aligns engineering and design on our core workspace milestones for the upcoming release cycle. All deliverables focus on <strong>predictable persistence</strong>, <em>clean formatting fidelity</em>, and <u>explicit sharing boundaries</u>.</p>',
      '<h2>Core Objectives</h2>',
      '<ul>',
      '<li><p>Ship reliable rich-text editing with headings, inline emphasis, and structured lists.</p></li>',
      '<li><p>Support seamless import from <strong>.txt</strong>, <strong>.md</strong>, and <strong>.docx</strong> source files.</p></li>',
      '<li><p>Guarantee clear visual separation between owned drafts and shared team documents.</p></li>',
      '</ul>',
      '<h2>Review Sequence</h2>',
      '<ol>',
      '<li><p>Architecture sign-off with Staff Engineering.</p></li>',
      '<li><p>Editorial typography pass with Design.</p></li>',
      '<li><p>Final verification across refresh and multi-user handoff flows.</p></li>',
      '</ol>',
    ].join(''),
    'user-maya',
    null,
    iso(240),
    iso(18),
  );

  insertDoc.run(
    'doc-release-checklist',
    'Release Checklist — Desktop Sync',
    [
      '<h1>Release Checklist</h1>',
      '<p>Pre-flight verification steps before tagging the production candidate.</p>',
      '<h2>Engineering Sign-Off</h2>',
      '<ul>',
      '<li><p>Verify SQLite write-ahead logging under concurrent edits.</p></li>',
      '<li><p>Confirm HTML sanitization strips unsafe script attributes on import.</p></li>',
      '<li><p>Validate <u>editor vs. viewer</u> permission enforcement on save endpoints.</p></li>',
      '</ul>',
    ].join(''),
    'user-maya',
    null,
    iso(1440),
    iso(95),
  );

  insertDoc.run(
    'doc-api-notes',
    'API Persistence & Sharing Notes',
    [
      '<h1>API Persistence &amp; Sharing Notes</h1>',
      '<p>Working notes for the backend storage layer and access control checks. Feel free to add implementation questions below.</p>',
      '<h2>Access Rules</h2>',
      '<ul>',
      '<li><p><strong>Owner</strong>: Full read, write, rename, delete, and share management.</p></li>',
      '<li><p><strong>Editor</strong>: Read, rename, and save document content updates.</p></li>',
      '<li><p><strong>Viewer</strong>: Read-only access with editing controls locked.</p></li>',
      '</ul>',
      '<p><em>Next step:</em> Review upload size limits and Markdown list conversion edge cases.</p>',
    ].join(''),
    'user-liam',
    null,
    iso(720),
    iso(42),
  );

  insertDoc.run(
    'doc-type-spec',
    'Editorial Typography Guidelines',
    [
      '<h1>Editorial Typography Guidelines</h1>',
      '<p>Reference standards for document hierarchy, measure, and contrast across the reading surface.</p>',
      '<h2>Scale &amp; Measure</h2>',
      '<ol>',
      '<li><p>Keep body prose between <strong>65 and 75 characters</strong> per line for comfortable scanning.</p></li>',
      '<li><p>Use clear spacing above section headings rather than decorative dividers.</p></li>',
      '<li><p>Preserve <u>underlined</u> emphasis sparingly for key callouts.</p></li>',
      '</ol>',
    ].join(''),
    'user-clara',
    null,
    iso(2880),
    iso(180),
  );

  insertShare.run('share-1', 'doc-q4-brief', 'user-liam', 'editor', iso(200));
  insertShare.run('share-2', 'doc-api-notes', 'user-maya', 'editor', iso(600));
  insertShare.run('share-3', 'doc-type-spec', 'user-maya', 'viewer', iso(1500));
}

seedInitialData();
