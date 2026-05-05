import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import {
  LANG, LangKey, STATES, BUSINESS_TYPES, REGION_TRACKS,
  CHECKLIST, SCHEMES, CALENDAR, GLOSSARY, FAQ, QUIZ,
  WHATS_NEW, PORTALS, TEMPLATES, WIZARD_STEPS,
  getTagClasses, buildSearchIndex,
} from "@/lib/vyapaar-data";

type TabId = "home" | "checklist" | "wizard" | "schemes" | "calendar" | "learn" | "chat";
type Msg = { role: "user" | "assistant"; content: string };

const SEARCH_INDEX = buildSearchIndex();

export default function Index() {
  const [lang, setLang] = useState<LangKey>("en");
  const [tab, setTab] = useState<TabId>("home");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [schemeFilter, setSchemeFilter] = useState("All");
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [calFilter, setCalFilter] = useState("all");
  const [glossSearch, setGlossSearch] = useState("");
  const [faqOpen, setFaqOpen] = useState<number | null>(null);
  const [qi, setQi] = useState(0);
  const [qa, setQa] = useState<number | null>(null);
  const [qs, setQs] = useState(0);
  const [qd, setQd] = useState(false);
  const [qr, setQr] = useState<{ correct: boolean }[]>([]);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Namaste! 🙏 I'm VyapaarSaathi — your business law guide.\n\nI can help you with:\n• How to register your business (step-by-step)\n• Which licenses you actually need\n• Government loans & schemes you qualify for\n• Tax deadlines you must not miss\n• Your workers' legal rights\n\nWhat would you like to know today?" }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [region, setRegion] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [wizStep, setWizStep] = useState(0);
  const [wizData, setWizData] = useState<Record<string, string>>({});
  const [wizErrors, setWizErrors] = useState<Record<string, string | null>>({});
  const [selTemplate, setSelTemplate] = useState<typeof TEMPLATES[0] | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [feedback, setFeedback] = useState({ rating: 0, comment: "", submitted: false });
  const [expandedChecklist, setExpandedChecklist] = useState<Record<string, boolean>>({});
  const [savedBadge, setSavedBadge] = useState(false);
  const msgEnd = useRef<HTMLDivElement>(null);
  const T = LANG[lang] || LANG.en;
  const checkDone = Object.values(done).filter(Boolean).length;

  // Persistence
  useEffect(() => {
    try {
      const saved = localStorage.getItem("vs_progress");
      if (saved) { const p = JSON.parse(saved); setDone(p.done || {}); setRegion(p.region || ""); setBusinessType(p.businessType || ""); }
    } catch { /* ignore */ }
  }, []);

  const saveProgress = useCallback(() => {
    try {
      localStorage.setItem("vs_progress", JSON.stringify({ done, region, businessType }));
      setSavedBadge(true);
      setTimeout(() => setSavedBadge(false), 2000);
    } catch { /* ignore */ }
  }, [done, region, businessType]);

  useEffect(() => { msgEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, aiLoading]);

  // Chat
  const sendChat = async (text?: string) => {
    const msg = text || chatInput.trim();
    if (!msg) return;
    setChatInput("");
    const newMsgs: Msg[] = [...messages, { role: "user", content: msg }];
    setMessages(newMsgs);
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("vyapaar-chat", {
        body: { messages: newMsgs, region, businessType, lang },
      });
      if (error) throw error;
      setMessages(prev => [...prev, { role: "assistant", content: data?.reply || "Sorry, please try again." }]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "⚠️ Connection issue. Please check your internet and try again." }]);
    }
    setAiLoading(false);
  };

  // Quiz
  const handleQ = (i: number) => { if (qa !== null) return; const ok = i === QUIZ[qi].a; setQa(i); if (ok) setQs(s => s + 1); setQr(r => [...r, { correct: ok }]); };
  const nextQ = () => { if (qi < QUIZ.length - 1) { setQi(i => i + 1); setQa(null); } else setQd(true); };
  const resetQ = () => { setQi(0); setQa(null); setQs(0); setQd(false); setQr([]); };

  // Wizard validation
  const validateWizStep = () => {
    const step = WIZARD_STEPS[wizStep];
    if (!("fields" in step) || !step.fields) return true;
    const errs: Record<string, string | null> = {};
    step.fields.forEach(f => { if (f.required && !wizData[f.id]) errs[f.id] = T.errorRequired; });
    setWizErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const wizRecs = () => {
    const r: { label: string; url?: string; must: boolean; time: string; note?: string }[] = [
      { label: "Udyam Registration (Free)", url: "https://udyamregistration.gov.in", must: true, time: "10 min" },
    ];
    if (wizData.btype?.includes("Food")) r.push({ label: "FSSAI License", url: "https://foscos.fssai.gov.in", must: true, time: "30–60 days" });
    const t = wizData.turnover || "";
    if (t.includes("40") || t.includes("1 Cr") || t.includes("Crore")) r.push({ label: "GST Registration", url: "https://gst.gov.in", must: true, time: "7 days" });
    const w = wizData.workers || "";
    if (w.includes("10") || w.includes("19") || w.includes("20")) r.push({ label: "ESI Registration", url: "https://esic.gov.in", must: true, time: "7 days" });
    if (w.includes("20")) r.push({ label: "Provident Fund (PF)", url: "https://epfindia.gov.in", must: true, time: "7 days" });
    const st = wizData.state;
    if (st && REGION_TRACKS[st]) REGION_TRACKS[st].extra.forEach(e => r.push({ label: e, must: false, time: "Varies" }));
    r.push({ label: "Shop & Establishment Act", must: true, time: "1–3 days", note: "Required in most states within 30 days" });
    return r;
  };

  const srx = useMemo(() => searchQ.trim().length > 1 ? SEARCH_INDEX.filter(i =>
    i.title.toLowerCase().includes(searchQ.toLowerCase()) ||
    i.body.toLowerCase().includes(searchQ.toLowerCase())
  ).slice(0, 8) : [], [searchQ]);

  const downloadT = (t: typeof TEMPLATES[0]) => {
    const b = new Blob([t.content], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `${t.name.replace(/ /g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const TABS: { id: TabId; icon: string; label: string }[] = [
    { id: "home", icon: "🏠", label: T.home },
    { id: "checklist", icon: "✅", label: T.checklist },
    { id: "wizard", icon: "🧭", label: T.wizard },
    { id: "schemes", icon: "💰", label: T.schemes },
    { id: "learn", icon: "📖", label: T.learn },
    { id: "chat", icon: "💬", label: T.chat },
  ];

  // ── SECTIONS ──

  const Home = () => (
    <div className="p-5 flex flex-col gap-5">
      {/* Hero */}
      <div className="bg-gradient-to-br from-earth via-clay to-amber rounded-2xl p-6 relative overflow-hidden">
        <div className="absolute -top-6 -right-6 w-28 h-28 rounded-full bg-gold/10" />
        <h1 className="text-2xl font-black text-cream leading-tight mb-2 whitespace-pre-line">
          {T.heroTitle}{"\n"}<span className="text-gold">{T.heroHL}</span>
        </h1>
        <p className="text-sm text-cream/80 leading-relaxed mb-5">{T.heroSub}</p>
        <div className="flex flex-col gap-2">
          <select value={region} onChange={e => setRegion(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-gold/30 bg-white/10 text-cream text-sm">
            <option value="" className="text-foreground">— {T.statePH} —</option>
            {STATES.map(s => <option key={s} value={s} className="text-foreground">{s}</option>)}
          </select>
          <select value={businessType} onChange={e => setBusinessType(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-gold/30 bg-white/10 text-cream text-sm">
            <option value="" className="text-foreground">— {T.bizPH} —</option>
            {BUSINESS_TYPES.map(b => <option key={b} value={b} className="text-foreground">{b}</option>)}
          </select>
        </div>
      </div>

      {/* Save + security */}
      <div className="flex justify-between items-center flex-wrap gap-2">
        <button onClick={saveProgress} className={`px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5 border transition-colors ${savedBadge ? "bg-sage text-cream border-sage" : "bg-muted text-foreground border-border"}`}>
          {savedBadge ? <>✓ {T.savedBadge}</> : <>💾 {T.saveProgress}</>}
        </button>
        <span className="text-xs text-muted-foreground flex items-center gap-1">🔒 {T.securityNote}</span>
      </div>

      {/* Search */}
      <div className="relative">
        <input value={searchQ} onChange={e => setSearchQ(e.target.value)} onFocus={() => setSearchOpen(true)} onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
          placeholder={T.searchPH} className="w-full py-3 pl-11 pr-10 rounded-xl border border-border bg-card text-sm focus:ring-2 focus:ring-ring" />
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg">🔍</span>
        {searchQ && <button onClick={() => setSearchQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">✕</button>}
        {searchOpen && searchQ.length > 1 && (
          <div className="absolute top-full mt-1.5 left-0 right-0 bg-card rounded-xl border border-border shadow-xl z-50 max-h-64 overflow-y-auto">
            {srx.length === 0 ? <div className="p-4 text-sm text-muted-foreground">{T.noResults}</div>
              : srx.map((r, i) => (
                <div key={i} onClick={() => { setTab(r.go as TabId); setSearchQ(""); }}
                  className="p-3 border-b border-border cursor-pointer hover:bg-muted transition-colors">
                  <div className="flex gap-2 items-center mb-1">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${getTagClasses(r.type)}`}>{r.type}</span>
                    <span className="font-bold text-sm">{r.title}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{r.body.slice(0, 80)}…</div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Quick nav */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { icon: "🧭", label: T.wizard, sub: "Step-by-step guide", go: "wizard" as TabId },
          { icon: "💰", label: T.schemes, sub: `${SCHEMES.length} schemes`, go: "schemes" as TabId },
          { icon: "✅", label: T.checklist, sub: `${checkDone}/${CHECKLIST.length} done`, go: "checklist" as TabId },
          { icon: "💬", label: T.chat, sub: "Ask in plain language", go: "chat" as TabId },
        ].map(({ icon, label, sub, go }) => (
          <div key={go} onClick={() => setTab(go)} className="vs-card p-4 cursor-pointer">
            <div className="text-2xl mb-2">{icon}</div>
            <div className="font-bold text-sm">{label}</div>
            <div className="text-xs text-amber font-semibold">{sub}</div>
          </div>
        ))}
      </div>

      {/* Progress */}
      <div className="vs-card p-5">
        <div className="flex justify-between mb-2.5">
          <span className="font-bold">{T.progressLabel}</span>
          <span className="text-sm text-amber font-bold">{checkDone}/{CHECKLIST.length}</span>
        </div>
        <div className="bg-muted rounded-md h-2.5 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-sage to-amber rounded-md transition-all duration-500" style={{ width: `${(checkDone / CHECKLIST.length) * 100}%` }} />
        </div>
        <div className="text-sm text-muted-foreground mt-2">
          {checkDone === 0 ? T.startJourney : checkDone === CHECKLIST.length ? T.fullyCompliant : `${CHECKLIST.length - checkDone} ${T.remaining}`}
        </div>
      </div>

      {/* What's New */}
      <div>
        <h2 className="text-lg font-bold text-earth mb-3 flex items-center gap-2">
          🆕 {T.newSection}
          <span className="text-xs bg-amber/20 text-amber px-2 py-0.5 rounded-full font-bold">VERIFIED</span>
        </h2>
        {WHATS_NEW.map((n, i) => (
          <div key={i} className="vs-card mb-2.5 p-4 border-l-4 border-l-amber">
            <div className="flex justify-between mb-1 flex-wrap gap-1">
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${getTagClasses(n.tag)}`}>{n.tag}</span>
              <span className="text-xs text-muted-foreground">{n.date}</span>
            </div>
            <div className="font-bold text-sm mb-1">{n.title}</div>
            <div className="text-xs text-muted-foreground leading-relaxed">{n.body}</div>
          </div>
        ))}
      </div>

      {/* Portals */}
      <div>
        <h2 className="text-lg font-bold text-earth mb-3">🔗 Official Government Portals</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {PORTALS.map((p, i) => (
            <a key={i} href={p.url} target="_blank" rel="noopener noreferrer">
              <div className="vs-card p-3">
                <div className="text-xl mb-1">{p.icon}</div>
                <div className="font-bold text-xs mb-0.5">{p.name}</div>
                <div className="text-xs text-sky">{p.desc}</div>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Feedback */}
      <div className="vs-card p-5">
        <h2 className="text-lg font-bold mb-1">{T.feedbackTitle}</h2>
        <p className="text-sm text-muted-foreground mb-4">{T.feedbackSub}</p>
        {!feedback.submitted ? (
          <>
            <div className="flex gap-1 mb-3">
              {[1, 2, 3, 4, 5].map(s => (
                <button key={s} onClick={() => setFeedback(f => ({ ...f, rating: s }))} className={`text-2xl transition-opacity ${feedback.rating >= s ? "opacity-100" : "opacity-25"}`}>⭐</button>
              ))}
            </div>
            <textarea value={feedback.comment} onChange={e => setFeedback(f => ({ ...f, comment: e.target.value }))} placeholder="What could be better?" rows={3}
              className="w-full p-3 rounded-lg border border-border text-sm resize-none mb-3" />
            <button onClick={() => setFeedback(f => ({ ...f, submitted: true }))} className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">Submit Feedback</button>
          </>
        ) : <div className="text-center p-3 text-sage font-bold">✅ Thank you! Your feedback helps improve this guide.</div>}
      </div>
    </div>
  );

  const ChecklistSection = () => (
    <div className="p-5">
      <h1 className="text-2xl font-black text-earth mb-1">3-Step Starter Checklist</h1>
      <p className="text-sm text-muted-foreground mb-5">Tap each item for full details. Tick when done.</p>
      {[1, 2, 3].map(s => (
        <div key={s} className="mb-6">
          <div className="flex items-center gap-2.5 mb-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-cream font-bold text-sm ${s === 1 ? "bg-sage" : s === 2 ? "bg-amber" : "bg-accent"}`}>
              {CHECKLIST.filter(c => c.step === s).every(c => done[c.id]) ? "✓" : s}
            </div>
            <div className="font-bold text-earth">Step {s}: {["Register", "License & Tax", "Ongoing Compliance"][s - 1]}</div>
          </div>
          {CHECKLIST.filter(c => c.step === s).map(c => (
            <div key={c.id} className={`vs-card mb-2.5 p-4 border-l-4 ${done[c.id] ? "border-l-sage" : "border-l-border"}`}>
              <div className="flex gap-3">
                <button onClick={() => setDone(d => ({ ...d, [c.id]: !d[c.id] }))}
                  className={`w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${done[c.id] ? "bg-sage border-sage" : "bg-card border-border"}`}>
                  {done[c.id] && <span className="text-cream text-xs font-bold">✓</span>}
                </button>
                <div className="flex-1">
                  <div className={`font-bold text-sm mb-1 ${done[c.id] ? "text-sage line-through" : ""}`}>{c.title}</div>
                  <div className="text-xs text-muted-foreground mb-2">{c.summary}</div>
                  <div className="flex gap-2 flex-wrap items-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${getTagClasses(c.tag)}`}>{c.tag}</span>
                    <span className="text-xs text-muted-foreground">⏱ {c.time}</span>
                    <span className="text-xs text-sage">💰 {c.cost}</span>
                    <button onClick={() => setExpandedChecklist(e => ({ ...e, [c.id]: !e[c.id] }))} className="text-xs text-sky font-semibold underline">
                      {expandedChecklist[c.id] ? "Hide details" : "How to do this →"}
                    </button>
                  </div>
                </div>
              </div>
              {expandedChecklist[c.id] && (
                <div className="mt-3 p-3 bg-paper rounded-lg text-xs leading-relaxed">
                  <p className="mb-2">{c.desc}</p>
                  {c.url && c.url !== "#" && (
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 bg-sky text-cream px-3 py-1.5 rounded-lg text-xs font-bold">
                      🔗 Open Official Portal ↗
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
      {region && REGION_TRACKS[region] && (
        <div className="bg-sky/10 border border-sky/30 rounded-xl p-5 mt-2">
          <div className="font-bold text-sm text-sky mb-2.5">📍 {region}-Specific Requirements</div>
          {REGION_TRACKS[region].extra.map((e, i) => (
            <div key={i} className="text-sm py-1.5 border-b border-border flex gap-2.5">
              <span className="text-sky">›</span>{e}
            </div>
          ))}
          <div className="mt-3 text-sm text-sky">📞 State Helpline: <strong>{REGION_TRACKS[region].helpline}</strong></div>
        </div>
      )}
    </div>
  );

  const Wizard = () => {
    const step = WIZARD_STEPS[wizStep];
    const total = WIZARD_STEPS.length;
    return (
      <div className="p-5">
        <h1 className="text-2xl font-black text-earth mb-1">{T.wizardTitle}</h1>
        <p className="text-sm text-muted-foreground mb-2">{T.wizardSub}</p>
        <div className="text-xs text-amber font-bold mb-2.5">{T.stepOf.replace("{n}", String(wizStep + 1)).replace("{total}", String(total))}</div>
        <div className="flex gap-1.5 mb-5">
          {WIZARD_STEPS.map((_, i) => (
            <div key={i} className={`flex-1 h-1.5 rounded-full transition-colors ${i <= wizStep ? "bg-amber" : "bg-muted"}`} />
          ))}
        </div>

        <div className="vs-card p-6 mb-4 animate-slide-in">
          <div className="text-3xl mb-2.5">{step.icon}</div>
          <h2 className="text-lg font-bold text-earth mb-4">{step.title}</h2>

          {"fields" in step && step.fields?.map(f => (
            <div key={f.id} className="mb-5">
              <label className="block font-bold text-sm mb-1.5 text-earth">
                {f.label}
                <span className={`ml-1.5 text-xs font-normal ${f.required ? "text-destructive" : "text-muted-foreground"}`}>
                  ({f.required ? T.required : T.optional})
                </span>
              </label>
              <select value={wizData[f.id] || ""} onChange={e => { setWizData(d => ({ ...d, [f.id]: e.target.value })); setWizErrors(er => ({ ...er, [f.id]: null })); }}
                className={`w-full p-3 rounded-lg border text-sm ${wizErrors[f.id] ? "border-destructive bg-destructive/5" : "border-border"}`}>
                <option value="">— Select —</option>
                {f.options.map(o => <option key={o}>{o}</option>)}
              </select>
              {wizErrors[f.id] && <div className="text-destructive text-xs mt-1 flex items-center gap-1">⚠ {wizErrors[f.id]}</div>}
            </div>
          ))}

          {"summary" in step && step.summary && (
            <div>
              <div className="font-bold text-sm text-earth mb-3">Based on your answers, here's what you need:</div>
              {wizRecs().map((r, i) => (
                <div key={i} className={`flex items-start gap-3 p-3 rounded-lg border mb-2 ${r.must ? "border-amber bg-amber/5" : "border-border"}`}>
                  <span className="text-lg mt-0.5">{r.must ? "✅" : "📌"}</span>
                  <div className="flex-1">
                    <div className="font-bold text-sm">{r.label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">⏱ {r.time}</div>
                    {r.note && <div className="text-xs text-sky mt-1">{r.note}</div>}
                  </div>
                  {r.must && <span className="text-xs bg-accent/20 text-accent px-2 py-0.5 rounded-full font-bold whitespace-nowrap">REQUIRED</span>}
                </div>
              ))}
            </div>
          )}

          {"final" in step && step.final && (
            <div className="text-center">
              <div className="text-5xl mb-3">🎉</div>
              <h2 className="text-xl font-black text-earth mb-2">You're Ready to Start!</h2>
              <p className="text-sm text-muted-foreground leading-relaxed mb-5">Your personalised checklist is ready. Use AI Help if you get stuck.</p>
              <div className="flex gap-2.5">
                <button onClick={() => setTab("checklist")} className="flex-1 py-3 rounded-xl bg-sage text-cream text-sm font-semibold">Go to Checklist</button>
                <button onClick={() => { setWizStep(0); setWizData({}); setWizErrors({}); }} className="flex-1 py-3 rounded-xl bg-muted text-sm font-semibold">Start Over</button>
              </div>
            </div>
          )}
        </div>

        {!("final" in step && step.final) && (
          <div className="flex gap-2.5">
            {wizStep > 0 && <button onClick={() => setWizStep(s => s - 1)} className="py-3 px-5 rounded-xl bg-muted text-sm font-semibold">← Back</button>}
            <button onClick={() => { if (validateWizStep()) setWizStep(s => s + 1); }} className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold">
              {wizStep === WIZARD_STEPS.length - 2 ? "See My Plan →" : "Next →"}
            </button>
          </div>
        )}

        {/* Templates */}
        <div className="mt-7">
          <h2 className="text-lg font-bold text-earth mb-1.5">📂 {T.templateTitle}</h2>
          <p className="text-sm text-muted-foreground mb-4">{T.templateSub}</p>
          {TEMPLATES.map((t, i) => (
            <div key={i} className="vs-card mb-2.5 p-4 flex items-center gap-3">
              <div className="text-2xl">{t.icon}</div>
              <div className="flex-1">
                <div className="font-bold text-sm">{t.name}</div>
                <span className="text-xs bg-sky/20 text-sky px-2 py-0.5 rounded-full font-bold">{t.type}</span>
              </div>
              <button onClick={() => setSelTemplate(t)} className="px-3 py-1.5 rounded-lg bg-amber/20 text-clay text-xs font-semibold">👁</button>
              <button onClick={() => downloadT(t)} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold">⬇</button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const SchemesSection = () => (
    <div className="p-5">
      <h1 className="text-2xl font-black text-earth mb-1">Government Schemes</h1>
      <p className="text-sm text-muted-foreground mb-4">Loans, grants & subsidies — verified official sources only</p>
      <div className="bg-sage/10 border border-sage/25 rounded-lg p-3 mb-4 text-xs text-sage">
        🔒 All schemes listed here are FREE to apply. If anyone charges a fee, it is a scam.
      </div>
      <div className="flex gap-2 overflow-x-auto pb-3 mb-4 scrollbar-hide">
        {["All", ...new Set(SCHEMES.map(s => s.cat))].map(cat => (
          <button key={cat} onClick={() => setSchemeFilter(cat)}
            className={`px-4 py-1.5 rounded-full text-xs whitespace-nowrap font-semibold border transition-colors ${schemeFilter === cat ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border"}`}>
            {cat}
          </button>
        ))}
      </div>
      {SCHEMES.filter(s => schemeFilter === "All" || s.cat === schemeFilter).map((s, i) => (
        <div key={i} className="vs-card mb-4 p-5">
          <div className="flex gap-3">
            <div className="text-3xl flex-shrink-0">{s.icon}</div>
            <div className="flex-1">
              <div className="flex justify-between flex-wrap gap-1 mb-1.5">
                <div className="font-extrabold">{s.name}</div>
                <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${getTagClasses(s.cat)}`}>{s.cat}</span>
              </div>
              <div className="text-lg font-bold text-amber mb-2">{s.amount}</div>
              <div className="text-sm text-muted-foreground mb-1">👤 <strong>Who:</strong> {s.who}</div>
              <div className="text-sm text-muted-foreground mb-3">📋 <strong>Apply:</strong> {s.how}</div>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                <button className="px-4 py-2 rounded-lg bg-sky text-cream text-sm font-semibold">Apply Now →</button>
              </a>
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  const CalendarSection = () => {
    const cm = CALENDAR[calMonth];
    const filteredTasks = calFilter === "all" ? cm.tasks : cm.tasks.filter(t => t.type === calFilter);
    return (
      <div className="p-5">
        <h1 className="text-2xl font-black text-earth mb-1">Tax & Compliance Calendar</h1>
        <p className="text-sm text-muted-foreground mb-4">Never miss a deadline</p>
        <div className="flex gap-1.5 overflow-x-auto pb-3 mb-4 scrollbar-hide">
          {CALENDAR.map((m, i) => (
            <button key={i} onClick={() => setCalMonth(i)}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap font-semibold border transition-colors ${calMonth === i ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border"}`}>
              {m.month.slice(0, 3)}
            </button>
          ))}
        </div>
        <div className="flex gap-2 mb-4 flex-wrap">
          {["all", "gst", "tax", "license", "other"].map(f => (
            <button key={f} onClick={() => setCalFilter(f)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${calFilter === f ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <h2 className="text-lg font-bold text-earth mb-3">{cm.month} 2025</h2>
        {filteredTasks.length === 0 ? (
          <div className="text-center p-8 text-muted-foreground text-sm">No tasks for this filter in {cm.month}.</div>
        ) : filteredTasks.map((t, i) => (
          <div key={i} className={`vs-card mb-2.5 p-4 flex gap-3 items-center border-l-4 ${t.type === "gst" ? "border-l-amber" : t.type === "tax" ? "border-l-accent" : t.type === "license" ? "border-l-sky" : "border-l-sage"}`}>
            <div className="text-center flex-shrink-0">
              <div className="text-lg font-black text-amber">{t.d}</div>
              <div className="text-xs text-muted-foreground">DUE</div>
            </div>
            <div className="flex-1">
              <div className="font-bold text-sm mb-1">{t.t}</div>
              <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${getTagClasses(t.type)}`}>{t.type.toUpperCase()}</span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const LearnSection = () => (
    <div className="p-5">
      <h1 className="text-2xl font-black text-earth mb-5">Learn</h1>

      {/* FAQ */}
      <div className="mb-8">
        <h2 className="text-lg font-bold text-earth mb-3">❓ FAQ & Common Pitfalls</h2>
        {FAQ.map((f, i) => (
          <div key={i} className="vs-card mb-2.5 overflow-hidden">
            <div onClick={() => setFaqOpen(faqOpen === i ? null : i)} className="p-4 flex justify-between items-center cursor-pointer">
              <div className="font-semibold text-sm flex-1 pr-3">{f.q}</div>
              <span className={`text-amber transition-transform ${faqOpen === i ? "rotate-180" : ""}`}>↓</span>
            </div>
            {faqOpen === i && <div className="px-4 pb-4 text-sm text-muted-foreground leading-relaxed border-t border-border pt-3">{f.a}</div>}
          </div>
        ))}
      </div>

      {/* Glossary */}
      <div className="mb-8">
        <h2 className="text-lg font-bold text-earth mb-3">📚 Glossary</h2>
        <input value={glossSearch} onChange={e => setGlossSearch(e.target.value)} placeholder="Search terms…"
          className="w-full p-3 rounded-lg border border-border text-sm mb-3" />
        {GLOSSARY.filter(g => !glossSearch || g.term.toLowerCase().includes(glossSearch.toLowerCase()) || g.def.toLowerCase().includes(glossSearch.toLowerCase())).map((g, i) => (
          <div key={i} className="vs-card mb-2.5 p-4">
            <div className="font-extrabold text-sm text-amber mb-1">{g.term}</div>
            <div className="text-sm text-muted-foreground leading-relaxed">{g.def}</div>
          </div>
        ))}
      </div>

      {/* Quiz */}
      <div>
        <h2 className="text-lg font-bold text-earth mb-3">🧠 Knowledge Quiz</h2>
        {!qd ? (
          <div className="vs-card p-6">
            <div className="flex justify-between mb-3">
              <span className="text-sm text-muted-foreground">Question {qi + 1} of {QUIZ.length}</span>
              <span className="text-sm text-amber font-bold">Score: {qs}</span>
            </div>
            <div className="bg-muted rounded h-1 mb-5">
              <div className="h-full bg-amber rounded transition-all" style={{ width: `${(qi / QUIZ.length) * 100}%` }} />
            </div>
            <div className="font-bold leading-relaxed mb-5">{QUIZ[qi].q}</div>
            <div className="flex flex-col gap-2.5">
              {QUIZ[qi].o.map((opt, i) => {
                let cls = "border-border bg-card";
                if (qa !== null) {
                  if (i === QUIZ[qi].a) cls = "border-sage bg-sage/10 text-sage";
                  else if (i === qa) cls = "border-destructive bg-destructive/5 text-destructive";
                }
                return (
                  <button key={i} onClick={() => handleQ(i)}
                    className={`p-3 rounded-lg border-2 text-sm text-left font-medium transition-all ${cls} ${qa === null ? "cursor-pointer hover:border-amber" : "cursor-default"}`}>
                    {String.fromCharCode(65 + i)}. {opt}
                  </button>
                );
              })}
            </div>
            {qa !== null && <div className="mt-4 p-3 bg-sky/10 border border-sky/25 rounded-lg text-sm text-sky leading-relaxed">💡 {QUIZ[qi].exp}</div>}
            {qa !== null && <button onClick={nextQ} className="mt-4 w-full py-3 rounded-lg bg-primary text-primary-foreground text-sm font-bold">{qi < QUIZ.length - 1 ? "Next →" : "See Results →"}</button>}
          </div>
        ) : (
          <div className="vs-card p-6 text-center">
            <div className="text-5xl mb-2.5">{qs >= 4 ? "🏆" : qs >= 2 ? "📚" : "💪"}</div>
            <div className="text-2xl font-black text-earth mb-2">{qs}/{QUIZ.length}</div>
            <p className="text-sm text-muted-foreground mb-4">{qs >= 4 ? "Excellent!" : qs >= 2 ? "Good effort!" : "Keep learning!"}</p>
            <div className="mb-4">{qr.map((r, i) => <span key={i} className="text-xl mx-0.5">{r.correct ? "✅" : "❌"}</span>)}</div>
            <button onClick={resetQ} className="px-7 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">Try Again</button>
          </div>
        )}
      </div>
    </div>
  );

  const ChatSection = () => (
    <div className="flex flex-col h-[calc(100vh-138px)]">
      <div className="px-4 pt-3 bg-paper border-b border-border">
        <div className="text-xs font-bold text-muted-foreground mb-2 tracking-wider">QUICK QUESTIONS</div>
        <div className="flex gap-2 overflow-x-auto pb-2.5 scrollbar-hide">
          {["How to register my business?", "Do I need GST?", "Best loan scheme for me?", "Which licenses do I need?"].map(q => (
            <button key={q} onClick={() => sendChat(q)} className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold bg-amber/20 text-clay border border-amber/30">{q}</button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"} animate-fade-up`}>
            {m.role === "assistant" && (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-earth to-amber flex items-center justify-center text-base flex-shrink-0 mr-2.5 mt-0.5">🌿</div>
            )}
            <div className={`max-w-[82%] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${m.role === "user"
              ? "rounded-2xl rounded-br-sm bg-primary text-primary-foreground"
              : "rounded-2xl rounded-bl-sm bg-card border border-border shadow-sm"}`}>
              {m.role === "assistant" ? (
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                </div>
              ) : m.content}
            </div>
          </div>
        ))}
        {aiLoading && (
          <div className="flex items-end gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-earth to-amber flex items-center justify-center text-base">🌿</div>
            <div className="px-4 py-3 rounded-2xl rounded-bl-sm bg-card border border-border">
              <span className="typing-dot" /><span className="typing-dot ml-1" /><span className="typing-dot ml-1" />
            </div>
          </div>
        )}
        <div ref={msgEnd} />
      </div>
      <div className="p-3 bg-card border-t border-border flex gap-2.5">
        <input value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendChat()}
          placeholder="Ask about laws, schemes, licenses…" className="flex-1 py-3 px-4 rounded-full border border-border text-sm bg-paper" />
        <button onClick={() => sendChat()} disabled={aiLoading || !chatInput.trim()}
          className={`w-11 h-11 rounded-full flex items-center justify-center text-xl text-cream transition-colors ${chatInput.trim() ? "bg-primary" : "bg-muted"}`}>↑</button>
      </div>
    </div>
  );

  const SECTIONS: Record<TabId, () => JSX.Element> = { home: Home, checklist: ChecklistSection, wizard: Wizard, schemes: SchemesSection, calendar: CalendarSection, learn: LearnSection, chat: ChatSection };
  const Section = SECTIONS[tab];

  return (
    <div className="max-w-[480px] mx-auto min-h-screen bg-background flex flex-col relative">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-gradient-to-r from-earth to-clay p-3 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-gold to-accent flex items-center justify-center text-lg">🌿</div>
          <div>
            <div className="font-black text-lg text-cream leading-none">{T.appName}</div>
            <div className="text-[8px] text-gold/80 tracking-widest mt-0.5">{T.tagline}</div>
          </div>
          <div className="ml-auto flex gap-2 items-center">
            <select value={lang} onChange={e => setLang(e.target.value as LangKey)}
              className="bg-white/10 text-cream border border-gold/30 rounded-lg px-2 py-1 text-[10px] font-bold">
              <option value="en" className="text-foreground">EN</option>
              <option value="hi" className="text-foreground">हिंदी</option>
              <option value="mr" className="text-foreground">मराठी</option>
              <option value="ta" className="text-foreground">தமிழ்</option>
              <option value="te" className="text-foreground">తెలుగు</option>
            </select>
            <div className="text-right">
              <span className="text-[10px] text-gold font-bold">{checkDone}/{CHECKLIST.length} ✓</span>
              <span className="block text-[8px] text-cream/50">compliance</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className={`flex-1 ${tab === "chat" ? "overflow-hidden" : "overflow-y-auto pb-20"}`}>
        <div className="animate-fade-up" key={tab}><Section /></div>
      </main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-card border-t border-border flex z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 py-2 flex flex-col items-center gap-0.5 transition-colors ${tab === t.id ? "text-earth" : "text-muted-foreground"}`}>
            <span className="text-lg leading-none">{t.icon}</span>
            <span className={`text-[8px] tracking-wider ${tab === t.id ? "font-extrabold" : "font-normal"}`}>{t.label}</span>
            {tab === t.id && <span className="w-4 h-0.5 rounded-full bg-amber" />}
          </button>
        ))}
      </nav>

      {/* Template Modal */}
      {selTemplate && (
        <div className="fixed inset-0 bg-black/60 z-[500] flex items-end" onClick={() => setSelTemplate(null)}>
          <div onClick={e => e.stopPropagation()} className="bg-card rounded-t-2xl p-5 w-full max-w-[480px] mx-auto max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-earth">{selTemplate.name}</h3>
              <button onClick={() => setSelTemplate(null)} className="bg-muted rounded-lg px-3 py-1 text-sm">✕</button>
            </div>
            <pre className="text-xs leading-relaxed whitespace-pre-wrap bg-paper rounded-lg p-4 mb-4 font-mono">{selTemplate.content}</pre>
            <button onClick={() => downloadT(selTemplate)} className="w-full py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold">⬇ Download Template</button>
          </div>
        </div>
      )}
    </div>
  );
}