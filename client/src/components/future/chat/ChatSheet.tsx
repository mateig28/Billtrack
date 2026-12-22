import { useEffect, useState } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Conversation } from './Conversation';
import { useNewConversation } from './NewConversation';
import type { FutureChatState } from './useFutureChat';

/** The part of the screen not covered by the keyboard (iOS doesn't resize fixed elements for it). */
function useVisibleViewport(active: boolean) {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => setBox({ top: viewport.offsetTop, height: viewport.height });
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [active]);
  return box;
}

interface ChatSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chat: FutureChatState;
  age: number;
}

/** Full-screen chat for phones. */
export function ChatSheet({ open, onOpenChange, chat, age }: ChatSheetProps) {
  const box = useVisibleViewport(open);
  const fresh = useNewConversation(chat);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          tabIndex={-1}
          // Don't pop the keyboard before the user has seen the chat.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          style={box ? { top: box.top, height: box.height } : undefined}
          className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-surface text-text outline-none duration-(--dur) data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4"
        >
          <header className="flex shrink-0 items-center gap-2 border-b border-border py-2 pr-2 pl-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="font-display-tight truncate text-xl leading-tight">You, at {age}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="truncate text-caption text-text-2">Talk to Future You</DialogPrimitive.Description>
            </div>
            {fresh.button(true)}
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close chat">
                <X />
              </Button>
            </DialogPrimitive.Close>
          </header>
          {fresh.bar}
          <Conversation footnote chat={chat} age={age} onLeave={() => onOpenChange(false)} footerClassName="pb-[max(0.75rem,env(safe-area-inset-bottom))]" />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
