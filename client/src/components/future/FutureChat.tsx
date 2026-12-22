import { useState } from 'react';
import { useIsTabletUp } from '@/hooks/use-media-query';
import { ChatCard } from './chat/ChatCard';
import { ChatPanel } from './chat/ChatPanel';
import { ChatSheet } from './chat/ChatSheet';
import { useFutureChat } from './chat/useFutureChat';

/** Talk to Future You: an inline panel from 768px up, a card that opens a full-screen chat on phones. */
export function FutureChat({ age }: { age: number }) {
  const chat = useFutureChat(age);
  const isTabletUp = useIsTabletUp();
  const [open, setOpen] = useState(false);

  if (isTabletUp) return <ChatPanel chat={chat} age={age} />;

  return (
    <>
      <ChatCard chat={chat} age={age} onOpen={() => setOpen(true)} />
      <ChatSheet open={open} onOpenChange={setOpen} chat={chat} age={age} />
    </>
  );
}
