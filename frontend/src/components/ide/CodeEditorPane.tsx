import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { ConfirmedError, SupportedCodeLanguage } from '../../api';
import { useIsMobile } from '../../hooks/useViewport';
import { registerOverlayBackHandler } from '../../utils/capacitorMobile';

interface CodeEditorPaneProps {
  value: string;
  onChange: (nextCode: string) => void;
  language: SupportedCodeLanguage;
  activeLine?: number | null;
  focusLine?: { line: number; seq: number } | null;
  confirmedErrors?: ConfirmedError[];
  readOnly?: boolean;
  isMobile?: boolean;
  onClear?: () => void;
  onQuickGenerate?: () => void;
}

const LazyMonacoEditor = lazy(() => import('@monaco-editor/react'));

const MONACO_LANGUAGE_MAP: Record<SupportedCodeLanguage, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
};

interface MonacoDecorationHandle {
  clear: () => void;
}

interface MonacoEditorInstance {
  getModel: () => unknown;
  createDecorationsCollection: (
    decorations: Array<{
      range: {
        startLineNumber: number;
        startColumn: number;
        endLineNumber: number;
        endColumn: number;
      };
      options: {
        isWholeLine?: boolean;
        className?: string;
        linesDecorationsClassName?: string;
      };
    }>
  ) => MonacoDecorationHandle;
  revealLineInCenterIfOutsideViewport: (lineNumber: number) => void;
  setPosition: (pos: { lineNumber: number; column: number }) => void;
  focus: () => void;
}

interface MonacoGlobalApi {
  editor: {
    setModelMarkers: (
      model: unknown,
      owner: string,
      markers: Array<{
        startLineNumber: number;
        startColumn: number;
        endLineNumber: number;
        endColumn: number;
        message: string;
        severity: number;
      }>
    ) => void;
  };
  MarkerSeverity: { Error: number };
}

function isBrowserDomAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.querySelector === 'function'
  );
}

