import { Bot, Loader2, Send, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { queryVideoAssistant } from '../services/videoApi';
import type { ChatMessage, VideoAnalysisResult } from '../types/nemesis';
import { parseTimestampToSeconds } from '../utils/videoFrames';

interface AiAssistantProps {
  analysis: VideoAnalysisResult | null;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  onSeekTimestamp: (seconds: number) => void;
}

const EXAMPLE_PROMPTS = [
  'What happened in this video?',
  'Identify every vehicle and object with colours.',
  'What was the most unexpected event?',
  'Explain the complete sequence.',
  'Why was this event classified as unusual?',
  'Describe the complete video like a story.',
];

function renderInlineWithBold(text: string, keyPrefix: string) {
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((segment, i) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-slate-100">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${i}`}>{segment}</span>;
  });
}

function renderContentWithTimestamps(
  text: string,
  onSeekTimestamp: (seconds: number) => void
) {
  const regex = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
  const parts: Array<string | { ts: string; key: number }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    parts.push({ ts: match[1], key: keyCounter++ });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return parts.map((part, idx) => {
    if (typeof part === 'string') {
      return <span key={idx}>{renderInlineWithBold(part, `seg-${idx}`)}</span>;
    }
    return (
      <button
        key={`ts-${part.key}-${idx}`}
        type="button"
        onClick={() => onSeekTimestamp(parseTimestampToSeconds(part.ts))}
        className="mx-0.5 inline-flex items-center rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-cyan-200 hover:bg-cyan-500/25"
        title={`Jump video to ${part.ts}`}
      >
        {part.ts}
      </button>
    );
  });
}

export function AiAssistant({
  analysis,
  messages,
  onMessagesChange,
  onSeekTimestamp,
}: AiAssistantProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !analysis || isSending) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const res = await queryVideoAssistant({
        message: trimmed,
        history: nextHistory,
        analysis,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: res.reply,
        createdAt: new Date().toISOString(),
      };
      onMessagesChange([...nextHistory, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query the video assistant.');
    } finally {
      setIsSending(false);
    }
  };

  if (!analysis) {
    return (
      <div className="glass-surface flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-800/80 p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-cyan-300">
          <Bot className="h-6 w-6" />
        </div>
        <h3 className="font-display text-base font-semibold text-slate-100">
          AI Video Assistant Ready
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
          Upload and analyse a video first. Once processed, you can ask about objects, colours, interactions, timestamps, or the complete story grounded directly in the video evidence.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-surface flex h-[640px] flex-col overflow-hidden rounded-xl border border-slate-800/80">
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            NEMESIS-X Video Intelligence Assistant
          </h3>
          <p className="text-xs text-slate-400">
            Grounded Q&A over <span className="text-slate-200">{analysis.fileName}</span> · Click any cited timestamp to seek playback
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            disabled={isSending}
            onClick={() => onMessagesChange([])}
            className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Clear Thread
          </button>
        )}
      </div>

      {/* Starter Prompts */}
      <div className="border-b border-slate-800/60 bg-[#070B16]/70 px-5 py-3">
        <div className="mb-1.5 text-[11px] font-medium text-slate-400">
          Suggested Investigation Queries
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => sendQuestion(prompt)}
              className="rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Ask any question about objects, colours, interactions, unexpected events, or specific timestamps (e.g. &ldquo;What happened at 00:00:05?&rdquo;).
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'border border-cyan-500/30 bg-cyan-500/15 text-slate-100'
                    : 'border border-slate-800 bg-[#070B16] text-slate-200'
                }`}
              >
                {msg.role === 'assistant'
                  ? renderContentWithTimestamps(msg.content, onSeekTimestamp)
                  : msg.content}
              </div>

              {msg.role === 'user' && (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-start gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B16] px-4 py-3 text-xs text-slate-400">
              Inspecting video sequence and reasoning across evidence...
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 px-3.5 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-slate-800/80 bg-[#070B16] p-3.5"
      >
        <input
          type="text"
          value={input}
          disabled={isSending}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about objects, colours, timestamps (e.g., 00:00:05), or the complete story..."
          className="flex-1 rounded-lg border border-slate-800 bg-[#0C1222] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
}
