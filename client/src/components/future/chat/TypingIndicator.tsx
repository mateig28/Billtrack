import { useEffect, useState } from 'react';

const LINES = [
  { after: 0, text: 'Looking back through your numbers…' },
  { after: 7_000, text: 'Remembering how this one went…' },
  { after: 18_000, text: 'Still here. A good answer can take a little while.' },
  { after: 32_000, text: 'Nearly there. Future you types slowly.' },
];

export function TypingIndicator() {
  const [line, setLine] = useState(0);

  useEffect(() => {
    const timers = LINES.slice(1).map((l, i) => window.setTimeout(() => setLine(i + 1), l.after));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div aria-hidden="true" className="flex h-10 items-center gap-1.5 rounded-lg rounded-bl-sm border border-border bg-surface-2 px-4">
        {['', '[animation-delay:200ms]', '[animation-delay:400ms]'].map((delay) => (
          <span key={delay} className={`size-1.5 animate-pulse rounded-full bg-brand-soft ${delay}`} />
        ))}
      </div>
      <p className="text-caption text-text-3" aria-hidden="true">
        {LINES[line].text}
      </p>
      <p role="status" className="sr-only">
        Future you is typing.
      </p>
    </div>
  );
}
