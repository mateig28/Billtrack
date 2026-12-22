import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChartColumn, Pencil, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Composer } from './Composer';
import { Suggestions } from './Suggestions';
import { TypingIndicator } from './TypingIndicator';
import type { FutureChatState } from './useFutureChat';

export const FOOTNOTE = 'Educational, not financial advice.';

function Bubble({ role, speaker, children, muted }: { role: 'user' | 'model'; speaker: string; children: string; muted?: boolean }) {
  const mine = role === 'user';
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[88%] rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-text',
          mine ? 'rounded-br-sm border-brand-soft/30 bg-brand-tint' : 'rounded-bl-sm border-border bg-surface-2',
          muted && 'border-dashed',
        )}
      >
        <span className="sr-only">{speaker}: </span>
        {children}
      </div>
    </div>
  );
}

interface ConversationProps {
  chat: FutureChatState;
  age: number;
  /** Called when the user leaves through a fallback link (closes the phone sheet). */
  onLeave?: () => void;
  className?: string;
  /** Padding of the composer area, so the phone sheet can respect the home indicator. */
  footerClassName?: string;
  /** Only where the page's own disclaimer is out of sight (the full-screen sheet). */
  footnote?: boolean;
}

/** Scrollable messages with the input pinned underneath. Shared by the inline panel and the phone sheet. */
export function Conversation({ chat, age, onLeave, className, footerClassName, footnote }: ConversationProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const { messages, history, pending, failure, isEmpty, send } = chat;
  const futureYou = `You at ${age}`;

  const toBottom = () => {
    const el = scroller.current;
    // Scroll only the list; scrollIntoView would drag the whole page along.
    if (el) el.scrollTop = el.scrollHeight;
  };

  useLayoutEffect(() => {
    if (!isEmpty) toBottom();
  }, [isEmpty, messages.length, pending, failure, history]);

  // The list shrinks when the keyboard opens or the input grows: stay on the newest message.
  useEffect(() => {
    const el = scroller.current;
    if (!el || isEmpty) return;
    const observer = new ResizeObserver(toBottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isEmpty]);

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div ref={scroller} tabIndex={0} role="region" aria-label="Conversation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="flex flex-col gap-3">
          {history === 'failed' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 py-1 pr-1 pl-3">
              <p className="text-caption text-text-2">Couldn't load your earlier chat.</p>
              <Button variant="ghost" className="h-11" onClick={() => void chat.reload()}>
                <RotateCcw /> Reload
              </Button>
            </div>
          )}

          {history === 'loading' && isEmpty ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading your chat">
              <Skeleton className="h-10 w-2/3 self-end" />
              <Skeleton className="h-20 w-4/5" />
            </div>
          ) : isEmpty ? (
            <div className="flex flex-col gap-4">
              <Bubble role="model" speaker={futureYou}>
                {`Hey. It's you, at ${age}. I remember how this goes, and I have your numbers.\nAsk me anything about your money.`}
              </Bubble>
              <Suggestions onPick={send} />
            </div>
          ) : null}

          {messages.map((m) => (
            <Bubble key={m.id} role={m.role} speaker={m.role === 'user' ? 'You' : futureYou}>
              {m.content}
            </Bubble>
          ))}

          {pending && (
            <>
              <Bubble role="user" speaker="You">
                {pending}
              </Bubble>
              <TypingIndicator />
            </>
          )}

          {failure && (
            <>
              <Bubble role="user" speaker="You" muted>
                {failure.question}
              </Bubble>
              <div role="alert" className="flex flex-col gap-3 rounded-lg border border-border-strong bg-surface-2 p-3.5">
                <p className="text-sm text-text">{failure.message}</p>
                <div className="flex flex-wrap gap-2">
                  <Button className="h-11" onClick={() => send(failure.question)}>
                    <RotateCcw /> Retry
                  </Button>
                  <Button variant="secondary" className="h-11" onClick={() => chat.setDraft(failure.question)}>
                    <Pencil /> Edit question
                  </Button>
                </div>
                <div className="flex flex-col items-start border-t border-border pt-2">
                  <p className="text-caption text-text-3">Meanwhile, no AI needed:</p>
                  <Button asChild variant="link" className="h-11 px-0">
                    <Link to="/future?tab=what-if" onClick={onLeave}>
                      <SlidersHorizontal /> Play with the What-if sliders
                    </Link>
                  </Button>
                  <Button asChild variant="link" className="h-11 px-0">
                    <Link to="/reports" onClick={onLeave}>
                      <ChartColumn /> See where your money went
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {chat.announcement && `${futureYou}: ${chat.announcement}`}
      </p>

      <div className={cn('flex shrink-0 flex-col gap-2 border-t border-border px-4 pt-3 pb-3', footerClassName)}>
        {!isEmpty && <Suggestions layout="row" onPick={send} disabled={pending !== null} />}
        <Composer chat={chat} />
        {footnote && <p className="text-center text-xs text-text-3">{FOOTNOTE}</p>}
      </div>
    </div>
  );
}
