import React, { useState, useEffect, useRef } from 'react';
import { InstallAppButton, MobileInstallTopBanner, StandaloneAppPlaque } from '../common/InstallAppModal';
import {
  DoodleCamera,
  DoodleCassette,
  DoodleClapper,
  DoodleCoffee,
  DoodleConnect,
  DoodleEye,
  DoodleFilmStrip,
  DoodleLaurel,
  DoodleLock,
  DoodleMagnifier,
  DoodleSparkleCluster,
  DoodleStar,
} from './Doodles';
import { ArrowRight, ArrowLeft, Sun, Moon, RotateCw, Stamp, Sparkles, Move } from 'lucide-react';

interface SplashProps {
  onComplete: () => void;
}

const MOVEMENTS = [
  {
    num: '01',
    frame: 'FRAME 01A',
    title: 'FIND PEOPLE',
    desc: 'Browse the Human Map. Discover verified practitioners across cinema, sound, visual art, typography, and architecture.',
    scribble: 'find the cinematographer who shoots what you hear',
    detail: 'HUMAN MAP · GLOBAL CITIES · DISCIPLINE MATCHING',
    Icon: DoodleMagnifier,
  },
  {
    num: '02',
    frame: 'FRAME 02A',
    title: 'MEET',
    desc: 'Inspect their Creative Dossier: real background, working philosophy, past works, and active studio availability.',
    scribble: 'real portfolios, zero follower counts',
    detail: 'MONOGRAPH DOSSIER · VERIFIED PRACTICE · ZERO LIKES',
    Icon: DoodleCoffee,
  },
  {
    num: '03',
    frame: 'FRAME 03A',
    title: 'CONNECT',
    desc: 'Request connection through a direct creative note. Once accepted, an unmediated studio channel opens.',
    scribble: 'no algorithmic inbox, real studio notes',
    detail: 'DIRECT STUDIO NOTES · MUTUAL CONSENSUS · ZERO NOISE',
    Icon: DoodleConnect,
  },
  {
    num: '04',
    frame: 'FRAME 04A',
    title: 'MAKE',
    desc: 'Instantiate a project inside your Workspace: independent film, album, publication, monograph, or exhibition.',
    scribble: 'the project is the unit',
    detail: 'PRIVATE WORKSPACES · MULTI-DISCIPLINARY · PIN PROTECTED',
    Icon: DoodleClapper,
  },
  {
    num: '05',
    frame: 'FRAME 05A',
    title: 'BUILD',
    desc: 'A dedicated production atelier. Maintain call sheets, scripts, track lists, production milestones, and crew rosters.',
    scribble: 'call sheets, track lists & dailies',
    detail: '12 STUDIO MODULES · CREW ROSTER · STUDIO ASSETS',
    Icon: DoodleFilmStrip,
  },
  {
    num: '06',
    frame: 'FRAME 06A',
    title: 'PROTECT',
    desc: 'Structure clear rights, split sheets, and deal terms. Safeguard intellectual property before the work leaves the studio.',
    scribble: 'sign agreements before lighting fires',
    detail: 'RIGHTS LEDGER · SHA-256 SLIP SHEETS · COVENANTS',
    Icon: DoodleLock,
  },
  {
    num: '07',
    frame: 'FRAME 07A',
    title: 'REMEMBER',
    desc: 'Preserve key creative decisions, milestones, and production notes in a permanent, immutable archive.',
    scribble: 'never forget why you made that cut',
    detail: 'PROJECT MEMORY · DECISION LOG · PERMANENT ARCHIVE',
    Icon: DoodleCassette,
  },
  {
    num: '08',
    frame: 'FRAME 08A',
    title: 'COMPLETE',
    desc: 'Archive the finished piece. Generate cinema-grade credits, verified rights registry, and final master documentation.',
    scribble: 'permanent cinema slate in the archive',
    detail: 'FINAL CREDITS · OUTCOMES · VERIFIED DISTRIBUTION',
    Icon: DoodleLaurel,
  },
];

