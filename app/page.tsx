'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, Bug, Check, CircleHelp, Clipboard, Eye, EyeOff, FileText, Play, RotateCcw, ShieldCheck, Square, Sparkles, Terminal, TriangleAlert } from 'lucide-react';

type Invoice = { id: string; cartTotalCents: number; invoiceTotalCents: number; discrepancyCents: number; createdAt: string };
type BoardState = { capturing: boolean; eventCount: number; maskedCount: number; startedAt: string | null; stoppedAt: string | null; report: any; latest: any };
type Line = { id: string; name: string; qty: number; unitCents: number };

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const blankState: BoardState = { capturing: false, eventCount: 0, maskedCount: 0, startedAt: null, stoppedAt: null, report: null, latest: null };

export default function Home() {
  const [board, setBoard] = useState<any>(null);
  const [demo, setDemo] = useState<any>(null);
  const [state, setState] = useState(blankState);
  const [cart, setCart] = useState<Line[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [assistantReady, setAssistantReady] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [expected, setExpected] = useState('');

  useEffect(() => {
    let unsubscribe = () => {};
    let alive = true;
    void (async () => {
      const loadModule = (path: string) => import(/* webpackIgnore: true */ path);
      const { App, BugBoard } = await loadModule('/agentify/bugboard.js');
      const { DemoApp } = await loadModule('/agentify/demo-app.js');
      if (!alive) return;
      const nextBoard = new BugBoard();
      const nextDemo = new DemoApp(nextBoard);
      App.page = nextBoard;
      (window as any).BugBoard = nextBoard;
      (window as any).BugBoardDemo = nextDemo;
      setBoard(nextBoard);
      setDemo(nextDemo);
      setCart(nextDemo.getState().cart);
      const sync = () => {
        setState(nextBoard.getState());
        const next = nextDemo.getState();
        setCart(next.cart);
        setInvoice(next.invoice);
        setReviewed(Boolean(nextBoard.report?.reviewed));
        if (typeof nextBoard.report?.visitorAnswers?.expected_behavior === 'string') {
          setExpected(nextBoard.report.visitorAnswers.expected_behavior);
        }
      };
      unsubscribe = nextBoard.onChange(sync);
      sync();
      nextBoard.record('page_view', { page: 'BugBoard Task Tracker', build: 'demo-staging 1.4.2 (build 8841)' });
      try {
        await loadModule('/agentify/site.js');
        if (alive) setAssistantReady(true);
      } catch (error) {
        console.error('BugBoard assistant failed to mount', error);
      }
    })();
    return () => { alive = false; unsubscribe(); };
  }, []);

  const total = useMemo(() => cart.reduce((sum, line) => sum + line.qty * line.unitCents, 0), [cart]);
  const report = state.report;
  const draft = report?.draft || {};
  const maskedEntries = (board?.events || []).flatMap((event: any) =>
    Object.entries(event.detail || {})
      .filter(([, value]) => typeof value === 'string' && value.startsWith('[masked'))
      .map(([field, value]) => ({ at: event.at, field, value: String(value) })),
  );
  const timeline = (board?.events || []).slice(-8).reverse();
  const act = (fn: () => void) => { fn(); setState(board.getState()); };

  function setQuantity(line: Line, qty: number) {
    if (!demo) return;
    act(() => demo.setCartQty(line.id, qty));
  }
  function generateInvoice() {
    if (!demo) return;
    act(() => demo.generateInvoice());
  }
  function startCapture() { if (board) act(() => board.startCapture()); }
  function stopCapture() { if (board) act(() => board.stopCapture()); }
  function makeDraft() {
    if (!board) return;
    const evidence = board.captureSummary();
    const error = evidence.consoleErrors?.[0] || 'No invoice error captured yet.';
    const context = { app: 'BugBoard Task Tracker', build: 'demo-staging 1.4.2 (build 8841)', page: 'Invoices' };
    board.saveReport({
      summary: 'Invoice total is lower than the cart total when a line quantity exceeds nine.',
      expectedBehavior: expected || 'The invoice total should equal the sum of each line quantity multiplied by its unit price.',
      actualBehavior: error,
      reproSteps: ['Start capture.', 'Set Pro plan seat quantity to 12.', 'Generate the invoice and compare the invoice total with the cart total.'],
      appContext: context,
      selectedEvidence: [...(evidence.consoleErrors || []), ...(evidence.apiCalls || [])].slice(0, 5),
      hypotheses: ['Hypothesis: invoice quantity parsing keeps only the last digit for quantities above nine.'],
    });
    board.setCapturedFacts((evidence.timeline || []).slice(-8));
    board.setVisitorAnswers({ expected_behavior: expected || 'The invoice total should equal the sum of each line quantity multiplied by its unit price.' });
    setState(board.getState());
  }
  function updateDraft(fields: Record<string, unknown>) {
    if (!board) return;
    board.saveReport(fields);
    setState(board.getState());
  }
  function toggleReviewed() {
    if (!board?.report) makeDraft();
    board?.markReviewed(!reviewed);
    setReviewed(!reviewed);
    setState(board?.getState() || blankState);
  }
  async function copyReport() {
    const text = formatReport();
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }
  function formatReport() {
    const current = board?.report?.draft || draft;
    const visitorAnswers = board?.report?.visitorAnswers || {};
    const capturedFacts = board?.report?.capturedFacts || [];
    const masked = (board?.events || []).flatMap((event: any) => Object.entries(event.detail || {}).filter(([, value]) => typeof value === 'string' && value.startsWith('[masked')).map(([field, value]) => `${new Date(event.at).toISOString()} · ${field}: ${String(value)}`));
    return `# ${current.summary || 'Bug report'}\n\n**Expected behavior**\n${current.expectedBehavior || 'Not provided'}\n\n**Actual behavior**\n${current.actualBehavior || 'Not captured'}\n\n**Reproduction steps**\n${(current.reproSteps || []).map((step: string, index: number) => `${index + 1}. ${step}`).join('\n')}\n\n**App context**\nBugBoard Task Tracker · demo-staging 1.4.2 (build 8841)\n\n**Captured facts**\n${capturedFacts.map((item: string) => `- ${item}`).join('\n') || '- None recorded'}\n\n**Visitor-provided answers**\n${Object.entries(visitorAnswers).map(([key, value]) => `- ${key.replaceAll('_', ' ')}: ${String(value)}`).join('\n') || '- None provided'}\n\n**Selected evidence**\n${(current.selectedEvidence || []).map((item: string) => `- ${item}`).join('\n') || '- None selected'}\n\n**Masked at capture**\n${masked.join('\n') || '- No sensitive values detected'}\n\n**Agent hypotheses**\n${(current.hypotheses || []).map((item: string) => `- ${item}`).join('\n') || '- None recorded'}`;
  }
  function downloadReport() {
    if (!reviewed) return;
    const blob = new Blob([formatReport()], { type: 'text/markdown' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = href; link.download = 'bugboard-report.md'; link.click(); URL.revokeObjectURL(href);
  }

  return <main className="site-shell">
    <nav className="topbar"><a className="brand" href="#top"><span className="brand-mark"><Bug size={19}/></span> bugboard <span className="brand-tag">OPEN AGENTIC WEB</span></a><div className="nav-right"><span className="live-dot"/> browser session · local capture <a className="nav-link" href="#assistant">Agent network <ArrowRight size={14}/></a></div></nav>
    <section className="hero" id="top"><div className="hero-copy"><div className="eyebrow"><span/> STAGING QA WORKSPACE <span className="eyebrow-rule"/></div><h1>Catch the bug.<br/><em>Make it make sense.</em></h1><p>Reproduce a seeded invoice issue, capture the evidence, then turn it into a report your team can actually use.</p><div className="hero-actions"><a className="button button-primary" href="#workspace">Open the demo <ArrowRight size={16}/></a><a className="text-link" href="#how">How it works <ArrowRight size={14}/></a></div><div className="hero-proof"><span><ShieldCheck size={15}/> Captured in your browser</span><span className="proof-divider"/><span>Build 8841 <span className="mono-chip">STAGING</span></span></div></div><div className="hero-art" aria-hidden="true"><div className="art-grid"/><div className="art-card"><div className="art-head"><span className="art-icon"><Activity size={16}/></span><span>invoice.preview()</span><span className="art-status">200 OK</span></div><div className="art-line"><span>cart.total</span><b>$237.00</b></div><div className="art-line"><span>invoice.total</span><b className="bad-value">$47.00</b></div><div className="art-warning"><TriangleAlert size={15}/> mismatch detected <strong>−$190.00</strong></div><div className="art-footer"><span/> trace captured · 14:32:08.412</div></div><span className="orbit orbit-one"/><span className="orbit orbit-two"/><div className="art-label label-a">EVIDENCE <span>01</span></div><div className="art-label label-b">REPORT READY ↗</div></div></section>

    <section className="workspace" id="workspace"><div className="section-heading"><div><div className="eyebrow dark"><span/> YOUR REPRODUCTION SPACE</div><h2>One small bug. A much better report.</h2></div><div className="build-label"><span className="build-dot"/> BUGBOARD TASK TRACKER <b>·</b> demo-staging 1.4.2</div></div>
      <div className="workspace-grid"><section className="demo-panel"><div className="panel-top"><div><div className="panel-kicker">01 / STAGING APP</div><h3>Invoice preview</h3></div><div className="capture-state"><span className={state.capturing ? 'live-dot pulse' : 'state-dot'}/>{state.capturing ? 'CAPTURING' : 'IDLE'}</div></div><p className="panel-intro">A seeded regression hides the tens digit when an item quantity is above 9. Try it with the Pro plan seat below.</p><div className="invoice-window"><div className="invoice-window-head"><div className="window-dots"><i/><i/><i/></div><span>billing / invoice-preview</span><span className="window-secure"><ShieldCheck size={12}/> STAGING</span></div><div className="invoice-content"><div className="invoice-heading"><div><span className="tiny-label">CURRENT CART</span><h4>Order summary</h4></div><span className="item-count">{cart.length} ITEMS</span></div><div className="cart-table"><div className="cart-table-head"><span>ITEM</span><span>QTY</span><span>UNIT</span><span>AMOUNT</span></div>{cart.map(line => <div className="cart-row" key={line.id}><div className="product-cell"><span className="product-icon">{line.id.endsWith('1') ? 'P' : '+'}</span><span><b>{line.name}</b><small>{line.id}</small></span></div><input aria-label={`${line.name} quantity`} type="number" min="1" max="50" value={line.qty} onChange={e => setQuantity(line, Number(e.target.value))}/><span className="price-cell">{money(line.unitCents)}</span><b className="amount-cell">{money(line.qty * line.unitCents)}</b></div>)}<div className="cart-total"><span>Cart total</span><b>{money(total)}</b></div></div><div className="invoice-actions"><button className="button button-soft" onClick={generateInvoice}><FileText size={15}/>{invoice ? 'Regenerate invoice' : 'Generate invoice'}</button>{invoice && <span className="invoice-generated"><Check size={14}/> {invoice.id} generated</span>}</div>{invoice && <div className="invoice-result"><div><span className="result-label">INVOICE TOTAL</span><b>{money(invoice.invoiceTotalCents)}</b></div><div className="result-compare"><span>Cart total</span><b>{money(invoice.cartTotalCents)}</b></div><div className="result-error"><TriangleAlert size={15}/><span>Mismatch found</span><b>−{money(invoice.discrepancyCents)}</b></div></div>}</div></div><div className="capture-bar"><div className="capture-icon"><Activity size={16}/></div><div className="capture-copy"><b>{state.capturing ? 'Capture is recording' : 'Ready to capture'}</b><span>{state.capturing ? `${state.eventCount} timestamped events · ${state.maskedCount} masked` : 'Start here, then reproduce the invoice mismatch.'}</span></div>{state.capturing ? <button className="button button-danger" onClick={stopCapture}><Square size={13} fill="currentColor"/> Stop capture</button> : <button className="button button-dark" onClick={startCapture}><Play size={14} fill="currentColor"/> Start capture</button>}</div></section>

      <aside className="report-panel"><div className="report-head"><div><div className="panel-kicker">02 / REPORT BUILDER</div><h3>Bug report</h3></div><span className={reviewed ? 'review-badge reviewed' : 'review-badge'}>{reviewed ? <><Check size={12}/> REVIEWED</> : 'DRAFT'}</span></div><p className="panel-intro">Evidence, your context and agent hypotheses stay clearly separated. Edit any draft field before review.</p><label className="field-label" htmlFor="expected">What did you expect?</label><textarea id="expected" value={expected} onChange={e => { const value = e.target.value; setExpected(value); if (report) { board.setVisitorAnswers({ expected_behavior: value }); updateDraft({ expectedBehavior: value }); } }} placeholder="e.g. The invoice should match the cart total…" rows={3}/><div className="report-sources"><div className="source-row"><span className="source-mark source-capture"><Activity size={13}/></span><span><b>Captured facts</b><small>{state.eventCount ? `${state.eventCount} events · ${state.maskedCount} values masked` : 'Waiting for a capture'}</small></span><span className={state.eventCount ? 'source-status on' : 'source-status'}>{state.eventCount ? 'READY' : '—'}</span></div><div className="source-row"><span className="source-mark source-visitor"><Clipboard size={13}/></span><span><b>Your context</b><small>{expected ? 'Expected behavior added' : 'Add what should happen'}</small></span><span className={expected ? 'source-status on' : 'source-status'}>{expected ? 'ADDED' : '—'}</span></div><div className="source-row"><span className="source-mark source-agent"><Sparkles size={13}/></span><span><b>Agent hypotheses</b><small>{report?.agentHypotheses?.length || (draft.hypotheses?.length ?? 0) ? 'Separate, clearly labeled' : 'Use the assistant below'}</small></span><span className="source-status">OPTIONAL</span></div></div><button className="button button-primary report-generate" onClick={makeDraft} disabled={!state.eventCount}><Sparkles size={15}/> {report ? 'Refresh report draft' : 'Build report draft'} <ArrowRight size={15}/></button>{!state.eventCount && <span className="inline-hint">Start capture and generate the invoice first.</span>}
        {report && <div className="draft-preview"><div className="draft-preview-top"><span>REVIEWABLE DRAFT · EDITABLE</span></div><label className="field-label" htmlFor="draft-summary">Summary</label><input id="draft-summary" value={draft.summary || ''} onChange={e => updateDraft({ summary: e.target.value })}/><label className="field-label" htmlFor="draft-actual">What happened</label><textarea id="draft-actual" value={draft.actualBehavior || ''} onChange={e => updateDraft({ actualBehavior: e.target.value })} rows={3}/><label className="field-label" htmlFor="draft-steps">Reproduction steps · one per line</label><textarea id="draft-steps" value={(draft.reproSteps || []).join('\n')} onChange={e => updateDraft({ reproSteps: e.target.value.split('\n').map((step: string) => step.trim()).filter(Boolean) })} rows={4}/><label className="field-label" htmlFor="draft-hypotheses">Agent hypotheses · one per line</label><textarea id="draft-hypotheses" value={(draft.hypotheses || []).join('\n')} onChange={e => updateDraft({ hypotheses: e.target.value.split('\n').map((item: string) => item.trim()).filter(Boolean) })} rows={3}/><div className="evidence-block"><b>Captured evidence</b>{(draft.selectedEvidence || []).length ? <ul>{(draft.selectedEvidence || []).map((item: string, i: number) => <li key={i}>{item}</li>)}</ul> : <p>No evidence selected yet.</p>}</div><div className="evidence-block masked-block"><b>Masked at capture · {maskedEntries.length}</b>{maskedEntries.length ? <ul>{maskedEntries.map((item: any, i: number) => <li key={`${item.at}-${item.field}-${i}`}><code>{new Date(item.at).toLocaleTimeString()}</code> {item.field}: {item.value}</li>)}</ul> : <p>{state.eventCount ? 'No sensitive values were detected in this capture.' : 'Masked entries will appear here after capture.'}</p>}</div>{report?.visitorAnswers && Object.keys(report.visitorAnswers).length > 0 && <div className="evidence-block visitor-block"><b>Your answers</b><ul>{Object.entries(report.visitorAnswers).map(([key, value]) => <li key={key}><strong>{key.replaceAll('_', ' ')}</strong>: {String(value)}</li>)}</ul></div>}<button className="review-toggle" onClick={toggleReviewed}>{reviewed ? <><Check size={14}/> Reviewed · click to reopen</> : 'Mark reviewed to export'}</button><div className="export-actions"><button onClick={copyReport} disabled={!reviewed}><Clipboard size={14}/>{copied ? 'Copied' : 'Copy'}</button><button onClick={downloadReport} disabled={!reviewed}><ArrowDownToLine size={14}/> Download .md</button></div></div>}</aside></div>
      <div className="event-strip"><span className="event-strip-icon"><Terminal size={15}/></span><div><b>Capture trace</b><span>{state.eventCount ? `${state.eventCount} events · in-memory only` : 'No events yet'}</span></div><button onClick={() => setShowEvents(!showEvents)} disabled={!state.eventCount}>{showEvents ? 'Close trace' : 'Inspect trace'} <ArrowRight size={13}/></button></div>{showEvents && <div className="trace-list">{timeline.map((event: any) => <div key={event.seq}><span>{new Date(event.at).toLocaleTimeString()}</span><b>{event.type}</b><code>{JSON.stringify(event.detail)}</code></div>)}</div>}
    </section>

    <section className="assistant-wrap" id="assistant"><div className="assistant-intro"><div><div className="eyebrow dark"><span/> 03 / OPEN AGENTIC WEB</div><h2>Bring in a second set of eyes.</h2><p>Two focused agents work together: one reads the capture, the other asks only what the trace can’t tell, then drafts a report for you to review.</p><div className="agent-pills"><span><i className="agent-orb orb-teal"/> report_assistant <b>FRONT AGENT</b></span><span><i className="agent-orb orb-violet"/> evidence_reader <b>SPECIALIST</b></span></div></div><div className="assistant-meta"><span className="network-mark"><Sparkles size={18}/></span><span>Published network<strong>bug_triage</strong><small>Browser-run · BYOK · 12 step limit</small></span></div></div><section className="assistant-card"><div className="assistant-card-top"><div><span className="assistant-orbit"><Sparkles size={16}/></span><span><b>BugBoard assistant</b><small>{assistantReady ? 'Network connected · you control your provider' : 'Loading browser agent network…'}</small></span></div><span className="privacy-tag"><ShieldCheck size={13}/> YOU CONTROL THE KEY</span></div><section id="assistant-runtime" className="assistant-runtime" aria-labelledby="assistant-heading"><h2 id="assistant-heading">Ask BugBoard</h2><p>The report assistant summarizes your capture, asks up to three questions about what the evidence cannot establish, and drafts a report you review above.</p><p className="assistant-note">Your messages and the page data the agents read go to the LLM provider you choose in AI model settings. Capture stays in memory in this browser tab.</p><p id="assistant-status" role="status">Connecting the assistant… If it cannot load, the demo and report builder still work.</p><div id="agent-app"><div data-ns-slot="header"/><div className="assistant-panels"><div data-ns-slot="chat"/><div data-ns-slot="agents"/></div><div data-ns-slot="settings"/></div></section></section></section>
    <section className="how-section" id="how"><div className="how-title"><div className="eyebrow dark"><span/> DESIGNED FOR REVIEW</div><h2>Evidence first.<br/>Assumptions labeled.</h2></div><div className="how-cards"><article><span className="step-no">01</span><Activity size={18}/><h3>Reproduce</h3><p>Trigger one deterministic issue in a seeded staging workspace.</p></article><article><span className="step-no">02</span><ShieldCheck size={18}/><h3>Capture safely</h3><p>Allowlisted events only. Sensitive values are masked before they enter the trace.</p></article><article><span className="step-no">03</span><FileText size={18}/><h3>Review & export</h3><p>Inspect what the agents wrote, then copy or download the report yourself.</p></article></div></section>
    <footer><a className="brand" href="#top"><span className="brand-mark"><Bug size={17}/></span> bugboard</a><span>Open Agentic Web · Local-first QA demo</span><span>NO ACCOUNTS · NO BACKEND · YOUR CALL</span></footer>
  </main>;
}
