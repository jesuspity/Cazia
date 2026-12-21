import React, { useEffect, useRef } from 'react';

// Reflexo de luz na água (tema Refract): uma rede de cáusticas desenhada num canvas pequeno,
// que se move devagar, para quando a aba fica oculta e fica parada se o sistema pedir menos movimento.
const W = 420;
const H = 260;

function readColor(probe, name) {
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'transparent';
  probe.fillRect(0, 0, 1, 1);
  return probe.getImageData(0, 0, 1, 1).data;
}

export default function WaterLight() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const g = canvas.getContext('2d');
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = probeCanvas.height = 1;
    const probe = probeCanvas.getContext('2d', { willReadFrequently: true });
    if (!g || !probe) return undefined;
    const img = g.createImageData(W, H);
    let colors;
    const loadColors = () => { colors = { shade: readColor(probe, '--shade'), lite: readColor(probe, '--light'), paper: readColor(probe, '--main') }; };
    loadColors();

    const draw = t => {
      const { shade, lite, paper } = colors;
      const d = img.data;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const u = x / 34, w = y / 34;
          let m = 9;
          for (let i = 0; i < 3; i++) {
            const q = Math.abs(Math.sin(u * (1 + i * 0.37) + Math.sin(w * 0.9 + t * 0.0004 * (i + 1)) * 1.7 + t * 0.00025)
              + Math.sin(w * (1.1 + i * 0.29) + Math.cos(u * 0.8 - t * 0.0003 * (i + 1)) * 1.6));
            if (q < m) m = q;
          }
          const k = Math.pow(Math.max(0, 1 - m / 0.55), 2.2);
          const j = (y * W + x) * 4;
          for (let c = 0; c < 3; c++) {
            const base = paper[c] * 0.18 + shade[c] * 0.82;
            d[j + c] = base + (lite[c] - base) * k;
          }
          d[j + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = -1e9;
    const loop = t => {
      frame = requestAnimationFrame(loop);
      if (document.hidden || t - last < 80) return;
      last = t;
      draw(t + 4000);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (still.matches) draw(4000); else frame = requestAnimationFrame(loop);
    };
    start();
    still.addEventListener?.('change', start);
    const observer = new MutationObserver(() => { loadColors(); if (still.matches) draw(4000); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      cancelAnimationFrame(frame);
      still.removeEventListener?.('change', start);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="water-light" width={W} height={H} aria-hidden="true" />;
}