const CONTACT_CARDS = [
  {
    id: 'map',
    tag: 'ARTIFACT 01 · HUMAN MAP',
    headline: 'Berlin · Tokyo · Mumbai · London · NYC · Seoul',
    caption: 'Find the cinematographer who shoots what you hear.',
    stamp: 'NON-ALGORITHMIC',
    accent: '#8B2635',
  },
  {
    id: 'tape',
    tag: 'ARTIFACT 02 · SOUND & SCORE',
    headline: 'Reel-to-Reel Studio Collaboration',
    caption: 'Score the rough cut, lock the split sheet, keep every stem credited.',
    stamp: 'TAPE LOOP 04',
    accent: '#C48B28',
  },
  {
    id: 'slip',
    tag: 'ARTIFACT 03 · SLIP SHEET',
    headline: 'WV-SLIP-2026-9A4B · SHA-256',
    caption: 'Timestamped cryptographic proof of existence before your work leaves the desk.',
    stamp: 'SEALED IP',
    accent: '#1F6E43',
  },
  {
    id: 'zine',
    tag: 'ARTIFACT 04 · MONOGRAPH',
    headline: 'Real Portfolios. Zero Follower Counts.',
    caption: 'Curated by humans for filmmakers, musicians, writers, photographers, and designers.',
    stamp: 'FOUNDING 2026',
    accent: '#141414',
  },
];

const EARLY_WEB_BADGES = [
  { label: 'HAND-CODED', note: 'Built slowly for real creative craft, not engagement traps.' },
  { label: 'NO ALGORITHMS', note: 'Zero feeds, zero ranking engines, zero vanity metrics.' },
  { label: '16MM SPIRIT', note: 'Inspired by darkrooms, indie zines, and the early poetic web.' },
  { label: 'SHA-256 IP', note: 'Every work can be sealed with a cryptographic slip sheet.' },
  { label: 'HUMAN CURATED', note: 'Every practitioner on Windervale is reviewed by a real person.' },
  { label: 'EST. 2026', note: 'Founding international cohort applications are open now.' },
];

