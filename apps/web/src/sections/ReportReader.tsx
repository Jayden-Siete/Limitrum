import { useEffect, useRef, useState } from 'react';

const pdf = '/assets/research/report.pdf';

export default function ReportReader() {
  const wrapper = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(1);
  const [total, setTotal] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [texts, setTexts] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const matches = texts.flatMap((text,i) => search.trim() && text.includes(search.trim().toLowerCase()) ? [i+1] : []);
  function jump(n: number) {
    const el = stage.current!;
    const page = el.children[n-1] as HTMLElement;
    if (page) el.scrollTop = page.offsetTop;
  }
  useEffect(() => {
    const el = stage.current!;
    let stopped = false;
    const dispose: (() => void)[] = [];
    async function load() {
      // Mozilla PDF.js 5.4.624 is hosted locally, including its worker.
      const source = '/assets/pdfjs/pdf.min.mjs';
      const lib = await import(/* @vite-ignore */ source);
      if (stopped) return;
      lib.GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.mjs';
      const task = lib.getDocument(pdf);
      dispose.push(() => void task.destroy());
      const doc = await task.promise;
      if (stopped) return;
      setTotal(doc.numPages);
      const first = await doc.getPage(1);
      if (stopped) return;
      const size = first.getViewport({scale:1});
      const pages = Array.from({length:doc.numPages}, (_,i) => {
        const item = document.createElement('div');
        item.className = 'sheet';
        item.dataset.page = String(i+1);
        item.style.aspectRatio = String(size.width/size.height);
        item.setAttribute('aria-label', 'Report page '+(i+1));
        el.append(item);
        return item;
      });
      const active = new Set<HTMLElement>();
      async function paint(item:HTMLElement) {
        const canvas = document.createElement('canvas');
        const layer = document.createElement('div');
        layer.className = 'textLayer';
        item.replaceChildren(canvas,layer);
        const page = await doc.getPage(Number(item.dataset.page));
        if (!canvas.isConnected || stopped) return;
        const scale = item.clientWidth / size.width;
        const viewport = page.getViewport({scale});
        const ratio = Math.min(devicePixelRatio+0.5, 2, 2400/item.clientWidth);
        canvas.width = Math.round(viewport.width*ratio);
        canvas.height = Math.round(viewport.height*ratio);
        layer.style.setProperty('--total-scale-factor', String(scale));
        const text = new lib.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport});
        await Promise.all([text.render(),page.render({canvas,viewport,transform:[ratio,0,0,ratio,0,0]}).promise]);
      }
      const draw = (item:HTMLElement) => void paint(item).catch(() => {
        if (!stopped && active.has(item)) setError(true);
      });
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const item = entry.target as HTMLElement;
          if (entry.isIntersecting) { active.add(item); draw(item); }
          else { active.delete(item); item.replaceChildren(); }
        }
      }, {root:el,rootMargin:'300px 0px'});
      pages.forEach(item => observer.observe(item));
      let width = pages[0].clientWidth;
      const resize = new ResizeObserver(() => {
        if (pages[0].clientWidth === width) return;
        const position = el.scrollTop/(size.height*width/size.width+12);
        width = pages[0].clientWidth;
        el.scrollTop = position*(pages[0].clientHeight+12);
        active.forEach(draw);
      });
      resize.observe(pages[0]);
      dispose.push(() => { resize.disconnect(); observer.disconnect(); });
      const index:string[] = [];
      for (let i=1;i<=doc.numPages && !stopped;i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        index.push(content.items.map((part:{str?:string}) => part.str).join(' ').toLowerCase().replace(/\s+/g,' '));
      }
      if (!stopped) setTexts(index);
    }
    const lazy = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      lazy.disconnect();
      void load().catch(() => { if (!stopped) setError(true); });
    },{rootMargin:'600px'});
    lazy.observe(el);
    const escape = (e:KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false); };
    document.addEventListener('keydown',escape);
    return () => {
      stopped = true;
      document.removeEventListener('keydown',escape);
      lazy.disconnect();
      dispose.reverse().forEach(fn => fn());
      el.replaceChildren();
    };
  }, []);
  return <div ref={wrapper} id="report-preview" className={'reader scroll-mt-24 bg-card '+(expanded?'expanded':'')}>
    <div className="tools">
      <select aria-label="Report page" value={current} onChange={e => jump(+e.target.value)}>
        {Array.from({length:total},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
      </select> / {total || '…'}
      <button aria-label="Zoom out" disabled={zoom<=.75} onClick={()=>setZoom(zoom-.25)}>−</button>
      <button onClick={()=>setZoom(1)}>Fit width</button>
      <button aria-label="Zoom in" disabled={zoom>=3} onClick={()=>setZoom(zoom+.25)}>+</button>
      <button onClick={()=>setExpanded(!expanded)}>{expanded?'Exit full screen':'Full screen'}</button>
      <a href={pdf} download>Download PDF</a>
      <a href="https://zenodo.org/records/25544034">Zenodo</a>
      <a href="https://doi.org/10.5281/zenodo.25544034">DOI</a>
      <input type="search" aria-label="Search report" placeholder="Find in report" value={search} onChange={e=>setSearch(e.target.value)}/>
      {search && <button disabled={!matches.length} onClick={()=>jump(matches.find(i=>i>current) ?? matches[0])}>{matches.length} pages · Next</button>}
    </div>
    {error && <a className="btn" href={pdf}>Reader unavailable · Open PDF</a>}
    <div className="sheets" ref={stage} tabIndex={0} role="region" aria-label="Technical report"
      style={{'--sheet':zoom*100+'%'} as React.CSSProperties}
      onScroll={e => {
        const node=e.currentTarget;
        if (node.firstElementChild) setCurrent(Math.min(total,1+Math.floor((node.scrollTop+node.clientHeight*.35)/(node.firstElementChild.clientHeight+12))));
      }}/>
  </div>;
}
