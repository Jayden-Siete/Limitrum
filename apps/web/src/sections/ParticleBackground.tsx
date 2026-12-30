import { useEffect, useRef } from 'react';
import { useTheme } from '../hooks/useTheme';

type Node = { x: number; y: number; vx: number; vy: number; size: number; dx: number; dy: number; phase: number; light: number };

export default function ParticleBackground({ pointer }: { pointer: React.RefObject<PointerEvent | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const color = theme === 'dark' ? '195, 211, 238' : '88, 100, 120';
    let w = 0, h = 0, frame = 0, previous = 0;
    const landing = document.querySelector('.launch');
    const visible = new Set<Element>();
    const active = () => !document.hidden && (!landing || !observer || visible.size > 0);
    let time = 0;
    let points: Node[] = [];

    function draw(now: number) {
      if (!ctx || !active()) return;
      if (!reduced.matches) frame = requestAnimationFrame(draw);
      if (previous && now - previous < 32) return;
      const delta = previous ? Math.min(0.08, (now - previous) / 1000) : 0;
      previous = now;
      ctx.clearRect(0, 0, w, h);
      const reach = w < 650 ? 126 : 176;
      time += delta;
      const event = reduced.matches ? null : pointer.current;
      const target = event?.target;
      const cursor = target instanceof Element && target.closest('main, footer') &&
        !target.closest('.hero, .film-panel') ? event : null;
      // Keep ambient trajectories separate from the damped cursor offset.
      // Outer neighbours respond later, spreading the pull without a second loop.
      for (const p of points) {
        p.x = (p.x + p.vx * delta + w) % w;
        p.y = (p.y + p.vy * delta + h) % h;
        const x = cursor ? cursor.clientX - p.x : 0;
        const y = cursor ? cursor.clientY - p.y : 0;
        const distance = cursor ? Math.min(1, Math.hypot(x, y) / 285) : 1;
        const pull = .62 * (1 - distance) ** 2;
        const ease = 1 - Math.exp(-delta * (cursor ? 12 - 9 * distance : 5));
        p.dx += (x * pull - p.dx) * ease;
        p.dy += (y * pull - p.dy) * ease;
        p.light += (1 - distance - p.light) * ease;
      }
      points.forEach((p, index) => {
        const x = p.x + p.dx, y = p.y + p.dy;
        const pulse = Math.sin(time * 1.6 + p.phase);
        ctx.fillStyle = `rgba(${color},${.34 + pulse * .09 + p.light * .44})`;
        ctx.beginPath();
        ctx.arc(x, y, p.size + p.light * 1.6 + pulse * .18, 0, 2 * Math.PI);
        ctx.fill();
        for (let i = index + 1; i < points.length; i++) {
          const q = points[i];
          const dx = x - (q.x + q.dx), dy = y - (q.y + q.dy);
          if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
          const strength = 1 - Math.hypot(dx, dy) / reach;
          if (strength <= 0) continue;
          ctx.strokeStyle = `rgba(${color},${strength * (.25 + .36 * Math.max(p.light, q.light))})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(q.x + q.dx, q.y + q.dy);
          ctx.stroke();
        }
      });
    }
    function refresh() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (reduced.matches || !active()) {
        for (const p of points) p.dx = p.dy = p.light = 0;
      }
      draw(performance.now());
    }
    function resize() {
      if (!canvas || !ctx) return;
      const ratio = Math.min(1.5, window.devicePixelRatio || 1);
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
        return { dx: 0, dy: 0, light: 0, phase: angle, x: Math.random() * w, y: Math.random() * h, size: 1.2 + Math.random() * 1.1,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
      });
      refresh();
    }
    // The opaque hero and film already own their backgrounds.
    const observer = landing && 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      refresh();
    }) : null;
    document.querySelectorAll('.launch > .section-padding, footer').forEach(el => observer?.observe(el));
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', refresh);
      reduced.removeEventListener('change', refresh);
    };
  }, [theme, pointer]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
