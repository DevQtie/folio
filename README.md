# Folio — Collaborative Document Workspace

A full-stack rich-text document editor and sharing workspace built with React, Tiptap, Express, and SQLite.

## Features

### 1. Document Creation & Rich-Text Editing
- Create new documents, rename drafts inline or from the sidebar, delete owned drafts, and save changes (`Save` button or `Cmd/Ctrl + S`).
- Browser-based rich-text editing powered by Tiptap supporting:
  - **Bold**, **Italic**, and **Underline**
  - Text hierarchy (**Normal text**, **Heading 1**, **Heading 2**, **Heading 3**)
  - **Bulleted lists** and **Numbered lists**
  - **Undo / Redo** history

### 2. File Upload & Import
- **Supported file types**: `.txt` (Plain Text), `.md` (Markdown), and `.docx` (Word Document), up to **5 MB** per upload.
- Uploaded files are parsed on the server (`marked` for Markdown, `mammoth` for `.docx`, paragraph wrapping for `.txt`), sanitized with `sanitize-html`, and can either:
  - Create a **new editable document** titled from the uploaded filename, or
  - Be **inserted into the currently open editable draft**.

### 3. Sharing & Access Control
- Built-in account switcher with three seeded workspace accounts (`maya@folio.app`, `liam@folio.app`, `clara@folio.app`) backed by server-signed Bearer tokens.
- Document owners can grant **Editor** (`Can edit`) or **Viewer** (`Can view`) access by email and revoke access at any time.
- Clear visual distinction between **Owned** documents and **Shared** documents (`All` / `Owned` / `Shared` filters, owner attribution, and read-only enforcement for viewers).

### 4. Persistence
- All users, documents, formatted HTML content, and sharing permissions are persisted in SQLite (`data/folio.db`).
- Documents, formatting, and shared access rules survive full page refreshes and server restarts.

## Running Locally

```bash
npm install
npm run dev
```

The Express + Vite server runs on `http://localhost:3000`.
