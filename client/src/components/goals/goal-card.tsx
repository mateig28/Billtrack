import { DropdownMenu } from 'radix-ui';
import { ArrowDown, ArrowUp, CalendarDays, MoreHorizontal, PartyPopper, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Money } from '@/components/ui/money';
import { AskButton } from '@/components/future/chat/AskButton';
import { askAbout } from '@/lib/coach-questions';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { paceHint } from './pace';
import type { Goal } from './types';

interface GoalCardProps {
  goal: Goal;
  rank: number;
  isFirst: boolean;
  isLast: boolean;
  /** Plays the "just funded" animation once. */
  celebrate?: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddMoney: () => void;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
}

const menuItem =
  'flex h-11 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 text-sm text-text outline-none data-highlighted:bg-surface-3 [&_svg]:size-4 [&_svg]:text-text-3';

export function GoalCard({ goal, rank, isFirst, isLast, celebrate, onMoveUp, onMoveDown, onAddMoney, onEdit, onComplete, onDelete }: GoalCardProps) {
  const funded = goal.progressPercent >= 100;

  return (
    <article
      aria-label={`${goal.name} goal`}
      className={cn(
        'flex flex-col gap-4 rounded-lg border bg-surface p-4 transition-colors duration-(--dur) ease-vireo',
        funded ? 'border-positive/40' : 'border-border',
      )}
    >
      <div className="flex items-start gap-4">
        <div className={cn('relative', celebrate && 'motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-700')}>
          <ProgressRing
            value={goal.progressPercent}
            size={68}
            thickness={6}
            tone={funded ? 'positive' : 'brand'}
            label={`${goal.name}: ${goal.progressPercent}% saved`}
          >
            {funded ? (
              <PartyPopper className="size-6 text-positive" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <span className="tabular text-sm font-semibold text-text">{goal.progressPercent}%</span>
            )}
          </ProgressRing>
          {celebrate && (
            <span
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-positive motion-safe:animate-ping motion-reduce:hidden"
              style={{ animationIterationCount: 2 }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="tabular shrink-0 rounded-full bg-surface-3 px-1.5 py-0.5 text-xs font-semibold text-text-2" aria-label={`Priority ${rank}`}>
              #{rank}
            </span>
            <h3 className="truncate text-base font-semibold text-text">{goal.name}</h3>
          </div>
          <p className="text-sm text-text-3">
            <Money amount={goal.currentAmount} decimals={0} className="font-semibold text-text" /> of{' '}
            <Money amount={goal.targetAmount} decimals={0} />
          </p>
          {goal.deadline && (
            <p className="flex items-center gap-1 text-caption text-text-3">
              <CalendarDays className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              By {formatDate(goal.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          )}
        </div>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1 size-11" aria-label={`More actions for ${goal.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-48 rounded-md border border-border-strong bg-surface p-1 text-text shadow-float data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
            >
              <DropdownMenu.Item className={menuItem} onSelect={onEdit}>
                <Pencil /> Edit goal
              </DropdownMenu.Item>
              <DropdownMenu.Item className={menuItem} onSelect={onComplete}>
                <ShoppingBag /> Mark as bought
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-border" />
              <DropdownMenu.Item className={cn(menuItem, 'text-negative [&_svg]:text-negative')} onSelect={onDelete}>
                <Trash2 /> Delete goal
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <p className={cn('rounded-md px-3 py-2 text-sm', funded ? 'bg-positive/12 text-positive' : 'bg-surface-2 text-text-2')}>
        {paceHint(goal)}
      </p>
      {!funded && <AskButton question={askAbout.goal(goal.name)} label="Ask how to get there sooner" className="-my-2 -ml-3 self-start" />}

      <div className="flex items-center gap-2">
        {funded ? (
          <Button size="md" className="h-11 flex-1" onClick={onComplete}>
            <ShoppingBag /> Mark as bought
          </Button>
        ) : (
          <Button variant="secondary" size="md" className="h-11 flex-1" onClick={onAddMoney}>
            <Plus /> Add money
          </Button>
        )}
        {funded && (
          <Button variant="secondary" size="md" className="h-11" onClick={onAddMoney} aria-label={`Add money to ${goal.name}`}>
            <Plus />
          </Button>
        )}
        <div className="flex">
          <Button variant="ghost" size="icon-sm" className="size-11" disabled={isFirst} onClick={onMoveUp} aria-label={`Move ${goal.name} up`}>
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon-sm" className="size-11" disabled={isLast} onClick={onMoveDown} aria-label={`Move ${goal.name} down`}>
            <ArrowDown />
          </Button>
        </div>
      </div>
    </article>
  );
}
