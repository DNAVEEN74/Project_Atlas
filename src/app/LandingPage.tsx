'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpRight, ChevronDown, Clock3, X } from 'lucide-react';
import { BoltIcon, ChevronRightIcon, MenuBookOutlinedIcon, PsychologyOutlinedIcon } from '@/components/icons';
import { useAuth } from '@/contexts/AuthContext';
import styles from './landing.module.css';

// Adapted from Jsons/questions/2024, September 9 (Quant 12:30 and 4 PM, Reasoning 4 PM).
// Keep the landing previews static so they never depend on a database request.
const previewProblems = [
  { topic: 'Number series', difficulty: 'Easy', question: 'What comes next? 35, 38, 43, 50, 59, …' },
  { topic: 'Algebra', difficulty: 'Medium', question: 'If x and y vary inversely and x = 2 when y = 6, what is y when x = 3?' },
  { topic: 'Divisibility', difficulty: 'Easy', question: 'If 7845K854 is divisible by 11, what is K?' },
];

const faqs = [
  ['Is PrepLeague only for competitive exams?', 'No. You can prepare for placements or exams, brush up on maths, or sharpen your reasoning with previous-year questions.'],
  ['Can I practice without a timer?', 'Yes. Work through individual problems at your own pace. Choose Sprint Mode when you want a timed practice session.'],
  ['How does the AI tutor help?', 'Inside a problem, you can ask about the reasoning, a confusing step, or an alternative method. Replies focus on that question. AI help has a daily usage allowance and can make mistakes, so check explanations against the provided solution.'],
  ['Do I need an account?', 'You can browse the problem library without signing up. Create an account to save your practice progress and use the full practice experience.'],
  ['Is this a complete course for beginners?', 'PrepLeague is a practice library. Start with an easy problem in a familiar topic, then use the solution and tutor to work through any gaps.'],
];

