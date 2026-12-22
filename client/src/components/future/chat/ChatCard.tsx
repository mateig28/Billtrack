import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Suggestions } from './Suggestions';
import type { FutureChatState } from './useFutureChat';

/** The compact phone entry point: a short intro, starter questions and a way in. */
export function ChatCard({ chat, age, onOpen }: { chat: FutureChatState; age: number; onOpen: () => void }) {
  const lastAnswer = [...chat.messages].reverse().find((m) => m.role === 'model');

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <h2 className="font-display-tight text-xl leading-tight">Talk to Future You</h2>
        <p className="text-sm text-text-2">Ask the {age}-year-old you. Answers come from your real numbers.</p>
      </div>

      {chat.pending ? (
        <p role="status" className="text-sm text-brand-soft">
          Future you is typing…
        </p>
      ) : (
        lastAnswer && (
          <p className="line-clamp-3 rounded-lg rounded-bl-sm border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text-2">
            {lastAnswer.content}
          </p>
        )
      )}

      <Suggestions
        disabled={chat.pending !== null}
        onPick={(question) => {
          chat.send(question);
          onOpen();
        }}
      />
      <Button block onClick={onOpen}>
        <MessageCircle /> {chat.messages.length || chat.pending || chat.failure ? 'Open the chat' : 'Ask your own question'}
      </Button>
    </Card>
  );
}
