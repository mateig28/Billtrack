import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import api, { TOKEN_KEY, apiErrorMessage } from '@/lib/api';
import { aiProblem } from '@/lib/ai';

export const MAX_LENGTH = 500;

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: string;
}

type HistoryState = 'loading' | 'ready' | 'failed';

interface ChatFailure {
  question: string;
  message: string;
}

// A question still waiting for its answer. Kept outside React so switching tabs doesn't lose it.
let inflight: { token: string | null; question: string; request: Promise<ChatMessage[]> } | null = null;

function merge(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => x.createdAt.localeCompare(y.createdAt));
}

/** The conversation with Future You: history, the question in flight, what went wrong, and the draft. Loads once `active`. */
export function useFutureChat(active: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<HistoryState>('loading');
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [draft, setDraft] = useState('');
  const [clearing, setClearing] = useState(false);
  /** The newest answer only, so screen readers don't hear the whole history on load. */
  const [announcement, setAnnouncement] = useState('');
  const busy = useRef(false);

  const loadHistory = useCallback(async () => {
    setHistory('loading');
    try {
      const res = await api.get<{ messages: ChatMessage[] }>('/chat');
      setMessages((prev) => merge(res.data.messages, prev));
      setHistory('ready');
    } catch {
      setHistory('failed');
    }
  }, []);

  const follow = useCallback(async (question: string, request: Promise<ChatMessage[]>) => {
    busy.current = true;
    setPending(question);
    setFailure(null);
    setAnnouncement('');
    try {
      const added = await request;
      setMessages((prev) => merge(prev, added));
      setAnnouncement(added.find((m) => m.role === 'model')?.content ?? '');
    } catch (err) {
      setFailure({ question, message: aiProblem(err)?.message ?? apiErrorMessage(err) });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void loadHistory();
    if (inflight && !busy.current && inflight.token === localStorage.getItem(TOKEN_KEY)) void follow(inflight.question, inflight.request);
  }, [active, loadHistory, follow]);

  /** Ask a question. Returns false when nothing was sent (empty, or still waiting for an answer). */
  const send = useCallback(
    (text: string, age: number): boolean => {
      const question = text.trim().slice(0, MAX_LENGTH);
      if (!question || busy.current) return false;
      const request = api
        .post<{ messages: ChatMessage[] }>('/chat', { message: question, age: Math.min(120, Math.max(18, Math.round(age))) }, { timeout: 60_000 })
        .then((res) => res.data.messages);
      inflight = { token: localStorage.getItem(TOKEN_KEY), question, request };
      const done = () => {
        if (inflight?.request === request) inflight = null;
      };
      request.then(done, done);
      void follow(question, request);
      // A retried question shouldn't linger in the input after "Edit question".
      setDraft((current) => (current.trim() === question ? '' : current));
      return true;
    },
    [follow],
  );

  const reset = useCallback(async () => {
    setClearing(true);
    try {
      await api.delete('/chat');
      setMessages([]);
      setFailure(null);
      setAnnouncement('');
    } catch (err) {
      toast.error(apiErrorMessage(err, "Couldn't clear the chat. Try again."));
    } finally {
      setClearing(false);
    }
  }, []);

  return {
    messages,
    history,
    pending,
    failure,
    draft,
    setDraft,
    clearing,
    announcement,
    send,
    reset,
    reload: loadHistory,
    /** Nothing said yet and nothing on the way. */
    isEmpty: messages.length === 0 && !pending && !failure,
  };
}

export type FutureChatState = Omit<ReturnType<typeof useFutureChat>, 'send'> & { send: (text: string) => boolean };