export default function LandingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const menu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 761px)');
    const closeOnDesktop = () => { if (desktop.matches) menu.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);


  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#main">Skip to content</a>
      <header className={styles.header}>
        <div className={styles.nav}>
          <Link href="/" className={styles.brand} aria-label="PrepLeague home"><Image src="/logo-final.png" alt="" width={34} height={34} priority />PrepLeague<span className={styles.brandDot}>.</span></Link>
          <nav className={styles.desktopNav} aria-label="Main navigation"><Link href="/problems">Problems</Link><a href="#how-it-works">How it works</a><a href="#progress">Your progress</a></nav>
          <div className={styles.navActions}>
            <Link className={styles.login} href="/login">Log in</Link>
            <Link className={styles.smallButton} href="/register">Get started <ArrowUpRight size={15} /></Link>
            <button className={styles.menuButton} aria-label="Open navigation" aria-haspopup="dialog"
              aria-controls="mobile-navigation" onClick={() => menu.current?.showModal()}>
              <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                <path d="M3 8h16M3 14h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <dialog ref={menu} id="mobile-navigation" className={styles.mobileNav} aria-label="Navigation">
        <button className={styles.menuButton} aria-label="Close navigation" onClick={() => menu.current?.close()}>
          <X size={24} strokeWidth={1.5} />
        </button>
        <nav aria-label="Mobile navigation" onClick={event => {
          if (event.target instanceof Element && event.target.closest('a')) menu.current?.close();
        }}>
          <Link href="/problems">Problems</Link>
          <a href="#how-it-works">How it works</a>
          <a href="#progress">Your progress</a>
          <Link href="/sprint">Sprint Mode</Link>
          <Link href="/support">Support</Link>
          <Link href="/login">Log in</Link>
          <Link href="/register">Get started</Link>
        </nav>
      </dialog>
      <main id="main">
        <section className={`${styles.container} ${styles.hero}`}>
          <svg className={styles.orbits} viewBox="0 0 1440 540" preserveAspectRatio="none" aria-hidden="true">
            {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M0 ${225 + i * 39} Q720 ${815 - i * 31} 1440 ${195 + i * 39}`} />)}
            <circle cx="144" cy="331" r="3" /><circle cx="1296" cy="306" r="3" />
          </svg>
          <div className={styles.eyebrow}><span /> Aptitude & reasoning for everyone</div>
          <h1>Unlock your Full<br /><span>Quant & Reasoning Potential.</span></h1>
          <p className={styles.heroDescription}>Solve past exam questions at your own pace, ask the AI tutor for help, and see which topics need more practice.</p>
          <div className={styles.actions}>
            <Link className={styles.primaryButton} href="/problems">Browse problems <ArrowRight size={17} /></Link>
            <a className={styles.secondaryButton} href="#how-it-works">How it works <ChevronDown size={17} /></a>
          </div>
        </section>

        <section id="how-it-works" className={`${styles.features} pt-10 px-5`}>
        <div className="max-w-[1100px] mx-auto space-y-16 lg:space-y-24">

          {/* ── Feature: Problems Repository ── */}
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center max-lg:max-w-xl max-lg:mx-auto">
            {/* Mock UI Card */}
            <div className="bg-[#111111] border border-[#1f1f1f] rounded-[24px] p-4 sm:p-7">
              <div className="flex items-center justify-between mb-5 pb-4 border-b border-[#1f1f1f]">
                <div className="flex space-x-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#2b2b2b]" />
                  <div className="w-2.5 h-2.5 rounded-full bg-[#2b2b2b]" />
                  <div className="w-2.5 h-2.5 rounded-full bg-[#2b2b2b]" />
                </div>
                <div className="text-xs font-mono text-neutral-400">Sample problems · 2024</div>
              </div>
              <div className="space-y-2.5">
                {previewProblems.map(({topic, difficulty, question}, index) => (
                  <div key={topic} className={styles.previewRow}>
                    <div><span>{topic}</span><small>{difficulty}</small></div>
                    <p>{index === 0 ? <strong className="font-medium">{question}</strong> : question}</p>
                  </div>
                ))}
              </div>
            </div>
            {/* Copy */}
            <div>
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-400 border border-blue-500/10">
                  <MenuBookOutlinedIcon sx={{ fontSize: '1.25rem' }} />
                </div>
                <span className="text-base font-medium text-blue-400">Problem library</span>
              </div>
              <h2 className="text-3xl md:text-[2.75rem] font-semibold text-white mb-5 leading-tight tracking-tight">Pick a topic.<br />Try a problem.</h2>
              <p className="text-lg text-neutral-300 mb-6 leading-relaxed">Explore 43 topics across aptitude and reasoning. Filter by difficulty or year without signing in.</p>
              <Link href="/problems" className="inline-flex items-center gap-2 text-blue-400 font-semibold text-base hover:underline group">
                Browse problems <ChevronRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          </div>

          {/* ── Feature: Sprint ── */}
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center max-lg:max-w-xl max-lg:mx-auto">
            <div className="lg:order-1">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500 border border-amber-500/10">
                  <BoltIcon sx={{ fontSize: '1.25rem' }} />
                </div>
                <span className="text-base font-medium text-amber-500">Sprint Mode</span>
              </div>
              <h2 className="text-3xl md:text-[2.75rem] font-semibold text-white mb-5 leading-tight tracking-tight">Build speed with<br />timed practice.</h2>
              <p className="text-lg text-neutral-300 mb-6 leading-relaxed">Choose a topic and work through a timed set. Review your answers to see where you can save time.</p>
              <Link href="/sprint" className="inline-flex items-center gap-2 text-amber-500 font-semibold text-base hover:underline group">
                Start a sprint <ChevronRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
            {/* Mock Sprint UI */}
            <div className="lg:order-2">
              <div className="bg-[#111111] border border-[#1f1f1f] rounded-[24px] p-4 sm:p-8">
                <div className="flex justify-between items-center mb-5 pb-5 border-b border-[#1f1f1f]">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-amber-500 font-medium flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Sample sprint
                    </span>
                    <span className="text-sm text-white font-medium">Reasoning · Number series</span>
                  </div>
                  <div className="text-3xl font-mono font-bold text-amber-500 tabular-nums tracking-tighter">00:14</div>
                </div>
                <p className="text-lg leading-relaxed mb-5">{previewProblems[0].question}</p>
                <div className="space-y-2.5">
                  {[68, 70, 62, 78].map((value, i) => (
                    <div key={value} className={`h-12 rounded-2xl flex items-center justify-between px-5 text-sm font-medium border transition-all duration-200 ${value === 70
                      ? 'bg-amber-500/10 border-amber-500/25 text-amber-400'
                      : 'bg-[#141414] border-[#1f1f1f] text-neutral-400'
                      }`}>
                      <span className="text-base"><span className="inline-block w-8 text-sm">{String.fromCharCode(65 + i)}</span>{value}</span>
                      {value === 70 && <span className="text-[11px] bg-amber-500 text-black px-2.5 py-0.5 rounded-full font-bold">Selected</span>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Feature: AI Tutor ── */}
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center max-lg:max-w-xl max-lg:mx-auto">
            {/* Mock Chat UI */}
            <div className="group">
              <div className="bg-[#111111] border border-violet-500/15 rounded-[24px] p-4 sm:p-7">
                <div className="flex items-center justify-between mb-7 pb-4 border-b border-[#1f1f1f]">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center text-violet-400 border border-violet-500/20">
                      <PsychologyOutlinedIcon fontSize="small" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-white font-medium text-sm">PrepLeague AI</span>
                      <span className="text-violet-300 text-xs font-medium">Example chat</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-5">
                  <div className="flex flex-col items-end">
                    <div className="p-4 bg-[#1a1a1a] border border-[#1f1f1f] rounded-2xl rounded-tr-sm text-base text-neutral-300 leading-relaxed max-w-[85%]">
                      How can I find the remainder when 28,735,429 is divided by 9 without doing long division?
                    </div>

                  </div>
                  <div className="flex flex-col items-start">
                    <div className="p-4 bg-violet-500/10 border border-violet-500/20 rounded-2xl rounded-tl-sm text-base text-neutral-200 leading-relaxed max-w-[90%] relative">
                      A number and its digit sum leave the same remainder when divided by 9.
                      <p className="my-3 font-medium text-violet-200">2 + 8 + 7 + 3 + 5 + 4 + 2 + 9 = 40</p>
                      The nearest multiple of 9 below 40 is 36. That leaves a remainder of <strong>4</strong>.
                      <div className="absolute -left-1.5 -top-1.5 w-3.5 h-3.5 bg-violet-500 rounded-full flex items-center justify-center">
                        <div className="w-1.5 h-1.5 bg-white rounded-full" />
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </div>
            {/* Copy */}
            <div>
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-violet-500/10 rounded-xl flex items-center justify-center text-violet-400 border border-violet-500/10">
                  <PsychologyOutlinedIcon sx={{ fontSize: '1.25rem' }} />
                </div>
                <span className="text-base font-medium text-violet-400">AI tutor</span>
              </div>
              <h2 className="text-3xl md:text-[2.75rem] font-semibold text-white mb-5 leading-tight tracking-tight">Stuck on a step?</h2>
              <p className="text-lg text-neutral-300 mb-6 leading-relaxed">Ask for a hint or a different method without leaving the problem. The tutor can explain why a shortcut works.</p>

            </div>
          </div>

          {/* ── Feature: Daily Targets ── */}
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center max-lg:max-w-xl max-lg:mx-auto">
            <div className="lg:order-1">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500 border border-amber-500/10">
                  <BoltIcon sx={{ fontSize: '1.25rem' }} />
                </div>
                <span className="text-base font-medium text-amber-500">Daily goals</span>
              </div>
              <h2 className="text-3xl md:text-[2.75rem] font-semibold text-white mb-5 leading-tight tracking-tight">Set a daily goal.</h2>
              <p className="text-lg text-neutral-300 mb-6 leading-relaxed">Set a question target that fits your day. See how many you’ve solved in each subject and how long your streak has lasted.</p>
              <div className="flex items-center gap-8">
                <div className="text-center">
                  <div className="text-2xl font-mono font-bold text-white mb-1">14/20</div>
                  <div className="text-xs text-neutral-400 font-medium">Daily goal · Example</div>
                </div>
                <div className="h-8 w-px bg-[#1f1f1f]" />
                <div className="text-center">
                  <div className="text-2xl font-mono font-bold text-amber-500 mb-1">7 days</div>
                  <div className="text-xs text-neutral-400 font-medium">Practice streak</div>
                </div>
              </div>
            </div>
            {/* Diagnostic Ring Card */}
            <div className="lg:order-2">
              <div className="bg-[#111111] border border-[#1f1f1f] rounded-[24px] p-4 sm:p-8 flex flex-col items-center gap-8">
                {/* Main Ring */}
                <div className="relative w-44 h-44 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle cx="88" cy="88" r="80" fill="transparent" stroke="#1f1f1f" strokeWidth="7" />
                    <circle
                      cx="88" cy="88" r="80" fill="transparent" stroke="currentColor" strokeWidth="7" strokeLinecap="round"
                      strokeDasharray={502.6}
                      strokeDashoffset={502.6 * (1 - 0.7)}
                      className="text-amber-500 transition-all duration-1000"
                    />
                    <g transform="rotate(90 88 88)">
                      <text x="88" y="92" textAnchor="middle" className="text-4xl font-mono font-bold fill-white tracking-tighter">
                        70<tspan className="fill-amber-500 text-xl">%</tspan>
                      </text>
                      <text x="88" y="114" textAnchor="middle" className="text-xs fill-neutral-400 font-medium">
                        Daily goal
                      </text>
                    </g>
                  </svg>
                </div>

                {/* Subject Progress Bars */}
                <div className="w-full space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-medium text-neutral-400">
                      <span>Quantitative</span>
                      <span className="text-white font-mono">8/10</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1f1f1f] rounded-full overflow-hidden">
                      <div className="h-full bg-amber-500 w-[80%] rounded-full transition-all duration-700" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-medium text-neutral-400">
                      <span>Reasoning</span>
                      <span className="text-white font-mono">6/10</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1f1f1f] rounded-full overflow-hidden">
                      <div className="h-full bg-neutral-500 w-[60%] rounded-full transition-all duration-700" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

        <section id="progress" className={`${styles.container} ${styles.progressSection}`}>
          <div className={styles.progressCopy}><span className={styles.kicker}>PRACTICE ANALYTICS</span><h2>See what’s improving.<br /><span>Find what needs practice.</span></h2><p className={styles.bodyCopy}>Here, you got 9 out of 10 ratio problems right and 6 out of 10 percentages right. Practice percentages next.</p><Link className={styles.textLink} href="/register">Track your progress <ArrowRight size={17} /></Link></div>
          <div className={styles.analyticsPanel}><div className={styles.analyticsTop}><h3>Practice overview</h3><span className={styles.sampleLabel}>Sample data</span></div><div className={styles.heatmap} role="img" aria-label="Example practice activity over 20 weeks. Brighter squares show more practice.">
              {Array.from('01200210312032000120102112320312003201000320102111320210312130100210021230310112301102322311232131202332132123003212332230332123223331232233', (level, i) => <i key={i} data-level={level} />)}
            </div><div className={styles.statRow}><div><span>Questions attempted</span><strong>30</strong></div><div><span>Answered correctly</span><strong>23<span> / 30</span></strong></div></div><div className={styles.performanceHeading}><span>TOPIC</span><span>ACCURACY</span></div>{[['Percentages', 60, '6 / 10 correct'], ['Number series', 80, '8 / 10 correct'], ['Ratio & proportion', 90, '9 / 10 correct']].map(([topic, accuracy, detail]) => <div className={styles.performanceRow} key={topic}><div><span>{topic}</span><strong>{accuracy}%</strong></div><div className={styles.track}><div style={{ width: `${accuracy}%` }} /></div><span>{detail}</span></div>)}<div className={styles.analyticsFoot}><Clock3 size={16} /><span>Percentages · Average time per attempt: <strong>48 seconds</strong></span></div></div>
        </section>

        <section className={`${styles.container} ${styles.faq}`}><div><h2>Common questions</h2><p>Still have a question?<br /><Link className={styles.textLink} href="/support">We’re here to help <ArrowUpRight size={15} /></Link></p></div><div className={styles.faqList}>{faqs.map(([question, response]) => <details key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{response}</p></details>)}</div></section>

        <section className={`${styles.container} ${styles.finalCta}`}><h2>Ready for your first problem?</h2><Link className={styles.primaryButton} href="/register">Start practicing <ArrowRight size={18} /></Link></section>
      </main>
      <footer className={`${styles.container} ${styles.footer}`}><div className={styles.footerTop}><div><Link href="/" className={styles.brand}><Image src="/logo-final.png" alt="" width={28} height={28} />PrepLeague<span className={styles.brandDot}>.</span></Link><p>Aptitude and reasoning practice for everyone.</p></div><nav aria-label="Footer navigation"><Link href="/problems">Practice</Link><Link href="/sprint">Sprint Mode</Link><Link href="/support">Support</Link></nav></div><div className={styles.footerBottom}><span>© {new Date().getFullYear()} PrepLeague</span><div><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div></div></footer>
    </div>
  );
}
