import { useCallback, useEffect, useState } from 'react';
import { BellRing, Share, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import api, { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { disablePush, enablePush, pushState, type PushState } from './push-client';

const GROUPS = [
  ['friends', 'Friends & splits', 'Requests, shared bills, settling up'],
  ['debts', 'Debts & reminders', 'Due dates and nudges, both ways'],
  ['payday', 'Payday & bills', 'Money landing, bills due tomorrow'],
  ['budgets', 'Budgets', 'At 80% and 100%'],
  ['wishlist', 'Wishlist', 'When something has cooled off'],
  ['challenges', 'Challenges', 'Progress, wins and badges'],
  ['weekly', 'Weekly recap', 'Sunday evening'],
  ['monthly', 'Monthly report', 'On the 1st'],
] as const;

type Group = (typeof GROUPS)[number][0];

interface Settings {
  prefs: { groups: Record<Group, boolean>; quiet: { enabled: boolean; from: string; to: string } };
  publicKey: string | null;
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center gap-3 rounded-md py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-text">{label}</span>
        {hint && <span className="text-caption text-text-3">{hint}</span>}
      </span>
      <span aria-hidden="true" className={cn('flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-(--dur-fast) ease-vireo', checked ? 'border-brand bg-brand' : 'border-border-strong bg-surface-3')}>
        <span className={cn('size-4.5 rounded-full transition-transform duration-(--dur-fast) ease-vireo', checked ? 'translate-x-5 bg-on-brand' : 'bg-text-3')} />
      </span>
    </button>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  on: 'Push is on for this device.',
  off: 'Get a buzz when a friend splits a bill, something is due or a budget runs low. Your browser will ask for permission next. You can switch it off here any time.',
  denied: 'Notifications are blocked for Vireo. Allow them in your browser’s site settings, then come back.',
  'ios-install': 'On iPhone and iPad (iOS 16.4 or newer), push works once Vireo is on your Home Screen.',
  unsupported: 'This browser can’t do push. Your inbox still catches everything.',
};

export function NotificationSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [state, setState] = useState<PushState | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<'toggle' | 'test' | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [{ data }, current] = await Promise.all([api.get<Settings>('/notifications/settings'), pushState().catch((): PushState => 'unsupported')]);
      setSettings(data);
      setState(current);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: { groups?: Partial<Record<Group, boolean>>; quiet?: Partial<Settings['prefs']['quiet']> }) => {
    if (!settings) return;
    const before = settings;
    setSettings({ ...settings, prefs: { groups: { ...settings.prefs.groups, ...patch.groups }, quiet: { ...settings.prefs.quiet, ...patch.quiet } } });
    try {
      await api.put('/notifications/settings', { ...patch, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    } catch (err) {
      setSettings(before);
      toast.error(apiErrorMessage(err, 'That didn’t save. Try again.'));
    }
  };

  const togglePush = async () => {
    setBusy('toggle');
    try {
      if (state === 'on') {
        await disablePush();
        setState('off');
      } else if (settings?.publicKey) {
        const next = await enablePush(settings.publicKey);
        setState(next);
        if (next === 'on') toast.success('Push is on. Try a test.');
      }
    } catch (err) {
      toast.error(err instanceof Error && !('isAxiosError' in err) ? err.message : apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async () => {
    setBusy('test');
    try {
      const { data } = await api.post<{ push: string }>('/notifications/test');
      if (data.push === 'sent') toast.success('Sent. It should pop up any second.');
      else toast.info('It’s in your inbox, but the push didn’t go through. Turn push off and on, then try again.');
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const { groups, quiet } = settings?.prefs ?? {};
  // Without server keys there is nothing to switch on.
  const available = Boolean(settings?.publicKey);

  return (
    <Card id="notifications">
      <div className="flex flex-col gap-1">
        <CardTitle>Notifications</CardTitle>
        <CardDescription>Your inbox gets everything. You choose what also buzzes your phone.</CardDescription>
      </div>

      {failed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-2">
          <span>Couldn’t load your notification settings.</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : !settings || !state || !groups || !quiet ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-4">
            <div className="flex items-start gap-3">
              {state === 'ios-install' ? (
                <Smartphone className="mt-0.5 size-5 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <BellRing className="mt-0.5 size-5 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
              )}
              <p className="text-sm text-text-2">{available || state === 'ios-install' ? PUSH_TEXT[state] : 'Push isn’t available right now. Your inbox still catches everything.'}</p>
            </div>
            {state === 'ios-install' && (
              <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-text-2">
                <li>Open Vireo in Safari.</li>
                <li>
                  Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share.
                </li>
                <li>Choose “Add to Home Screen”.</li>
                <li>Open Vireo from the new icon and come back here.</li>
              </ol>
            )}
            {available && (state === 'on' || state === 'off') && (
              <div className="flex flex-wrap gap-2">
                {state === 'off' ? (
                  <Button loading={busy === 'toggle'} onClick={togglePush}>
                    Turn on push
                  </Button>
                ) : (
                  <>
                    <Button variant="secondary" loading={busy === 'test'} onClick={sendTest}>
                      Send me a test notification
                    </Button>
                    <Button variant="ghost" loading={busy === 'toggle'} onClick={togglePush}>
                      Turn off
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          <fieldset className="flex flex-col">
            <legend className="label-caps mb-1.5">Push me about</legend>
            <div className="grid gap-x-6 md:grid-cols-2">
              {GROUPS.map(([key, label, hint]) => (
                <Toggle key={key} label={label} hint={hint} checked={groups[key]} onChange={(on) => void save({ groups: { [key]: on } })} />
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <Toggle label="Quiet hours" hint="Pushes wait until morning. The inbox still updates." checked={quiet.enabled} onChange={(on) => void save({ quiet: { enabled: on } })} />
            {quiet.enabled && (
              <div className="grid grid-cols-2 gap-3 md:max-w-sm">
                {(['from', 'to'] as const).map((edge) => (
                  <Field key={edge} label={edge === 'from' ? 'From' : 'Until'} htmlFor={`quiet-${edge}`}>
                    <Input
                      id={`quiet-${edge}`}
                      type="time"
                      defaultValue={quiet[edge]}
                      onBlur={(e) => {
                        if (e.target.value && e.target.value !== quiet[edge]) void save({ quiet: { [edge]: e.target.value } });
                      }}
                    />
                  </Field>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
