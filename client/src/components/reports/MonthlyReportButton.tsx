import { useRef, useState } from 'react';
import { FileDown, Share2 } from 'lucide-react';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import api, { apiErrorMessage } from '@/lib/api';
import { formatMonth } from '@/lib/format';

const FAILED = 'We couldn’t make your report. Try again.';

/** An error answer arrives as a blob too, so it has to be read before it can be shown. */
async function errorText(err: unknown) {
  if (isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      return (JSON.parse(await err.response.data.text()) as { error?: string }).error ?? FAILED;
    } catch {
      return FAILED;
    }
  }
  return apiErrorMessage(err, FAILED);
}

/** Phones and tablets get the share sheet; elsewhere a download is what people expect. */
const canShare = (file: File) => window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] });

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function MonthlyReportButton({ month, year }: { month: number; year: number }) {
  const period = `${year}-${String(month).padStart(2, '0')}`;
  const [busy, setBusy] = useState(false);
  // A report that's ready but still needs a tap: browsers only open the share sheet right after one.
  const [ready, setReady] = useState<{ period: string; file: File } | null>(null);
  const running = useRef(false);
  const waiting = ready?.period === period ? ready.file : null;

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: `Your ${formatMonth(month, year)} with Vireo` });
      setReady(null);
    } catch (err) {
      const name = (err as DOMException).name;
      if (name === 'AbortError') setReady(null);
      else if (name === 'NotAllowedError') {
        setReady({ period, file });
        toast('Your report is ready. Tap Share to send or save it.');
      } else {
        setReady(null);
        download(file);
      }
    }
  }

  async function run() {
    if (waiting) return share(waiting);
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const { data } = await api.get<Blob>('/reports/monthly.pdf', { params: { month, year }, responseType: 'blob', timeout: 30_000 });
      const file = new File([data], `vireo-${period}.pdf`, { type: 'application/pdf' });
      if (canShare(file)) await share(file);
      else download(file);
    } catch (err) {
      toast.error(await errorText(err));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const Icon = waiting ? Share2 : FileDown;
  return (
    <Button variant="secondary" onClick={run} loading={busy} aria-label={`${waiting ? 'Share' : 'Download'} the ${formatMonth(month, year)} report as a PDF`} data-testid="monthly-report">
      <Icon aria-hidden="true" />
      {waiting ? (
        'Share PDF'
      ) : (
        <>
          <span className="sm:hidden">PDF</span>
          <span className="hidden sm:inline">Download PDF</span>
        </>
      )}
    </Button>
  );
}