export const Splash: React.FC<SplashProps> = ({ onComplete }) => {
  const [isExiting, setIsExiting] = useState(false);
  const [themeMode, setThemeMode] = useState<'darkroom' | 'paper'>('darkroom');
  const [activeMovementIdx, setActiveMovementIdx] = useState(0);
  const [cardIdx, setCardIdx] = useState(0);
  const [takeCount, setTakeCount] = useState(1);
  const [clapping, setClapping] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [activeBadgeNote, setActiveBadgeNote] = useState<string | null>(null);
  const [utcTime, setUtcTime] = useState('');
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [hasMovedCursor, setHasMovedCursor] = useState(false);

  // Playful draggable studio margin note (early-web tactile desk object)
  const [notePos, setNotePos] = useState({ x: 0, y: 0 });
  const [draggingNote, setDraggingNote] = useState(false);
  const dragOrigin = useRef({ startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(
        now.toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          timeZone: 'UTC',
        }) + ' UTC'
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingNote) return;
      const dx = e.clientX - dragOrigin.current.startX;
      const dy = e.clientY - dragOrigin.current.startY;
      setNotePos({
        x: Math.max(-220, Math.min(220, dragOrigin.current.origX + dx)),
        y: Math.max(-140, Math.min(180, dragOrigin.current.origY + dy)),
      });
    };
    const onPointerUp = () => setDraggingNote(false);
    if (draggingNote) {
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    }
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [draggingNote]);

  const handleEnter = () => {
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 280);
  };

  const scrollToMovements = () => {
    const el = document.getElementById('how-windervale-works');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleClap = () => {
    setClapping(true);
    setTakeCount((n) => n + 1);
    setTimeout(() => setClapping(false), 320);
  };

  const handleShuffleDeck = () => {
    setCardIdx((i) => (i + 1) % CONTACT_CARDS.length);
  };

  const isDark = themeMode === 'darkroom';
  const activeMovement = MOVEMENTS[activeMovementIdx];
  const ActiveMovementIcon = activeMovement.Icon;
  const activeCard = CONTACT_CARDS[cardIdx];
  const nextCard = CONTACT_CARDS[(cardIdx + 1) % CONTACT_CARDS.length];

  const marqueePhrase =
    'FIND PEOPLE WORTH MAKING THINGS WITH  ✦  HUMAN MAP  ✦  ZERO ALGORITHMS  ✦  12 STUDIO MODULES  ✦  SHA-256 SLIP SHEETS  ✦  INDEPENDENT CINEMA, SOUND, PRINT & CODE  ✦  ';

  return (
    <div
      onMouseMove={(e) => {
        setCursorPos({ x: e.clientX, y: e.clientY });
        if (!hasMovedCursor) setHasMovedCursor(true);
      }}
      className={`min-h-screen w-full select-none overflow-x-hidden relative flex flex-col transition-colors duration-500 ${
        isDark ? 'bg-[#0C0B0A] text-[#F7F2E8]' : 'bg-[#F5EFE6] text-[#141414]'
      }`}
    >
      {/* Mobile Top Install Announcement */}
      <MobileInstallTopBanner />

      {/* Subtle Architectural Graph-Paper Grid + Film Grain */}
      <div
        className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-500"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(247,242,232,0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(20,20,20,0.09) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />

      {/* Subtle Warm Darkroom Light-Table Loupe Following Desktop Cursor */}
      {hasMovedCursor && (
        <div
          className="fixed pointer-events-none z-0 hidden lg:block transition-opacity duration-300"
          style={{
            left: cursorPos.x - 180,
            top: cursorPos.y - 180,
            width: 360,
            height: 360,
            borderRadius: '50%',
            background: isDark
              ? 'radial-gradient(circle, rgba(226,168,75,0.085) 0%, rgba(139,38,53,0.04) 40%, transparent 72%)'
              : 'radial-gradient(circle, rgba(139,38,53,0.07) 0%, rgba(226,168,75,0.04) 45%, transparent 72%)',
          }}
        />
      )}

      {/* ====================================================================
          TOP STUDIO TELEMETRY & LIGHT-TABLE SWITCH BAR
          ==================================================================== */}
      <div
        className={`w-full relative z-20 border-b font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
          isDark
            ? 'border-white/12 bg-[#0C0B0A]/90 text-white/60'
            : 'border-black/12 bg-[#F5EFE6]/90 text-black/60'
        } backdrop-blur-sm sticky top-0`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-12 flex items-center justify-between gap-3">
          {/* Left: Live Safelight + Coordinates */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center gap-2 shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#E2A84B] animate-pulse" />
              <span className={isDark ? 'text-white font-semibold' : 'text-black font-semibold'}>
                WV.LAB
              </span>
            </span>
            <span className="hidden md:inline opacity-35">/</span>
            <span className="hidden md:inline truncate">
              {utcTime || 'LIVE STUDIO'}
            </span>
            <span className="hidden lg:inline opacity-35">/</span>
            <span className="hidden lg:inline tabular-nums opacity-70">
              X:{String(Math.round(cursorPos.x)).padStart(4, '0')} Y:{String(Math.round(cursorPos.y)).padStart(4, '0')}
            </span>
          </div>

          {/* Right: Darkroom / Paper Switch + Install + Studio Directory */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setThemeMode((m) => (m === 'darkroom' ? 'paper' : 'darkroom'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-xs cursor-pointer transition-colors ${
                isDark
                  ? 'border-white/20 text-white/80 hover:border-white hover:text-white'
                  : 'border-black/20 text-black/80 hover:border-black hover:text-black'
              }`}
              title="Switch between Darkroom & Archival Paper light-table"
            >
              {isDark ? <Sun className="w-3 h-3 text-[#E2A84B]" /> : <Moon className="w-3 h-3 text-[#8B2635]" />}
              <span className="hidden sm:inline">{isDark ? 'Paper Mode' : 'Darkroom'}</span>
            </button>

            <InstallAppButton variant="masthead" />

            <button
              type="button"
              onClick={handleEnter}
              className={`px-3.5 py-1.5 font-semibold tracking-[0.12em] rounded-xs cursor-pointer transition-colors ${
                isDark
                  ? 'bg-[#F7F2E8] text-[#0C0B0A] hover:bg-[#E2A84B]'
                  : 'bg-[#141414] text-[#F7F2E8] hover:bg-[#8B2635]'
              }`}
            >
              ENTER STUDIO &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
          MAIN EDITORIAL DESK CONTAINER
          ==================================================================== */}
      <div
        className={`w-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 relative z-10 transition-all duration-300 ${
          isExiting ? 'animate-page-turn' : ''
        }`}
      >
        {/* ====================================================================
            HERO: THE LIVING STUDIO DESK
            ==================================================================== */}
        <section className="pt-10 pb-14 lg:pt-14 lg:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT 7 COLUMNS: Typography, Manifesto & Primary Actions */}
          <div className="lg:col-span-7 space-y-7">
            {/* Edition Eyebrow */}
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[10px] tracking-[0.2em] uppercase">
              <span className="px-2.5 py-1 bg-[#8B2635] text-[#F7F2E8] font-semibold">
                EDITION 01 &middot; FOUNDING COHORT
              </span>
              <span className={isDark ? 'text-white/55' : 'text-black/55'}>
                AUTONOMOUS STUDIO ENVIRONMENT
              </span>
            </div>

            {/* Giant Signature Wordmark + Hand-Drawn Ink Sparkle */}
            <div className="relative space-y-3">
              <div className="relative inline-block">
                <h1
                  className={`font-brand text-[clamp(4.4rem,12vw,8.75rem)] leading-[0.88] lowercase tracking-normal transition-colors ${
                    isDark ? 'text-[#F7F2E8]' : 'text-[#141414]'
                  }`}
                >
                  windervale
                </h1>
                <DoodleSparkleCluster
                  className={`w-9 h-9 sm:w-11 sm:h-11 absolute -top-3 -right-8 sm:-right-11 animate-wv-float ${
                    isDark ? 'text-[#E2A84B]' : 'text-[#8B2635]'
                  }`}
                />
              </div>

              <p
                className={`font-fun italic text-2xl sm:text-3xl md:text-[38px] leading-[1.18] max-w-2xl ${
                  isDark ? 'text-[#F7F2E8]/90' : 'text-[#141414]/90'
                }`}
              >
                a complete infrastructure for creative people.
              </p>
            </div>

            {/* Quiet Unboxed Editorial Manifesto */}
            <div
              className={`max-w-xl pl-4 border-l-2 space-y-2.5 ${
                isDark ? 'border-[#E2A84B]/70' : 'border-[#8B2635]/70'
              }`}
            >
              <p
                className={`font-serif text-base sm:text-lg leading-relaxed ${
                  isDark ? 'text-[#F7F2E8]/75' : 'text-[#141414]/75'
                }`}
              >
                Remember when the internet felt handmade, weird, and genuinely human? Windervale brings that spirit back for independent filmmakers, musicians, writers, photographers, and designers.
              </p>
              <p
                className={`font-mono text-[11px] uppercase tracking-[0.12em] ${
                  isDark ? 'text-[#E2A84B]/90' : 'text-[#8B2635]'
                }`}
              >
                No algorithms &middot; No follower counts &middot; Just real work &amp; protected credits
              </p>
            </div>

            {/* Primary Hero CTAs */}
            <div className="pt-2 flex flex-wrap items-center gap-3.5">
              <button
                onClick={handleEnter}
                className={`group inline-flex items-center gap-3 px-7 py-3.5 rounded-xs font-mono text-xs font-bold uppercase tracking-[0.18em] cursor-pointer transition-all ${
                  isDark
                    ? 'bg-[#F7F2E8] text-[#0C0B0A] hover:bg-[#E2A84B]'
                    : 'bg-[#141414] text-[#F7F2E8] hover:bg-[#8B2635]'
                }`}
              >
                <span>Enter Windervale</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                type="button"
                onClick={scrollToMovements}
                className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-xs border font-mono text-xs uppercase tracking-[0.14em] cursor-pointer transition-colors ${
                  isDark
                    ? 'border-white/20 text-white/80 hover:border-white hover:text-white'
                    : 'border-black/20 text-black/80 hover:border-black hover:text-black'
                }`}
              >
                <span>The 8 Movements &darr;</span>
              </button>

              <InstallAppButton variant="hero" />
            </div>

            {/* Playful Interactive Studio Mini-Toys Row */}
            <div
              className={`pt-4 flex flex-wrap items-center gap-4 border-t font-mono text-[10px] uppercase tracking-wider ${
                isDark ? 'border-white/10 text-white/55' : 'border-black/10 text-black/55'
              }`}
            >
              {/* Clickable Clapperboard Take Counter */}
              <button
                type="button"
                onClick={handleClap}
                className={`inline-flex items-center gap-2 px-3 py-1.5 border rounded-xs cursor-pointer transition-all ${
                  clapping ? 'scale-95 bg-[#E2A84B] text-black border-[#E2A84B]' : ''
                } ${
                  !clapping && isDark
                    ? 'border-white/15 hover:border-[#E2A84B] text-white/80'
                    : !clapping
                      ? 'border-black/15 hover:border-black text-black/80'
                      : ''
                }`}
                title="Click to snap the studio slate!"
              >
                <DoodleClapper className={`w-4 h-4 transition-transform ${clapping ? '-rotate-12' : ''}`} />
                <span>SLATE · TAKE {String(takeCount).padStart(2, '0')}</span>
              </button>

              {/* Clickable Ink Stamp */}
              <button
                type="button"
                onClick={() => setStamped(true)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 border rounded-xs cursor-pointer transition-colors ${
                  isDark
                    ? 'border-white/15 hover:border-[#8B2635] text-white/80'
                    : 'border-black/15 hover:border-[#8B2635] text-black/80'
                }`}
                title="Stamp your archival studio pass"
              >
                <Stamp className="w-3.5 h-3.5 text-[#8B2635]" />
                <span>{stamped ? 'Pass Stamped ✓' : 'Stamp Studio Pass'}</span>
              </button>

              <span className="hidden sm:inline opacity-60">
                Try clicking the desk cards &rarr;
              </span>
            </div>
          </div>

          {/* RIGHT 5 COLUMNS: Interactive Tactile Studio Contact-Sheet Desk */}
          <div className="lg:col-span-5 relative pt-2 pb-8 sm:py-6 flex flex-col items-center">
            {/* Background Deck Card (Tilted Archival Sheet) */}
            <div className="relative w-full max-w-md">
              <div
                onClick={handleShuffleDeck}
                className={`absolute inset-0 rounded-sm border transform rotate-3 translate-x-2 translate-y-2 transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#171513] border-white/15'
                    : 'bg-[#EDE4D6] border-black/15'
                }`}
              >
                <div className="p-5 opacity-40 font-mono text-[10px] uppercase tracking-widest">
                  {nextCard.tag}
                </div>
              </div>

              {/* Active Front Interactive Artifact Card */}
              <div
                onClick={handleShuffleDeck}
                className={`relative rounded-sm border p-6 sm:p-7 space-y-5 cursor-pointer transition-all duration-300 hover:-translate-y-1 ${
                  isDark
                    ? 'bg-[#FBF6F0] text-[#141414] border-white/25'
                    : 'bg-white text-[#141414] border-black/20'
                }`}
                title="Click to shuffle through studio artifacts"
              >
                {/* Top Perforated Film Edge */}
                <div className="flex items-center justify-between border-b border-black/12 pb-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                  <span className="font-bold text-black/75">{activeCard.tag}</span>
                  <span className="inline-flex items-center gap-1 text-black/45">
                    <span>{cardIdx + 1}/{CONTACT_CARDS.length}</span>
                    <RotateCw className="w-3 h-3" />
                  </span>
                </div>

                {/* Custom Live Visual Artwork Inside Each Card */}
                <div className="h-40 rounded-xs bg-[#121110] text-[#F7F2E8] p-4 relative overflow-hidden flex flex-col justify-between">
                  {/* Film Corner Reticles */}
                  <span className="absolute top-2 left-2 w-2.5 h-2.5 border-t border-l border-white/30" />
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 border-t border-r border-white/30" />
                  <span className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b border-l border-white/30" />
                  <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-white/30" />

                  {activeCard.id === 'map' && (
                    <div className="h-full flex flex-col justify-between">
                      <div className="flex items-center justify-between font-mono text-[9px] text-[#E2A84B] tracking-widest uppercase">
                        <span>GLOBAL HUMAN MAP</span>
                        <span>LIVE NODES</span>
                      </div>
                      <svg viewBox="0 0 280 90" className="w-full h-24 text-white/80">
                        <path
                          d="M25,52 Q75,18 130,44 T245,34"
                          fill="none"
                          stroke="rgba(226,168,75,0.45)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                        <path
                          d="M55,65 Q125,22 195,58"
                          fill="none"
                          stroke="rgba(255,255,255,0.25)"
                          strokeWidth="1"
                        />
                        {[
                          { x: 42, y: 44, city: 'NYC' },
                          { x: 112, y: 34, city: 'LON' },
                          { x: 132, y: 31, city: 'BER' },
                          { x: 185, y: 54, city: 'BOM' },
                          { x: 238, y: 36, city: 'TYO' },
                        ].map((pt) => (
                          <g key={pt.city}>
                            <circle cx={pt.x} cy={pt.y} r="3.5" fill="#E2A84B" />
                            <circle cx={pt.x} cy={pt.y} r="7" fill="none" stroke="#E2A84B" strokeOpacity="0.35" />
                            <text x={pt.x} y={pt.y + 15} textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="7" fontFamily="monospace">
                              {pt.city}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>
                  )}

                  {activeCard.id === 'tape' && (
                    <div className="h-full flex flex-col justify-between">
                      <div className="flex items-center justify-between font-mono text-[9px] text-[#E2A84B] tracking-widest uppercase">
                        <span>SIDE A · 48KHZ / 24-BIT</span>
                        <span>ROLLING</span>
                      </div>
                      <div className="flex items-center justify-center gap-8 my-auto">
                        {[0, 1].map((reel) => (
                          <svg key={reel} viewBox="0 0 60 60" className="w-16 h-16 animate-wv-spin text-[#F7F2E8]">
                            <circle cx="30" cy="30" r="25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.6" />
                            <circle cx="30" cy="30" r="9" fill="none" stroke="#E2A84B" strokeWidth="1.5" />
                            <line x1="30" y1="6" x2="30" y2="18" stroke="currentColor" strokeWidth="1.5" />
                            <line x1="10" y1="42" x2="21" y2="35" stroke="currentColor" strokeWidth="1.5" />
                            <line x1="50" y1="42" x2="39" y2="35" stroke="currentColor" strokeWidth="1.5" />
                          </svg>
                        ))}
                      </div>
                      <div className="font-mono text-[9px] text-white/50 text-center tracking-widest">
                        TAPE LOOP · SCORE &amp; SPLIT SHEET LINKED
                      </div>
                    </div>
                  )}

                  {activeCard.id === 'slip' && (
                    <div className="h-full flex flex-col justify-between font-mono">
                      <div className="flex items-center justify-between text-[9px] text-[#4ade80] tracking-widest uppercase">
                        <span>CRYPTOGRAPHIC PROOF</span>
                        <span>SEALED</span>
                      </div>
                      <div className="space-y-1.5 my-auto">
                        <div className="text-xs font-bold text-white tracking-wider">
                          WV-SLIP-2026-9A4B-8812
                        </div>
                        <div className="text-[9px] text-white/55 break-all leading-relaxed">
                          SHA256: 7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069
                        </div>
                      </div>
                      <div className="text-[9px] text-white/50 uppercase tracking-widest">
                        BERNE CONVENTION · WIPO TIME-STAMP
                      </div>
                    </div>
                  )}

                  {activeCard.id === 'zine' && (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
                      <div className="flex items-center gap-4 text-[#E2A84B]">
                        <DoodleCamera className="w-12 h-10" />
                        <DoodleEye className="w-9 h-7 text-white" />
                        <DoodleStar className="w-7 h-7" />
                      </div>
                      <p className="font-scribble text-xl text-[#F7F2E8]">
                        made by humans, for humans
                      </p>
                    </div>
                  )}
                </div>

                {/* Card Editorial Copy */}
                <div className="space-y-1.5">
                  <h3 className="font-fun font-bold text-lg text-[#141414] leading-snug">
                    {activeCard.headline}
                  </h3>
                  <p className="font-serif italic text-sm text-black/70 leading-relaxed">
                    {activeCard.caption}
                  </p>
                </div>

                {/* Bottom Card Meta + Shuffle Prompt */}
                <div className="pt-3 border-t border-black/10 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                  <span
                    className="px-2 py-0.5 text-white font-semibold"
                    style={{ backgroundColor: activeCard.accent }}
                  >
                    {activeCard.stamp}
                  </span>
                  <span className="text-black/50 hover:text-black">
                    Click card to flip &rarr;
                  </span>
                </div>

                {/* Animated Rubber Stamp Overlay when user clicks "Stamp Studio Pass" */}
                {stamped && (
                  <div className="animate-wv-stamp pointer-events-none absolute -top-4 -right-3 border-2 border-[#8B2635] bg-[#FBF6F0]/95 text-[#8B2635] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
                    VERIFIED HUMAN &middot; TAKE {String(takeCount).padStart(2, '0')}
                  </div>
                )}
              </div>

              {/* Draggable Handmade Margin Sticky Note */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingNote(true);
                  dragOrigin.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: notePos.x,
                    origY: notePos.y,
                  };
                }}
                style={{
                  transform: `translate(${notePos.x}px, ${notePos.y}px) rotate(-3deg)`,
                  touchAction: 'none',
                }}
                className="hidden sm:block absolute -bottom-7 -left-6 z-20 w-52 bg-[#F4E3A1] text-[#141414] border border-black/25 p-3 shadow-md cursor-grab active:cursor-grabbing"
                title="Drag this studio note anywhere!"
              >
                <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-widest text-black/50 pb-1 border-b border-black/15">
                  <span>STUDIO NOTE</span>
                  <Move className="w-2.5 h-2.5" />
                </div>
                <p className="font-scribble text-base leading-tight pt-1.5 text-black">
                  “find people worth making things with.” (drag me!)
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ====================================================================
          35MM PERFORATED FILM-STRIP MARQUEE
          ==================================================================== */}
      <div
        className={`w-full relative z-10 border-y overflow-hidden py-3 ${
          isDark
            ? 'border-white/15 bg-[#131210] text-[#F7F2E8]/80'
            : 'border-black/15 bg-[#141414] text-[#F7F2E8]'
        }`}
      >
        {/* Top Sprocket Perforations */}
        <div
          className="h-1.5 w-full mb-2 opacity-25"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, #F7F2E8 0px, #F7F2E8 8px, transparent 8px, transparent 22px)',
          }}
        />
        <div className="animate-wv-marquee font-mono text-[11px] uppercase tracking-[0.2em] whitespace-nowrap">
          <span className="pr-4">{marqueePhrase}</span>
          <span className="pr-4">{marqueePhrase}</span>
        </div>
        {/* Bottom Sprocket Perforations */}
        <div
          className="h-1.5 w-full mt-2 opacity-25"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, #F7F2E8 0px, #F7F2E8 8px, transparent 8px, transparent 22px)',
          }}
        />
      </div>

      {/* ====================================================================
          SECTION 2: INTERACTIVE 8 MOVEMENTS — FILM CONTACT SHEET & INDEX
          ==================================================================== */}
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 relative z-10">
        <section id="how-windervale-works" className="py-16 lg:py-20 space-y-10 scroll-mt-14">
          {/* Section Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-current/15">
            <div className="space-y-1.5">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.2em] block ${
                  isDark ? 'text-[#E2A84B]' : 'text-[#8B2635]'
                }`}
              >
                Studio Operating Protocol &middot; Interactive Contact Sheet
              </span>
              <h2 className="font-arthouse text-3xl sm:text-4xl lg:text-5xl uppercase tracking-wide leading-none">
                The 8 Movements
              </h2>
            </div>
            <p className={`font-fun italic text-sm max-w-md ${isDark ? 'text-white/60' : 'text-black/60'}`}>
              Click any movement below to inspect it on the light-table, from finding your first collaborator to archiving the final master.
            </p>
          </div>

          {/* Interactive 2-Column Contact Sheet Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left 5 Columns: Tactile Numbered Index */}
            <div
              className={`lg:col-span-5 divide-y border-y ${
                isDark ? 'divide-white/10 border-white/10' : 'divide-black/10 border-black/10'
              }`}
            >
              {MOVEMENTS.map((m, idx) => {
                const isSelected = idx === activeMovementIdx;
                return (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => setActiveMovementIdx(idx)}
                    onMouseEnter={() => setActiveMovementIdx(idx)}
                    className={`w-full py-3.5 px-4 flex items-center justify-between gap-3 text-left cursor-pointer transition-all ${
                      isSelected
                        ? isDark
                          ? 'bg-[#F7F2E8] text-[#0C0B0A]'
                          : 'bg-[#141414] text-[#F7F2E8]'
                        : isDark
                          ? 'hover:bg-white/5 text-[#F7F2E8]/80'
                          : 'hover:bg-black/5 text-[#141414]/80'
                    }`}
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-xs tracking-wider shrink-0 ${
                          isSelected ? 'font-bold opacity-100' : 'opacity-40'
                        }`}
                      >
                        {m.num}
                      </span>
                      <span className="font-arthouse text-xl sm:text-2xl uppercase tracking-wide truncate">
                        {m.title}
                      </span>
                    </div>
                    <span className="font-mono text-[9px] uppercase tracking-widest opacity-55 shrink-0 hidden sm:inline">
                      {m.frame}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right 7 Columns: Illuminated Light-Table Frame Preview */}
            <div
              className={`lg:col-span-7 border p-6 sm:p-10 flex flex-col justify-between gap-8 relative ${
                isDark
                  ? 'bg-[#141311] border-white/15'
                  : 'bg-white border-black/15'
              }`}
            >
              {/* Film Strip Frame Header */}
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] opacity-60 pb-4 border-b border-current/15">
                <span>{activeMovement.frame} &middot; KODAK TRI-X 400</span>
                <span>{activeMovement.num} / 08</span>
              </div>

              {/* Center Illuminated Display */}
              <div className="space-y-6 my-auto">
                <div className="flex items-center gap-4">
                  <div
                    className={`w-14 h-14 flex items-center justify-center border rounded-xs ${
                      isDark
                        ? 'border-[#E2A84B]/50 text-[#E2A84B] bg-[#E2A84B]/5'
                        : 'border-[#8B2635]/40 text-[#8B2635] bg-[#8B2635]/5'
                    }`}
                  >
                    <ActiveMovementIcon className="w-8 h-8" />
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] opacity-55 block">
                      Movement {activeMovement.num}
                    </span>
                    <h3 className="font-arthouse text-3xl sm:text-5xl uppercase tracking-wide leading-none">
                      {activeMovement.title}
                    </h3>
                  </div>
                </div>

                <p className="font-serif text-lg sm:text-xl leading-relaxed opacity-90 max-w-xl">
                  {activeMovement.desc}
                </p>

                {/* Handwritten Studio Margin Note */}
                <div className="flex items-center gap-2.5 pt-2">
                  <Sparkles className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#E2A84B]' : 'text-[#8B2635]'}`} />
                  <p className={`font-scribble text-2xl ${isDark ? 'text-[#E2A84B]' : 'text-[#8B2635]'}`}>
                    “{activeMovement.scribble}”
                  </p>
                </div>

                <p className="font-mono text-[10px] uppercase tracking-[0.16em] opacity-50">
                  {activeMovement.detail}
                </p>
              </div>

              {/* Bottom Frame Controls */}
              <div className="pt-5 border-t border-current/15 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveMovementIdx((i) => (i - 1 + MOVEMENTS.length) % MOVEMENTS.length)
                    }
                    className="px-3 py-1.5 border border-current/20 hover:border-current font-mono text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMovementIdx((i) => (i + 1) % MOVEMENTS.length)}
                    className="px-3 py-1.5 border border-current/20 hover:border-current font-mono text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleEnter}
                  className="font-mono text-[11px] uppercase tracking-[0.14em] font-bold underline underline-offset-4 hover:opacity-75 cursor-pointer"
                >
                  Open inside Windervale &rarr;
                </button>
              </div>
            </div>
          </div>

          {/* ====================================================================
              PERFORATED CINEMA ADMISSION TICKET CTA
              ==================================================================== */}
          <div className="pt-8 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={handleEnter}
              className={`w-full text-left relative overflow-hidden border transition-all duration-200 cursor-pointer group ${
                isDark
                  ? 'bg-[#FBF6F0] text-[#141414] border-white/25 hover:bg-[#E2A84B]'
                  : 'bg-[#141414] text-[#F7F2E8] border-black hover:bg-[#8B2635]'
              }`}
            >
              {/* Left & Right Ticket Punch Notches */}
              <span
                className={`w-5 h-5 rounded-full absolute -left-2.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'bg-[#0C0B0A]' : 'bg-[#F5EFE6]'
                }`}
              />
              <span
                className={`w-5 h-5 rounded-full absolute -right-2.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'bg-[#0C0B0A]' : 'bg-[#F5EFE6]'
                }`}
              />

              <div className="grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-9 p-6 sm:p-7 space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.2em] opacity-65">
                    <span>ADMIT ONE &middot; STUDIO ACCESS PASS</span>
                    <span>NO. 002026</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-arthouse text-3xl sm:text-4xl uppercase tracking-wide leading-none">
                      Enter Windervale
                    </h3>
                    <ArrowRight className="w-6 h-6 group-hover:translate-x-1.5 transition-transform shrink-0" />
                  </div>
                  <p className="font-fun italic text-xs sm:text-sm opacity-75">
                    Human map, verified creative dossiers, and 12 private workspace modules.
                  </p>
                </div>

                {/* Tear-off Stub */}
                <div className="sm:col-span-3 border-t sm:border-t-0 sm:border-l border-dashed border-current/30 p-4 sm:p-5 flex sm:flex-col items-center justify-between text-center font-mono text-[9px] uppercase tracking-widest">
                  <span className="font-bold">COHORT 01</span>
                  <div
                    className="h-6 w-20 sm:w-full sm:h-10 opacity-75 my-1"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(90deg, currentColor 0px, currentColor 2px, transparent 2px, transparent 4px, currentColor 4px, currentColor 5px, transparent 5px, transparent 9px)',
                    }}
                  />
                  <span className="opacity-70">APPLY / LOGIN</span>
                </div>
              </div>
            </button>
          </div>

          {/* Dedicated Standalone Mobile Atelier Plaque */}
          <StandaloneAppPlaque />

          {/* ====================================================================
              EARLY-WEB 88x31 HANDMADE STUDIO BADGE RACK
              ==================================================================== */}
          <div className="pt-8 space-y-3 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {EARLY_WEB_BADGES.map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => setActiveBadgeNote(activeBadgeNote === b.note ? null : b.note)}
                  className={`px-2.5 py-1 border font-mono text-[9px] uppercase tracking-[0.14em] cursor-pointer transition-colors ${
                    isDark
                      ? 'border-white/20 bg-white/5 text-white/75 hover:border-[#E2A84B] hover:text-[#E2A84B]'
                      : 'border-black/20 bg-black/5 text-black/75 hover:border-[#8B2635] hover:text-[#8B2635]'
                  }`}
                >
                  [{b.label}]
                </button>
              ))}
            </div>
            {activeBadgeNote && (
              <p className={`font-fun italic text-xs animate-editorial-fade ${isDark ? 'text-[#E2A84B]' : 'text-[#8B2635]'}`}>
                {activeBadgeNote}
              </p>
            )}
          </div>

          {/* Colophon Footer */}
          <footer
            className={`pt-8 mt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-center sm:text-left ${
              isDark ? 'border-white/12 text-white/50' : 'border-black/12 text-black/50'
            }`}
          >
            <span>PUBLISHED BY WINDERVALE PRESS</span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('windervale_open_cookies'))}
              className="hover:opacity-100 underline underline-offset-4 cursor-pointer"
            >
              COOKIES &amp; PRIVACY PROTOCOL
            </button>
            <span>&copy; 2026 WINDERVALE</span>
          </footer>
        </section>
      </div>
    </div>
  );
};
