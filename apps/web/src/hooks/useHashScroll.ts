import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

type ScrollToHash = (id: string) => void;

export function useHashScroll(scrollTo: ScrollToHash) {
  const location = useLocation();
  const scrollToRef = useRef(scrollTo);

  useEffect(() => {
    scrollToRef.current = scrollTo;
  }, [scrollTo]);

  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const timer = window.setTimeout(() => scrollToRef.current(id), 80);
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.hash]);
}