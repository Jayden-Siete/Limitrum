import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

export default function ExecutionLayers() {
  const scene = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const followSystem = () => setEnabled(!motion.matches);
    motion.addEventListener('change', followSystem);
    return () => motion.removeEventListener('change', followSystem);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const root = scene.current!;
    const hero = root.parentElement!;
    let frame = 0, sample = 0, start = 0, count = 0;
    let visible = !('IntersectionObserver' in window);
    let pointer: PointerEvent | undefined;
    const active = () => visible && !document.hidden;
    function update() {
      frame = 0;
      if (!active()) return;
      const box = hero.getBoundingClientRect();
      const progress = Math.max(-1, Math.min(1, -box.top / box.height));
      const x = pointer ? 2*(pointer.clientX-box.left)/box.width-1 : progress * .65;
      const y = pointer ? 2*(pointer.clientY-box.top)/box.height-1 : progress * .85;
      root.style.setProperty('--x', x.toFixed(3));
      root.style.setProperty('--y', y.toFixed(3));
    }
    function measure(now: number) {
      if (!start) start = now;
      else count++;
      if (now-start < 1200) sample = requestAnimationFrame(measure);
      else if (count*1000 < 45*(now-start)) root.classList.add('economy');
    }
    function sync() {
      cancelAnimationFrame(sample);
      cancelAnimationFrame(frame);
      frame = sample = count = start = 0;
      pointer = undefined;
      root.classList.toggle('playing', active());
      if (!active()) return;
      update();
      if (!root.classList.contains('economy')) sample = requestAnimationFrame(measure);
    }
    function move(e?: PointerEvent) {
      pointer = e;
      if (active() && !frame) frame = requestAnimationFrame(update);
    }
    const leave = () => move();
    const release = (e: PointerEvent) => { if (e.pointerType !== 'mouse') leave(); };
    const observer = visible ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer?.observe(root);
    sync();
    const listeners = new AbortController();
    const options = {signal: listeners.signal, passive: true};
    document.addEventListener('visibilitychange', sync, options);
    window.addEventListener('scroll', leave, options);
    hero.addEventListener('pointermove', move, options);
    hero.addEventListener('pointerdown', move, options);
    hero.addEventListener('pointerup', release, options);
    hero.addEventListener('pointercancel', leave, options);
    hero.addEventListener('pointerleave', leave, options);
    return () => {
      observer?.disconnect();
      listeners.abort();
      cancelAnimationFrame(sample);
      cancelAnimationFrame(frame);
      root.classList.remove('playing');
      root.style.removeProperty('--x');
      root.style.removeProperty('--y');
    };
  }, [enabled]);
  return <>
    <div ref={scene} className="optics" aria-hidden="true">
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
    </div>
    <button type="button" className="motion-toggle" onClick={() => setEnabled(!enabled)}>
      {enabled ? <Pause size={14}/> : <Play size={14}/>}
      {enabled ? 'Pause layers' : 'Play layers'}
    </button>
  </>;
}
