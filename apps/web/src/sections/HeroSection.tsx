import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle2, Download, FileArchive, Github, ShieldCheck, Terminal } from 'lucide-react';

type Release = { version: string; sha256: string; bytes: number };
const archive = '/downloads/limitrum-self-hosted.zip';

async function getRelease(signal?: AbortSignal): Promise<Release> {
  const response = await fetch('/downloads/release.json', { cache: 'no-store', signal });
  if (!response.ok) throw Error();
  const release: Release = await response.json();
  if (!/^[a-f0-9]{64}$/.test(release.sha256) || !release.version || !(release.bytes > 0)) throw Error();
  return release;
}

export default function HeroSection() {
  const [release, setRelease] = useState<Release>();
  const [status, setStatus] = useState<'idle' | 'checking' | 'verified' | 'failed'>('idle');
  useEffect(() => {
    const controller = new AbortController();
    getRelease(controller.signal).then(setRelease).catch(() => {
      if (!controller.signal.aborted) setStatus('failed');
    });
    return () => controller.abort();
  }, []);

  async function download() {
    setStatus('checking');
    try {
      const current = release ?? await getRelease();
      setRelease(current);
      const response = await fetch(archive, { cache: 'no-store' });
      if (!response.ok) throw Error();
      const file = await response.blob();
      if (file.size !== current.bytes) throw Error();
      const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
      if (digest !== current.sha256) throw Error();
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(file);
      anchor.download = 'limitrum-self-hosted.zip';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
      setStatus('verified');
    } catch {
      setRelease(undefined);
      setStatus('failed');
    }
  }
  return (
    <section className="hero relative border-b">
      <div className="shell grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="mx-auto max-w-xl text-center lg:text-left">
          <p className="eyebrow mb-5">Open source · Self-hosted</p>
          <h1 className="heading-xl">The policy kernel for <span className="text-gradient">AI agents</span></h1>
          <p className="body-lg mt-6 text-muted-foreground">
            Check each tool call before it runs. Set spending limits, restrict destinations and keep an audit log on your own machine.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link className="btn btn-primary" to="/lab">Build a policy <ArrowRight size={17} /></Link>
            <a className="btn border bg-background hover:bg-muted" href="#docs">Installation guide</a>
          </div>
        </div>

        <div id="download" className="console mx-auto w-full max-w-xl overflow-hidden rounded-2xl text-slate-100">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 font-mono text-xs text-slate-300">
            <span className="flex items-center gap-2"><Terminal size={17} /> Self-hosted kit</span>
            <a className="flex items-center gap-2 hover:underline" href="https://github.com/Jayden-Siete/Limitrum/tree/release/limitrum-0.2.0-rc.1">
              <Github size={16} /> Source
            </a>
          </div>
          <div className="p-5 sm:p-7">
            <div className="flex items-center gap-4">
              <div className="rounded-xl border border-sky-200/20 bg-sky-300/10 p-3 text-sky-200"><FileArchive size={28}/></div>
              <div>
                <h2 className="text-xl font-semibold sm:text-2xl">Limitrum {release && `v${release.version}`}</h2>
                <p className="mt-1 text-sm text-slate-300">Node.js 24 LTS · MIT {release && `· ${Math.ceil(release.bytes / 1024)} KiB`}</p>
              </div>
            </div>
            <p className="my-5 text-sm leading-relaxed text-slate-300">
              Includes the HTTP gateway, MCP server, SDK, CLI and an offline policy editor. Install dependencies once with npm.
            </p>
            <div className="rounded-lg border border-white/10 bg-slate-950/40 p-4 font-mono text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sky-200"><ShieldCheck size={16}/> SHA-256</span>
                <a className="text-slate-300 underline underline-offset-4" href="/downloads/SHA256SUMS" download>Checksum</a>
              </div>
              <p className="mt-2 break-all leading-5 text-slate-300">{release?.sha256 ?? (status === 'failed' ? 'Release unavailable' : 'Loading release…')}</p>
            </div>
            <button className="btn mt-5 w-full bg-slate-100 text-slate-950 hover:bg-sky-100 disabled:opacity-60" disabled={status === 'checking' || (!release && status === 'idle')} onClick={download}>
              {status === 'verified' ? <CheckCircle2 size={18} /> : <Download size={18} />}
              {status === 'checking' ? 'Verifying…' : status === 'verified' ? 'Verified · Download again' : 'Verify & download ZIP'}
            </button>
            <p role="status" className="mt-3 text-center text-xs leading-5 text-slate-300">
              {status === 'failed' ? 'Could not verify the archive. Refresh and retry, or use the source link.' :
                status === 'verified' ? 'SHA-256 matched. Unzip the kit and follow the installation guide.' :
                'Free to run on your hardware. No account required.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
