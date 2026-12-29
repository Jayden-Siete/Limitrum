import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export default function CodeBlock({ value, label }: { value: string; label?: string }) {
  const [status, setStatus] = useState('Copy');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied');
    } catch {
      setStatus('Select and copy manually');
    }
    window.setTimeout(() => setStatus('Copy'), 1800);
  }

  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap justify-end items-center gap-2 border-b px-4">
        {label && <span className="mr-auto font-mono text-xs text-muted-foreground">{label}</span>}
        <button className="inline-flex min-h-11 items-center gap-2 text-sm" onClick={copy} aria-live="polite">
          {status === 'Copied' ? <Check size={16} /> : <Copy size={16} />} {status}
        </button>
      </div>
      <pre className="p-4 text-xs sm:text-sm leading-relaxed"><code>{value}</code></pre>
    </div>
  );
}
