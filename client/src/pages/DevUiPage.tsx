import { useState } from 'react';
import { toast } from 'sonner';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ArrowDownLeft, ArrowUpRight, Camera, FileUp, Inbox, PiggyBank, Plus, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardLabel, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Money } from '@/components/ui/money';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { Chip } from '@/components/ui/chip';
import { Badge } from '@/components/ui/badge';
import { Sheet } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProgressRing } from '@/components/ui/progress-ring';
import { ProgressBar } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Logo } from '@/components/ui/logo';
import { PageHeader } from '@/components/ui/page-header';
import { ChartTooltip, chartAxis, chartColor } from '@/components/ui/chart';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';

const demoBars = [
  { month: 'Jul', spent: 312 },
  { month: 'Aug', spent: 428 },
  { month: 'Sep', spent: 365 },
  { month: 'Oct', spent: 401 },
  { month: 'Nov', spent: 287 },
  { month: 'Dec', spent: 344 },
];

const demoCategories = [
  { name: 'Food Delivery', icon: 'Bike', color: 'chart-3' },
  { name: 'Clothes & Sneakers', icon: 'Shirt', color: 'chart-6' },
  { name: 'Tech & Gaming', icon: 'Gamepad2', color: 'chart-1' },
  { name: 'Family Support', icon: 'HeartHandshake', color: 'chart-2' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="label-caps">{title}</h2>
      {children}
    </section>
  );
}

