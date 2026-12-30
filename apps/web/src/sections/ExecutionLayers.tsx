import { useEffect, useRef } from 'react';

export default function ExecutionLayers() {
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = scene.current!;
    const hero = root.parentElement!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, sample = 0, start = 0, count = 0;
    let visible = false;
    let pointer: PointerEvent | undefined;
    const active = () => visible && !document.hidden && !motion.matches;
    function update() {
      frame = 0;
      if (!active()) return;
      const box = hero.getBoundingClientRect();
      const x = pointer ? 2*(pointer.clientX-box.left)/box.width-1 : 0;
      const y = pointer ? 2*(pointer.clientY-box.top)/box.height-1 : 0;
      // The compositor interpolates to each new target, including the return to rest.
      root.style.setProperty('--x', x.toFixed(3));
      root.style.setProperty('--y', y.toFixed(3));
    }
    function measure(now: number) {
      if (!start) start = now;
      else count++;
      if (now-start < 850) sample = requestAnimationFrame(measure);
      else {
        sample = 0;
        if (count*1000 < 45*(now-start)) root.classList.add('economy');
      }
    }
    function sync() {
      cancelAnimationFrame(sample);
      cancelAnimationFrame(frame);
      frame = sample = count = start = 0;
      pointer = undefined;
      if (!active()) return;
      update();
      if (!root.classList.contains('economy')) sample = requestAnimationFrame(measure);
    }
    function move(e?: PointerEvent) {
      if (e && e.pointerType !== 'mouse') return;
      pointer = e;
      if (active() && !frame) frame = requestAnimationFrame(update);
    }
    const leave = () => move();
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(root);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', leave);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      cancelAnimationFrame(sample);
      cancelAnimationFrame(frame);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave);
    };
  }, []);
  return <div ref={scene} className="optics" aria-hidden="true">
    <div className="caustic" />
    <div className="stack">
      {[0,1,2,3,4].map(i => <div key={i} className={'plate p'+i} style={{zIndex:5-i}}>
        <div className="float-face">
          <img alt="" width="1350" height="1350" src={`/assets/plate-${i}.webp`} />
          <i className="specular" />
        </div>
      </div>)}
      <i className="relay"/><i className="relay right-relay"/>
    </div>
  </div>;
}
