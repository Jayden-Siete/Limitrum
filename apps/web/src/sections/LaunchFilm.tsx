import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

export default function LaunchFilm() {
  const film = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [manual, setManual] = useState<boolean>();
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const run = manual ?? !reduce;
  useEffect(() => {
    const v = film.current!;
    const pref = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      setReduce(pref.matches);
      setManual(previous => previous === false ? false : undefined);
    };
    let visible = !('IntersectionObserver' in window);
    // Start on arrival. Stop decoding below the fold after the first frames.
    let starting = !v.currentTime;
    let pending = false;
    let disposed = false;
    v.defaultMuted = v.muted = true;
    const sync = () => {
      if (disposed) return;
      v.autoplay = run && !document.hidden && (visible || starting);
      if (!v.autoplay) {
        v.pause();
      } else if (v.paused && !pending) {
        pending = true;
        void v.play().catch(() => {
          if (!disposed && v.paused) setPlaying(false);
        }).finally(() => { pending = false; });
      }
    };
    const started = () => {
      if (v.currentTime < .75) return;
      starting = false;
      v.removeEventListener('timeupdate', started);
      if (!visible) sync();
    };
    const observer = visible ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) starting = false;
      sync();
    });
    observer?.observe(v);
    if (starting) v.addEventListener('timeupdate', started);
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    pref.addEventListener('change', change, options);
    document.addEventListener('visibilitychange', sync, options);
    window.addEventListener('pageshow', sync, options);
    v.addEventListener('canplay', sync, options);
    // Retry a denied play request on a subsequent trusted activation.
    const retry = (event: Event) => {
      if (visible && v.paused && !(event.target instanceof Element && event.target.closest('.film-panel button'))) sync();
    };
    document.addEventListener('pointerup', retry, options);
    document.addEventListener('keyup', retry, options);
    sync();
    return () => {
      disposed = true;
      listeners.abort();
      observer?.disconnect();
      v.removeEventListener('timeupdate', started);
    };
  }, [run]);
  return <section className="film-panel" aria-label="Introducing Limitrum">
    <video ref={film} aria-label="Introducing Limitrum" muted loop playsInline autoPlay={run} preload={run ? "auto" : "metadata"}
      onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
      poster="/assets/film-poster.jpg" src="/assets/launch.mp4">
      <track kind="captions" label="English" srcLang="en" src="/assets/en.vtt" />
      <track kind="subtitles" label="Français" srcLang="fr" src="/assets/fr.vtt" />
    </video>
    <button type="button" aria-label={playing ? 'Pause film' : 'Play film'} onClick={() => {
      setManual(!playing);
      if (playing) film.current?.pause();
      else void film.current?.play().catch(() => setPlaying(false));
    }}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
  </section>;
}
