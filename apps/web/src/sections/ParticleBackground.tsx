import { useEffect, useRef } from 'react';
import { useTheme } from '../hooks/useTheme';

type Node = { x: number; y: number; vx: number; vy: number; size: number };

export default function ParticleBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const color = theme === 'dark' ? '194, 196, 201' : '103, 106, 112';
    let w = 0, h = 0, frame = 0, previous = 0;
    let pointer: { x: number; y: number } | null = null;
    let points: Node[] = [];

    function draw(now: number) {
      if (!ctx || document.hidden) return;
      if (!reduced.matches) frame = requestAnimationFrame(draw);
      if (previous && now - previous < 32) return;
      const delta = previous ? Math.min(0.08, (now - previous) / 1000) : 0;
      previous = now;
      ctx.clearRect(0, 0, w, h);
      const reach = w < 650 ? 126 : 176;
      for (const point of points) {
        point.x = (point.x + point.vx * delta + w) % w;
        point.y = (point.y + point.vy * delta + h) % h;
      }
      points.forEach((p, index) => {
        const near = pointer ? Math.max(0, 1 - Math.hypot(pointer.x - p.x, pointer.y - p.y) / 200) : 0;
        ctx.fillStyle = `rgba(${color},${0.42 + near * 0.42})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + near * 1.6, 0, 2 * Math.PI);
        ctx.fill();
        for (let i = index + 1; i < points.length; i++) {
          const q = points[i];
          const dx = p.x - q.x, dy = p.y - q.y;
          if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
          const strength = 1 - Math.hypot(dx, dy) / reach;
          if (strength <= 0) continue;
          ctx.strokeStyle = `rgba(${color},${strength * (0.29 + 0.4 * near)})`;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      });
    }
    function refresh() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (reduced.matches) pointer = null;
      draw(performance.now());
    }
    function resize() {
      if (!canvas || !ctx) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.max(32, Math.min(155, Math.round(w * h / (w < 650 ? 6600 : 11000))));
      points = Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 9 + Math.random() * 14;
        return { x: Math.random() * w, y: Math.random() * h, size: 1.2 + Math.random() * 1.1,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
      });
      refresh();
    }
    function move(e: PointerEvent) { if (!reduced.matches) pointer = { x: e.clientX, y: e.clientY }; }
    function leave() { pointer = null; }
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    window.addEventListener('pointermove', move);
    document.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', refresh);
      reduced.removeEventListener('change', refresh);
    };
  }, [theme]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
