import { useState, type FormEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useChat } from '@/components/future/chat/ChatProvider';
import { Suggestions } from '@/components/future/chat/Suggestions';
import { MAX_LENGTH } from '@/components/future/chat/useFutureChat';
import { futureAge } from '@/lib/age';

/** The front door to Future You: ask here, get the answer in the chat. */
export function AskCard() {
  const { user } = useAuth();
  const { openChat, preload } = useChat();
  const [question, setQuestion] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ask = question.trim();
    setQuestion('');
    openChat(ask ? { ask } : {});
  };

  return (
    <section aria-labelledby="ask-title" className="flex flex-col gap-3 rounded-lg border border-brand-soft/40 bg-brand-tint p-4 sm:p-5" onPointerEnter={preload}>
      <div className="flex flex-col gap-0.5">
        <h2 id="ask-title" className="font-display-tight text-xl leading-tight text-text">
          Ask Future You
        </h2>
        <p className="text-sm text-text-2">You, at {futureAge(user)}, with your real numbers.</p>
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={question}
          maxLength={MAX_LENGTH}
          onChange={(e) => setQuestion(e.target.value)}
          onFocus={preload}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Ask Future You a question"
          placeholder="Can I afford a weekend away?"
          className="flex-1 bg-surface"
        />
        <Button type="submit" size="icon" aria-label="Ask">
          <ArrowUp />
        </Button>
      </form>
      <Suggestions limit={3} onPick={(ask) => openChat({ ask })} />
    </section>
  );
}
