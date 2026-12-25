import { useCallback, useEffect, useRef, useState } from 'react';

export const MAX_SECONDS = 30;

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;
const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canRecord = () => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
export const canRecognise = () => Boolean(recognitionCtor());

export interface Recording {
  /** Null when the browser did the listening itself. */
  audio: Blob | null;
  /** The browser's own transcript, when it has one. */
  heard: string;
}

interface Live {
  recorder: MediaRecorder | null;
  stream: MediaStream | null;
  context: AudioContext | null;
  recognition: Recognition | null;
  chunks: Blob[];
  heard: string;
  timer: number;
}

/**
 * One recording at a time: MediaRecorder for the AI, plus the browser's speech recognition as a backup.
 * With `browserOnly` (AI off) just the browser listens.
 */
export function useRecorder(onDone: (result: Recording) => void, onProblem: (message: string) => void) {
  const live = useRef<Live | null>(null);
  const attempt = useRef(0);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [heard, setHeard] = useState('');
  const handlers = useRef({ onDone, onProblem });
  useEffect(() => {
    handlers.current = { onDone, onProblem };
  });

  const release = useCallback(() => {
    const l = live.current;
    live.current = null;
    if (l) {
      window.clearInterval(l.timer);
      l.stream?.getTracks().forEach((t) => t.stop());
      void l.context?.close().catch(() => undefined);
    }
    setRecording(false);
    setAnalyser(null);
    return l;
  }, []);

  const cancel = useCallback(() => {
    attempt.current++;
    const l = release();
    if (!l) return;
    l.recognition?.abort();
    if (l.recorder) {
      l.recorder.onstop = null;
      if (l.recorder.state !== 'inactive') l.recorder.stop();
    }
  }, [release]);

  const stop = useCallback(() => {
    const l = live.current;
    if (!l) return;
    window.clearInterval(l.timer);
    if (l.recorder && l.recorder.state !== 'inactive') l.recorder.stop();
    else l.recognition?.stop();
  }, []);

  const start = useCallback(
    async (browserOnly: boolean) => {
      cancel();
      const mine = attempt.current;
      const l: Live = { recorder: null, stream: null, context: null, recognition: null, chunks: [], heard: '', timer: 0 };
      setHeard('');
      setSeconds(0);

      const finish = (audio: Blob | null) => {
        if (mine !== attempt.current) return;
        release();
        handlers.current.onDone({ audio, heard: l.heard.trim() });
      };

      if (!browserOnly) {
        try {
          l.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (err) {
          if (mine !== attempt.current) return;
          const name = (err as DOMException)?.name;
          handlers.current.onProblem(
            name === 'NotAllowedError' ? 'The mic is blocked. Allow it in your browser’s site settings, or type it instead.' : 'We couldn’t find a working mic. Type it instead.',
          );
          return;
        }
        // Closed or cancelled while the permission box was up.
        if (mine !== attempt.current) return l.stream.getTracks().forEach((t) => t.stop());
        const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
        const recorder = new MediaRecorder(l.stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32_000 });
        recorder.ondataavailable = (e) => e.data.size && l.chunks.push(e.data);
        recorder.onstop = () => {
          l.recognition?.stop();
          const audio = new Blob(l.chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
          // A moment for the browser's transcript to settle.
          window.setTimeout(() => finish(audio), l.recognition ? 500 : 0);
        };
        l.recorder = recorder;
        try {
          l.context = new AudioContext();
          const node = l.context.createAnalyser();
          node.fftSize = 512;
          l.context.createMediaStreamSource(l.stream).connect(node);
          setAnalyser(node);
        } catch {
          // No waveform, still a recording.
        }
      }

      // On Android the browser's recogniser and the recorder fight over the mic, so only one runs.
      const Ctor = browserOnly || !/android/i.test(navigator.userAgent) ? recognitionCtor() : undefined;
      if (Ctor) {
        const rec = new Ctor();
        rec.lang = navigator.language || 'en';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
          l.heard = Array.from(e.results, (r) => r[0].transcript).join(' ').replace(/\s+/g, ' ');
          if (mine === attempt.current) setHeard(l.heard);
        };
        if (browserOnly) {
          rec.onend = () => finish(null);
          rec.onerror = (e) => {
            if (e.error === 'no-speech' || e.error === 'aborted' || mine !== attempt.current) return;
            cancel();
            handlers.current.onProblem('Your browser couldn’t listen just now. Type it instead.');
          };
        }
        l.recognition = rec;
      }

      live.current = l;
      try {
        l.recorder?.start();
        l.recognition?.start();
      } catch {
        if (!l.recorder) {
          cancel();
          handlers.current.onProblem('Your browser couldn’t listen just now. Type it instead.');
          return;
        }
        l.recognition = null;
      }
      setRecording(true);
      const startedAt = Date.now();
      l.timer = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(Math.min(s, MAX_SECONDS));
        if (s >= MAX_SECONDS) stop();
      }, 250);
    },
    [cancel, release, stop],
  );

  useEffect(() => cancel, [cancel]);

  return { recording, seconds, analyser, heard, start, stop, cancel };
}
