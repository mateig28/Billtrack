import { useEffect, useRef } from 'react';

const BARS = 40;

/** Live bars from the mic. Their colour is the canvas's text colour, so it follows the theme. */
export function Waveform({ analyser }: { analyser: AnalyserNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g) return;
    const data = new Uint8Array(analyser.fftSize);
    const levels = new Array<number>(BARS).fill(0);
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 60) return;
      last = now;
      analyser.getByteTimeDomainData(data);
      const loudness = Math.sqrt(data.reduce((s, v) => s + (v - 128) ** 2, 0) / data.length) / 128;
      levels.push(Math.min(1, loudness * 4));
      levels.shift();
      const ratio = window.devicePixelRatio || 1;
      const width = el.clientWidth * ratio;
      const height = el.clientHeight * ratio;
      if (el.width !== width || el.height !== height) Object.assign(el, { width, height });
      g.clearRect(0, 0, width, height);
      g.fillStyle = getComputedStyle(el).color;
      const step = width / BARS;
      levels.forEach((level, i) => {
        const h = Math.max(3 * ratio, level * height);
        g.beginPath();
        g.roundRect(i * step + step * 0.25, (height - h) / 2, step * 0.5, h, step * 0.25);
        g.fill();
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return <canvas ref={canvas} aria-hidden="true" className="h-16 w-full text-brand-soft" />;
}
