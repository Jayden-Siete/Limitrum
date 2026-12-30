import { useEffect } from 'react';

export function useSceneMotion(path: string) {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const scenes = document.querySelectorAll<HTMLElement>('.launch > section, footer, .research header, .lab-shell');
    const visible = new Set<HTMLElement>();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let pointer: PointerEvent | undefined;
    function render() {
      frame = 0;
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
      if (e.pointerType === 'mouse') { pointer = e; schedule(); }
    }
    function reset() { pointer = undefined; schedule(); }
    function sync() {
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
    window.addEventListener('scroll', schedule);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', reset);
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, [path]);
}
