import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Segmented } from '@/components/ui/segmented';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';
import type { Category, Subcategory } from '@/types';

type Mode = { kind: 'idle' } | { kind: 'edit'; sub: Subcategory } | { kind: 'delete'; sub: Subcategory } | { kind: 'add' };

function CategoryRow({ cat, expanded, onToggle, onChanged }: { cat: Category; expanded: boolean; onToggle: () => void; onChanged: () => void }) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const panelId = `cat-panel-${cat.id}`;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      showToast(ok);
      setMode({ kind: 'idle' });
      setName('');
      onChanged();
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!name.trim()) return showToast('Give it a name first', 'error');
    run(() => api.post('/finance/subcategories', { name: name.trim(), categoryId: cat.id }), 'Subcategory added');
  };
  const rename = (sub: Subcategory) => {
    if (!name.trim()) return showToast('Give it a name first', 'error');
    run(() => api.put(`/finance/subcategories/${sub.id}`, { name: name.trim() }), 'Subcategory renamed');
  };
  const remove = (sub: Subcategory) => run(() => api.delete(`/finance/subcategories/${sub.id}`), 'Subcategory deleted');

  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full"
          style={{ background: categoryTint(cat.color), color: categoryColor(cat.color) }}
        >
          <CategoryIcon icon={cat.icon} size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-text">{cat.name}</span>
          <span className="text-caption text-text-3">
            {cat.subcategories.length} {cat.subcategories.length === 1 ? 'subcategory' : 'subcategories'}
          </span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-text-3 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
      </button>

      {expanded && (
        <div id={panelId} className="flex flex-col gap-1 pb-3 pl-12">
          {cat.subcategories.length === 0 && mode.kind !== 'add' && (
            <p className="py-1 text-caption text-text-3">No subcategories yet.</p>
          )}
          {cat.subcategories.map((sub) => {
            if (mode.kind === 'edit' && mode.sub.id === sub.id) {
              return (
                <div key={sub.id} className="flex items-center gap-1.5">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && rename(sub)}
                    aria-label={`New name for ${sub.name}`}
                    maxLength={50}
                    autoFocus
                    className="h-11"
                  />
                  <Button size="icon-sm" className="size-11" aria-label="Save name" loading={busy} onClick={() => rename(sub)}>
                    <Check />
                  </Button>
                  <Button size="icon-sm" variant="ghost" className="size-11" aria-label="Cancel" onClick={() => setMode({ kind: 'idle' })}>
                    <X />
                  </Button>
                </div>
              );
            }
            if (mode.kind === 'delete' && mode.sub.id === sub.id) {
              return (
                <div key={sub.id} className="flex flex-wrap items-center gap-2 rounded-md bg-surface-2 px-3 py-2">
                  <span className="flex-1 text-sm text-text">Delete “{sub.name}”?</span>
                  <Button size="sm" variant="danger" loading={busy} onClick={() => remove(sub)}>
                    Delete
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setMode({ kind: 'idle' })}>
                    Keep
                  </Button>
                </div>
              );
            }
            return (
              <div key={sub.id} className="group flex min-h-10 items-center gap-1 rounded-md pl-3 hover:bg-surface-2">
                <span className="flex-1 truncate text-sm text-text-2">{sub.name}</span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="size-11"
                  aria-label={`Rename ${sub.name}`}
                  onClick={() => {
                    setMode({ kind: 'edit', sub });
                    setName(sub.name);
                  }}
                >
                  <Pencil />
                </Button>
                <Button size="icon-sm" variant="ghost" className="size-11" aria-label={`Delete ${sub.name}`} onClick={() => setMode({ kind: 'delete', sub })}>
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          {mode.kind === 'add' ? (
            <div className="flex items-center gap-1.5">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && add()}
                placeholder="Subcategory name"
                aria-label={`New subcategory in ${cat.name}`}
                maxLength={50}
                autoFocus
                className="h-11"
              />
              <Button size="icon-sm" className="size-11" aria-label="Add subcategory" loading={busy} onClick={add}>
                <Check />
              </Button>
              <Button size="icon-sm" variant="ghost" className="size-11" aria-label="Cancel" onClick={() => setMode({ kind: 'idle' })}>
                <X />
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-11 w-fit text-brand-soft"
              onClick={() => {
                setMode({ kind: 'add' });
                setName('');
              }}
            >
              <Plus /> Add subcategory
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function CategoriesCard() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [type, setType] = useState<'expense' | 'income'>('expense');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<Category[]>('/finance/categories');
      setCategories(res.data);
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't load your categories."));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Categories</CardTitle>
        <CardDescription>Subcategories are yours alone — tweak them without affecting anyone else.</CardDescription>
      </div>
      <Segmented
        block
        label="Category type"
        value={type}
        onChange={(v) => {
          setType(v);
          setExpanded(null);
        }}
        options={[
          { value: 'expense', label: 'Spending' },
          { value: 'income', label: 'Income' },
        ]}
      />
      {error ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-text-2">{error}</p>
          <Button variant="secondary" size="sm" onClick={load}>
            <RotateCw /> Try again
          </Button>
        </div>
      ) : !categories ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <ul className="flex flex-col">
          {categories.filter((c) => c.type === type).map((cat) => (
            <CategoryRow
              key={cat.id}
              cat={cat}
              expanded={expanded === cat.id}
              onToggle={() => setExpanded(expanded === cat.id ? null : cat.id)}
              onChanged={load}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
