import sanitizeHtml from 'sanitize-html';
import { marked } from 'marked';
import mammoth from 'mammoth';

const ALLOWED_TAGS = [
  'p',
  'h1',
  'h2',
  'h3',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'br',
  'hr',
  'a',
];

export function sanitizeRichHtml(dirtyHtml: string): string {
  const cleaned = sanitizeHtml(dirtyHtml || '', {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          href: attribs.href || '#',
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
    },
  });

  const trimmed = cleaned.trim();
  return trimmed.length > 0 ? trimmed : '<p></p>';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function plainTextToSafeHtml(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '<p></p>';
  }

  const blocks = normalized.split(/\n{2,}/);
  const html = blocks
    .map((block) => {
      const lines = block.split('\n').map((line) => escapeHtml(line));
      return `<p>${lines.join('<br />')}</p>`;
    })
    .join('');

  return sanitizeRichHtml(html);
}

export function markdownToSafeHtml(markdownText: string): string {
  const rendered = marked.parse(markdownText, {
    async: false,
    gfm: true,
    breaks: true,
  });
  return sanitizeRichHtml(typeof rendered === 'string' ? rendered : '');
}

export async function docxBufferToSafeHtml(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer });
  return sanitizeRichHtml(result.value || '');
}

export function extractPlainTextPreview(html: string): string {
  const plain = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
  return plain;
}

export function countWords(html: string): number {
  const plain = extractPlainTextPreview(html);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}
