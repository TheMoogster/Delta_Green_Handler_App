import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from 'tiptap-markdown'
import { useEffect } from 'react'

interface Props {
  value: string
  onChange(markdown: string): void
  editable: boolean
  placeholder?: string
}

/**
 * WYSIWYG notes editor. Stores markdown.
 *
 * How round-tripping works:
 *   1. On mount / when `value` changes externally, we feed markdown into the
 *      editor with setContent().
 *   2. On edits, tiptap-markdown's storage exposes getMarkdown(); we call
 *      onChange with that.
 *
 * The `editable` prop is bound directly to Tiptap's editable state so Session
 * Mode becomes a clean read-only preview without swapping components.
 */
export default function NotesEditor({
  value,
  onChange,
  editable,
  placeholder
}: Props): React.ReactElement {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // We don't want Tiptap stealing Ctrl+B etc. in Session mode, but
        // StarterKit only defines them for editable editors, so this is safe.
      }),
      Markdown.configure({
        html: false, // never accept raw HTML from campaign.json
        breaks: true,
        tightLists: true
      })
    ],
    content: value || '',
    editable,
    editorProps: {
      attributes: {
        class:
          'notes-prose focus:outline-none min-h-[200px] max-w-none ' +
          (editable ? 'cursor-text' : 'cursor-default')
      }
    },
    onUpdate({ editor }) {
      // tiptap-markdown attaches a `markdown` storage with a getMarkdown() helper
      const md =
        (editor.storage as { markdown?: { getMarkdown(): string } }).markdown?.getMarkdown() ?? ''
      onChange(md)
    }
  })

  // Keep editor editable state in sync with the prop when the user flips modes.
  useEffect(() => {
    if (!editor) return
    editor.setEditable(editable)
  }, [editor, editable])

  // When switching scenes, replace the content without stacking undo history.
  useEffect(() => {
    if (!editor) return
    const current =
      (editor.storage as { markdown?: { getMarkdown(): string } }).markdown?.getMarkdown() ?? ''
    if (current === value) return
    editor.commands.setContent(value || '', { emitUpdate: false })
  }, [editor, value])

  return (
    <div className="relative">
      {editable && editor && (
        <Toolbar
          active={{
            bold: editor.isActive('bold'),
            italic: editor.isActive('italic'),
            strike: editor.isActive('strike'),
            code: editor.isActive('code'),
            bullet: editor.isActive('bulletList'),
            ordered: editor.isActive('orderedList'),
            h1: editor.isActive('heading', { level: 1 }),
            h2: editor.isActive('heading', { level: 2 }),
            h3: editor.isActive('heading', { level: 3 }),
            quote: editor.isActive('blockquote'),
            hr: false
          }}
          actions={{
            bold: () => editor.chain().focus().toggleBold().run(),
            italic: () => editor.chain().focus().toggleItalic().run(),
            strike: () => editor.chain().focus().toggleStrike().run(),
            code: () => editor.chain().focus().toggleCode().run(),
            bullet: () => editor.chain().focus().toggleBulletList().run(),
            ordered: () => editor.chain().focus().toggleOrderedList().run(),
            h1: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
            h2: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
            h3: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
            quote: () => editor.chain().focus().toggleBlockquote().run(),
            hr: () => editor.chain().focus().setHorizontalRule().run()
          }}
        />
      )}
      <EditorContent editor={editor} />
      {editable && !value && placeholder && (
        <p className="pointer-events-none absolute left-0 top-10 text-slate-600">
          {placeholder}
        </p>
      )}
    </div>
  )
}

interface ToolbarProps {
  active: Record<string, boolean>
  actions: Record<string, () => void>
}

function Toolbar({ active, actions }: ToolbarProps): React.ReactElement {
  const Btn = ({
    id,
    label
  }: {
    id: keyof typeof actions
    label: string
  }): React.ReactElement => (
    <button
      type="button"
      onClick={actions[id]}
      className={
        'rounded px-2 py-1 text-xs ' +
        (active[id]
          ? 'bg-amber-800 text-amber-100'
          : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100')
      }
    >
      {label}
    </button>
  )

  return (
    <div className="sticky top-0 z-10 mb-2 flex flex-wrap gap-1 border-b border-slate-800 bg-slate-900/80 py-1 backdrop-blur">
      <Btn id="h1" label="H1" />
      <Btn id="h2" label="H2" />
      <Btn id="h3" label="H3" />
      <span className="mx-1 w-px bg-slate-700" />
      <Btn id="bold" label="B" />
      <Btn id="italic" label="I" />
      <Btn id="strike" label="S" />
      <Btn id="code" label="`" />
      <span className="mx-1 w-px bg-slate-700" />
      <Btn id="bullet" label="• list" />
      <Btn id="ordered" label="1. list" />
      <Btn id="quote" label="❝" />
      <Btn id="hr" label="―" />
    </div>
  )
}
