import { useLayoutEffect, useRef } from 'react';
import { ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { MAX_LENGTH, type FutureChatState } from './useFutureChat';

const MAX_HEIGHT = 128;

export function Composer({ chat }: { chat: FutureChatState }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { draft, setDraft, pending, send } = chat;

  // Grow with the question, up to about five lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    if (draft) el.style.height = `${Math.min(el.scrollHeight + 2, MAX_HEIGHT)}px`;
  }, [draft]);

  const submit = () => {
    if (send(draft)) setDraft('');
  };

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Textarea
        ref={ref}
        rows={1}
        value={draft}
        maxLength={MAX_LENGTH}
        enterKeyHint="send"
        aria-label="Your question for Future You"
        placeholder="Ask future you…"
        className="h-11 min-h-11 flex-1 resize-none leading-6"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {draft.length > MAX_LENGTH - 80 && (
        <span className="tabular self-center text-caption text-text-3" aria-live="polite">
          {MAX_LENGTH - draft.length}
          <span className="sr-only"> characters left</span>
        </span>
      )}
      {/* preventDefault keeps the keyboard open on phones */}
      <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || pending !== null} onMouseDown={(e) => e.preventDefault()}>
        <ArrowUp />
      </Button>
    </form>
  );
}
