import { useEffect, useRef } from 'react';

export default function LaunchFilm() {
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = film.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let visible = false;
    let pausedByViewer = false;
    const sync = () => {
      if ((!visible && !document.fullscreenElement) || document.hidden) video.pause();
      else if (!motion.matches && !connection?.saveData && !pausedByViewer && !video.ended)
        void video.play().catch(() => {});
    };
    const onPause = () => { if (visible && !document.hidden) pausedByViewer = true; };
    const onPlay = () => { pausedByViewer = false; };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.4;
      sync();
    }, { threshold: 0.4 });
    observer.observe(video);
    document.addEventListener('fullscreenchange', sync);
    video.addEventListener('pause', onPause);
    video.addEventListener('play', onPlay);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('visibilitychange', sync);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('play', onPlay);
    };
  }, []);

  return (
    <section aria-labelledby="film-title" className="film-panel">
      <div className="shell py-6 md:py-10">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="film-title" className="heading-lg">Introducing Limitrum</h2>
          <p className="eyebrow text-neutral-300">Silent film · 01:25 · EN / FR</p>
        </div>
        <video ref={film} aria-label="Introducing Limitrum" muted controls playsInline preload="none"
          poster="/assets/film-poster.jpg" src="/assets/launch.mp4">
          <track kind="captions" label="English" srcLang="en" src="/assets/en.vtt" default />
          <track kind="subtitles" label="Français" srcLang="fr" src="/assets/fr.vtt" />
        </video>
      </div>
    </section>
  );
}
