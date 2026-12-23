import { useCallback, useEffect, useRef, useState } from 'react';
import { History } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { aiProblem } from '@/lib/ai';
import { Stepper } from '@/components/import/Stepper';
import { UploadStep } from '@/components/import/UploadStep';
import { MappingStep } from '@/components/import/MappingStep';
import { ReviewStep } from '@/components/import/ReviewStep';
import { SuccessStep } from '@/components/import/SuccessStep';
import { ImportHistory } from '@/components/import/ImportHistory';
import { WorkingCard } from '@/components/import/WorkingCard';
import {
  fallbackCategory,
  merchantSlot,
  tidyName,
  type CategorizeResult,
  type ColumnMapping,
  type CommitResult,
  type DateFormat,
  type DetectResult,
  type ImportBatch,
  type ImportCategory,
  type ParsedFile,
  type PreviewResult,
  type ReviewRow,
  type Suggestion,
} from '@/components/import/types';

type Step = 'upload' | 'detecting' | 'mapping' | 'reading' | 'sorting' | 'review' | 'done';

const STEP_INDEX: Record<Step, number> = { upload: 0, detecting: 0, mapping: 1, reading: 2, sorting: 2, review: 2, done: 3 };

const SORTING_LINES = [
  'Telling coffee from rent…',
  'Spotting your regular spots…',
  'Cleaning up messy shop names…',
  'Matching merchants to categories…',
  'Double-checking the tricky ones…',
];

