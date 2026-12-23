import { Link } from 'react-router';
import Navigation from './Navigation';
import { useSeo } from '../hooks/useSeo';

export default function NotFound() {
  useSeo({
    title: 'Page not found — Limitrum',
    description:
      'The page you requested could not be found. Return to the Limitrum home page or research publications.',
    path: window.location.pathname,
    type: 'website',
    noindex: true,
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navigation />
      <main className="relative z-10 pt-24">
        <section className="section-padding">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-xs uppercase tracking-widest text-limitrum-steel font-medium mb-4">404</p>
            <h1 className="heading-lg mb-6">Page not found</h1>
            <p className="body-lg text-muted-foreground mb-10">
              The link may be broken or the page may have moved.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-foreground text-background font-semibold rounded-xl hover:opacity-90 transition-all text-sm"
              >
                Back to home
              </Link>
              <Link
                to="/research"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border text-foreground font-semibold rounded-xl hover:bg-muted transition-all text-sm"
              >
                Research &amp; publications
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}