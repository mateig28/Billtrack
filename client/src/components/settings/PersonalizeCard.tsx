import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { futureAge } from '@/lib/age';
import { HOME_CARD_NAMES, listNames, TONE_NAMES } from '@/lib/personalize-copy';
import type { User } from '@/types';

/** What the setup answers changed, and the way back into it. */
export function PersonalizeCard({ user }: { user: User }) {
  const p = user.preferences;
  const facts: [string, string][] = p?.completedAt
    ? [
        ['Home starts with', listNames(p.homeLayout.slice(0, 3).map((c) => HOME_CARD_NAMES[c]))],
        ['Future You', `${TONE_NAMES[p.tone]}, age ${futureAge(user)}`],
      ]
    : [];
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Personalize Vireo</CardTitle>
        <CardDescription>Your situation, repeating money, goals, Home order and how Future You talks. Two minutes, change anything.</CardDescription>
      </div>
      {facts.length > 0 && (
        <dl className="flex flex-col gap-2 rounded-md bg-surface-2 px-4 py-3 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5">
              <dt className="text-text-3">{k}</dt>
              <dd className="font-medium text-text">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Button asChild variant="secondary" className="self-start">
        <Link to="/personalize">
          <SlidersHorizontal /> {facts.length ? 'Change my answers' : 'Start'}
        </Link>
      </Button>
    </Card>
  );
}
