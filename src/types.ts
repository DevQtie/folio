export type SharePermission = 'viewer' | 'editor';
export type AccessRole = 'owner' | SharePermission;

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  accentColor: string;
}

export interface DocumentShare {
  userId: string;
  name: string;
  email: string;
  initials: string;
  accentColor: string;
  permission: SharePermission;
}

export interface DocumentItem {
  id: string;
  title: string;
  contentHtml: string;
  previewText: string;
  wordCount: number;
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
  isOwned: boolean;
  accessRole: AccessRole;
  owner: {
    id: string;
    name: string;
    email: string;
    initials: string;
    accentColor: string;
  };
  sharedWith: DocumentShare[];
}
