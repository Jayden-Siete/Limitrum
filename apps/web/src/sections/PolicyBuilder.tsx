import { useState } from 'react';
import { ArrowRight, Download, FileJson, FolderOpen, ShieldCheck } from 'lucide-react';
import { defaults, policyFor, settingsFor, type Settings } from '../lib/policy';
import CodeBlock from '../components/CodeBlock';

type Report = {
  agent: string; now: string; total: number; blocked: number; approved: number;
  events: { time: number; action: string; target: string; decision: string; amount: number; reason: string }[];
};
const report = document.getElementById('report');
const snapshot: Report | null = report?.textContent ? JSON.parse(report.textContent) : null;

function Dashboard({ data }: { data: Report }) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const events = data.events.filter(e => (filter === 'All' || e.decision === filter.toLowerCase()) &&
    [e.action, e.target, e.reason].some(item => item.toLowerCase().includes(query.toLowerCase())));
  const usd = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
  return <section className="space-y-6">
    <p className="eyebrow">Private report · {data.agent}</p>
    <h1 className="heading-lg">Decision log</h1>
    <p className="text-muted-foreground">Snapshot at {new Date(data.now).toUTCString()}. Run <code>node limitrum.mjs report</code> and reload to refresh.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {[['Allowed today', data.total - data.blocked], ['Blocked today', data.blocked], ['Authorized today', usd(data.approved)]].map(([label, value]) =>
        <div key={label} className="rounded-xl border bg-card p-5"><p className="text-sm text-muted-foreground">{label} · UTC</p><strong className="text-2xl">{value}</strong></div>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {['All', 'Allowed', 'Blocked'].map(value => <button className="btn border aria-pressed:bg-foreground aria-pressed:text-background" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
      <input type="search" className="field min-w-0 flex-1 basis-52" aria-label="Filter decisions" placeholder="Search decisions" value={query} onChange={e => setQuery(e.target.value)} />
    </div>
    <p className="text-sm text-muted-foreground">{events.length} of the latest {data.events.length} decisions. Amounts reflect requests authorized by the gateway. Actual provider charges may differ.</p>
    {events.map((e, i) => <article key={i} className="space-y-2 border-t py-4 text-sm">
      <div className="flex flex-wrap gap-3"><strong className={e.decision === 'blocked' ? 'text-rose-300' : 'text-emerald-300'}>{e.decision}</strong>
        <span>{usd(e.amount)}</span><time className="text-muted-foreground sm:ml-auto">{new Date(e.time).toUTCString()}</time></div>
      <p className="font-mono">{e.action} → {e.target}</p><p className="text-muted-foreground">{e.reason}</p>
    </article>)}
  </section>;
}

function serialize(input: Settings) {
  try { return { value: JSON.stringify(policyFor(input), null, 2), error: '' }; }
  catch (error) { return { value: '', error: (error as Error).message }; }
}

export default function PolicyBuilder() {
  const [input, setInput] = useState(defaults);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  if (snapshot) return <Dashboard data={snapshot} />;
  const result = serialize(input);
  const edit = (key: keyof Settings) => ({
    value: input[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setError('');
      setInput({ ...input, [key]: e.target.value });
    },
  });
  async function load(file: File) {
    try {
      if (file.size > 32768) throw Error();
      const data = JSON.parse(await file.text());
      const next = settingsFor(data);
      // Reimport only exact Labs exports. Never silently drop custom CLI rules.
      if (JSON.stringify(policyFor(next)) !== JSON.stringify(data)) throw Error();
      setInput(next);
      setError('');
    } catch { setError('Choose an unchanged Labs JSON file, up to 32 KB. For custom rules use the CLI.'); }
  }
  const filename = 'limitrum.policy.json';
  const instructions = `npm ci --ignore-scripts
node limitrum.mjs setup ${filename}
node limitrum.mjs start`;
  return <section>
    <div className="mb-8 max-w-2xl space-y-4">
      <p className="eyebrow">Limitrum Labs</p>
      <h1 className="heading-lg">Build your agent policy</h1>
      <p className="body-lg text-muted-foreground">Define where your agent can connect and how much it can spend. Your settings stay in this browser until you download the file.</p>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-2xl border bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={20}/> Limits</h2>
          <label className="relative flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted focus-within:ring-2">
            <FolderOpen size={16}/> Open policy
            <input className="absolute inset-0 w-full cursor-pointer opacity-0" type="file" accept=".json" onChange={e => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = '';
            }} />
          </label>
        </div>
        <label className="block text-sm font-medium">Agent ID<input className="field mt-2" spellCheck={false} maxLength={63} {...edit('id')}/></label>
        <label className="block text-sm font-medium">Allowed domains
          <textarea className="field mt-2 resize-y" rows={2} spellCheck={false} {...edit('domains')}/>
          <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">Separate domains with commas or new lines. Each entry includes its subdomains.</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium">Daily USD<input className="field mt-2" inputMode="decimal" {...edit('day')}/></label>
          <label className="text-sm font-medium">Per call USD<input className="field mt-2" inputMode="decimal" {...edit('cap')}/></label>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Two zeros restrict the agent to zero-cost calls. Your app supplies the cost. The daily limit resets at midnight UTC.</p>
        <label className="block text-sm font-medium">Calls per minute<input className="field mt-2" inputMode="numeric" {...edit('rate')}/></label>
        {(error || result.error) && <p role="alert" className="text-sm text-red-700 dark:text-rose-300">{error || result.error}</p>}
        <a className="btn btn-primary w-full aria-disabled:opacity-50" aria-disabled={!result.value || !!error}
          href={result.value && !error ? 'data:application/json;charset=utf-8,' + encodeURIComponent(result.value + '\n') : undefined}
          download={filename}><Download size={17}/> Download policy</a>
        {error && <button className="text-sm underline" onClick={() => setError('')}>Keep current settings</button>}
      </div>
      <div className="space-y-5">
        <div className="console rounded-2xl p-5 text-slate-100 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Apply your policy</h2>
            <button className="inline-flex min-h-10 items-center gap-2 text-sm text-sky-200 hover:underline" aria-expanded={preview} onClick={() => setPreview(!preview)}>
              <FileJson size={16}/>{preview ? 'Hide JSON' : 'View JSON'}
            </button>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-300">Unzip the self-hosted kit. Place <code>{filename}</code> beside <code>limitrum.mjs</code>. With Node.js 24 installed, run these commands in that folder.</p>
          <p className="mt-3 text-sm leading-6 text-slate-300">To update an existing agent, stop the gateway first and keep its ID. Setup preserves its audit history.</p>
        </div>
        {preview && (result.value ? <CodeBlock label={filename} value={result.value}/> : <p>Resolve the input errors to view your policy.</p>)}
        <CodeBlock label="Terminal" value={instructions}/>
        <div className="space-y-3 rounded-xl border bg-card p-5 text-sm leading-6">
          <h2 className="font-display text-lg font-semibold">Inspect real calls</h2>
          <p className="text-muted-foreground">From a second terminal, run <code>node limitrum.mjs fetch</code> with an allowed public HTTPS URL. Run <code>node limitrum.mjs report</code> to save your decisions in a private HTML file.</p>
          <a target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 font-semibold hover:underline" href={report ? 'https://limitrum.com/#download' : '/#download'}>Get the self-hosted kit <ArrowRight size={16}/></a>
        </div>
      </div>
    </div>
  </section>;
}