export default function ImportPage() {
  const { isDemo } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [detected, setDetected] = useState<DetectResult | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [suggested, setSuggested] = useState<Map<string, string>>(new Map());
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [categories, setCategories] = useState<ImportCategory[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<CommitResult | null>(null);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [batches, setBatches] = useState<ImportBatch[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const sortAbort = useRef<AbortController | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    setHistoryError(null);
    try {
      const res = await api.get<ImportBatch[]>('/import/batches');
      setBatches(res.data);
    } catch (err) {
      setHistoryError(apiErrorMessage(err, 'We couldn’t load your past imports.'));
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.get<ImportCategory[]>('/finance/categories');
      setCategories(res.data);
      return res.data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    void loadCategories();
    return () => sortAbort.current?.abort();
  }, [loadHistory, loadCategories]);

  const go = (next: Step) => {
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reset = () => {
    sortAbort.current?.abort();
    setFile(null);
    setDetected(null);
    setPreview(null);
    setRows([]);
    setResult(null);
    setAiNote(null);
    go('upload');
  };

  // 1 → 2: work out the layout
  const onParsed = async (parsed: ParsedFile) => {
    setFile(parsed);
    go('detecting');
    try {
      const res = await api.post<DetectResult>('/import/detect', { headers: parsed.headers, rows: parsed.rows.slice(0, 5) }, { timeout: 45_000 });
      setDetected(res.data);
    } catch (err) {
      const ai = aiProblem(err);
      setDetected({
        preset: 'unknown',
        label: 'Pick the columns yourself',
        mapping: null,
        dateFormat: 'DMY',
        aiUsed: false,
        aiError: ai ?? { code: 'AI_UNAVAILABLE', message: apiErrorMessage(err) },
      });
    }
    go('mapping');
  };

  // 2 → 3: clean the rows, flag duplicates, then sort them into categories
  const onConfirmMapping = async (mapping: ColumnMapping, dateFormat: DateFormat) => {
    if (!file) return;
    go('reading');
    let pv: PreviewResult;
    try {
      const res = await api.post<PreviewResult>('/import/preview', { rows: file.rows, mapping, dateFormat }, { timeout: 30_000 });
      pv = res.data;
    } catch (err) {
      showToast(apiErrorMessage(err, 'We couldn’t read that file with these columns. Check them and try again.'), 'error');
      go('mapping');
      return;
    }
    setPreview(pv);

    const cats = categories.length ? categories : ((await loadCategories()) ?? []);
    const importable = pv.rows.filter((r) => !r.duplicate && !r.isTransfer);
    const bySlot = new Map<string, { merchantKey: string; type: 'income' | 'expense'; samples: string[] }>();
    for (const r of importable) {
      const slot = merchantSlot(r);
      const item = bySlot.get(slot) ?? { merchantKey: r.merchantKey, type: r.type, samples: [] };
      if (item.samples.length < 3 && !item.samples.includes(r.description)) item.samples.push(r.description.slice(0, 200));
      bySlot.set(slot, item);
    }

    let cat: CategorizeResult = { suggestions: [], aiUsed: false, aiError: null };
    let note: string | null = null;
    if (bySlot.size > 0) {
      go('sorting');
      const ctrl = new AbortController();
      sortAbort.current = ctrl;
      try {
        const res = await api.post<CategorizeResult>('/import/categorize', { items: [...bySlot.values()] }, { timeout: 60_000, signal: ctrl.signal });
        cat = res.data;
        if (cat.aiError) note = 'AI was busy, so we sorted these with simple rules — check them before you import.';
      } catch {
        if (ctrl.signal.aborted && sortAbort.current !== ctrl) return; // page reset
        note = ctrl.signal.aborted
          ? 'You skipped the AI sort, so everything starts in Other. Tap a category to sort as you go.'
          : 'AI was busy, so these start in Other — tap a category to sort them.';
      } finally {
        if (sortAbort.current === ctrl) sortAbort.current = null;
      }
    }
    // Suggestions come back in the same order as the items we sent.
    const sugBySlot = new Map<string, Suggestion>();
    const items = [...bySlot.values()];
    cat.suggestions.forEach((s, i) => {
      if (items[i]) sugBySlot.set(merchantSlot(items[i]), s);
    });

    const catType = new Map(cats.map((c) => [c.id, c.type]));
    const initial = new Map<string, string>();
    const review: ReviewRow[] = pv.rows.map((r, index) => {
      const slot = merchantSlot(r);
      const s = sugBySlot.get(slot);
      const valid = s && catType.get(s.categoryId) === r.type;
      const categoryId = valid ? s.categoryId : (fallbackCategory(cats, r.type)?.id ?? '');
      if (!initial.has(slot)) initial.set(slot, categoryId);
      return {
        ...r,
        // One line of the file can become two rows (a payment and its fee), so the line number isn't unique.
        index,
        cleanName: s?.cleanName?.trim() || tidyName(r.description),
        categoryId,
        confidence: valid ? s.confidence : 0,
        aiCategorized: !!valid && s.via === 'ai',
        included: !r.duplicate && !r.isTransfer,
      };
    });
    setSuggested(initial);
    setRows(review);
    setAiNote(note);
    go('review');
  };

  const setIncluded = (indexes: number[], included: boolean) => {
    const set = new Set(indexes);
    setRows((rs) => rs.map((r) => (set.has(r.index) ? { ...r, included } : r)));
  };

  const setCategory = (slot: string, categoryId: string) => {
    setRows((rs) => rs.map((r) => (merchantSlot(r) === slot ? { ...r, categoryId, confidence: 1, aiCategorized: false } : r)));
  };

  // 3 → 4: save
  const onImport = async () => {
    if (!file || !preview) return;
    const picked = rows.filter((r) => r.included && r.categoryId);
    if (!picked.length) return;
    const remember = new Map<string, string>();
    for (const r of picked) {
      const slot = merchantSlot(r);
      if (suggested.get(slot) !== r.categoryId) remember.set(r.merchantKey, r.categoryId);
    }
    setImporting(true);
    try {
      const res = await api.post<CommitResult>(
        '/import/commit',
        {
          source: 'csv',
          label: file.name.slice(0, 80),
          rowCount: preview.summary.total,
          duplicateCount: rows.filter((r) => r.duplicate && !r.included).length,
          rows: picked.map((r) => ({
            date: r.date,
            description: r.description.slice(0, 200),
            merchant: r.cleanName.slice(0, 80),
            merchantKey: r.merchantKey.slice(0, 80),
            amount: r.amount,
            type: r.type,
            categoryId: r.categoryId,
            importHash: r.importHash,
            aiCategorized: r.aiCategorized,
          })),
          remember: [...remember.entries()].map(([merchantKey, categoryId]) => ({ merchantKey, categoryId })),
        },
        { timeout: 45_000 },
      );
      setResult(res.data);
      void loadHistory();
      go('done');
    } catch (err) {
      showToast(apiErrorMessage(err, 'The import didn’t go through. Nothing was saved — try again.'), 'error');
    } finally {
      setImporting(false);
    }
  };

  const undo = async (batchId: string, label: string) => {
    setUndoingId(batchId);
    try {
      await api.delete(`/import/batches/${batchId}`);
      showToast(`Import undone. “${label}” is gone from your activity.`);
      if (result?.batch.id === batchId) reset();
      void loadHistory();
    } catch (err) {
      showToast(apiErrorMessage(err, 'We couldn’t undo that import. Try again.'), 'error');
    } finally {
      setUndoingId(null);
    }
  };

  const lastDate = preview?.summary.to;
  const activityHref = lastDate ? `/activity?month=${lastDate.slice(0, 7)}` : '/activity';

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div ref={topRef} className="scroll-mt-24">
        <PageHeader
          eyebrow="Smart input"
          title="Import a statement"
          description="Drop in a CSV from your bank app. We sort every line, skip duplicates and leave out transfers."
          actions={
            step === 'upload' && batches && batches.length > 0 ? (
              <Button variant="ghost" size="sm" asChild>
                <a href="#history">
                  <History aria-hidden="true" />
                  History
                </a>
              </Button>
            ) : undefined
          }
        />
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <Stepper current={STEP_INDEX[step]} />

        {step === 'upload' && <UploadStep isDemo={isDemo} busy={false} onParsed={onParsed} />}

        {step === 'detecting' && (
          <WorkingCard
            title="Reading your file"
            lines={['Looking at the columns…', 'Working out which bank this is…', 'Checking the date format…']}
            expectedSeconds={4}
          />
        )}

        {step === 'mapping' && file && detected && (
          <MappingStep file={file} detected={detected} busy={false} onBack={reset} onConfirm={onConfirmMapping} />
        )}

        {step === 'reading' && (
          <WorkingCard
            title={`Reading ${file?.rows.length ?? ''} lines`}
            lines={['Cleaning up dates and amounts…', 'Looking for duplicates…', 'Spotting transfers between your accounts…']}
            expectedSeconds={3}
          />
        )}

        {step === 'sorting' && (
          <WorkingCard
            title={`Sorting ${importableCountFromPreview(preview)} transactions`}
            lines={SORTING_LINES}
            expectedSeconds={18}
            skipAfter={12}
            skipLabel="Skip AI and sort by hand"
            onSkip={() => sortAbort.current?.abort()}
          />
        )}

        {step === 'review' && preview && (
          <ReviewStep
            rows={rows}
            summary={{ ...preview.summary, transfers: rows.filter((r) => !r.duplicate && r.isTransfer).length }}
            categories={categories}
            aiNote={aiNote}
            importing={importing}
            onSetIncluded={setIncluded}
            onSetCategory={setCategory}
            onBack={() => go('mapping')}
            onImport={onImport}
          />
        )}

        {step === 'done' && result && (
          <SuccessStep
            result={result}
            categories={categories}
            activityHref={activityHref}
            undoing={undoingId === result.batch.id}
            onUndo={() => void undo(result.batch.id, result.batch.label)}
            onAnother={reset}
          />
        )}
      </div>

      {(step === 'upload' || step === 'done') && (
        <div className="mx-auto w-full max-w-3xl">
          <ImportHistory batches={batches} error={historyError} undoingId={undoingId} onRetry={loadHistory} onUndo={(b) => void undo(b.id, b.label)} />
        </div>
      )}
    </div>
  );
}

function importableCountFromPreview(preview: PreviewResult | null): number {
  return preview ? preview.rows.filter((r) => !r.duplicate && !r.isTransfer).length : 0;
}
