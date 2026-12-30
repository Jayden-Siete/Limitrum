import { useEffect, useRef } from 'react';

export function useSceneMotion(path: string) {
  const cursor = useRef<PointerEvent | null>(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const scenes = document.querySelectorAll<HTMLElement>('.launch > section, footer, .research header, .lab-shell');
    const visible = new Set<HTMLElement>();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;

    function render() {
      frame = 0;
      const pointer = cursor.current;
      // Read layout once before writes. The hero has its own pointer controller.
      const boxes = Array.from(visible)
        .filter(scene => !scene.matches('.hero, .film-panel'))
        .map(scene => ({scene, box: scene.getBoundingClientRect()}));
      for (const {scene, box} of boxes) {
        const over = pointer && pointer.clientY >= box.top && pointer.clientY <= box.bottom;
        const x = over && pointer ? (pointer.clientX - box.left) / box.width - .5 : 0;
        const y = over && pointer ? (pointer.clientY - box.top) / box.height - .5 :
          (innerHeight / 2 - box.top - box.height / 2) / (innerHeight + box.height);
        scene.style.setProperty('--mx', x.toFixed(3));
        scene.style.setProperty('--my', y.toFixed(3));
      }
    }
    function schedule() {
      if (!frame && !document.hidden && !reduced.matches) frame = requestAnimationFrame(render);
    }
    function move(e: PointerEvent) {
      if (e.pointerType !== 'touch' && !reduced.matches) { cursor.current = e; schedule(); }
    }
    function reset() { cursor.current = null; schedule(); }
    function sync() {
      if (document.hidden || reduced.matches) cursor.current = null;
      scenes.forEach(el => el.classList.toggle('in-motion', visible.has(el) && !document.hidden && !reduced.matches));
      schedule();
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const scene = entry.target as HTMLElement;
        if (entry.isIntersecting) visible.add(scene);
        else visible.delete(scene);
      }
      sync();
    });
    scenes.forEach(el => observer.observe(el));
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerleave', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('scroll', reset, { passive: true });
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', reset);
      cursor.current = null;
      window.removeEventListener('blur', reset);
      window.removeEventListener('scroll', reset);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, [path]);
  return cursor;
}
