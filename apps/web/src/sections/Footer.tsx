import { sales } from '../lib/contact';
import { Github, Linkedin } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

function XLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      <path d="M13.86 10.47 21.13 2h-1.72l-6.31 7.35L8.06 2H2.25l7.63 11.12L2.25 22h1.72l6.68-7.77L15.98 22h5.81l-7.93-11.53Zm-2.36 2.74-.77-1.1L4.58 3.3h2.65l4.96 7.1.77 1.1 6.45 9.24h-2.65l-5.26-7.53Z" />
    </svg>
  );
}

export default function Footer() {
  const { theme } = useTheme();

  return (
    <footer className="relative border-t border-border">
      <div className="shell py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-10">
          {/* Brand */}
          <div className="md:col-span-1">
            <div className="flex items-center gap-3 mb-4">
              <a href="/" className="flex items-center gap-3">
                <img
                  src={theme === 'dark' ? '/assets/logo-white.png' : '/assets/logo-dark.png'}
                  alt=""
                  className="h-8 w-auto"
                />
                <span className="font-display font-semibold text-foreground text-lg">Limitrum</span>
              </a>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              An open-source policy kernel for AI agents, built by Sustainnov.
            </p>
          </div>

          {/* Product */}
          <div>
            <h4 className="font-display font-semibold text-foreground mb-4 text-sm uppercase tracking-wider">Product</h4>
            <ul className="space-y-2.5">
              <li>
                <a href="/#solution" className="text-sm text-muted-foreground hover:text-foreground transition-colors">How it works</a>
              </li>
              <li>
                <a href="/#guards" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Guards</a>
              </li>
              <li>
                <a href="/#integrations" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Integrations</a>
              </li>
              <li>
                <a href="/#docs" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Docs</a>
              </li>
              <li>
                <a href="/#pricing" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Pricing</a>
              </li>
              <li>
                <a href="/lab" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Labs</a>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h4 className="font-display font-semibold text-foreground mb-4 text-sm uppercase tracking-wider">Resources</h4>
            <ul className="space-y-2.5">
              <li>
                <a href="/research" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Research</a>
              </li>
              <li>
                <a href="https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/docs/GETTING_STARTED.md" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Use in a real project</a>
              </li>
              <li>
                <a href="https://github.com/Jayden-Siete/Limitrum/tree/release/limitrum-0.2.0-rc.1/packages/sdk" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground transition-colors">API Reference</a>
              </li>
              <li>
                <a href="https://github.com/Jayden-Siete/Limitrum" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground transition-colors">GitHub</a>
              </li>
              <li>
                <a href="https://github.com/Jayden-Siete/Limitrum/blob/release/limitrum-0.2.0-rc.1/SECURITY.md" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Security</a>
              </li>
            </ul>
          </div>

          {/* Social */}
          <div>
            <h4 className="font-display font-semibold text-foreground mb-4 text-sm uppercase tracking-wider">Connect</h4>
            <a className="mb-4 block text-sm text-muted-foreground hover:underline" href={`mailto:${sales}`}>{sales}</a>
            <div className="flex gap-3">
              <a href="https://github.com/Jayden-Siete/Limitrum" target="_blank" rel="noopener noreferrer" aria-label="Limitrum on GitHub" className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-limitrum-steel/10 transition-all">
                <Github className="w-4 h-4" />
              </a>
              <a href="https://x.com/limitrum" target="_blank" rel="noopener noreferrer" aria-label="Limitrum on X" className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-limitrum-steel/10 transition-all">
                <XLogo className="w-4 h-4" />
              </a>
              <a href="https://www.linkedin.com/company/limitrum" target="_blank" rel="noopener noreferrer" aria-label="Limitrum on LinkedIn" className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-limitrum-steel/10 transition-all">
                <Linkedin className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Jay Ess Agba / Sustainnov. Software MIT · Report CC BY 4.0.
          </p>
          <div className="flex gap-6">
            <a href={`mailto:${sales}?subject=Limitrum%20Privacy`} className="text-xs text-muted-foreground hover:text-foreground transition-colors">Privacy</a>
            <a href={`mailto:${sales}?subject=Limitrum%20Terms`} className="text-xs text-muted-foreground hover:text-foreground transition-colors">Terms</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
