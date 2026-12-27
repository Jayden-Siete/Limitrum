import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Sun, Moon, Menu, X, Github } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const navLinks = [
  { label: 'Problem', href: '#problem', to: '/#problem' },
  { label: 'Solution', href: '#solution', to: '/#solution' },
  { label: 'Integrations', href: '#integrations', to: '/#integrations' },
  { label: 'Docs', href: '#docs', to: '/#docs' },
  { label: 'Guards', href: '#guards', to: '/#guards' },
  { label: 'Pricing', href: '#pricing', to: '/#pricing' },
];

export default function Navigation() {
  const navRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (navRef.current) {
      navRef.current.style.opacity = '1';
      navRef.current.style.transform = 'translateY(0)';
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== '/') {
      setActiveSection('research');
      return;
    }

    const ids = navLinks.map((link) => link.href.slice(1));
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveSection(visible.target.id);
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: [0, 0.25, 0.5, 1] }
    );

    for (const id of ids) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }

    return () => observer.disconnect();
  }, [location.pathname]);

  return (
    <nav
      ref={navRef}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-background/80 backdrop-blur-xl border-b border-border/50'
          : 'bg-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-20">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-3">
            <img
              src={theme === 'dark' ? '/assets/logo-white.png' : '/assets/logo-dark.png'}
              alt="Limitrum"
              className="h-8 w-auto"
            />
            <span className="font-display font-semibold text-foreground text-lg">Limitrum</span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-8">
            {navLinks.map((link) => {
              const isActive = location.pathname === '/' && activeSection === link.href.slice(1);
              return (
                <Link
                  key={link.href}
                  to={link.to}
                  aria-current={isActive ? 'true' : undefined}
                  className={`text-sm transition-colors duration-300 ${
                    isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <a href="/lab" className="text-sm text-muted-foreground transition-colors duration-300 hover:text-foreground">
              Labs
            </a>
            <Link
              to="/research"
              aria-current={location.pathname === '/research' ? 'page' : undefined}
              className={`text-sm transition-colors duration-300 ${
                location.pathname === '/research'
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Research
            </Link>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-3">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg hover:bg-muted transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5 text-foreground" />
              ) : (
                <Moon className="w-5 h-5 text-foreground" />
              )}
            </button>

            {/* CTA */}
            <Link
              to="/#demo"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-foreground text-background text-sm font-semibold rounded-lg hover:opacity-90 transition-all duration-300"
            >
              Try Sandbox
            </Link>
            <a
              href="https://github.com/Jayden-Siete/Limitrum"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 border border-border text-foreground text-sm font-semibold rounded-lg hover:bg-muted transition-all duration-300"
            >
              <Github className="w-4 h-4" />
              GitHub
            </a>

            {/* Mobile menu */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2 rounded-lg hover:bg-muted transition-colors"
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <div className="md:hidden py-4 border-t border-border/50">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {link.label}
              </Link>
            ))}
            <a href="/lab" className="block py-2 text-sm text-muted-foreground hover:text-foreground">
              Labs
            </a>
            <Link
              to="/research"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Research
            </Link>
            <a
              href="https://github.com/Jayden-Siete/Limitrum"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              GitHub
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
