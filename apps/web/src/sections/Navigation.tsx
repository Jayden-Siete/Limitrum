import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { FlaskConical, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const links = [
  ['How it works', '/#solution'],
  ['Guards', '/#guards'],
  ['Integrations', '/#integrations'],
  ['Docs', '/#docs'],
  ['Pricing', '/#pricing'],
  ['Research', '/research'],
];

export default function Navigation() {
  const { theme, toggleTheme } = useTheme();
  const { pathname, hash } = useLocation();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const path = pathname.replace(/\/$/, '') || '/';

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        menu.current?.focus();
      }
    }
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return (
    <nav ref={nav} aria-label="Main" className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="shell flex items-center justify-between gap-2 h-16 md:h-[72px]">
        <Link to="/" onClick={() => setOpen(false)} reloadDocument={path === '/research'} className="inline-flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap font-display text-lg sm:text-xl font-bold tracking-tight">
          <img src={theme === 'dark' ? '/assets/logo-white.png' : '/assets/logo-dark.png'} alt="" className="h-6 sm:h-7 w-auto" />
          Limitrum
        </Link>
        <div className="flex items-center gap-0 sm:gap-3 lg:order-last">
          <button onClick={toggleTheme} className="grid size-10 place-items-center rounded-lg hover:bg-muted"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link to="/lab" onClick={() => setOpen(false)} reloadDocument={path === '/research'} aria-current={path === '/lab' ? 'page' : undefined}
            className="btn btn-primary whitespace-nowrap px-2 min-[360px]:px-3 sm:px-5">
            <FlaskConical className="hidden min-[360px]:block" size={16} /> Labs
          </Link>
          <button ref={menu} onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open} aria-controls="site-links" className="grid size-10 place-items-center rounded-lg hover:bg-muted lg:hidden">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <div id="site-links" className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-auto flex-col bg-background border-b p-4 shadow-lg lg:static lg:flex lg:flex-row lg:gap-6 xl:gap-8 lg:shadow-none lg:p-0 lg:border-0 lg:bg-transparent`}>
          {links.map(([label, href]) => (
            <Link key={href} to={href} onClick={() => setOpen(false)} reloadDocument={href === '/research' || path === '/research'}
              aria-current={path + hash === href ? 'location' : undefined}
              className="p-3 lg:px-1 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current]:text-foreground">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
