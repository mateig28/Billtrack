import { useRef, useState, type DragEvent } from 'react';
import { AlertCircle, Download, FileUp, Lock, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { ParseProblem, parseCsvFile, parseCsvText } from './parse';
import type { ParsedFile } from './types';

interface UploadStepProps {
  isDemo: boolean;
  busy: boolean;
  onParsed: (file: ParsedFile) => void;
}

const SAMPLE_URL = '/api/demo/sample-statement.csv';

export function UploadStep({ isDemo, busy, onParsed }: UploadStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      onParsed(await parseCsvFile(file));
    } catch (err) {
      setError(err instanceof ParseProblem ? err.message : 'We couldn’t read that file. Try exporting it again as CSV.');
    }
  };

  const useSample = async () => {
    setError(null);
    setLoadingSample(true);
    try {
      const res = await api.get<string>('/demo/sample-statement.csv', { responseType: 'text' });
      onParsed(parseCsvText(res.data, 'alex-revolut-statement.csv'));
    } catch (err) {
      setError(err instanceof ParseProblem ? err.message : 'We couldn’t load the sample right now. Try again in a moment.');
    } finally {
      setLoadingSample(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!busy) void handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="flex flex-col gap-4">
      {isDemo && (
        <Card className="gap-3 border-brand-soft/30 bg-brand-tint">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-brand-soft">
              <Sparkles className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-semibold text-text">No statement handy? Borrow Alex’s.</p>
              <p className="text-sm text-text-2">A month of a student’s spending, exported from a bank app. Watch Vireo sort it in seconds.</p>
            </div>
          </div>
          <Button onClick={useSample} loading={loadingSample} disabled={busy} block>
            Use Alex’s sample statement
          </Button>
        </Card>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-10 text-center transition-colors duration-(--dur-fast) ease-vireo sm:py-14',
          dragging ? 'border-brand-soft bg-brand-tint' : 'border-border-strong bg-surface',
        )}
      >
        <span className="grid size-14 place-items-center rounded-full bg-surface-3 text-brand-soft">
          <FileUp className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1.5">
          <p className="font-display-tight text-xl text-text">Drop your statement here</p>
          <p className="max-w-sm text-sm text-text-2">
            A CSV export from your bank app. We sort every line, skip duplicates and leave out transfers.
          </p>
        </div>
        <Button variant={isDemo ? 'secondary' : 'primary'} onClick={() => inputRef.current?.click()} disabled={busy || loadingSample} loading={busy}>
          Choose a CSV file
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <p className="text-caption text-text-3">Up to 2,000 rows · .csv</p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-md border border-negative/40 bg-negative/10 px-3.5 py-3 text-sm text-text">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-negative" strokeWidth={1.75} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col gap-2 text-caption text-text-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          We never store the file. Only the transactions you keep are saved.
        </span>
        <a
          href={SAMPLE_URL}
          download="alex-revolut-statement.csv"
          className="inline-flex min-h-10 items-center gap-1.5 font-medium text-brand-soft underline-offset-4 hover:underline"
        >
          <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Download a sample CSV
        </a>
      </div>
    </div>
  );
}
