import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { Camera, CloudOff, ImageOff, Info, PenLine, RotateCcw } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { aiProblem, type AiProblem } from '@/lib/ai';
import { useAuth } from '@/context/AuthContext';
import type { Category } from '@/types';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { TransactionForm } from '@/components/TransactionForm';
import { CaptureCard } from '@/components/snap/CaptureCard';
import { ScanningView } from '@/components/snap/ScanningView';
import { ReceiptReview } from '@/components/snap/ReceiptReview';
import { BankReview } from '@/components/snap/BankReview';
import { SnapSuccess, snapHeadline } from '@/components/snap/SnapSuccess';
import { prepareImage, UnsupportedImageError } from '@/components/snap/image';
import type { CommitPayload, SnapDone, SnapResponse } from '@/components/snap/types';

type Step =
  | { name: 'capture' }
  | { name: 'scanning'; image: string }
  | { name: 'review'; image: string; result: Exclude<SnapResponse, { kind: 'other' }> }
  | { name: 'other'; image: string; message: string }
  | { name: 'problem'; image: string; sample: boolean; problem: AiProblem }
  | { name: 'done'; done: SnapDone };

const SAMPLE_URL = '/demo/sample-receipt.jpg';

/** Snap & Track: photo of a receipt or a banking screenshot → transactions. */
export default function SnapPage() {
  const navigate = useNavigate();
  const { isDemo, user } = useAuth();
  const [step, setStep] = useState<Step>({ name: 'capture' });
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [catError, setCatError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadCategories = useCallback(() => {
    setCatError(false);
    api
      .get<Category[]>('/finance/categories')
      .then((r) => setCategories(r.data))
      .catch(() => setCatError(true));
  }, []);

  useEffect(() => {
    loadCategories();
    return () => abortRef.current?.abort();
  }, [loadCategories]);

  const read = useCallback(async (image: string, sample: boolean) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStep({ name: 'scanning', image });
    try {
      const { data } = await api.post<SnapResponse>('/snap', { image, ...(sample ? { sample: true } : {}) }, { timeout: 75_000, signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (data.kind === 'other') setStep({ name: 'other', image, message: data.message });
      else setStep({ name: 'review', image, result: data });
    } catch (err) {
      if (axios.isCancel(err) || ctrl.signal.aborted) return;
      const timedOut = axios.isAxiosError(err) && err.code === 'ECONNABORTED';
      const problem = timedOut ? { code: 'AI_BUSY' as const, message: 'That took too long. The AI is swamped right now.' } : aiProblem(err);
      if (problem) {
        setStep({ name: 'problem', image, sample, problem });
      } else {
        toast.error(apiErrorMessage(err, 'We couldn’t read that photo. Try another one.'));
        setStep({ name: 'capture' });
      }
    }
  }, []);

  const onFile = async (file: File) => {
    try {
      const image = await prepareImage(file);
      void read(image, false);
    } catch (err) {
      toast.error(err instanceof UnsupportedImageError ? err.message : 'We couldn’t open that photo. Try a screenshot or JPEG.');
    }
  };

  const onSample = async () => {
    try {
      const res = await fetch(SAMPLE_URL);
      if (!res.ok) throw new Error('missing');
      const image = await prepareImage(await res.blob());
      void read(image, true);
    } catch {
      toast.error('The sample receipt didn’t load. Try your own photo.');
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setStep({ name: 'capture' });
  };

  const save = async (payload: CommitPayload, done: SnapDone) => {
    setSaving(true);
    try {
      const { data } = await api.post<{ imported: number; skippedDuplicates: number }>('/import/commit', payload);
      if (data.imported === 0) {
        toast('Already in Vireo. Nothing new to add.');
        setStep({ name: 'capture' });
        return;
      }
      const final = { ...done, count: data.imported };
      toast.success(snapHeadline(final));
      setStep({ name: 'done', done: final });
    } catch (err) {
      toast.error(apiErrorMessage(err, 'We couldn’t save that. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const currencyNote = (cur: string | null) =>
    cur && user?.currency && cur.toUpperCase() !== user.currency.toUpperCase()
      ? `This looks like it’s in ${cur.toUpperCase()}. We’ll save the amounts as they are, in ${user.currency}.`
      : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        eyebrow="Smart input"
        title="Snap & Track"
        description={
          step.name === 'review'
            ? 'Here’s what we read. Fix anything that’s off, then save.'
            : 'A photo of a receipt or a banking screenshot becomes transactions in seconds.'
        }
      />

      {step.name === 'capture' && <CaptureCard onFile={onFile} onSample={isDemo ? onSample : undefined} />}

      {step.name === 'scanning' && <ScanningView image={step.image} onCancel={reset} />}

      {step.name === 'review' && (
        <div className="flex flex-col gap-4">
          {step.result.aiError && (
            <Note icon={<Info aria-hidden="true" />}>The AI is busy, so we picked categories with our own rules. Give them a quick look.</Note>
          )}
          {currencyNote(step.result.currency) && <Note icon={<Info aria-hidden="true" />}>{currencyNote(step.result.currency)}</Note>}
          {catError ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface p-6 text-center">
              <p className="text-sm text-text-2">We couldn’t load your categories.</p>
              <Button variant="secondary" onClick={loadCategories}>
                Try again
              </Button>
            </div>
          ) : !categories ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-11" />
              <Skeleton className="h-11" />
            </div>
          ) : step.result.kind === 'receipt' ? (
            <ReceiptReview receipt={step.result.receipt} categories={categories} saving={saving} onSave={save} onRetake={reset} />
          ) : (
            <BankReview rows={step.result.rows} categories={categories} saving={saving} onSave={save} onRetake={reset} />
          )}
        </div>
      )}

      {step.name === 'other' && (
        <StateCard
          image={step.image}
          icon={<ImageOff className="size-6" aria-hidden="true" />}
          title="Hmm, that’s not a receipt"
          message={step.message}
          actions={
            <>
              <Button size="lg" onClick={reset}>
                <Camera aria-hidden="true" />
                Try another photo
              </Button>
              <Button size="lg" variant="secondary" onClick={() => setManualOpen(true)}>
                <PenLine aria-hidden="true" />
                Add it by hand
              </Button>
            </>
          }
        />
      )}

      {step.name === 'problem' && (
        <StateCard
          image={step.image}
          icon={<CloudOff className="size-6" aria-hidden="true" />}
          title={step.problem.code === 'AI_BAD_OUTPUT' ? 'That one confused the AI' : 'The AI is taking a breather'}
          message={step.problem.message}
          testId="snap-problem"
          actions={
            <>
              <Button size="lg" onClick={() => setManualOpen(true)} data-testid="snap-manual">
                <PenLine aria-hidden="true" />
                Add it by hand instead
              </Button>
              <Button size="lg" variant="secondary" onClick={() => void read(step.image, step.sample)}>
                <RotateCcw aria-hidden="true" />
                Try again
              </Button>
              <Button variant="ghost" onClick={reset}>
                Use another photo
              </Button>
            </>
          }
        />
      )}

      {step.name === 'done' && <SnapSuccess done={step.done} onAgain={reset} onActivity={() => navigate('/activity')} />}

      <Sheet open={manualOpen} onOpenChange={setManualOpen} title="Add it by hand" description="Ten seconds, tops.">
        <TransactionForm
          presetType="expense"
          onSuccess={() => {
            setManualOpen(false);
            toast.success('Added. Done the old-school way.');
            setStep({ name: 'capture' });
          }}
        />
      </Sheet>
    </div>
  );
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-border bg-surface-2 px-3 py-2.5 text-caption text-text-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-brand-soft">
      {icon}
      <span>{children}</span>
    </p>
  );
}

function StateCard({
  image,
  icon,
  title,
  message,
  actions,
  testId,
}: {
  image: string;
  icon: ReactNode;
  title: string;
  message: string;
  actions: ReactNode;
  testId?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface px-5 py-8 text-center" data-testid={testId}>
      <div className="relative">
        <img src={image} alt="" className="h-36 w-28 rounded-md border border-border object-cover opacity-70" />
        <span className="absolute -right-3 -bottom-3 grid size-11 place-items-center rounded-full border border-border bg-surface-2 text-text-2 shadow-float">
          {icon}
        </span>
      </div>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h2 className="font-display-tight text-xl text-text">{title}</h2>
        <p className="text-sm text-text-2">{message}</p>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-2">{actions}</div>
    </div>
  );
}
