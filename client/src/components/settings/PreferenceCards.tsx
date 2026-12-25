import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { useTheme, type Theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiErrorMessage } from '@/lib/api';
import { CurrencyPicker } from './CurrencyPicker';

/** The two things people come here for most. Both save on tap. */
export function LookCard() {
  const { theme, setTheme } = useTheme();
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const changeCurrency = async (currency: string) => {
    setSaving(true);
    try {
      await updateProfile({ currency });
      showToast(`Amounts now show in ${currency}`);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t change the currency. Try again.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card id="currency" className="scroll-mt-20">
      <CardTitle>Theme and currency</CardTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Theme</span>
          <Segmented<Theme>
            block
            label="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'dark', label: <><Moon className="size-4" aria-hidden="true" /> Dark</> },
              { value: 'light', label: <><Sun className="size-4" aria-hidden="true" /> Light</> },
            ]}
          />
        </div>
        <Field label="Currency" htmlFor="pf-currency" hint="Changes how amounts are shown, not the amounts.">
          <CurrencyPicker id="pf-currency" value={user?.currency ?? 'EUR'} onChange={(c) => !saving && void changeCurrency(c)} />
        </Field>
      </div>
    </Card>
  );
}

type Cooldown = '24' | '48' | '72' | '168';
const COOLDOWN_COPY: Record<Cooldown, string> = {
  '24': 'One night’s sleep. Enough for most impulse buys.',
  '48': 'Two days. The sweet spot — most cravings fade by then.',
  '72': 'Three days. For the really tempting stuff.',
  '168': 'A full week. Maximum willpower mode.',
};

export function ImpulseGuardCard() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const current = String(user?.cooldownHours ?? 48) as Cooldown;
  const [value, setValue] = useState<Cooldown>(current in COOLDOWN_COPY ? current : '48');

  const onChange = async (next: Cooldown) => {
    const prev = value;
    setValue(next);
    setSaving(true);
    try {
      await updateProfile({ cooldownHours: Number(next) });
      showToast(next === '168' ? 'Cooldown set to 7 days' : `Cooldown set to ${next}h`);
    } catch (err) {
      setValue(prev);
      showToast(apiErrorMessage(err, "Couldn't change the cooldown. Try again."), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Impulse Guard cooldown</CardTitle>
        <CardDescription>How long a wishlist item waits before you can decide to buy it.</CardDescription>
      </div>
      <Segmented<Cooldown>
        block
        label="Impulse Guard cooldown"
        value={value}
        onChange={(v) => !saving && onChange(v)}
        options={[
          { value: '24', label: '24h' },
          { value: '48', label: '48h' },
          { value: '72', label: '72h' },
          { value: '168', label: '7 days' },
        ]}
      />
      <p className="text-caption text-text-3" aria-live="polite">{COOLDOWN_COPY[value]}</p>
    </Card>
  );
}
