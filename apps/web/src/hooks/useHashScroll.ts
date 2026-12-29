import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

export function useHashScroll() {
  const location = useLocation();
  useLayoutEffect(() => {
    const id = location.hash.slice(1);
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location]);
}
