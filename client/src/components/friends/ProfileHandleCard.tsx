import { useState, type FormEvent } from 'react';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet } from '@/components/ui/sheet';
import api from '@/lib/api';
import { useAction, useLoad, type Me } from './api';
import { HandleInput } from './HandleForm';
import { MyCode } from './MyCode';

function Editor({ me, reload }: { me: Me; reload: () => void }) {
  const [handle, setHandle] = useState(me.handle ?? me.suggestion);
  const [showCode, setShowCode] = useState(false);
  const { busy, run } = useAction();
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run('handle', () => api.put('/social/handle', { handle }), 'Handle saved.').then(reload);
  };
  return (
    <>
      <form onSubmit={save} className="flex flex-col gap-3">
        <HandleInput value={handle} onChange={setHandle} current={me.handle} id="settings-handle" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy === 'handle'} disabled={handle.length < 3 || handle === me.handle}>
            Save handle
          </Button>
          <Button type="button" variant="secondary" onClick={() => setShowCode(true)}>
            <QrCode /> My code
          </Button>
        </div>
      </form>
      <Sheet open={showCode} onOpenChange={setShowCode} title="My code" description={me.handle ? `@${me.handle}` : undefined}>
        <MyCode me={me} onChange={reload} />
      </Sheet>
    </>
  );
}

/** Settings: handle, friend code, QR and invite link. */
export function ProfileHandleCard() {
  const { data, error, reload } = useLoad<Me>('/social/me');
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Profile & handle</CardTitle>
        <CardDescription>What friends see and how they add you. They never see your money.</CardDescription>
      </div>
      {data ? <Editor key={data.id} me={data} reload={reload} /> : error ? <p className="text-sm text-text-2">{error}</p> : <Skeleton className="h-28 w-full" />}
    </Card>
  );
}
