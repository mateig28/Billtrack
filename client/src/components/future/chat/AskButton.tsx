import { MessageCircle } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useChat } from './ChatProvider';

interface AskButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** Lands in the chat's input, ready to send. */
  question: string;
  label?: string;
}

/** "Ask Future You about this": opens the chat with the question filled in. */
export function AskButton({ question, label = 'Ask Future You', variant = 'ghost', size = 'sm', ...props }: AskButtonProps) {
  const { openChat, preload } = useChat();
  return (
    <Button variant={variant} size={size} onPointerEnter={preload} onFocus={preload} onClick={() => openChat({ prefill: question })} {...props}>
      <MessageCircle aria-hidden="true" /> {label}
    </Button>
  );
}
