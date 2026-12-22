import { useRef, useState, type DragEvent } from 'react';
import { Camera, ImageUp, Lock, ReceiptText, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  onFile: (file: File) => void;
  onSample?: () => void;
  busy?: boolean;
}

/** Step 1: take a photo, pick one from the gallery, drop one in, or try the sample. */
export function CaptureCard({ onFile, onSample, busy }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-4">
      {onSample && (
        <div className="flex flex-col gap-3 rounded-xl border border-brand-soft/40 bg-brand-tint p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-brand-soft">
              <ReceiptText className="size-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-text">No receipt on you?</span>
              <span className="text-caption text-text-2">Use ours. A grocery run from FreshMart, ready to snap.</span>
            </div>
          </div>
          <Button onClick={onSample} disabled={busy} className="sm:shrink-0" data-testid="snap-sample">
            <Sparkles aria-hidden="true" />
            Try with a sample receipt
          </Button>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-5 rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors duration-(--dur-fast) ease-vireo sm:py-12',
          dragging ? 'border-brand-soft bg-brand-tint' : 'border-border-strong bg-surface',
        )}
      >
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={busy}
          aria-label="Take a photo"
          className="group grid size-28 place-items-center rounded-full bg-brand text-on-brand shadow-float outline-none transition-transform duration-(--dur) ease-vireo hover:scale-103 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-surface active:scale-97 disabled:opacity-50"
        >
          <Camera className="size-11" strokeWidth={1.6} aria-hidden="true" />
        </button>
        <div className="flex max-w-sm flex-col gap-1.5">
          <h2 className="font-display-tight text-xl text-text">Snap a receipt or a banking screenshot</h2>
          <p className="text-sm text-text-2">
            We read the merchant, total and date. You check it, tap save, done.
            <span className="hidden lg:inline"> Or drop an image right here.</span>
          </p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row">
          <Button size="lg" className="sm:flex-1" onClick={() => cameraRef.current?.click()} disabled={busy}>
            <Camera aria-hidden="true" />
            Take a photo
          </Button>
          <Button size="lg" variant="secondary" className="sm:flex-1" onClick={() => galleryRef.current?.click()} disabled={busy}>
            <ImageUp aria-hidden="true" />
            Choose from gallery
          </Button>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="snap-camera-input"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="snap-file-input"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <p className="flex items-center justify-center gap-1.5 text-caption text-text-3">
        <Lock className="size-3.5" aria-hidden="true" />
        Photos are read once and never stored.
      </p>
    </div>
  );
}
