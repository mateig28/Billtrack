import { useEffect, useState } from 'react';
import { Copy, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';
import { copyText, inviteLink, shareText, useAction, type Me } from './api';
import { ConfirmButton } from './parts';

/** The QR code is drawn on demand, so the library only loads when someone opens it. */
function QrImage({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void import('qrcode')
      .then((qr) => qr.toDataURL(text, { width: 512, margin: 2 }))
      .then((url) => live && setSrc(url));
    return () => {
      live = false;
    };
  }, [text]);
  return src ? <img src={src} alt="QR code of your invite link" width={176} height={176} className="size-44 rounded-md" /> : <Skeleton className="size-44 rounded-md" />;
}

/** Friend code, invite link and QR: three ways for someone to add you. */
export function MyCode({ me, onChange }: { me: Me; onChange: () => void }) {
  const { showToast } = useToast();
  const { busy, run } = useAction();
  const link = inviteLink(me.code);
  const copy = async (text: string, what: string) => showToast((await copyText(text)) ? `${what} copied.` : 'Couldn’t copy. Press and hold to copy it.');

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <QrImage text={link} />
      <p className="text-sm text-text-2">Friends scan this, or type your code.</p>
      <button type="button" onClick={() => void copy(me.code, 'Code')} className="flex min-h-11 items-center gap-2 rounded-md px-3 outline-none hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring">
        <span className="tabular text-xl font-semibold tracking-wider text-text">{me.code}</span>
        <Copy className="size-4 text-text-3" aria-label="Copy code" />
      </button>
      <div className="flex w-full gap-2">
        <Button type="button" variant="secondary" className="flex-1 shrink" onClick={() => void copy(link, 'Invite link')}>
          <Copy /> Copy link
        </Button>
        <Button
          type="button"
          className="flex-1 shrink"
          onClick={() => void shareText(`Add me on Vireo: ${link}`).then((r) => r !== 'shared' && showToast(r === 'copied' ? 'Invite copied.' : 'Couldn’t share that.'))}
        >
          <Share2 /> Share
        </Button>
      </div>
      <ConfirmButton variant="ghost" size="sm" className="h-11" confirm="Old code will stop working. Tap again." loading={busy === 'code'} onConfirm={() => void run('code', () => api.post('/social/code/regenerate'), 'New code ready.').then(onChange)}>
        <RefreshCw /> New code
      </ConfirmButton>
    </div>
  );
}
