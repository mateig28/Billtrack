import { createContext, lazy, Suspense, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { futureAge } from '@/lib/age';
import { useFutureChat } from './useFutureChat';

const loadSheet = () => import('./ChatSheet').then((m) => ({ default: m.ChatSheet }));
const ChatSheet = lazy(loadSheet);

interface OpenOptions {
  /** Put this in the input, ready to send or edit. */
  prefill?: string;
  /** Send this right away. */
  ask?: string;
  /** Talk to a different future self than the usual one (the age picked on the Future tab). */
  age?: number;
}

interface ChatContextValue {
  openChat: (options?: OpenOptions) => void;
  /** Fetch the chat's code ahead of a likely tap. */
  preload: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

/** One conversation with Future You for the whole app: any screen can open it. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const usualAge = futureAge(user);
  const [age, setAge] = useState(usualAge);
  const [open, setOpen] = useState(false);
  // Nothing is fetched until someone opens the chat.
  const [used, setUsed] = useState(false);
  const chat = useFutureChat(used);
  const { send, setDraft } = chat;

  const openChat = useCallback(
    ({ prefill, ask, age: picked }: OpenOptions = {}) => {
      const speaker = picked ?? usualAge;
      setAge(speaker);
      setUsed(true);
      setOpen(true);
      // Still answering the last one: keep the new question in the input instead of dropping it.
      if (ask && !send(ask, speaker)) setDraft(ask);
      if (prefill) setDraft(prefill);
    },
    [send, setDraft, usualAge],
  );
  const value = useMemo(() => ({ openChat, preload: () => void loadSheet() }), [openChat]);
  const spoken = useMemo(() => ({ ...chat, send: (text: string) => send(text, age) }), [chat, send, age]);

  return (
    <ChatContext.Provider value={value}>
      {children}
      {used && (
        <Suspense fallback={null}>
          <ChatSheet open={open} onOpenChange={setOpen} chat={spoken} age={age} />
        </Suspense>
      )}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat needs a ChatProvider above it');
  return value;
}
