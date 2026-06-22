import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, ArrowRight, Lock } from 'lucide-react'

/* ─────────────────────────────────────────────────────────────────────────
   Utility hooks
───────────────────────────────────────────────────────────────────────── */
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

function useCountUp(target, ms, go) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!go) return
    let start = null
    const tick = ts => {
      if (!start) start = ts
      const p = Math.min((ts - start) / ms, 1)
      const ease = 1 - Math.pow(1 - p, 3)
      setN(Math.floor(ease * target))
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [target, ms, go])
  return n
}

function Reveal({ children, className = '', delay = 0 }) {
  const [ref, v] = useInView()
  return (
    <div ref={ref} className={className} style={{
      opacity: v ? 1 : 0,
      transform: v ? 'translateY(0)' : 'translateY(20px)',
      transition: `opacity 0.55s ease ${delay}s, transform 0.55s ease ${delay}s`,
    }}>
      {children}
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
   Live command console — the hero visual
   Looks like a real terminal interface, not a cartoon map
───────────────────────────────────────────────────────────────────────── */
const CONSOLE_ZONES = [
  { id: 'Z-04', name: 'MG Road Junction',       vc: 0.81, sev: 76, status: 'JAM',      patrol: 'Unit 7 en-route' },
  { id: 'Z-12', name: 'Koramangala 5th Block',  vc: 0.91, sev: 88, status: 'SEVERE',   patrol: 'Unit 3 active'   },
  { id: 'Z-31', name: 'Whitefield Signal Rd',   vc: 0.73, sev: 62, status: 'HIGH',     patrol: 'Unassigned'      },
  { id: 'Z-07', name: 'Indiranagar 100ft Rd',   vc: 0.78, sev: 71, status: 'JAM',      patrol: 'Unit 11 active'  },
  { id: 'Z-55', name: 'Marathahalli Bridge',     vc: 0.88, sev: 84, status: 'SEVERE',   patrol: 'Unit 2 en-route' },
  { id: 'Z-22', name: 'BTM Layout 2nd Stage',   vc: 0.44, sev: 51, status: 'BUILDING', patrol: 'Monitoring'      },
]

function statusStyle(s) {
  if (s === 'SEVERE')   return { color: '#b91c1c', bg: 'rgba(185,28,28,0.1)', border: 'rgba(185,28,28,0.25)' }
  if (s === 'JAM')      return { color: '#c2410c', bg: 'rgba(194,65,12,0.1)', border: 'rgba(194,65,12,0.25)' }
  if (s === 'HIGH')     return { color: '#b45309', bg: 'rgba(180,83,9,0.1)',  border: 'rgba(180,83,9,0.25)'  }
  return                       { color: '#a16207', bg: 'rgba(161,98,7,0.08)', border: 'rgba(161,98,7,0.2)'   }
}

function VcBar({ vc }) {
  const pct = Math.round(vc * 100)
  const col = vc >= 0.8 ? '#b91c1c' : vc >= 0.6 ? '#c2410c' : '#b45309'
  return (
    <div className="flex items-center gap-2">
      <div style={{ width: 52, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: col, borderRadius: 2 }} />
      </div>
      <span style={{ color: col, fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {vc.toFixed(2)}
      </span>
    </div>
  )
}

function CommandConsole() {
  const [time, setTime]     = useState(new Date())
  const [cursor, setCursor] = useState(true)

  useEffect(() => {
    const t1 = setInterval(() => setTime(new Date()), 30000)
    const t2 = setInterval(() => setCursor(c => !c), 530)
    return () => { clearInterval(t1); clearInterval(t2) }
  }, [])

  const ist = time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })

  return (
    <div style={{
      background: '#080e1a',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 16,
      overflow: 'hidden',
      fontFamily: "'SF Mono', 'Roboto Mono', 'Menlo', monospace",
      boxShadow: '0 32px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)',
    }}>

      {/* Title bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 16px',
        background: 'rgba(255,255,255,0.03)',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {['#ff5f57','#febc2e','#28c840'].map(c => (
              <div key={c} style={{ width: 10, height: 10, borderRadius: '50%', background: c }} />
            ))}
          </div>
          <span style={{ color: '#475569', fontSize: 11, marginLeft: 6, letterSpacing: '0.05em' }}>
            vismap — zone-command
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', animation: 'lp 2s ease-in-out infinite' }} />
          <span style={{ color: '#22c55e', fontSize: 10, fontWeight: 700 }}>LIVE · {ist} IST</span>
        </div>
      </div>

      {/* Shell prompt */}
      <div style={{ padding: '12px 16px 4px', fontSize: 11, color: '#334155' }}>
        <span style={{ color: '#1d4ed8' }}>btp@command</span>
        <span style={{ color: '#475569' }}>:</span>
        <span style={{ color: '#16a34a' }}>~/enforcement</span>
        <span style={{ color: '#e2e8f0' }}> $ vismap monitor --live</span>
        <span style={{ color: '#e2e8f0', opacity: cursor ? 1 : 0 }}>█</span>
      </div>

      {/* Table header */}
      <div style={{
        display: 'grid', gridTemplateColumns: '52px 1fr 80px 90px',
        padding: '6px 16px',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', color: '#334155',
        textTransform: 'uppercase',
      }}>
        <span>Zone</span><span>Location</span><span>V/C Ratio</span><span>Status</span>
      </div>

      {/* Rows */}
      {CONSOLE_ZONES.map((z, i) => {
        const s = statusStyle(z.status)
        return (
          <div key={z.id} style={{
            display: 'grid', gridTemplateColumns: '52px 1fr 80px 90px',
            padding: '9px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.03)',
            background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.012)',
            transition: 'background 0.2s',
          }}>
            <span style={{ color: '#475569', fontSize: 11, alignSelf: 'center' }}>{z.id}</span>
            <div style={{ alignSelf: 'center' }}>
              <div style={{ color: '#cbd5e1', fontSize: 12, fontWeight: 500 }}>{z.name}</div>
              <div style={{ color: '#334155', fontSize: 10, marginTop: 2 }}>{z.patrol}</div>
            </div>
            <div style={{ alignSelf: 'center' }}>
              <VcBar vc={z.vc} />
            </div>
            <div style={{ alignSelf: 'center' }}>
              <span style={{
                display: 'inline-block',
                fontSize: 9, fontWeight: 800, letterSpacing: '0.07em',
                padding: '2px 7px', borderRadius: 4,
                color: s.color, background: s.bg, border: `1px solid ${s.border}`,
              }}>
                {z.status}
              </span>
            </div>
          </div>
        )
      })}

      {/* Bottom bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 16px',
        background: 'rgba(255,255,255,0.02)',
        borderTop: '1px solid rgba(255,255,255,0.05)',
      }}>
        <div style={{ display: 'flex', gap: 16, fontSize: 10, color: '#334155' }}>
          <span>10 zones monitored</span>
          <span style={{ color: '#1d4ed8' }}>next poll in 58s</span>
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 10 }}>
          <span style={{ color: '#b91c1c', fontWeight: 700 }}>2 SEVERE</span>
          <span style={{ color: '#c2410c', fontWeight: 700 }}>2 JAM</span>
          <span style={{ color: '#b45309', fontWeight: 700 }}>1 HIGH</span>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
   Main export
───────────────────────────────────────────────────────────────────────── */
export default function Landing() {
  const nav = useNavigate()

  const [statsRef, statsVis] = useInView(0.3)
  const violations = useCountUp(298450, 2400, statsVis)
  const zones      = useCountUp(87,    1600, statsVis)
  const accuracy   = useCountUp(92,    1800, statsVis)

  const go = (path) => nav(path)

  return (
    <div style={{ background: '#f4f6fb', color: '#0d1b2e', fontFamily: "'Inter', -apple-system, sans-serif" }}>

      <style>{`
        @keyframes lp { 0%,100% { opacity:1 } 50% { opacity:0.4 } }
        @keyframes ticker { 0% { transform:translateX(0) } 100% { transform:translateX(-50%) } }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::selection { background: rgba(29,78,216,0.2); }
        a { text-decoration: none; }
      `}</style>

      {/* ══════════════════════════════════════════════════════════════
          NAVBAR
      ══════════════════════════════════════════════════════════════ */}
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        background: 'rgba(244,246,251,0.92)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid #e2e8f0',
      }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#0d1b2e',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Shield size={17} color="#c89b3c" />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0d1b2e', letterSpacing: '-0.02em' }}>
                Vismap
              </div>
              <div style={{ fontSize: 9, color: '#64748b', letterSpacing: '0.06em', fontWeight: 600, textTransform: 'uppercase' }}>
                Bengaluru Traffic Police
              </div>
            </div>
          </div>

          {/* Links */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
            <div style={{ display: 'flex', gap: 28 }}>
              {[
                { label: 'How it works', id: 'system' },
                { label: 'For officers', id: 'officers' },
                { label: 'Evidence',     id: 'evidence' },
              ].map(({ label, id }) => (
                <button key={id}
                  onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}
                  style={{ fontSize: 13, fontWeight: 500, color: '#475569', background: 'none', border: 'none', cursor: 'pointer', transition: 'color 0.15s' }}
                  onMouseEnter={e => e.target.style.color = '#0d1b2e'}
                  onMouseLeave={e => e.target.style.color = '#475569'}>
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => go('/login')}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                fontSize: 13, fontWeight: 700,
                padding: '8px 20px', borderRadius: 8,
                background: '#0d1b2e', color: '#fff', border: 'none', cursor: 'pointer',
                transition: 'opacity 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
              <Lock size={12} /> Officer Login
            </button>
          </div>
        </div>
      </nav>

      {/* ══════════════════════════════════════════════════════════════
          HERO
      ══════════════════════════════════════════════════════════════ */}
      <section style={{
        background: '#0d1b2e',
        paddingTop: 140, paddingBottom: 100,
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Subtle grid background */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }} />
        {/* Deep blue glow */}
        <div style={{
          position: 'absolute', top: '20%', right: '10%', width: 600, height: 600,
          borderRadius: '50%', pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(29,78,216,0.12) 0%, transparent 70%)',
        }} />

        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 72, alignItems: 'center', position: 'relative' }}>
          {/* Left */}
          <div>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '5px 12px', borderRadius: 6,
              background: 'rgba(200,155,60,0.12)',
              border: '1px solid rgba(200,155,60,0.25)',
              marginBottom: 28,
            }}>
              <Shield size={12} color="#c89b3c" />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#c89b3c', letterSpacing: '0.06em' }}>
                BENGALURU TRAFFIC POLICE
              </span>
            </div>

            <h1 style={{
              fontSize: 'clamp(2.6rem, 4vw, 3.8rem)',
              fontWeight: 900,
              lineHeight: 1.06,
              letterSpacing: '-0.04em',
              color: '#f1f5f9',
              marginBottom: 24,
            }}>
              See the jam<br />
              before it<br />
              <span style={{ color: '#c89b3c' }}>forms.</span>
            </h1>

            <p style={{ fontSize: 16, lineHeight: 1.75, color: '#94a3b8', marginBottom: 36, maxWidth: 440 }}>
              Bengaluru's 298,450 parking violations, clustered into 87 enforcement zones.
              Live V/C measurement from Mappls every 60 seconds. A model that predicts the next
              surge six hours ahead.
            </p>

            <div style={{ display: 'flex', gap: 12, marginBottom: 48 }}>
              <button onClick={() => go('/login')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '13px 28px', borderRadius: 10,
                  fontSize: 14, fontWeight: 700,
                  background: '#1d4ed8', color: '#fff', border: 'none', cursor: 'pointer',
                  boxShadow: '0 0 40px rgba(29,78,216,0.4)',
                  transition: 'transform 0.15s, box-shadow 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 48px rgba(29,78,216,0.5)' }}
                onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = '0 0 40px rgba(29,78,216,0.4)' }}>
                Access command centre <ArrowRight size={14} />
              </button>
              <button
                onClick={() => document.getElementById('system')?.scrollIntoView({ behavior: 'smooth' })}
                style={{
                  padding: '13px 24px', borderRadius: 10,
                  fontSize: 14, fontWeight: 600,
                  background: 'transparent', color: '#94a3b8',
                  border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer',
                  transition: 'color 0.15s, border-color 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = '#e2e8f0'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)' }}
                onMouseLeave={e => { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)' }}>
                How it works
              </button>
            </div>

            {/* Small facts */}
            <div style={{ display: 'flex', gap: 32, fontSize: 12, color: '#334155' }}>
              {[
                'Nov 2023 – Apr 2024',
                'Mappls live validation',
                'Anonymised records',
              ].map((t, i) => (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#1d4ed8', display: 'inline-block' }} />
                  {t}
                </span>
              ))}
            </div>
          </div>

          {/* Right — command console */}
          <div>
            <CommandConsole />
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          LIVE TICKER
      ══════════════════════════════════════════════════════════════ */}
      <div style={{
        background: '#0d1b2e',
        borderTop: '1px solid rgba(255,255,255,0.05)',
        overflow: 'hidden', padding: '10px 0',
      }}>
        <div style={{ display: 'flex', whiteSpace: 'nowrap', animation: 'ticker 40s linear infinite' }}>
          {[...Array(2)].flatMap(() => [
            { z: 'Z-12 Koramangala 5th Block', s: 'SEVERE', c: '#b91c1c' },
            { z: 'Z-04 MG Road Junction',       s: 'JAM',    c: '#c2410c' },
            { z: 'Z-55 Marathahalli Bridge',     s: 'SEVERE', c: '#b91c1c' },
            { z: 'Z-31 Whitefield Signal Rd',    s: 'HIGH',   c: '#b45309' },
            { z: 'Z-07 Indiranagar 100ft Rd',    s: 'JAM',    c: '#c2410c' },
            { z: 'Z-08 Jayanagar 9th Block',     s: 'HIGH',   c: '#b45309' },
            { z: 'Z-22 BTM Layout 2nd Stage',    s: 'BUILD',  c: '#a16207' },
            { z: 'Z-63 HSR Layout Sector 1',     s: 'BUILD',  c: '#a16207' },
          ]).map((row, i) => (
            <span key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              margin: '0 24px', fontSize: 11, color: '#475569', flexShrink: 0,
            }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: row.c, display: 'inline-block' }} />
              <span>{row.z}</span>
              <span style={{
                fontSize: 9, fontWeight: 800, letterSpacing: '0.08em',
                padding: '1px 6px', borderRadius: 3,
                color: row.c, background: `${row.c}18`,
              }}>
                {row.s}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          THE PROBLEM — editorial, not a grid
      ══════════════════════════════════════════════════════════════ */}
      <section style={{ padding: '100px 0', background: '#fff' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px' }}>

          <Reveal>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', gap: 64, alignItems: 'start' }}>
              {/* Left — big editorial statement */}
              <div>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', letterSpacing: '0.08em', marginBottom: 20, textTransform: 'uppercase' }}>
                  The problem
                </p>
                <h2 style={{ fontSize: 'clamp(2rem, 3vw, 2.8rem)', fontWeight: 900, lineHeight: 1.1, letterSpacing: '-0.03em', color: '#0d1b2e', marginBottom: 28 }}>
                  Every illegal parking spot is a bottleneck waiting to happen.
                </h2>
                <p style={{ fontSize: 15, lineHeight: 1.8, color: '#475569', marginBottom: 20 }}>
                  A double-parked vehicle on a two-lane road removes more than half its capacity.
                  Near a traffic signal, it causes queue spillback that extends cycle times and blocks
                  pedestrian crossings. Near a zebra crossing, it disrupts signal phasing entirely.
                </p>
                <p style={{ fontSize: 15, lineHeight: 1.8, color: '#475569' }}>
                  Six months of Bengaluru Traffic Police records — 298,450 violations across the city
                  from November 2023 to April 2024 — show that enforcement has been almost entirely
                  reactive. Officers respond after jams form. Fines are issued after capacity is lost.
                  Vismap moves enforcement ahead of the problem.
                </p>
              </div>

              {/* Divider */}
              <div style={{ background: '#e2e8f0', alignSelf: 'stretch', marginTop: 40 }} />

              {/* Right — key numbers, editorial style */}
              <div style={{ paddingTop: 40 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: '0.08em', marginBottom: 32, textTransform: 'uppercase' }}>
                  By the numbers
                </p>

                <div ref={statsRef} style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
                  {[
                    {
                      n: statsVis ? violations.toLocaleString() : '–',
                      label: 'violation records',
                      sub: 'authenticated BTP data, Nov 2023 – Apr 2024',
                      color: '#1d4ed8',
                    },
                    {
                      n: statsVis ? zones : '–',
                      label: 'persistent hotspot zones',
                      sub: 'DBSCAN clustering at ε = 400 m, min 15 violations',
                      color: '#b91c1c',
                    },
                    {
                      n: statsVis ? accuracy + '%' : '–',
                      label: 'model accuracy (R²)',
                      sub: 'RandomForest trained on 3.6 million zone × hour slots',
                      color: '#1d4ed8',
                    },
                  ].map(({ n, label, sub, color }) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                      <div style={{ fontSize: 'clamp(2.4rem, 3.5vw, 3.2rem)', fontWeight: 900, letterSpacing: '-0.04em', color, minWidth: 120, fontVariantNumeric: 'tabular-nums' }}>
                        {n}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#0d1b2e', marginBottom: 3 }}>
                          {label}
                        </div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>
                          {sub}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          HOW IT WORKS — system section
      ══════════════════════════════════════════════════════════════ */}
      <section id="system" style={{ padding: '100px 0', background: '#0d1b2e', position: 'relative', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', top: -100, left: -100, width: 500, height: 500, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(29,78,216,0.08) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px', position: 'relative' }}>

          <Reveal>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', letterSpacing: '0.08em', marginBottom: 16, textTransform: 'uppercase' }}>
              How it works
            </p>
            <h2 style={{ fontSize: 'clamp(2rem, 3vw, 2.8rem)', fontWeight: 900, letterSpacing: '-0.03em', color: '#f1f5f9', marginBottom: 20, maxWidth: 640 }}>
              From a CSV of violations to a live command centre in four stages.
            </h2>
            <p style={{ fontSize: 15, lineHeight: 1.75, color: '#64748b', maxWidth: 560, marginBottom: 72 }}>
              The pipeline runs once at startup. Everything cached. No per-request computation.
            </p>
          </Reveal>

          {/* Steps — horizontal rule connecting them, not identical cards */}
          <div style={{ position: 'relative' }}>
            {/* Connector line */}
            <div style={{
              position: 'absolute', top: 22, left: 22, right: 22, height: 1,
              background: 'linear-gradient(90deg, rgba(29,78,216,0.6), rgba(185,28,28,0.4))',
              display: 'none',
            }} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2 }}>
              {[
                {
                  num: '01',
                  title: 'Ingest & time-stamp',
                  body: '298,450 raw rows loaded, filtered to parking violations, timestamps converted to IST. A 40k sample feeds DBSCAN.',
                  accent: '#1d4ed8',
                },
                {
                  num: '02',
                  title: 'Cluster & score',
                  body: 'DBSCAN (ε=400m, min_samples=15) groups violations into zones. BallTree propagates assignments up to 800m. Severity = frequency × peak-hour ratio × vehicle weight.',
                  accent: '#7c3aed',
                },
                {
                  num: '03',
                  title: 'Train & predict',
                  body: 'RandomForest trained on all zone × weekday × hour combinations, including true zeros. Forecasts next-hour violation load six hours ahead, per zone.',
                  accent: '#b45309',
                },
                {
                  num: '04',
                  title: 'Monitor & alert',
                  body: 'A background thread calls Mappls route_adv every 60 seconds for both N-S and E-W approaches. BPR inversion gives real V/C. SSE pushes updates instantly.',
                  accent: '#b91c1c',
                },
              ].map(({ num, title, body, accent }, i) => (
                <Reveal key={num} delay={i * 0.1}>
                  <div style={{
                    padding: '32px 28px',
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: 12,
                    height: '100%',
                  }}>
                    <div style={{
                      fontSize: 11, fontWeight: 900, color: accent,
                      marginBottom: 20, letterSpacing: '0.06em',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {num}
                    </div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, color: '#e2e8f0', marginBottom: 12, lineHeight: 1.3 }}>
                      {title}
                    </h3>
                    <p style={{ fontSize: 13, lineHeight: 1.7, color: '#64748b' }}>{body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>

          {/* Violation multiplier table */}
          <Reveal delay={0.1}>
            <div style={{ marginTop: 72, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, alignItems: 'start' }}>
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 20 }}>
                  Congestion multipliers used in severity scoring
                </p>
                <div style={{ border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, overflow: 'hidden' }}>
                  {[
                    { type: 'Double Parking',                        m: '3.0×', pct: 100, c: '#b91c1c' },
                    { type: 'Near Traffic Light / Zebra Crossing',   m: '2.8×', pct: 90,  c: '#c2410c' },
                    { type: 'Near Road Crossing',                    m: '2.5×', pct: 78,  c: '#d97706' },
                    { type: 'Opposite Another Parked Vehicle',       m: '2.2×', pct: 65,  c: '#b45309' },
                    { type: 'Parking on a Main Road',                m: '2.0×', pct: 55,  c: '#a16207' },
                    { type: 'Near Bus Stop / School / Hospital',     m: '1.8×', pct: 45,  c: '#475569' },
                    { type: 'Wrong Parking',                         m: '1.2×', pct: 20,  c: '#334155' },
                  ].map(({ type, m, pct, c }, i) => (
                    <div key={type} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '10px 16px', gap: 12,
                      background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)',
                      borderBottom: i < 6 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>{type}</div>
                        <div style={{ height: 3, width: `${pct}%`, background: c, borderRadius: 2 }} />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 800, color: c, fontVariantNumeric: 'tabular-nums', minWidth: 36 }}>
                        {m}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 20 }}>
                  Level of Service thresholds (HCM standard)
                </p>
                <div style={{ border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, overflow: 'hidden' }}>
                  {[
                    { g: 'A', t: '< 8% capacity reduced',   c: '#16a34a', bg: 'rgba(22,163,74,0.08)'  },
                    { g: 'B', t: '8 – 18% capacity reduced', c: '#65a30d', bg: 'rgba(101,163,13,0.08)' },
                    { g: 'C', t: '18 – 30%',                 c: '#ca8a04', bg: 'rgba(202,138,4,0.08)'  },
                    { g: 'D', t: '30 – 42%',                 c: '#ea580c', bg: 'rgba(234,88,12,0.08)'  },
                    { g: 'E', t: '42 – 55%',                 c: '#dc2626', bg: 'rgba(220,38,38,0.08)'  },
                    { g: 'F', t: '> 55% — carriageway fail', c: '#991b1b', bg: 'rgba(153,27,27,0.12)'  },
                  ].map(({ g, t, c, bg }, i) => (
                    <div key={g} style={{
                      display: 'flex', alignItems: 'center', gap: 16,
                      padding: '12px 16px',
                      background: bg,
                      borderBottom: i < 5 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    }}>
                      <span style={{ fontSize: 22, fontWeight: 900, color: c, width: 28, textAlign: 'center', lineHeight: 1 }}>{g}</span>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>{t}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          FOR OFFICERS — three moments in a shift
      ══════════════════════════════════════════════════════════════ */}
      <section id="officers" style={{ padding: '100px 0', background: '#f4f6fb' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px' }}>

          <Reveal>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', letterSpacing: '0.08em', marginBottom: 16, textTransform: 'uppercase' }}>
              For officers
            </p>
            <h2 style={{ fontSize: 'clamp(2rem, 3vw, 2.8rem)', fontWeight: 900, letterSpacing: '-0.03em', color: '#0d1b2e', marginBottom: 20 }}>
              Three moments where<br />the system changes the shift.
            </h2>
            <p style={{ fontSize: 15, lineHeight: 1.75, color: '#64748b', maxWidth: 520, marginBottom: 64 }}>
              Vismap is not a reporting tool. It fits into every phase of an officer's day
              without adding paperwork.
            </p>
          </Reveal>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {[
              {
                time: 'Morning briefing',
                headline: 'Know where the trouble will be before it starts.',
                body: 'Before the shift begins, the prediction model has already run the next six hours across all 87 zones. The command view shows which zones are forecast to peak, at what hour, and with what probability. Patrol assignments are generated overnight based on severity ranking. Officers arrive knowing exactly where to be.',
                detail: 'RandomForest · R² = 0.92 · 6-hour horizon per zone',
                side: 'left',
                accent: '#1d4ed8',
              },
              {
                time: 'On patrol',
                headline: 'Live alerts when a jam is confirmed, not after.',
                body: 'The system polls Mappls route_adv every 60 seconds across both N-S and E-W approaches at each hotspot. BPR volume-delay inversion converts travel-time ratios into real V/C measurements. When a zone crosses the SEVERE threshold — V/C ≥ 0.7 with parking severity ≥ 65 — the command centre sees it the moment it forms, not after commuters start complaining.',
                detail: 'Mappls BPR dual-axis · SEVERE/JAM/BUILDING classification',
                side: 'right',
                accent: '#b91c1c',
              },
              {
                time: 'End of shift',
                headline: 'Enforcement impact you can actually measure.',
                body: 'Every zone has a capacity reduction percentage derived from its congestion multipliers. After enforcement, LOS grades and PCU/hr metrics show exactly how much road capacity was recovered. The analytics tab breaks this down by violation type, time of day, and vehicle category — so supervisors can see which patrol deployments had the most measurable impact on traffic flow.',
                detail: 'LOS grades A – F · PCU/hr recovery · economic cost per zone',
                side: 'left',
                accent: '#7c3aed',
              },
            ].map(({ time, headline, body, detail, side, accent }, i) => (
              <Reveal key={time} delay={0.05}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 0,
                  borderTop: i === 0 ? '1px solid #e2e8f0' : 'none',
                  borderBottom: '1px solid #e2e8f0',
                }}>
                  {/* Label column (always left) */}
                  <div style={{
                    padding: '48px 40px 48px 0',
                    borderRight: '1px solid #e2e8f0',
                    order: side === 'right' ? 2 : 0,
                    display: side === 'right' ? 'block' : 'block',
                  }}>
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8,
                      padding: '4px 12px', borderRadius: 6, marginBottom: 20,
                      background: `${accent}0f`,
                      border: `1px solid ${accent}30`,
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: accent, display: 'inline-block' }} />
                      <span style={{ fontSize: 11, fontWeight: 700, color: accent, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                        {time}
                      </span>
                    </div>
                    <h3 style={{ fontSize: 22, fontWeight: 800, color: '#0d1b2e', lineHeight: 1.25, letterSpacing: '-0.02em', maxWidth: 360 }}>
                      {headline}
                    </h3>
                  </div>

                  {/* Body column */}
                  <div style={{
                    padding: '48px 0 48px 40px',
                    order: side === 'right' ? 1 : 0,
                    borderLeft: side === 'right' ? 'none' : undefined,
                  }}>
                    <p style={{ fontSize: 14, lineHeight: 1.8, color: '#475569', marginBottom: 20 }}>
                      {body}
                    </p>
                    <p style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                      {detail}
                    </p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          EVIDENCE — data transparency
      ══════════════════════════════════════════════════════════════ */}
      <section id="evidence" style={{ padding: '100px 0', background: '#fff' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px' }}>

          <Reveal>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 64, alignItems: 'start' }}>
              {/* Left */}
              <div>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', letterSpacing: '0.08em', marginBottom: 16, textTransform: 'uppercase' }}>
                  Evidence
                </p>
                <h2 style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.03em', color: '#0d1b2e', lineHeight: 1.15, marginBottom: 20 }}>
                  Built on real data. Validated against live traffic.
                </h2>
                <p style={{ fontSize: 14, lineHeight: 1.75, color: '#64748b' }}>
                  This system was built entirely on authenticated police violation data,
                  not synthetic records or academic datasets. Every prediction is tested
                  against real Mappls probe-vehicle travel times — not just left as a
                  model output.
                </p>
              </div>

              {/* Right — proof blocks */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                {/* Model accuracy card */}
                <div style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 12, overflow: 'hidden',
                }}>
                  <div style={{
                    padding: '14px 20px',
                    background: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                      Prediction model
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 800, color: '#16a34a',
                      padding: '2px 8px', borderRadius: 4,
                      background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.2)',
                      letterSpacing: '0.06em',
                    }}>
                      VALIDATED
                    </span>
                  </div>
                  <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0 }}>
                    {[
                      { label: 'Algorithm',   value: 'RandomForest' },
                      { label: 'R² accuracy', value: '0.92'        },
                      { label: 'MAE',         value: '3.6 viol.'   },
                      { label: 'Horizon',     value: '6 hours'      },
                    ].map(({ label, value }, i) => (
                      <div key={label} style={{
                        padding: '0 20px',
                        borderLeft: i > 0 ? '1px solid #e2e8f0' : 'none',
                      }}>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>{label}</div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: '#0d1b2e' }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mappls validation card */}
                <div style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 12, overflow: 'hidden',
                }}>
                  <div style={{
                    padding: '14px 20px',
                    background: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                      Ground-truth validation — Mappls route_adv
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 800, color: '#1d4ed8',
                      padding: '2px 8px', borderRadius: 4,
                      background: 'rgba(29,78,216,0.08)', border: '1px solid rgba(29,78,216,0.2)',
                      letterSpacing: '0.06em',
                    }}>
                      LIVE
                    </span>
                  </div>
                  <div style={{ padding: '20px 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    {[
                      { label: 'Method',       value: 'BPR volume-delay function: V/C = ((t/t₀ − 1) / 0.15)^0.25' },
                      { label: 'Probe axes',   value: 'N-S and E-W segments across each hotspot, 1.2 km total'     },
                      { label: 'Poll rate',    value: 'Every 60 seconds, 10 highest-severity zones'                 },
                      { label: 'Output',       value: 'Empirical V/C ratio, PCU/hr, mean delay (s), jam status'     },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>{label}</div>
                        <div style={{ fontSize: 13, color: '#0d1b2e', fontWeight: 500, lineHeight: 1.4 }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Data source note */}
                <div style={{
                  padding: '16px 20px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  display: 'flex', gap: 12, alignItems: 'flex-start',
                }}>
                  <Shield size={16} color="#c89b3c" style={{ flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
                    <strong style={{ color: '#0d1b2e' }}>Source data:</strong> Bengaluru Traffic Police violation records, November 2023 – April 2024.
                    298,450 rows, parking violations only, timestamps converted to IST. All records anonymised.
                    No synthetic data. No augmentation.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          OFFICER PORTAL CTA
      ══════════════════════════════════════════════════════════════ */}
      <section style={{ padding: '0 32px 80px', background: '#f4f6fb' }}>
        <div style={{
          maxWidth: 1200, margin: '0 auto',
          background: '#0d1b2e',
          borderRadius: 20,
          overflow: 'hidden',
          position: 'relative',
        }}>
          {/* Gold top line */}
          <div style={{ height: 3, background: 'linear-gradient(90deg, transparent 0%, #c89b3c 30%, #f0c060 50%, #c89b3c 70%, transparent 100%)' }} />

          {/* Grid pattern */}
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }} />

          <Reveal>
            <div style={{ padding: '72px 64px', position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 64, alignItems: 'center' }}>

              {/* Left */}
              <div>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '5px 12px', borderRadius: 6, marginBottom: 24,
                  background: 'rgba(200,155,60,0.12)',
                  border: '1px solid rgba(200,155,60,0.25)',
                }}>
                  <Shield size={12} color="#c89b3c" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#c89b3c', letterSpacing: '0.06em' }}>
                    OFFICER PORTAL
                  </span>
                </div>

                <h2 style={{ fontSize: 'clamp(1.8rem, 2.8vw, 2.6rem)', fontWeight: 900, letterSpacing: '-0.03em', color: '#f1f5f9', lineHeight: 1.1, marginBottom: 20 }}>
                  Ready to put this to work?
                </h2>
                <p style={{ fontSize: 15, lineHeight: 1.75, color: '#64748b', marginBottom: 32 }}>
                  Sign in to access the full command suite — live zone monitoring,
                  patrol scheduling, surge alerts, and enforcement analytics.
                  Admin accounts can add officers and manage access.
                </p>

                <div style={{ display: 'flex', gap: 12 }}>
                  <button onClick={() => go('/login')}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '13px 28px', borderRadius: 10,
                      fontSize: 14, fontWeight: 700,
                      background: '#c89b3c', color: '#0d1b2e',
                      border: 'none', cursor: 'pointer',
                      boxShadow: '0 0 32px rgba(200,155,60,0.3)',
                      transition: 'opacity 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
                    <Shield size={14} /> Officer Login
                  </button>
                  <button onClick={() => go('/login')}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '13px 24px', borderRadius: 10,
                      fontSize: 14, fontWeight: 600,
                      background: 'transparent', color: '#94a3b8',
                      border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer',
                      transition: 'color 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.color = '#e2e8f0'}
                    onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}>
                    <Lock size={13} /> Admin Console
                  </button>
                </div>
              </div>

              {/* Right — credential panel */}
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: 12,
                padding: 28,
                fontFamily: "'SF Mono', 'Roboto Mono', monospace",
              }}>
                <p style={{ fontSize: 10, color: '#334155', marginBottom: 20, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: 'inherit' }}>
                  Demo access
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {[
                    { role: 'Administrator',  email: 'admin@vismap.in',    password: 'admin123'  },
                    { role: 'Traffic Officer', email: 'your.email@btp.in', password: 'Police ID' },
                  ].map(({ role, email, password }) => (
                    <div key={role} style={{
                      padding: '14px 16px',
                      background: 'rgba(255,255,255,0.025)',
                      border: '1px solid rgba(255,255,255,0.06)',
                      borderRadius: 8,
                    }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#c89b3c', marginBottom: 10, fontFamily: 'Inter, sans-serif', letterSpacing: '0.04em' }}>
                        {role}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.6 }}>
                        <div><span style={{ color: '#334155' }}>email </span><span style={{ color: '#94a3b8' }}>{email}</span></div>
                        <div><span style={{ color: '#334155' }}>pass  </span><span style={{ color: '#94a3b8' }}>{password}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
                <p style={{ fontSize: 11, color: '#1e3a5f', marginTop: 16, fontFamily: 'Inter, sans-serif' }}>
                  Officers are added by administrators. Contact your supervisor for credentials.
                </p>
              </div>

            </div>
          </Reveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          FOOTER
      ══════════════════════════════════════════════════════════════ */}
      <footer style={{ background: '#fff', borderTop: '1px solid #e2e8f0' }}>
        <div style={{
          maxWidth: 1200, margin: '0 auto', padding: '32px 32px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: '#0d1b2e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Shield size={13} color="#c89b3c" />
            </div>
            <div>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#0d1b2e' }}>Vismap</span>
              <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 10 }}>Flipkart Hackathon 2024</span>
            </div>
          </div>
          <p style={{ fontSize: 12, color: '#94a3b8' }}>
            Bengaluru Traffic Police · 298,450 records · Nov 2023 – Apr 2024 · Anonymised
          </p>
        </div>
      </footer>

    </div>
  )
}
