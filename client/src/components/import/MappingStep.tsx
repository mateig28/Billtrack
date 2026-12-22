import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Info, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { ColumnMapping, DateFormat, DetectResult, ParsedFile } from './types';

interface MappingStepProps {
  file: ParsedFile;
  detected: DetectResult;
  busy: boolean;
  onBack: () => void;
  onConfirm: (mapping: ColumnMapping, dateFormat: DateFormat) => void;
}

const NONE = 'none';
type Mode = 'single' | 'split';

const DATE_FORMATS: { value: DateFormat; label: string; example: string }[] = [
  { value: 'DMY', label: 'Day / month / year', example: '31/12/2026' },
  { value: 'MDY', label: 'Month / day / year', example: '12/31/2026' },
  { value: 'YMD', label: 'Year / month / day', example: '2026-12-31' },
];

export function MappingStep({ file, detected, busy, onBack, onConfirm }: MappingStepProps) {
  const start = detected.mapping ?? {};
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>(start);
  const [mode, setMode] = useState<Mode>(start.amount === undefined && (start.debit !== undefined || start.credit !== undefined) ? 'split' : 'single');
  const [dateFormat, setDateFormat] = useState<DateFormat>(detected.dateFormat ?? 'DMY');
  const [tried, setTried] = useState(false);

  const sample = (i: number | undefined) => {
    if (i === undefined) return null;
    const row = file.rows.find((r) => (r[i] ?? '').trim() !== '');
    return row ? row[i] : null;
  };

  const set = (key: keyof ColumnMapping, value: string) =>
    setMapping((m) => ({ ...m, [key]: value === NONE ? undefined : Number(value) }));

  const missing = useMemo(() => {
    const out: string[] = [];
    if (mapping.date === undefined) out.push('date');
    if (mapping.description === undefined) out.push('description');
    if (mode === 'single' && mapping.amount === undefined) out.push('amount');
    if (mode === 'split' && (mapping.debit === undefined || mapping.credit === undefined)) out.push('money in and money out');
    return out;
  }, [mapping, mode]);

  const confirm = () => {
    setTried(true);
    if (missing.length) return;
    const final: ColumnMapping = { ...(mapping as ColumnMapping) };
    if (mode === 'single') {
      delete final.debit;
      delete final.credit;
    } else {
      delete final.amount;
    }
    onConfirm(final, dateFormat);
  };

  const known = detected.preset !== 'unknown' && detected.mapping;
  const Icon = detected.preset === 'ai' ? Wand2 : known ? CheckCircle2 : Info;

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3">
        <div className="flex items-start gap-3">
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', known ? 'bg-brand-tint text-brand-soft' : 'bg-caution/14 text-caution')}>
            <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="label-caps">We read this as</p>
            <p className="text-base font-semibold text-text">{detected.label}</p>
            <p className="inline-flex min-w-0 items-center gap-1.5 text-caption text-text-3">
              <FileText className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{file.name}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 tabular">{file.rows.length.toLocaleString('en')} rows</span>
            </p>
          </div>
        </div>
        {detected.aiError && (
          <p className="rounded-md bg-surface-2 px-3 py-2.5 text-sm text-text-2">
            Our AI helper is busy, so it couldn’t guess this layout. Pick the columns below — it takes ten seconds.
          </p>
        )}
      </Card>

      <Card className="gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-text">Check the columns</h2>
          <p className="text-sm text-text-2">{known ? 'We think these are right. Change anything that isn’t.' : 'Tell us which column holds what.'}</p>
        </div>

        <ColumnSelect
          label="Date"
          hint="We think this column is the date"
          headers={file.headers}
          value={mapping.date}
          example={sample(mapping.date)}
          onChange={(v) => set('date', v)}
          invalid={tried && mapping.date === undefined}
        />
        <ColumnSelect
          label="Description"
          hint="Where the shop or person’s name lives"
          headers={file.headers}
          value={mapping.description}
          example={sample(mapping.description)}
          onChange={(v) => set('description', v)}
          invalid={tried && mapping.description === undefined}
        />

        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium text-text">Amounts</span>
          <Segmented<Mode>
            label="How amounts are stored"
            value={mode}
            onChange={setMode}
            block
            options={[
              { value: 'single', label: 'One column (+/−)' },
              { value: 'split', label: 'Separate in & out' },
            ]}
          />
          {mode === 'single' ? (
            <ColumnSelect
              label="Amount"
              hint="Negative numbers are money out"
              headers={file.headers}
              value={mapping.amount}
              example={sample(mapping.amount)}
              onChange={(v) => set('amount', v)}
              invalid={tried && mapping.amount === undefined}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <ColumnSelect
                label="Money out"
                hint="Debit / paid out"
                headers={file.headers}
                value={mapping.debit}
                example={sample(mapping.debit)}
                onChange={(v) => set('debit', v)}
                invalid={tried && mapping.debit === undefined}
              />
              <ColumnSelect
                label="Money in"
                hint="Credit / paid in"
                headers={file.headers}
                value={mapping.credit}
                example={sample(mapping.credit)}
                onChange={(v) => set('credit', v)}
                invalid={tried && mapping.credit === undefined}
              />
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ColumnSelect
            label="Currency"
            hint="Optional"
            optional
            headers={file.headers}
            value={mapping.currency}
            example={sample(mapping.currency)}
            onChange={(v) => set('currency', v)}
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-text" id="import-date-format">
              Date format
            </label>
            <Select value={dateFormat} onValueChange={(v) => setDateFormat(v as DateFormat)}>
              <SelectTrigger aria-labelledby="import-date-format">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_FORMATS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label} <span className="text-text-3">· {f.example}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-caption text-text-3">Only matters for dates like 03/04/2026</span>
          </div>
        </div>

        {tried && missing.length > 0 && (
          <p role="alert" className="text-sm text-negative">
            Pick a column for {missing.join(', ')} to continue.
          </p>
        )}
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden="true" />
          Choose another file
        </Button>
        <Button onClick={confirm} loading={busy}>
          Looks right — continue
        </Button>
      </div>
    </div>
  );
}

interface ColumnSelectProps {
  label: string;
  hint: string;
  headers: string[];
  value: number | undefined;
  example: string | null;
  optional?: boolean;
  invalid?: boolean;
  onChange: (value: string) => void;
}

function ColumnSelect({ label, hint, headers, value, example, optional, invalid, onChange }: ColumnSelectProps) {
  const id = `col-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={id} className="text-sm font-medium text-text">
        {label}
      </label>
      <Select value={value === undefined ? NONE : String(value)} onValueChange={onChange}>
        <SelectTrigger aria-labelledby={id} aria-invalid={invalid || undefined}>
          <SelectValue placeholder="Pick a column" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{optional ? 'Not in this file' : 'Pick a column'}</SelectItem>
          {headers.map((h, i) => (
            <SelectItem key={i} value={String(i)}>
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="truncate text-caption text-text-3">
        {example ? (
          <>
            e.g. <span className="text-text-2">{example}</span>
          </>
        ) : (
          hint
        )}
      </span>
    </div>
  );
}