/** Hidden component gallery for QA and screenshots. Not linked from the nav. */
export default function DevUiPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [chips, setChips] = useState<string[]>(['Food Delivery']);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <div className="min-h-dvh bg-bg text-text">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-5 py-8 lg:px-10 lg:py-12">
        <PageHeader
          eyebrow="Design system"
          title="Vireo UI kit"
          description="Every core component in one place. Flip the theme to check both."
          actions={<ThemeToggle />}
        />

        <Section title="Logo">
          <div className="flex flex-wrap items-end gap-8">
            <Logo variant="mark" className="h-10" />
            <Logo variant="lockup" className="h-10" />
            <Logo variant="stacked" className="h-28" />
          </div>
        </Section>

        <Section title="Typography & money">
          <div className="flex flex-col gap-2">
            <span className="label-caps">Balance</span>
            <Money amount={1284.5} countUp display className="text-4xl" />
            <div className="flex flex-wrap gap-6 text-lg">
              <Money amount={450} kind="income" />
              <Money amount={23.9} kind="expense" />
              <Money amount={120} kind="savings" />
              <Money amount={-48.2} warn />
            </div>
            <p className="max-w-prose text-sm text-text-2">
              Expenses stay in ink with a minus sign. Red-ish only shows up when something is genuinely off.
            </p>
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>
              <Plus /> Add money
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Delete</Button>
            <Button variant="link">A link</Button>
            <Button
              loading={loading}
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 1500);
              }}
            >
              Click to load
            </Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" variant="secondary" aria-label="Snap a receipt">
              <Camera />
            </Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Cards & stats">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Money in" icon={ArrowDownLeft} value={<Money amount={450} kind="income" decimals={0} />} hint="This month" />
            <StatCard label="Money out" icon={ArrowUpRight} value={<Money amount={312.4} kind="expense" decimals={0} />} hint="−12% vs Nov" />
            <StatCard label="Saved" icon={PiggyBank} value={<Money amount={120} kind="savings" decimals={0} />} />
            <StatCard label="Loading" icon={Wallet} value="" loading />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-1">
                  <CardLabel>Goal</CardLabel>
                  <CardTitle>Laptop for uni</CardTitle>
                  <CardDescription>€380 of €900 · about 5 months to go</CardDescription>
                </div>
                <ProgressRing value={42} label="Laptop goal progress">
                  <span className="text-caption font-semibold">42%</span>
                </ProgressRing>
              </CardHeader>
              <CardContent>
                <ProgressBar value={42} />
              </CardContent>
              <CardFooter>
                <Button size="sm" variant="secondary">
                  Add to goal
                </Button>
                <Badge tone="positive">On track</Badge>
              </CardFooter>
            </Card>
            <Card interactive>
              <CardLabel>Categories</CardLabel>
              <div className="flex flex-col gap-2">
                {demoCategories.map((c) => (
                  <div key={c.name} className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-md" style={{ background: categoryTint(c.color), color: categoryColor(c.color) }}>
                      <CategoryIcon icon={c.icon} size={18} />
                    </span>
                    <span className="flex-1 text-sm">{c.name}</span>
                    <Money amount={42.5} kind="expense" className="text-sm" />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </Section>

        <Section title="Badges & progress">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="brand">
              <Sparkles /> AI
            </Badge>
            <Badge tone="positive">On track</Badge>
            <Badge tone="caution">Tight</Badge>
            <Badge tone="negative">Over budget</Badge>
            <Badge tone="outline">Snapped</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <ProgressRing value={25} size={56} tone="positive" label="25%" />
            <ProgressRing value={85} size={56} tone="caution" label="85%" />
            <ProgressRing value={100} size={56} tone="negative" label="100%" />
            <div className="flex min-w-48 flex-1 flex-col gap-3">
              <ProgressBar value={35} tone="positive" />
              <ProgressBar value={85} tone="caution" />
              <ProgressBar value={100} tone="negative" />
            </div>
          </div>
        </Section>

        <Section title="Inputs">
          <div className="grid gap-4 lg:grid-cols-2">
            <Field label="Merchant" htmlFor="dev-merchant" hint="We'll remember the category next time.">
              <Input id="dev-merchant" placeholder="e.g. QuickBite" />
            </Field>
            <Field label="Amount" htmlFor="dev-amount" error="Amount must be more than zero">
              <Input id="dev-amount" inputMode="decimal" placeholder="0.00" aria-invalid />
            </Field>
            <Field label="Category">
              <Select defaultValue="Food Delivery">
                <SelectTrigger>
                  <SelectValue placeholder="Pick a category" />
                </SelectTrigger>
                <SelectContent>
                  {demoCategories.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      <CategoryIcon icon={c.icon} size={16} /> {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Note" htmlFor="dev-note">
              <Textarea id="dev-note" placeholder="Anything worth remembering?" />
            </Field>
          </div>
          <div className="flex flex-col gap-3">
            <Segmented
              label="Period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
                { value: 'year', label: 'Year' },
              ]}
            />
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {demoCategories.map((c) => (
                <Chip
                  key={c.name}
                  selected={chips.includes(c.name)}
                  icon={<CategoryIcon icon={c.icon} size={16} />}
                  onClick={() => setChips((s) => (s.includes(c.name) ? s.filter((x) => x !== c.name) : [...s, c.name]))}
                >
                  {c.name}
                </Chip>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Tabs">
          <Tabs defaultValue="transactions">
            <TabsList>
              <TabsTrigger value="transactions">Transactions</TabsTrigger>
              <TabsTrigger value="recurring">Recurring</TabsTrigger>
              <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
            </TabsList>
            <TabsContent value="transactions" className="text-sm text-text-2">
              Every euro in and out, grouped by day.
            </TabsContent>
            <TabsContent value="recurring" className="text-sm text-text-2">
              Money that logs itself.
            </TabsContent>
            <TabsContent value="subscriptions" className="text-sm text-text-2">
              The quiet monthly leaks.
            </TabsContent>
          </Tabs>
        </Section>

        <Section title="Sheet & toast">
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setSheetOpen(true)}>
              Open sheet
            </Button>
            <Button variant="secondary" onClick={() => toast.success('Saved. Future you just smiled.')}>
              Success toast
            </Button>
            <Button variant="secondary" onClick={() => toast.error("Couldn't reach the server. Try again in a moment.")}>
              Error toast
            </Button>
          </div>
          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Add money"
            description="How do you want to log it?"
            footer={
              <Button block variant="secondary" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
            }
          >
            <div className="flex flex-col gap-2">
              {[
                { icon: Plus, label: 'Add manually', hint: 'Ten seconds, tops' },
                { icon: Camera, label: 'Snap a receipt', hint: 'We read it for you' },
                { icon: FileUp, label: 'Import a statement', hint: 'CSV from your bank' },
              ].map(({ icon: Icon, label, hint }) => (
                <button key={label} type="button" className="flex items-center gap-3 rounded-md border border-border bg-surface-2 p-3 text-left hover:bg-surface-3">
                  <span className="grid size-10 place-items-center rounded-md bg-brand-tint text-brand-soft">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">{label}</span>
                    <span className="text-caption text-text-3">{hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </Sheet>
        </Section>

        <Section title="Chart">
          <Card>
            <CardLabel>Spending by month</CardLabel>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={demoBars} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="month" {...chartAxis} />
                  <Tooltip cursor={{ fill: 'var(--surface-3)' }} content={<ChartTooltip />} />
                  <Bar dataKey="spent" name="Spent" fill={chartColor(0)} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </Section>

        <Section title="Empty, loading, avatar">
          <EmptyState
            icon={Inbox}
            title="Nothing here yet"
            description="Snap a receipt or import a statement — we'll do the typing."
            action={<Button size="sm">Add your first one</Button>}
          />
          <div className="flex items-center gap-4">
            <Avatar name="Alex Rivera" size="sm" />
            <Avatar name="Alex Rivera" />
            <Avatar name="alex_r" size="lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
