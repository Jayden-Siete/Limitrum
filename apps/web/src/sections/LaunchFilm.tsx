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
    const change = () => { setReduce(pref.matches); setManual(undefined); };
    const sync = () => {
      v.autoplay = run && !document.hidden;
      if (!v.autoplay) v.pause();
      else void v.play().catch(() => setPlaying(false));
    };
    sync();
    pref.addEventListener('change', change);
    document.addEventListener('visibilitychange', sync);
    return () => {
      pref.removeEventListener('change', change);
      document.removeEventListener('visibilitychange', sync);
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