export function CodeEditorPane({
  value,
  onChange,
  language,
  activeLine = null,
  focusLine = null,
  confirmedErrors = [],
  readOnly = false,
  isMobile,
  onClear,
  onQuickGenerate,
}: CodeEditorPaneProps) {
  const viewportIsMobile = useIsMobile();
  const isMobileMode = isMobile ?? viewportIsMobile;
  const [fullScreen, setFullScreen] = useState(false);
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const monacoRef = useRef<MonacoGlobalApi | null>(null);
  const decorationRef = useRef<MonacoDecorationHandle | null>(null);

  useEffect(() => {
    if (!fullScreen) return;
    return registerOverlayBackHandler(() => setFullScreen(false));
  }, [fullScreen]);

  const dismissSoftKeyboard = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (decorationRef.current) {
      decorationRef.current.clear();
      decorationRef.current = null;
    }

    if (activeLine && activeLine > 0) {
      decorationRef.current = editor.createDecorationsCollection([
        {
          range: {
            startLineNumber: activeLine,
            startColumn: 1,
            endLineNumber: activeLine,
            endColumn: 1,
          },
          options: {
            isWholeLine: true,
            className: 'dsa-monaco-active-line',
            linesDecorationsClassName: 'dsa-monaco-active-gutter',
          },
        },
      ]);
      editor.revealLineInCenterIfOutsideViewport(activeLine);
    }
  }, [activeLine, value]);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    if (!model) return;

    const markers = confirmedErrors.map((err) => ({
      startLineNumber: err.line,
      startColumn: 1,
      endLineNumber: err.line,
      endColumn: 120,
      message: err.message,
      severity: monaco.MarkerSeverity.Error,
    }));
    monaco.editor.setModelMarkers(model, 'dsa-vision-analyzer', markers);
  }, [confirmedErrors, value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !focusLine || focusLine.line <= 0) return;
    editor.revealLineInCenterIfOutsideViewport(focusLine.line);
    editor.setPosition({ lineNumber: focusLine.line, column: 1 });
    editor.focus();
  }, [focusLine]);

  const fallbackTextarea = (
    <textarea
      id="generator-code-input"
      aria-label="Algorithm Source Code"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={14}
      readOnly={readOnly}
      spellCheck={false}
      placeholder="Paste Python, JS, Java, C, or C++ code or pick a sample above..."
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '14px',
        borderRadius: 8,
        border: '1px solid #334155',
        backgroundColor: '#020617',
        color: '#f8fafc',
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        fontSize: '13px',
        lineHeight: 1.55,
        resize: 'vertical',
      }}
    />
  );

  if (!isBrowserDomAvailable()) {
    return fallbackTextarea;
  }

  return (
    <div
      style={{
        borderRadius: 10,
        border: '1px solid #334155',
        overflow: 'hidden',
        backgroundColor: '#020617',
      }}
    >
      <style>{`
        .dsa-monaco-active-line {
          background-color: rgba(99, 102, 241, 0.22) !important;
          border-left: 3px solid #818cf8;
        }
        .dsa-monaco-active-gutter {
          border-left: 3px solid #818cf8;
        }
      `}</style>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          padding: '6px 12px',
          backgroundColor: '#0f172a',
          borderBottom: '1px solid #1e293b',
          fontSize: '11px',
          color: '#94a3b8',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>IDE Editor · {language}</span>
          {activeLine ? (
            <span style={{ color: '#a5b4fc', fontWeight: 600 }}>
              Synced Line {activeLine}
            </span>
          ) : (
            <span>Ready</span>
          )}
        </div>

        {isMobileMode && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {!readOnly && value.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (onClear) {
                    onClear();
                  } else {
                    onChange('');
                  }
                }}
                style={{
                  minHeight: 32,
                  padding: '4px 9px',
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#1e293b',
                  color: '#cbd5e1',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullScreen((prev) => !prev)}
              style={{
                minHeight: 32,
                padding: '4px 9px',
                borderRadius: 6,
                border: '1px solid #334155',
                backgroundColor: fullScreen ? '#5B82FF' : '#1e293b',
                color: fullScreen ? '#080A0F' : '#cbd5e1',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {fullScreen ? 'Compact' : 'Full'}
            </button>
            <button
              type="button"
              onClick={() => {
                dismissSoftKeyboard();
                onQuickGenerate?.();
              }}
              style={{
                minHeight: 32,
                padding: '4px 10px',
                borderRadius: 6,
                border: '1px solid #5B82FF',
                backgroundColor: 'rgba(91, 130, 255, 0.2)',
                color: '#93B0FF',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {onQuickGenerate ? 'Done · Run' : 'Done'}
            </button>
          </div>
        )}
      </div>

      <Suspense fallback={fallbackTextarea}>
        <LazyMonacoEditor
          height={
            isMobileMode
              ? fullScreen
                ? 'min(70vh, 540px)'
                : 'clamp(240px, 42vh, 360px)'
              : 'clamp(230px, 38vh, 340px)'
          }
          language={MONACO_LANGUAGE_MAP[language]}
          theme="vs-dark"
          value={value}
          onChange={(nextValue) => onChange(nextValue ?? '')}
          onMount={(editor, monaco) => {
            editorRef.current = editor as unknown as MonacoEditorInstance;
            monacoRef.current = monaco as unknown as MonacoGlobalApi;
          }}
          options={{
            minimap: { enabled: false },
            folding: !isMobileMode,
            lineNumbers: 'on',
            lineNumbersMinChars: isMobileMode ? 3 : 5,
            glyphMargin: !isMobileMode,
            lineDecorationsWidth: isMobileMode ? 4 : 10,
            wordWrap: isMobileMode ? 'on' : 'off',
            hover: { enabled: isMobileMode ? 'off' : 'on' },
            quickSuggestions: !isMobileMode,
            parameterHints: { enabled: !isMobileMode },
            smoothScrolling: true,
            fontSize: isMobileMode ? 14 : 13,
            lineHeight: isMobileMode ? 22 : 20,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            readOnly,
            padding: { top: 10, bottom: 10 },
          }}
        />
      </Suspense>
    </div>
  );
}
