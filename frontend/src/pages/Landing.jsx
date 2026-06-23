import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, ArrowRight, Lock, Radio, Activity, TrendingUp, Cpu, MapPin, CheckCircle2 } from 'lucide-react'

/* ── Scroll-aware state ──────────────────────────────────────── */
function useScrolled(px = 24) {
  const [s, setS] = useState(false)
  useEffect(() => {
    const h = () => setS(window.scrollY > px)
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [px])
  return s
}

/* ── Intersection reveal ─────────────────────────────────────── */
function useInView(threshold = 0.12) {
  const ref = useRef(null)
  const [v, setV] = useState(false)
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setV(true); o.disconnect() }
    }, { threshold })
    if (ref.current) o.observe(ref.current)
    return () => o.disconnect()
  }, [threshold])
  return [ref, v]
}

function Reveal({ children, delay = 0, className = '' }) {
  const [ref, v] = useInView()
  return (
    <div ref={ref} className={className} style={{
      opacity: v ? 1 : 0,
      transform: v ? 'none' : 'translateY(24px)',
      transition: `opacity 0.6s ease ${delay}s, transform 0.6s ease ${delay}s`,
    }}>
      {children}
    </div>
  )
}

/* ── Count-up animation ──────────────────────────────────────── */
function useCountUp(target, ms, go) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!go) return
    let start = null
    const tick = ts => {
      if (!start) start = ts
      const p = Math.min((ts - start) / ms, 1)
      setN(Math.floor((1 - Math.pow(1 - p, 3)) * target))
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [target, ms, go])
  return n
}

/* ── Terminal command console (hero visual) ──────────────────── */
const CONSOLE_ZONES = [
  { id: 'Z-12', name: 'Koramangala 5th Block',  vc: 0.91, sev: 88, status: 'SEVERE'   },
  { id: 'Z-04', name: 'MG Road Junction',        vc: 0.81, sev: 76, status: 'JAM'      },
  { id: 'Z-55', name: 'Marathahalli Bridge',     vc: 0.88, sev: 84, status: 'SEVERE'   },
  { id: 'Z-07', name: 'Indiranagar 100ft Rd',   vc: 0.78, sev: 71, status: 'JAM'      },
  { id: 'Z-31', name: 'Whitefield Signal Rd',   vc: 0.73, sev: 62, status: 'HIGH'     },
  { id: 'Z-22', name: 'BTM Layout 2nd Stage',   vc: 0.44, sev: 51, status: 'BUILDING' },
]
const STATUS_STYLE = {
  SEVERE:   { c: '#ef4444', bg: 'rgba(239,68,68,0.12)',   b: 'rgba(239,68,68,0.3)'   },
  JAM:      { c: '#f97316', bg: 'rgba(249,115,22,0.12)',  b: 'rgba(249,115,22,0.3)'  },
  HIGH:     { c: '#f59e0b', bg: 'rgba(245,158,11,0.12)', b: 'rgba(245,158,11,0.3)'  },
  BUILDING: { c: '#64748b', bg: 'rgba(100,116,139,0.10)', b: 'rgba(100,116,139,0.2)' },
}

