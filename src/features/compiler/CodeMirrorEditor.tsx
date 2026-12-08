import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  defaultHighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export interface CodeMirrorEditorHandle {
  jumpToLine: (lineNumber: number) => void;
  focus: () => void;
}

interface CodeMirrorEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onCompileShortcut: () => void;
}

/**
 * Readable >=16px CodeMirror 6 LaTeX editor with sTeX syntax highlighting,
 * line numbers, Ctrl/Cmd+Enter compile shortcut, and jumpToLine support.
 */
export const CodeMirrorEditor = forwardRef<
  CodeMirrorEditorHandle,
  CodeMirrorEditorProps
>(function CodeMirrorEditor({ value, onChange, onCompileShortcut }, ref) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCompileRef = useRef(onCompileShortcut);

  onChangeRef.current = onChange;
  onCompileRef.current = onCompileShortcut;

  useImperativeHandle(ref, () => ({
    jumpToLine(lineNumber: number) {
      const view = viewRef.current;
      if (!view) return;
      const clamped = Math.max(
        1,
        Math.min(lineNumber, view.state.doc.lines),
      );
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: line.from, head: line.to },
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      });
      view.focus();
    },
    focus() {
      viewRef.current?.focus();
    },
  }));

  useEffect(() => {
    if (!hostRef.current) return;

    const readableTheme = EditorView.theme({
      '&': {
        backgroundColor: '#FAF8F5',
        color: '#000181',
        fontSize: '16px',
        fontFamily: 'var(--font-mono)',
        height: '100%',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'var(--font-mono)',
        lineHeight: '1.6',
      },
      '.cm-content': {
        padding: '12px 0',
        caretColor: '#006EE9',
      },
      '.cm-gutters': {
        backgroundColor: '#FAF8F5',
        color: '#000181',
        borderRight: '2px solid #000181',
        fontSize: '14px',
        minWidth: '42px',
      },
      '.cm-activeLine': {
        backgroundColor: '#D0FFA445',
      },
      '.cm-activeLineGutter': {
        backgroundColor: '#D0FFA4',
        color: '#000181',
        fontWeight: '700',
      },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: '#83E7FF !important',
      },
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        StreamLanguage.define(stex),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        EditorView.lineWrapping,
        readableTheme,
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onCompileRef.current();
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Initialize editor once; external value changes synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      data-testid="latex-codemirror-editor"
      className="h-[520px] w-full overflow-hidden border border-slate-300 bg-white"
    />
  );
});
