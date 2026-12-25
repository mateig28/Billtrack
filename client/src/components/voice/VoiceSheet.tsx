import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Keyboard, Loader2, Mic, Sparkles, Square } from 'lucide-react';
import { toDateInput } from '@/components/activity/shared';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { ReviewCard } from './ReviewCard';
import { problemWith, toDrafts, toPayload, type Draft, type ParseResponse } from './types';
import { canRecognise, canRecord, MAX_SECONDS, useRecorder, type Recording } from './useRecorder';
import { Waveform } from './Waveform';

type Stage = 'start' | 'thinking' | 'type' | 'review';

const MIC_OK = 'vireo_mic_ok';
const EXAMPLES = ['“12 euro pizza with Mara and Leo, I paid”', '“Coffee 3.50 and bus ticket 2”', '“Leo owes me 20 for the concert, by Friday”'];

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export function VoiceSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [stage, setStage] = useState<Stage>('start');
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ParseResponse | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [micSeen, setMicSeen] = useState(() => localStorage.getItem(MIC_OK) === '1');
  // Anything that answers after the sheet closed, or after "Cancel", is ignored.
  const session = useRef(0);

  const show = (data: ParseResponse) => {
    setResult(data);
    setDrafts(toDrafts(data.items));
    setText(data.transcript);
    setMessage('');
    setStage('review');
  };

  const toTyping = (note: string, prefill?: string) => {
    if (prefill !== undefined) setText(prefill);
    setMessage(note);
    setStage('type');
  };

  const parse = async (body: { text: string } | { audio: string; mediaType: string }, heard: string) => {
    const mine = session.current;
    setStage('thinking');
    setMessage('');
    try {
      const { data } = await api.post<ParseResponse>('/voice/parse', { ...body, today: toDateInput() }, { timeout: 45_000 });
      if (mine !== session.current) return;
      if (data.items.length) show(data);
      else toTyping(data.transcript ? 'We heard you, but found no money in there. Add an amount?' : 'We didn’t catch that. Try again, or type it.', data.transcript || heard);
    } catch (err) {
      if (mine !== session.current) return;
      // The AI couldn't take the audio: the browser's transcript goes through the text path instead.
      const tooMany = axios.isAxiosError(err) && err.response?.status === 429 && !(err.response.data as { code?: string }).code;
      if ('audio' in body && heard && !tooMany) return parse({ text: heard }, heard);
      toTyping(apiErrorMessage(err, 'That didn’t work. Type it instead.'), 'text' in body ? body.text : heard);
    }
  };

  const onRecorded = async ({ audio, heard }: Recording) => {
    if (!audio) return heard ? parse({ text: heard }, heard) : toTyping('We didn’t catch anything. Try typing it.');
    if (audio.size < 1000) return toTyping('That was too short to hear.', heard);
    const mine = session.current;
    setStage('thinking');
    const data = await base64(audio);
    if (mine === session.current) await parse({ audio: data, mediaType: audio.type.split(';')[0] }, heard);
  };

  const recorder = useRecorder((r) => void onRecorded(r), (m) => toTyping(m));
  const { cancel } = recorder;

  const reset = useCallback(() => {
    session.current++;
    cancel();
    setStage('start');
    setText('');
    setMessage('');
    setResult(null);
    setDrafts([]);
    setSaving(false);
  }, [cancel]);

  useEffect(() => {
    if (!open) return;
    api
      .get<{ ai: boolean }>('/voice/status')
      .then((r) => setAiOn(r.data.ai))
      .catch(() => undefined);
    return reset;
  }, [open, reset]);

  const listening = aiOn ? canRecord() : canRecognise();

  const record = () => {
    localStorage.setItem(MIC_OK, '1');
    setMicSeen(true);
    setMessage('');
    setStage('start');
    void recorder.start(!aiOn);
  };

  const sample = async () => {
    const mine = session.current;
    setStage('thinking');
    try {
      const { data } = await api.post<ParseResponse>('/voice/sample', { today: toDateInput() });
      if (mine === session.current) show(data);
    } catch (err) {
      if (mine === session.current) {
        setStage('start');
        setMessage(apiErrorMessage(err));
      }
    }
  };

  const submitText = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) void parse({ text: text.trim() }, text.trim());
  };

  const close = () => onOpenChange(false);

  const save = async () => {
    const checked = drafts.map((d) => ({ ...d, error: problemWith(d) ?? undefined }));
    setDrafts(checked);
    if (checked.some((d) => d.error)) return;
    const mine = session.current;
    setSaving(true);
    setMessage('');
    let outcome: { saved: number[]; errors: { index: number; message: string }[] };
    try {
      outcome = (await api.post('/voice/save', { items: checked.map(toPayload), today: toDateInput() }, { timeout: 30_000 })).data;
    } catch (err) {
      const data = axios.isAxiosError(err) ? (err.response?.data as Partial<typeof outcome>) : undefined;
      if (!data?.errors) {
        if (mine !== session.current) return;
        setSaving(false);
        setMessage(apiErrorMessage(err, 'Couldn’t save. Try again.'));
        return;
      }
      outcome = { saved: [], errors: data.errors };
    }
    if (outcome.saved.length) window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
    if (!outcome.errors.length) {
      showToast(outcome.saved.length === 1 ? 'Saved. Nicely said.' : `Saved all ${outcome.saved.length}. Nicely said.`);
      close();
      return;
    }
    if (mine !== session.current) return;
    setSaving(false);
    // What saved leaves the card, so pressing save again can't double it.
    setDrafts(outcome.errors.map(({ index, message }) => ({ ...checked[index], error: message })));
    if (outcome.saved.length) setMessage(`Saved ${outcome.saved.length}. The rest need a look.`);
  };

  const note = message && (
    <p role="status" className="rounded-md border border-border bg-surface-2 p-3 text-sm text-text-2">
      {message}
    </p>
  );
  const sampleButton = user?.isDemo && (
    <Button type="button" variant="secondary" block onClick={() => void sample()}>
      <Sparkles /> Try a sample
    </Button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={stage === 'review' ? 'Check it over' : 'Speak it'}
      description={stage === 'review' ? 'Fix anything we misheard, then save.' : 'Say what you spent, got or owe. Any language.'}
    >
      {recorder.recording ? (
        <div className="flex flex-col items-center gap-4">
          {recorder.analyser && <Waveform analyser={recorder.analyser} />}
          <p className="tabular font-numeric text-2xl text-text" role="timer">
            0:{String(recorder.seconds).padStart(2, '0')} <span className="text-sm text-text-3">/ 0:{MAX_SECONDS}</span>
          </p>
          <p className="min-h-5 text-center text-sm text-text-2" aria-live="polite">
            {recorder.heard || 'Listening…'}
          </p>
          <button
            type="button"
            onClick={recorder.stop}
            aria-label="Stop and read it"
            className="grid size-24 place-items-center rounded-full bg-brand text-on-brand shadow-float outline-none ring-8 ring-brand-tint focus-visible:ring-brand-soft"
          >
            <Square className="size-8 fill-current" aria-hidden="true" />
          </button>
          <Button type="button" variant="ghost" onClick={recorder.cancel}>
            Cancel
          </Button>
        </div>
      ) : stage === 'thinking' ? (
        <div className="flex flex-col items-center gap-3 py-8" role="status">
          <Loader2 className="size-8 animate-spin text-brand-soft" aria-hidden="true" />
          <p className="text-sm text-text-2">Working out what you said…</p>
          <Button type="button" variant="ghost" onClick={reset}>
            Cancel
          </Button>
        </div>
      ) : stage === 'start' ? (
        <div className="flex flex-col items-center gap-4">
          {note}
          {listening ? (
            <button
              type="button"
              onClick={record}
              aria-label="Start recording"
              className="mt-2 grid size-24 place-items-center rounded-full bg-brand text-on-brand shadow-float outline-none transition-transform duration-(--dur-fast) ease-vireo hover:bg-brand-strong focus-visible:ring-4 focus-visible:ring-brand-soft active:scale-95"
            >
              <Mic className="size-10" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : (
            <p className="text-center text-sm text-text-2">Voice isn’t available here right now. Typing works just as well.</p>
          )}
          {listening && !micSeen && (
            <p className="max-w-sm text-center text-caption text-text-2">
              Tap the mic and your browser will ask to use it. We listen only while you record, turn it into entries, and never keep the audio. {aiOn ? 'Google’s AI does the listening' : 'Your browser does the listening'}
              {aiOn && canRecognise() ? ', with your browser’s speech service as a backup.' : '.'}
            </p>
          )}
          <ul className="flex flex-col gap-1 text-center text-caption text-text-3">
            {EXAMPLES.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="flex w-full flex-col gap-2">
            {sampleButton}
            <Button type="button" variant={listening ? 'ghost' : 'primary'} block onClick={() => toTyping('')}>
              <Keyboard /> Type it instead
            </Button>
          </div>
        </div>
      ) : stage === 'type' ? (
        <form onSubmit={submitText} className="flex flex-col gap-3">
          {note}
          <Textarea aria-label="Type it instead" placeholder="Coffee 3.50 and bus ticket 2" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <Button type="submit" size="lg" block disabled={!text.trim()}>
            Read it
          </Button>
          {listening && (
            <Button type="button" variant="ghost" block onClick={record}>
              <Mic /> Say it instead
            </Button>
          )}
          {sampleButton}
        </form>
      ) : (
        result && (
          <div className="flex flex-col gap-3">
            {result.transcript && (
              <blockquote className="rounded-md bg-surface-2 p-3 text-sm text-text-2">“{result.transcript}”</blockquote>
            )}
            {result.notice && <p className="text-caption text-text-3">{result.notice}</p>}
            {drafts.map((d, i) => (
              <ReviewCard
                key={d.key}
                draft={d}
                number={i + 1}
                people={result.people}
                categories={result.categories}
                today={result.today}
                onChange={(next) => setDrafts((all) => all.map((x) => (x.key === next.key ? next : x)))}
                onRemove={() => setDrafts((all) => all.filter((x) => x.key !== d.key))}
              />
            ))}
            {note}
            {drafts.length > 0 && (
              <Button type="button" size="lg" block loading={saving} onClick={() => void save()}>
                {drafts.length === 1 ? 'Save' : `Save all ${drafts.length}`}
              </Button>
            )}
            <Button type="button" variant="ghost" block onClick={reset} disabled={saving}>
              Start over
            </Button>
          </div>
        )
      )}
    </Sheet>
  );
}
