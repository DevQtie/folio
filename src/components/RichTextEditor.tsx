import { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';

interface RichTextEditorProps {
  documentId: string;
  initialHtml: string;
  externalRevision: number;
  editable: boolean;
  onChangeHtml: (html: string) => void;
}

type BlockStyle = 'paragraph' | 'h1' | 'h2' | 'h3';

export function RichTextEditor({
  documentId,
  initialHtml,
  externalRevision,
  editable,
  onChangeHtml,
}: RichTextEditorProps) {
  const [, setSelectionTick] = useState(0);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Underline,
    ],
    content: DOMPurify.sanitize(initialHtml),
    editable,
    onUpdate: ({ editor: activeEditor }) => {
      onChangeHtml(activeEditor.getHTML());
    },
    onSelectionUpdate: () => {
      setSelectionTick((prev) => prev + 1);
    },
    onTransaction: () => {
      setSelectionTick((prev) => prev + 1);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => {
    if (!editor) return;
    const safeHtml = DOMPurify.sanitize(initialHtml);
    const current = editor.getHTML();
    if (current !== safeHtml) {
      editor.commands.setContent(safeHtml, { emitUpdate: false });
    }
    // Reset only when switching documents or receiving an external replacement (e.g. file insert)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, externalRevision, editor]);

  if (!editor) {
    return (
      <div className="min-h-[520px] animate-pulse rounded-xl border border-slate-200 bg-white p-10">
        <div className="h-7 w-1/3 rounded bg-slate-100" />
        <div className="mt-4 h-4 w-5/6 rounded bg-slate-100" />
        <div className="mt-2 h-4 w-4/6 rounded bg-slate-100" />
      </div>
    );
  }

  const activeBlockStyle: BlockStyle = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : 'paragraph';

  const handleBlockStyleChange = (next: BlockStyle) => {
    if (!editable) return;
    const chain = editor.chain().focus();
    if (next === 'paragraph') {
      chain.setParagraph().run();
    } else if (next === 'h1') {
      chain.setHeading({ level: 1 }).run();
    } else if (next === 'h2') {
      chain.setHeading({ level: 2 }).run();
    } else {
      chain.setHeading({ level: 3 }).run();
    }
  };

  const toolbarBtnClass = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-40 ${
      active
        ? 'bg-blue-50 text-blue-700 font-semibold'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="block-style-select">
            Text style
          </label>
          <select
            id="block-style-select"
            value={activeBlockStyle}
            disabled={!editable}
            onChange={(e) => handleBlockStyleChange(e.target.value as BlockStyle)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="paragraph">Normal text</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
          </select>

          <div className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            disabled={!editable}
            onClick={() => editor.chain().focus().toggleBold().run()}
            aria-label="Bold"
            aria-pressed={editor.isActive('bold')}
            title="Bold (Ctrl+B)"
            className={toolbarBtnClass(editor.isActive('bold'))}
          >
            <Bold className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!editable}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            aria-label="Italic"
            aria-pressed={editor.isActive('italic')}
            title="Italic (Ctrl+I)"
            className={toolbarBtnClass(editor.isActive('italic'))}
          >
            <Italic className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!editable}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            aria-label="Underline"
            aria-pressed={editor.isActive('underline')}
            title="Underline (Ctrl+U)"
            className={toolbarBtnClass(editor.isActive('underline'))}
          >
            <UnderlineIcon className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            disabled={!editable}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            aria-label="Bulleted list"
            aria-pressed={editor.isActive('bulletList')}
            title="Bulleted list"
            className={toolbarBtnClass(editor.isActive('bulletList'))}
          >
            <List className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!editable}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            aria-label="Numbered list"
            aria-pressed={editor.isActive('orderedList')}
            title="Numbered list"
            className={toolbarBtnClass(editor.isActive('orderedList'))}
          >
            <ListOrdered className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            disabled={!editable || !editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
            aria-label="Undo"
            title="Undo"
            className={toolbarBtnClass(false)}
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!editable || !editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
            aria-label="Redo"
            title="Redo"
            className={toolbarBtnClass(false)}
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {!editable && (
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            View-only access
          </span>
        )}
      </div>

      <div className="folio-editor px-8 py-8 sm:px-14 sm:py-12">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
