import { useState } from 'react';
import { SquarePen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { FutureChatState } from './useFutureChat';

/** "New conversation" in two taps, so one stray thumb can't wipe the chat. */
export function useNewConversation(chat: FutureChatState) {
  const [confirming, setConfirming] = useState(false);
  const canStart = chat.messages.length > 0 && !chat.pending;

  // Don't let an old confirmation come back once the next answer lands.
  if (confirming && !canStart) setConfirming(false);

  const button = (iconOnly: boolean) => (
    <Button
      variant="ghost"
      size={iconOnly ? 'icon' : 'md'}
      className={iconOnly ? undefined : 'h-10 px-3'}
      disabled={!canStart}
      loading={chat.clearing}
      aria-label="New conversation"
      aria-expanded={confirming}
      onClick={() => setConfirming((v) => !v)}
    >
      <SquarePen />
      {!iconOnly && 'New conversation'}
    </Button>
  );

  const bar = confirming && canStart && (
    <div role="group" aria-label="Start a new conversation" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2 px-4 py-2">
      <p className="text-sm text-text-2">Start fresh? This clears the chat.</p>
      <div className="flex gap-2">
        <Button variant="ghost" className="h-10" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
        <Button
          variant="danger"
          className="h-10"
          onClick={() => {
            setConfirming(false);
            void chat.reset();
          }}
        >
          Clear
        </Button>
      </div>
    </div>
  );

  return { button, bar };
}
