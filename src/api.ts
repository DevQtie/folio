import type { DocumentItem, SharePermission, User } from './types.ts';

let activeToken = '';

export function setAuthToken(token: string): void {
  activeToken = token;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchUsers(): Promise<User[]> {
  const data = await apiFetch<{ users: User[] }>('/api/users');
  return data.users;
}

export async function startUserSession(
  userId?: string,
): Promise<{ user: User; token: string }> {
  const data = await apiFetch<{ user: User; token: string }>(
    '/api/auth/session',
    {
      method: 'POST',
      body: JSON.stringify(userId ? { userId } : {}),
    },
  );
  setAuthToken(data.token);
  return data;
}

export async function fetchDocuments(): Promise<DocumentItem[]> {
  const data = await apiFetch<{ documents: DocumentItem[] }>('/api/documents');
  return data.documents;
}

export async function fetchDocument(id: string): Promise<DocumentItem> {
  const data = await apiFetch<{ document: DocumentItem }>(
    `/api/documents/${encodeURIComponent(id)}`,
  );
  return data.document;
}

export async function createDocument(
  title: string,
  contentHtml = '<p></p>',
): Promise<DocumentItem> {
  const data = await apiFetch<{ document: DocumentItem }>('/api/documents', {
    method: 'POST',
    body: JSON.stringify({ title, contentHtml }),
  });
  return data.document;
}

export async function saveDocument(
  id: string,
  payload: { title?: string; contentHtml?: string },
): Promise<DocumentItem> {
  const data = await apiFetch<{ document: DocumentItem }>(
    `/api/documents/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
  return data.document;
}

export async function deleteDocument(id: string): Promise<void> {
  await apiFetch<{ deletedId: string }>(
    `/api/documents/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
}

export async function grantDocumentShare(
  documentId: string,
  email: string,
  permission: SharePermission,
): Promise<DocumentItem> {
  const data = await apiFetch<{ document: DocumentItem }>(
    `/api/documents/${encodeURIComponent(documentId)}/shares`,
    {
      method: 'POST',
      body: JSON.stringify({ email, permission }),
    },
  );
  return data.document;
}

export async function revokeDocumentShare(
  documentId: string,
  userId: string,
): Promise<DocumentItem> {
  const data = await apiFetch<{ document: DocumentItem }>(
    `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );
  return data.document;
}

export async function uploadDocumentFile(params: {
  file: File;
  mode: 'create' | 'insert';
  targetDocumentId?: string;
}): Promise<{ document: DocumentItem; mode: 'create' | 'insert' }> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('mode', params.mode);
  if (params.targetDocumentId) {
    formData.append('targetDocumentId', params.targetDocumentId);
  }

  return apiFetch<{ document: DocumentItem; mode: 'create' | 'insert' }>(
    '/api/documents/upload',
    {
      method: 'POST',
      body: formData,
    },
  );
}