function CommandConsole() {
  const [tick, setTick] = useState(true)
  const now = new Date()
  const ist = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
  useEffect(() => {
    const id = setInterval(() => setTick(t => !t), 530)
    return () => clearInterval(id)
  }, [])
  return (
    <div style={{
      background: '#050a13',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 14,
      overflow: 'hidden',
      fontFamily: "'SF Mono','Roboto Mono','Menlo',monospace",
      boxShadow: '0 40px 100px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.04)',
    }}>
      {/* Traffic light bar */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 16px', background:'rgba(255,255,255,0.025)', borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ display:'flex', gap:6 }}>
            {['#ff5f57','#febc2e','#28c840'].map(c => <div key={c} style={{ width:10, height:10, borderRadius:'50%', background:c }} />)}
          </div>
          <span style={{ color:'#334155', fontSize:11, letterSpacing:'0.05em' }}>vismap — zone-command</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <div style={{ width:6, height:6, borderRadius:'50%', background:'#22c55e', animation:'lp 2s ease-in-out infinite' }} />
          <span style={{ color:'#22c55e', fontSize:10, fontWeight:700 }}>LIVE · {ist} IST</span>
        </div>
      </div>
      {/* Prompt */}
      <div style={{ padding:'10px 16px 4px', fontSize:11 }}>
        <span style={{ color:'#3b82f6' }}>btp@command</span>
        <span style={{ color:'#475569' }}>:</span>
        <span style={{ color:'#22c55e' }}>~/enforcement</span>
        <span style={{ color:'#e2e8f0' }}> $ vismap monitor --live</span>
        <span style={{ color:'#e2e8f0', opacity: tick ? 1 : 0 }}>█</span>
      </div>
      {/* Column headers */}
      <div style={{ display:'grid', gridTemplateColumns:'52px 1fr 72px 80px', padding:'6px 16px', borderBottom:'1px solid rgba(255,255,255,0.05)', fontSize:9, fontWeight:700, letterSpacing:'0.1em', color:'#1e293b', textTransform:'uppercase' }}>
        <span>Zone</span><span>Location</span><span>V/C</span><span>Status</span>
      </div>
      {/* Rows */}
      {CONSOLE_ZONES.map((z, i) => {
        const s = STATUS_STYLE[z.status]
        const pct = Math.round(z.vc * 100)
        const barCol = z.vc >= 0.8 ? '#ef4444' : z.vc >= 0.65 ? '#f97316' : '#f59e0b'
        return (
          <div key={z.id} style={{ display:'grid', gridTemplateColumns:'52px 1fr 72px 80px', padding:'9px 16px', borderBottom:'1px solid rgba(255,255,255,0.03)', background: i%2===0?'transparent':'rgba(255,255,255,0.01)' }}>
            <span style={{ color:'#334155', fontSize:11, alignSelf:'center' }}>{z.id}</span>
            <span style={{ color:'#cbd5e1', fontSize:12, fontWeight:500, alignSelf:'center' }}>{z.name}</span>
            <div style={{ alignSelf:'center' }}>
              <div style={{ display:'flex', alignItems:'center', gap:5 }}>
                <div style={{ flex:1, height:3, background:'rgba(255,255,255,0.07)', borderRadius:2 }}>
                  <div style={{ width:`${pct}%`, height:'100%', background:barCol, borderRadius:2 }} />
                </div>
                <span style={{ color:barCol, fontSize:10, fontWeight:700, minWidth:28, textAlign:'right' }}>{z.vc.toFixed(2)}</span>
              </div>
            </div>
            <div style={{ alignSelf:'center' }}>
              <span style={{ fontSize:9, fontWeight:800, letterSpacing:'0.07em', padding:'2px 6px', borderRadius:4, color:s.c, background:s.bg, border:`1px solid ${s.b}` }}>
                {z.status}
              </span>
            </div>
          </div>
        )
      })}
      {/* Footer bar */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'9px 16px', background:'rgba(255,255,255,0.015)', borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <span style={{ fontSize:10, color:'#1e3a5f' }}>87 zones monitored · polling every 60s</span>
        <div style={{ display:'flex', gap:12, fontSize:10 }}>
          <span style={{ color:'#ef4444', fontWeight:700 }}>2 SEVERE</span>
          <span style={{ color:'#f97316', fontWeight:700 }}>2 JAM</span>
          <span style={{ color:'#f59e0b', fontWeight:700 }}>1 HIGH</span>
        </div>
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════
   MAIN EXPORT
══════════════════════════════════════════════════════════════ */
export default function Landing() {
  const nav     = useNavigate()
  const scrolled = useScrolled()
  const go = path => nav(path)

  const [statsRef, statsVis] = useInView(0.25)
  const violations = useCountUp(298450, 2200, statsVis)
  const zones      = useCountUp(87,    1400, statsVis)
  const accuracy   = useCountUp(92,    1600, statsVis)
  const patrols    = useCountUp(87,    1500, statsVis)

  const W = { maxWidth: 1160, margin: '0 auto', padding: '0 32px' }

  return (
    <div style={{ background: '#060b18', color: '#f1f5f9', fontFamily: "'Inter',-apple-system,sans-serif" }}>
      <style>{`
        @keyframes lp { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes ticker { 0%{transform:translateX(0)} 100%{transform:translateX(-50%)} }
        @keyframes pulse-slow { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.6;transform:scale(0.96)} }
        * { box-sizing:border-box; margin:0; padding:0; }
        ::selection { background:rgba(37,99,235,0.25); }
      `}</style>

      {/* ════════════════════════════════════════════════════════
          NAVBAR
      ════════════════════════════════════════════════════════ */}
      <nav style={{
        position:'fixed', top:0, left:0, right:0, zIndex:100,
        background: scrolled ? 'rgba(6,11,24,0.97)' : 'rgba(6,11,24,0.75)',
        backdropFilter: 'blur(16px)',
        borderBottom: scrolled ? '1px solid rgba(255,255,255,0.08)' : '1px solid transparent',
        transition: 'all 0.3s ease',
      }}>
        <div style={{ ...W, height:64, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          {/* Brand */}
          <div style={{ display:'flex', alignItems:'center', gap:10, cursor:'pointer' }} onClick={() => window.scrollTo({top:0,behavior:'smooth'})}>
            <div style={{ width:34, height:34, borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#2563eb,#1d4ed8)', boxShadow:'0 0 16px rgba(37,99,235,0.35)' }}>
              <Radio size={16} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize:14, fontWeight:900, color:'#f1f5f9', letterSpacing:'-0.02em', lineHeight:1 }}>VisMap</div>
              <div style={{ fontSize:9, color:'#3b82f6', letterSpacing:'0.08em', fontWeight:600, textTransform:'uppercase', marginTop:1 }}>Parking Intelligence</div>
            </div>
          </div>
          {/* Links */}
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <div style={{ display:'flex', gap:2, marginRight:16 }}>
              {[
                { label:'Platform',    id:'system'   },
                { label:'For Officers',id:'officers' },
                { label:'Evidence',    id:'evidence' },
              ].map(({ label, id }) => (
                <button key={id}
                  onClick={() => document.getElementById(id)?.scrollIntoView({ behavior:'smooth' })}
                  style={{ fontSize:13, fontWeight:500, color:'#64748b', background:'none', border:'none', cursor:'pointer', padding:'6px 14px', borderRadius:8, transition:'all 0.15s' }}
                  onMouseEnter={e => { e.target.style.color='#e2e8f0'; e.target.style.background='rgba(255,255,255,0.06)' }}
                  onMouseLeave={e => { e.target.style.color='#64748b'; e.target.style.background='transparent' }}>
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => go('/login')}
              style={{ display:'flex', alignItems:'center', gap:7, fontSize:13, fontWeight:700, padding:'8px 20px', borderRadius:9, background:'linear-gradient(135deg,#2563eb,#1d4ed8)', color:'#fff', border:'none', cursor:'pointer', boxShadow:'0 0 20px rgba(37,99,235,0.3)', transition:'opacity 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity='1'}>
              <Lock size={12} /> Sign In
            </button>
          </div>
        </div>
      </nav>

      {/* ════════════════════════════════════════════════════════
          HERO
      ════════════════════════════════════════════════════════ */}
      <section style={{ paddingTop:140, paddingBottom:96, position:'relative', overflow:'hidden' }}>
        {/* Grid */}
        <div style={{ position:'absolute', inset:0, pointerEvents:'none', backgroundImage:'linear-gradient(rgba(255,255,255,0.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.025) 1px,transparent 1px)', backgroundSize:'48px 48px' }} />
        {/* Glow */}
        <div style={{ position:'absolute', top:'10%', right:'5%', width:640, height:640, borderRadius:'50%', pointerEvents:'none', background:'radial-gradient(circle,rgba(37,99,235,0.12) 0%,transparent 65%)' }} />
        <div style={{ position:'absolute', bottom:'10%', left:'5%', width:480, height:480, borderRadius:'50%', pointerEvents:'none', background:'radial-gradient(circle,rgba(99,102,241,0.08) 0%,transparent 65%)' }} />

        <div style={{ ...W, display:'grid', gridTemplateColumns:'1fr 1fr', gap:64, alignItems:'center', position:'relative' }}>
          {/* Left copy */}
          <div>
            {/* Authority badge */}
            <div style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'5px 14px', borderRadius:6, marginBottom:32, background:'rgba(200,155,60,0.1)', border:'1px solid rgba(200,155,60,0.22)' }}>
              <Shield size={11} color="#c89b3c" />
              <span style={{ fontSize:11, fontWeight:700, color:'#c89b3c', letterSpacing:'0.07em', textTransform:'uppercase' }}>
                Bengaluru Traffic Police · AI Enforcement
              </span>
            </div>

            <h1 style={{ fontSize:'clamp(2.8rem,4.2vw,4rem)', fontWeight:900, lineHeight:1.05, letterSpacing:'-0.04em', color:'#f1f5f9', marginBottom:24 }}>
              See the jam<br />before it<br />
              <span style={{ background:'linear-gradient(135deg,#60a5fa,#818cf8)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
                forms.
              </span>
            </h1>

            <p style={{ fontSize:16, lineHeight:1.8, color:'#64748b', marginBottom:40, maxWidth:460 }}>
              298,450 Bengaluru parking violations, clustered into 87 enforcement zones.
              Live V/C measurement from Mappls every 60 seconds.
              A model that predicts the next surge six hours ahead.
            </p>

            <div style={{ display:'flex', gap:12, marginBottom:48 }}>
              <button onClick={() => go('/login')}
                style={{ display:'flex', alignItems:'center', gap:9, padding:'13px 28px', borderRadius:10, fontSize:14, fontWeight:700, background:'linear-gradient(135deg,#2563eb,#1d4ed8)', color:'#fff', border:'none', cursor:'pointer', boxShadow:'0 0 40px rgba(37,99,235,0.4)', transition:'all 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.transform='translateY(-1px)'; e.currentTarget.style.boxShadow='0 6px 40px rgba(37,99,235,0.55)' }}
                onMouseLeave={e => { e.currentTarget.style.transform=''; e.currentTarget.style.boxShadow='0 0 40px rgba(37,99,235,0.4)' }}>
                Access Command Centre <ArrowRight size={14} />
              </button>
              <button
                onClick={() => document.getElementById('system')?.scrollIntoView({ behavior:'smooth' })}
                style={{ padding:'13px 24px', borderRadius:10, fontSize:14, fontWeight:600, background:'rgba(255,255,255,0.05)', color:'#94a3b8', border:'1px solid rgba(255,255,255,0.1)', cursor:'pointer', transition:'all 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.color='#e2e8f0'; e.currentTarget.style.borderColor='rgba(255,255,255,0.22)'; e.currentTarget.style.background='rgba(255,255,255,0.08)' }}
                onMouseLeave={e => { e.currentTarget.style.color='#94a3b8'; e.currentTarget.style.borderColor='rgba(255,255,255,0.1)'; e.currentTarget.style.background='rgba(255,255,255,0.05)' }}>
                How it works
              </button>
            </div>

            {/* Trust pills */}
            <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
              {['Nov 2023 – Apr 2024','Mappls ground-truth validation','298,450 anonymised records','No synthetic data'].map(t => (
                <span key={t} style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, color:'#475569', padding:'4px 10px', borderRadius:20, background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ width:4, height:4, borderRadius:'50%', background:'#3b82f6', display:'inline-block', flexShrink:0 }} />
                  {t}
                </span>
              ))}
            </div>
          </div>

          {/* Right — terminal */}
          <div>
            <CommandConsole />
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          TICKER
      ════════════════════════════════════════════════════════ */}
      <div style={{ borderTop:'1px solid rgba(255,255,255,0.05)', borderBottom:'1px solid rgba(255,255,255,0.05)', background:'rgba(255,255,255,0.015)', overflow:'hidden', padding:'10px 0' }}>
        <div style={{ display:'flex', whiteSpace:'nowrap', animation:'ticker 50s linear infinite' }}>
          {[...Array(2)].flatMap(() => [
            { z:'Z-12 Koramangala 5th Block', s:'SEVERE', c:'#ef4444' },
            { z:'Z-04 MG Road Junction',       s:'JAM',    c:'#f97316' },
            { z:'Z-55 Marathahalli Bridge',     s:'SEVERE', c:'#ef4444' },
            { z:'Z-31 Whitefield Signal Rd',    s:'HIGH',   c:'#f59e0b' },
            { z:'Z-07 Indiranagar 100ft Rd',    s:'JAM',    c:'#f97316' },
            { z:'Z-08 Jayanagar 9th Block',     s:'HIGH',   c:'#f59e0b' },
            { z:'Z-22 BTM Layout 2nd Stage',    s:'BUILD',  c:'#64748b' },
            { z:'Z-63 HSR Layout Sector 1',     s:'BUILD',  c:'#64748b' },
          ]).map((row, i) => (
            <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:8, margin:'0 28px', fontSize:11, color:'#334155', flexShrink:0 }}>
              <span style={{ width:5, height:5, borderRadius:'50%', background:row.c, display:'inline-block' }} />
              <span>{row.z}</span>
              <span style={{ fontSize:9, fontWeight:800, letterSpacing:'0.07em', padding:'1px 6px', borderRadius:3, color:row.c, background:`${row.c}18` }}>{row.s}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════
          METRICS — animated count-up
      ════════════════════════════════════════════════════════ */}
      <section style={{ padding:'80px 0', background:'rgba(255,255,255,0.018)', borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
        <div ref={statsRef} style={{ ...W }}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:1, border:'1px solid rgba(255,255,255,0.06)', borderRadius:16, overflow:'hidden' }}>
            {[
              { n: statsVis ? violations.toLocaleString() : '—', label:'Parking violations', sub:'Nov 2023 – Apr 2024', color:'#60a5fa' },
              { n: statsVis ? zones : '—',       label:'Hotspot zones',         sub:'DBSCAN ε = 400 m',          color:'#f87171' },
              { n: statsVis ? accuracy + '%':'—',label:'AI model accuracy (R²)', sub:'RandomForest · MAE ≈ 3.6',  color:'#34d399' },
              { n: statsVis ? patrols : '—',     label:'Daily patrol missions',  sub:'Severity-ranked · AI-gen',  color:'#c89b3c' },
            ].map(({ n, label, sub, color }, i) => (
              <div key={label} style={{ padding:'40px 32px', background: i%2===0 ? 'transparent' : 'rgba(255,255,255,0.018)', borderLeft: i>0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                <div style={{ fontSize:'clamp(2.4rem,3vw,3rem)', fontWeight:900, letterSpacing:'-0.04em', color, marginBottom:8, fontVariantNumeric:'tabular-nums' }}>
                  {n}
                </div>
                <div style={{ fontSize:14, fontWeight:700, color:'#e2e8f0', marginBottom:4 }}>{label}</div>
                <div style={{ fontSize:11, color:'#334155' }}>{sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          THE PROBLEM — white editorial section
      ════════════════════════════════════════════════════════ */}
      <section style={{ padding:'100px 0', background:'#ffffff' }}>
        <div style={{ ...W }}>
          <Reveal>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 2px 1fr', gap:64, alignItems:'start' }}>
              <div>
                <p style={{ fontSize:11, fontWeight:700, color:'#2563eb', letterSpacing:'0.09em', textTransform:'uppercase', marginBottom:20 }}>
                  The Challenge
                </p>
                <h2 style={{ fontSize:'clamp(2rem,3vw,2.8rem)', fontWeight:900, lineHeight:1.1, letterSpacing:'-0.035em', color:'#0d1b2e', marginBottom:28 }}>
                  Every illegal parking spot is a bottleneck waiting to happen.
                </h2>
                <p style={{ fontSize:15, lineHeight:1.85, color:'#475569', marginBottom:20 }}>
                  A double-parked vehicle on a two-lane road removes more than half its capacity.
                  Near a signal, it causes queue spillback that extends cycle times and blocks
                  pedestrian crossings. Near a zebra crossing, it disrupts signal phasing entirely.
                </p>
                <p style={{ fontSize:15, lineHeight:1.85, color:'#475569' }}>
                  Six months of Bengaluru Traffic Police records show that enforcement has been
                  almost entirely reactive — officers respond after jams form. Fines are issued
                  after capacity is lost. VisMap moves enforcement ahead of the problem.
                </p>
              </div>

              <div style={{ background:'#e2e8f0', alignSelf:'stretch', marginTop:40 }} />

              <div style={{ paddingTop:40 }}>
                <p style={{ fontSize:11, fontWeight:700, color:'#64748b', letterSpacing:'0.09em', textTransform:'uppercase', marginBottom:32 }}>
                  Without VisMap
                </p>
                <div style={{ display:'flex', flexDirection:'column', gap:24 }}>
                  {[
                    { icon:'⚠', text:'Patrol officers dispatched after congestion already peaks', sub:'Reactive, not predictive' },
                    { icon:'⚠', text:'No visibility into which zones cause the worst traffic impact', sub:'Random enforcement coverage' },
                    { icon:'⚠', text:'Fines issued without measurable effect on road capacity', sub:'No feedback loop for supervisors' },
                  ].map(({ icon, text, sub }) => (
                    <div key={text} style={{ display:'flex', gap:16, alignItems:'flex-start' }}>
                      <span style={{ fontSize:16, lineHeight:1, marginTop:2, flexShrink:0 }}>{icon}</span>
                      <div>
                        <p style={{ fontSize:14, fontWeight:600, color:'#0d1b2e', lineHeight:1.4, marginBottom:3 }}>{text}</p>
                        <p style={{ fontSize:12, color:'#94a3b8' }}>{sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          PLATFORM — HOW IT WORKS
      ════════════════════════════════════════════════════════ */}
      <section id="system" style={{ padding:'100px 0', background:'#060b18', position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', inset:0, pointerEvents:'none', backgroundImage:'linear-gradient(rgba(255,255,255,0.02) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.02) 1px,transparent 1px)', backgroundSize:'48px 48px' }} />
        <div style={{ position:'absolute', top:-80, right:-80, width:480, height:480, borderRadius:'50%', pointerEvents:'none', background:'radial-gradient(circle,rgba(37,99,235,0.07) 0%,transparent 65%)' }} />

        <div style={{ ...W, position:'relative' }}>
          <Reveal>
            <p style={{ fontSize:11, fontWeight:700, color:'#3b82f6', letterSpacing:'0.09em', textTransform:'uppercase', marginBottom:16 }}>Platform</p>
            <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:64 }}>
              <h2 style={{ fontSize:'clamp(2rem,3vw,2.8rem)', fontWeight:900, letterSpacing:'-0.035em', color:'#f1f5f9', lineHeight:1.1, maxWidth:540 }}>
                From raw violation data to a live command centre in four stages.
              </h2>
              <p style={{ fontSize:14, lineHeight:1.75, color:'#334155', maxWidth:280, textAlign:'right' }}>
                Pipeline runs once at startup. Everything cached. No per-request recomputation.
              </p>
            </div>
          </Reveal>

          {/* 4-step pipeline */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:2 }}>
            {[
              { num:'01', title:'Ingest & Timestamp',   body:'298,450 raw rows loaded, filtered to parking violations only, timestamps converted to IST. A 40k stratified sample feeds clustering.', accent:'#3b82f6', icon:Activity },
              { num:'02', title:'Cluster & Score',       body:'DBSCAN (ε = 400 m, min 15) groups violations into 87 zones. BallTree propagates assignments up to 800 m. Severity = frequency × peak-hour ratio × vehicle weight.', accent:'#8b5cf6', icon:MapPin },
              { num:'03', title:'Train & Predict',       body:'RandomForest trained on all zone × weekday × hour combinations, including true zeros. R² = 0.92, MAE ≈ 3.6. Forecasts 6-hour violation load per zone.', accent:'#f59e0b', icon:Cpu },
              { num:'04', title:'Monitor & Alert',       body:'Background thread polls Mappls route_adv every 60s across N-S and E-W approaches. BPR inversion gives real V/C. Parking-jam classification at SEVERE / JAM / BUILDING.', accent:'#ef4444', icon:TrendingUp },
            ].map(({ num, title, body, accent, icon: Icon }, i) => (
              <Reveal key={num} delay={i * 0.08}>
                <div style={{ padding:'32px 28px', background:'rgba(255,255,255,0.025)', border:'1px solid rgba(255,255,255,0.06)', borderRadius:12, height:'100%', borderTop:`3px solid ${accent}` }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:20 }}>
                    <div style={{ width:32, height:32, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', background:`${accent}18`, flexShrink:0 }}>
                      <Icon size={15} color={accent} />
                    </div>
                    <span style={{ fontSize:11, fontWeight:900, color:accent, letterSpacing:'0.06em' }}>{num}</span>
                  </div>
                  <h3 style={{ fontSize:15, fontWeight:800, color:'#e2e8f0', marginBottom:12, lineHeight:1.3 }}>{title}</h3>
                  <p style={{ fontSize:13, lineHeight:1.7, color:'#475569' }}>{body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Multiplier + LOS tables */}
          <Reveal delay={0.1}>
            <div style={{ marginTop:72, display:'grid', gridTemplateColumns:'1fr 1fr', gap:48 }}>
              {/* Multipliers */}
              <div>
                <p style={{ fontSize:12, fontWeight:700, color:'#64748b', letterSpacing:'0.07em', textTransform:'uppercase', marginBottom:20 }}>
                  Congestion multipliers — violation type impact
                </p>
                <div style={{ border:'1px solid rgba(255,255,255,0.06)', borderRadius:12, overflow:'hidden' }}>
                  {[
                    { type:'Double Parking',                        m:'3.0×', pct:100, c:'#ef4444' },
                    { type:'Near Traffic Light / Zebra Crossing',   m:'2.8×', pct:90,  c:'#f87171' },
                    { type:'Near Road Crossing',                    m:'2.5×', pct:78,  c:'#fb923c' },
                    { type:'Opposite Another Parked Vehicle',       m:'2.2×', pct:65,  c:'#f59e0b' },
                    { type:'Parking on a Main Road',                m:'2.0×', pct:55,  c:'#eab308' },
                    { type:'Near Bus Stop / School / Hospital',     m:'1.8×', pct:45,  c:'#64748b' },
                    { type:'Wrong / Footpath Parking',              m:'1.2×', pct:20,  c:'#334155' },
                  ].map(({ type, m, pct, c }, i) => (
                    <div key={type} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 16px', gap:12, background: i%2===0?'transparent':'rgba(255,255,255,0.012)', borderBottom: i<6?'1px solid rgba(255,255,255,0.04)':'none' }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:12, color:'#cbd5e1', marginBottom:4 }}>{type}</div>
                        <div style={{ height:2, width:`${pct}%`, background:c, borderRadius:2, opacity:0.7 }} />
                      </div>
                      <span style={{ fontSize:14, fontWeight:800, color:c, minWidth:36, textAlign:'right', fontVariantNumeric:'tabular-nums' }}>{m}</span>
                    </div>
                  ))}
                </div>
              </div>
              {/* LOS */}
              <div>
                <p style={{ fontSize:12, fontWeight:700, color:'#64748b', letterSpacing:'0.07em', textTransform:'uppercase', marginBottom:20 }}>
                  Level of service grades — HCM standard
                </p>
                <div style={{ border:'1px solid rgba(255,255,255,0.06)', borderRadius:12, overflow:'hidden' }}>
                  {[
                    { g:'A', t:'&lt; 8% capacity lost',          desc:'Free flow — no impact',       c:'#22c55e', bg:'rgba(34,197,94,0.07)'   },
                    { g:'B', t:'8 – 18% capacity lost',          desc:'Stable flow — minor delay',    c:'#84cc16', bg:'rgba(132,204,22,0.07)'  },
                    { g:'C', t:'18 – 30% capacity lost',         desc:'Acceptable — noticeable',     c:'#eab308', bg:'rgba(234,179,8,0.07)'   },
                    { g:'D', t:'30 – 42% capacity lost',         desc:'Approaching unstable',        c:'#f97316', bg:'rgba(249,115,22,0.08)'  },
                    { g:'E', t:'42 – 55% capacity lost',         desc:'Unstable — enforcement req.',  c:'#ef4444', bg:'rgba(239,68,68,0.08)'   },
                    { g:'F', t:'&gt; 55% — carriageway failure', desc:'Breakdown — immediate action', c:'#dc2626', bg:'rgba(220,38,38,0.12)'   },
                  ].map(({ g, t, desc, c, bg }, i) => (
                    <div key={g} style={{ display:'flex', alignItems:'center', gap:16, padding:'12px 16px', background:bg, borderBottom: i<5?'1px solid rgba(255,255,255,0.04)':'none' }}>
                      <span style={{ fontSize:22, fontWeight:900, color:c, width:28, textAlign:'center', lineHeight:1 }}>{g}</span>
                      <div>
                        <div style={{ fontSize:12, color:'#94a3b8' }} dangerouslySetInnerHTML={{__html:t}} />
                        <div style={{ fontSize:11, color:c, fontWeight:600, marginTop:2 }}>{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          FOR OFFICERS — three shift moments
      ════════════════════════════════════════════════════════ */}
      <section id="officers" style={{ padding:'100px 0', background:'#ffffff' }}>
        <div style={{ ...W }}>
          <Reveal>
            <p style={{ fontSize:11, fontWeight:700, color:'#2563eb', letterSpacing:'0.09em', textTransform:'uppercase', marginBottom:16 }}>For Officers</p>
            <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:64 }}>
              <h2 style={{ fontSize:'clamp(2rem,3vw,2.8rem)', fontWeight:900, letterSpacing:'-0.035em', color:'#0d1b2e', lineHeight:1.1 }}>
                Three moments where the<br />system changes the shift.
              </h2>
              <p style={{ fontSize:14, color:'#64748b', maxWidth:260, textAlign:'right', lineHeight:1.7 }}>
                VisMap fits into every phase of an officer's day without adding paperwork.
              </p>
            </div>
          </Reveal>

          <div style={{ display:'flex', flexDirection:'column' }}>
            {[
              {
                time:'Morning Briefing', accent:'#2563eb',
                headline:'Know where trouble will be before it starts.',
                body:'Before the shift begins, the prediction model has already run the next six hours across all 87 zones. The command view shows which zones are forecast to peak, at what hour, and with what probability. Patrol assignments are generated overnight based on severity ranking.',
                tech:'RandomForest · R² = 0.92 · 6-hour per-zone horizon',
              },
              {
                time:'On Patrol', accent:'#dc2626',
                headline:'Live alerts when a jam is confirmed — not after.',
                body:'The system polls Mappls route_adv every 60 seconds across both N-S and E-W approaches at each hotspot. BPR volume-delay inversion converts travel-time ratios into real V/C measurements. When a zone crosses SEVERE threshold — V/C ≥ 0.7 with severity ≥ 65 — the command centre sees it the moment it forms.',
                tech:'Mappls BPR dual-axis · SEVERE / JAM / BUILDING classification',
              },
              {
                time:'End of Shift', accent:'#7c3aed',
                headline:'Enforcement impact you can actually measure.',
                body:'Every zone has a capacity reduction percentage derived from its congestion multipliers. After enforcement, LOS grades and PCU/hr metrics show exactly how much road capacity was recovered. The analytics tab breaks this down by violation type, time of day, and vehicle category.',
                tech:'LOS grades A–F · PCU/hr recovery · economic cost per zone',
              },
            ].map(({ time, accent, headline, body, tech }, i) => (
              <Reveal key={time} delay={0.04}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', borderTop: i===0?'1px solid #e2e8f0':'none', borderBottom:'1px solid #e2e8f0' }}>
                  <div style={{ padding:'52px 48px 52px 0', borderRight:'1px solid #e2e8f0' }}>
                    <div style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'4px 12px', borderRadius:6, marginBottom:20, background:`${accent}0e`, border:`1px solid ${accent}28` }}>
                      <span style={{ width:6, height:6, borderRadius:'50%', background:accent, display:'inline-block' }} />
                      <span style={{ fontSize:11, fontWeight:700, color:accent, letterSpacing:'0.06em', textTransform:'uppercase' }}>{time}</span>
                    </div>
                    <h3 style={{ fontSize:22, fontWeight:800, color:'#0d1b2e', lineHeight:1.25, letterSpacing:'-0.02em', maxWidth:380 }}>{headline}</h3>
                  </div>
                  <div style={{ padding:'52px 0 52px 48px' }}>
                    <p style={{ fontSize:14, lineHeight:1.85, color:'#475569', marginBottom:20 }}>{body}</p>
                    <div style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11, color:'#94a3b8', padding:'5px 12px', borderRadius:6, background:'#f8fafc', border:'1px solid #e2e8f0' }}>
                      <CheckCircle2 size={11} color={accent} />
                      {tech}
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          EVIDENCE
      ════════════════════════════════════════════════════════ */}
      <section id="evidence" style={{ padding:'100px 0', background:'#f8fafc' }}>
        <div style={{ ...W }}>
          <Reveal>
            <p style={{ fontSize:11, fontWeight:700, color:'#2563eb', letterSpacing:'0.09em', textTransform:'uppercase', marginBottom:16 }}>Evidence</p>
            <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:56 }}>
              <h2 style={{ fontSize:'clamp(2rem,3vw,2.6rem)', fontWeight:900, letterSpacing:'-0.035em', color:'#0d1b2e', lineHeight:1.1 }}>
                Built on real data.<br />Validated against live traffic.
              </h2>
              <p style={{ fontSize:14, color:'#64748b', maxWidth:280, textAlign:'right', lineHeight:1.7 }}>
                Every prediction tested against Mappls probe-vehicle travel times — not just left as model output.
              </p>
            </div>

            {/* Cards */}
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>

              {/* Model card */}
              <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:14, overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.06)' }}>
                <div style={{ padding:'14px 24px', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                  <span style={{ fontSize:11, fontWeight:700, color:'#475569', letterSpacing:'0.07em', textTransform:'uppercase' }}>Predictive Model — RandomForest</span>
                  <span style={{ fontSize:10, fontWeight:800, color:'#16a34a', padding:'3px 10px', borderRadius:20, background:'rgba(22,163,74,0.08)', border:'1px solid rgba(22,163,74,0.2)', letterSpacing:'0.06em' }}>VALIDATED</span>
                </div>
                <div style={{ padding:'24px', display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:0 }}>
                  {[
                    { label:'Algorithm',   value:'RandomForest' },
                    { label:'R² accuracy', value:'0.92'        },
                    { label:'MAE',         value:'3.6 viol.'   },
                    { label:'Forecast',    value:'6-hr horizon' },
                  ].map(({ label, value }, i) => (
                    <div key={label} style={{ padding:'0 24px', borderLeft: i>0?'1px solid #f1f5f9':'none' }}>
                      <div style={{ fontSize:11, color:'#94a3b8', marginBottom:6 }}>{label}</div>
                      <div style={{ fontSize:18, fontWeight:800, color:'#0d1b2e' }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mappls card */}
              <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:14, overflow:'hidden', boxShadow:'0 1px 3px rgba(0,0,0,0.06)' }}>
                <div style={{ padding:'14px 24px', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                  <span style={{ fontSize:11, fontWeight:700, color:'#475569', letterSpacing:'0.07em', textTransform:'uppercase' }}>Ground-truth Validation — Mappls route_adv</span>
                  <span style={{ fontSize:10, fontWeight:800, color:'#2563eb', padding:'3px 10px', borderRadius:20, background:'rgba(37,99,235,0.08)', border:'1px solid rgba(37,99,235,0.2)', letterSpacing:'0.06em' }}>LIVE</span>
                </div>
                <div style={{ padding:'24px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                  {[
                    { label:'Method',     value:'BPR volume-delay: V/C = ((t/t₀ − 1) / 0.15)^0.25' },
                    { label:'Probe axes', value:'N-S and E-W segments across each hotspot, 1.2 km total' },
                    { label:'Poll rate',  value:'Every 60 seconds, top-10 highest-severity zones'       },
                    { label:'Output',     value:'Empirical V/C ratio, PCU/hr, mean delay (s), jam status' },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <div style={{ fontSize:11, color:'#94a3b8', marginBottom:5 }}>{label}</div>
                      <div style={{ fontSize:13, color:'#0d1b2e', fontWeight:500, lineHeight:1.45 }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Source note */}
              <div style={{ padding:'20px 24px', background:'#fff', border:'1px solid #e2e8f0', borderRadius:14, display:'flex', gap:14, alignItems:'flex-start', boxShadow:'0 1px 3px rgba(0,0,0,0.06)' }}>
                <Shield size={17} color="#c89b3c" style={{ flexShrink:0, marginTop:1 }} />
                <p style={{ fontSize:13, color:'#475569', lineHeight:1.65 }}>
                  <strong style={{ color:'#0d1b2e' }}>Source data:</strong> Bengaluru Traffic Police violation records, November 2023 – April 2024. 298,450 rows, parking violations only, timestamps converted to IST. All records anonymised. No synthetic data. No augmentation.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          CTA
      ════════════════════════════════════════════════════════ */}
      <section style={{ padding:'0 32px 80px', background:'#f8fafc' }}>
        <div style={{ maxWidth:1160, margin:'0 auto', background:'#060b18', borderRadius:20, overflow:'hidden', position:'relative' }}>
          <div style={{ height:2, background:'linear-gradient(90deg,transparent 0%,#c89b3c 20%,#f0c060 50%,#c89b3c 80%,transparent 100%)' }} />
          <div style={{ position:'absolute', inset:0, pointerEvents:'none', backgroundImage:'linear-gradient(rgba(255,255,255,0.018) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.018) 1px,transparent 1px)', backgroundSize:'48px 48px' }} />
          <div style={{ position:'absolute', top:'50%', right:'10%', transform:'translateY(-50%)', width:400, height:400, borderRadius:'50%', pointerEvents:'none', background:'radial-gradient(circle,rgba(37,99,235,0.08) 0%,transparent 65%)' }} />

          <Reveal>
            <div style={{ padding:'80px 72px', position:'relative' }}>
              <div style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'5px 14px', borderRadius:6, marginBottom:28, background:'rgba(200,155,60,0.1)', border:'1px solid rgba(200,155,60,0.22)' }}>
                <Shield size={12} color="#c89b3c" />
                <span style={{ fontSize:11, fontWeight:700, color:'#c89b3c', letterSpacing:'0.07em', textTransform:'uppercase' }}>Officer Portal</span>
              </div>

              <h2 style={{ fontSize:'clamp(2rem,3vw,2.8rem)', fontWeight:900, letterSpacing:'-0.035em', color:'#f1f5f9', lineHeight:1.1, marginBottom:20, maxWidth:520 }}>
                Ready to enforce smarter?
              </h2>
              <p style={{ fontSize:15, lineHeight:1.8, color:'#475569', marginBottom:40, maxWidth:480 }}>
                Sign in to access the full command suite — live zone monitoring,
                patrol scheduling, surge alerts, and enforcement analytics.
              </p>

              <div style={{ display:'flex', gap:12 }}>
                <button onClick={() => go('/login')}
                  style={{ display:'flex', alignItems:'center', gap:8, padding:'14px 32px', borderRadius:10, fontSize:15, fontWeight:700, background:'linear-gradient(135deg,#2563eb,#1d4ed8)', color:'#fff', border:'none', cursor:'pointer', boxShadow:'0 0 32px rgba(37,99,235,0.4)', transition:'all 0.2s' }}
                  onMouseEnter={e => { e.currentTarget.style.transform='translateY(-1px)'; e.currentTarget.style.boxShadow='0 6px 32px rgba(37,99,235,0.55)' }}
                  onMouseLeave={e => { e.currentTarget.style.transform=''; e.currentTarget.style.boxShadow='0 0 32px rgba(37,99,235,0.4)' }}>
                  <Shield size={15} /> Sign In to Dashboard
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          FOOTER
      ════════════════════════════════════════════════════════ */}
      <footer style={{ background:'#040810', borderTop:'1px solid rgba(255,255,255,0.05)', padding:'48px 0 32px' }}>
        <div style={{ ...W }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr auto', gap:48, alignItems:'start', marginBottom:48 }}>
            {/* Brand */}
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16 }}>
                <div style={{ width:30, height:30, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#2563eb,#1d4ed8)' }}>
                  <Radio size={14} color="#fff" />
                </div>
                <div>
                  <div style={{ fontSize:14, fontWeight:900, color:'#f1f5f9', letterSpacing:'-0.02em', lineHeight:1 }}>VisMap</div>
                  <div style={{ fontSize:9, color:'#334155', letterSpacing:'0.07em', textTransform:'uppercase', marginTop:1 }}>Parking Intelligence</div>
                </div>
              </div>
              <p style={{ fontSize:13, color:'#334155', lineHeight:1.7, maxWidth:360 }}>
                AI-driven parking enforcement for Bengaluru. Detects illegal parking hotspots and quantifies their impact on traffic flow to enable targeted patrol deployment.
              </p>
            </div>
            {/* Links */}
            <div style={{ display:'flex', gap:64 }}>
              <div>
                <p style={{ fontSize:11, fontWeight:700, color:'#1e293b', letterSpacing:'0.07em', textTransform:'uppercase', marginBottom:16 }}>Platform</p>
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  {['Command Centre','Live Traffic','Enforcement','Analytics'].map(l => (
                    <button key={l} onClick={() => go('/login')} style={{ fontSize:13, color:'#334155', background:'none', border:'none', cursor:'pointer', textAlign:'left', padding:0, transition:'color 0.15s' }}
                      onMouseEnter={e => e.target.style.color='#64748b'}
                      onMouseLeave={e => e.target.style.color='#334155'}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p style={{ fontSize:11, fontWeight:700, color:'#1e293b', letterSpacing:'0.07em', textTransform:'uppercase', marginBottom:16 }}>Data</p>
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  {['298,450 Records','87 Hotspot Zones','Nov 2023–Apr 2024','Anonymised'].map(l => (
                    <span key={l} style={{ fontSize:13, color:'#334155' }}>{l}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div style={{ borderTop:'1px solid rgba(255,255,255,0.04)', paddingTop:24, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
            <p style={{ fontSize:12, color:'#1e293b' }}>© 2024 VisMap · Bengaluru Traffic Police · Flipkart Hackathon</p>
            <p style={{ fontSize:12, color:'#1e293b' }}>Anonymised police data · No synthetic records</p>
          </div>
        </div>
      </footer>

    </div>
  )
}
