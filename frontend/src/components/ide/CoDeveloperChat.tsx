import { useState, type FormEvent } from 'react';
import {
  sendCoDeveloperMessage,
  type AssistantChatMessage,
  type AssistantStepContext,
  type CodeAnalysis,
  type SupportedCodeLanguage,
} from '../../api';

interface CoDeveloperChatProps {
  code: string;
  language: SupportedCodeLanguage;
  analysis: CodeAnalysis | null;
  currentStep?: AssistantStepContext;
  onJumpToLine?: (line: number) => void;
}

interface ChatEntry extends AssistantChatMessage {
  mode?: 'llm' | 'deterministic';
  referencedLines?: number[];
}

const QUICK_PROMPTS = [
  'Explain current step',
  'Analyze time & space complexity',
  'Find edge cases or bugs',
] as const;

export function CoDeveloperChat({
  code,
  language,
  analysis,
  currentStep,
  onJumpToLine,
}: CoDeveloperChatProps) {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const askQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    const userMsg: ChatEntry = { role: 'user', content: question };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const result = await sendCoDeveloperMessage({
        code,
        language,
        question,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        ...(analysis ? { analysis } : {}),
        ...(currentStep ? { currentStep } : {}),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: result.reply,
          mode: result.mode,
          referencedLines: result.referencedLines,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach Co-Developer.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(input);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void askQuestion(q)}
            style={{
              padding: '4px 8px',
              fontSize: '11px',
              fontWeight: 500,
              borderRadius: 6,
              border: '1px solid #334155',
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            {q}
          </button>
        ))}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 190,
          maxHeight: 260,
          overflowY: 'auto',
          padding: 10,
          borderRadius: 8,
          backgroundColor: '#020617',
          border: '1px solid #1e293b',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {messages.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: '12px', lineHeight: 1.5 }}>
            Ask about the current playback step{currentStep ? ` (Step ${currentStep.index + 1}, line ${currentStep.line})` : ''}, complexity, or edge cases.
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={`${msg.role}-${idx}`}
              style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '92%',
                padding: '8px 10px',
                borderRadius: 8,
                fontSize: '12px',
                lineHeight: 1.5,
                backgroundColor:
                  msg.role === 'user'
                    ? 'rgba(79, 70, 229, 0.28)'
                    : '#0f172a',
                border:
                  msg.role === 'user'
                    ? '1px solid rgba(99, 102, 241, 0.5)'
                    : '1px solid #334155',
                color: '#e2e8f0',
              }}
            >
              <div>{msg.content}</div>
              {msg.referencedLines && msg.referencedLines.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                  {msg.referencedLines.map((ln) => (
                    <button
                      key={ln}
                      type="button"
                      onClick={() => onJumpToLine?.(ln)}
                      style={{
                        padding: '1px 6px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: 4,
                        border: '1px solid rgba(129, 140, 248, 0.45)',
                        backgroundColor: 'rgba(99, 102, 241, 0.15)',
                        color: '#a5b4fc',
                        cursor: 'pointer',
                      }}
                    >
                      Line {ln}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {error && (
        <div role="alert" style={{ fontSize: '12px', color: '#fda4af' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 6 }}>
        <input
          aria-label="Ask AI Co-Developer"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this code or step..."
          style={{
            flex: 1,
            padding: '7px 10px',
            fontSize: '12px',
            borderRadius: 6,
            border: '1px solid #334155',
            backgroundColor: '#020617',
            color: '#f8fafc',
          }}
        />
        <button
          type="submit"
          disabled={sending || input.trim() === ''}
          style={{
            padding: '7px 12px',
            fontSize: '12px',
            fontWeight: 600,
            borderRadius: 6,
            border: '1px solid #4338ca',
            backgroundColor: '#4f46e5',
            color: '#ffffff',
            cursor: sending ? 'wait' : 'pointer',
          }}
        >
          {sending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}
