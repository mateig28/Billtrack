import { Conversation } from './Conversation';
import { useNewConversation } from './NewConversation';
import type { FutureChatState } from './useFutureChat';

/** Inline chat from tablet width up. */
export function ChatPanel({ chat, age }: { chat: FutureChatState; age: number }) {
  const fresh = useNewConversation(chat);

  return (
    <section aria-labelledby="future-chat-title" className="flex h-[min(38rem,75dvh)] min-h-112 flex-col overflow-hidden rounded-lg border border-border bg-surface text-text">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border py-3 pr-3 pl-5">
        <div className="min-w-0">
          <h2 id="future-chat-title" className="font-display-tight text-xl leading-tight">
            Talk to Future You
          </h2>
          <p className="text-caption text-text-2">You, at {age}. Answers come from your real numbers.</p>
        </div>
        {fresh.button(false)}
      </header>
      {fresh.bar}
      <Conversation chat={chat} age={age} />
    </section>
  );
}
