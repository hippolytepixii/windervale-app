import React, { useState, useEffect, useRef } from 'react';
import { InstallAppButton, MobileInstallTopBanner, StandaloneAppPlaque } from '../common/InstallAppModal';
import {
  DoodleCamera,
  DoodleCassette,
  DoodleClapper,
  DoodleCoffee,
  DoodleConnect,
  DoodleFilmStrip,
  DoodleLaurel,
  DoodleLock,
  DoodleMagnifier,
  DoodleSpiral,
  DoodleStar,
} from './Doodles';
import { Volume2, VolumeX, RotateCcw, Eraser, Sparkles, ArrowRight } from 'lucide-react';

interface SplashProps {
  onComplete: () => void;
}

interface WallMark {
  id: number;
  x: number;
  y: number;
  symbol: string;
  color: string;
  rotate: number;
  scale: number;
}

const WEIRD_FORTUNES = [
  'the internet used to belong to weirdos. we are taking a quiet corner back.',
  'shoot on whatever camera is slightly broken enough to feel alive.',
  'sign the split sheet before the short film gets into a festival.',
  'nobody ever made a masterpiece while checking their follower count.',
  'find the sound designer who hears the rain inside your rough cut.',
  'your unfinished notebook is worth ten thousand algorithmic posts.',
  'make a film with someone three time zones away at 2 a.m.',
  'a real credit in the archive outlives every viral clip.',
  'small rooms make stranger, braver art than stadiums.',
];

const ZINE_MOVEMENTS = [
  {
    num: '01',
    title: 'FIND PEOPLE',
    desc: 'Browse the Human Map. Discover verified practitioners across cinema, sound, visual art, typography, and architecture.',
    scribble: 'find the cinematographer who shoots what you hear',
    backstage: 'Search by discipline, medium, or city across the global map without an algorithm deciding who you meet.',
    bg: 'bg-[#FFFDF9]',
    text: 'text-[#090909]',
    accent: 'text-[#1D39C4]',
    tilt: '-rotate-2',
    tape: 'bg-[#E8C5C8]/85',
    Icon: DoodleMagnifier,
  },
  {
    num: '02',
    title: 'MEET',
    desc: 'Inspect their Creative Dossier: real background, working philosophy, past works, and active studio availability.',
    scribble: 'real portfolios, zero follower counts',
    backstage: 'Every monograph shows what they make, what they can offer, and what kind of strange project they are seeking.',
    bg: 'bg-[#090909]',
    text: 'text-[#F2ECE4]',
    accent: 'text-[#E8C5C8]',
    tilt: 'rotate-1',
    tape: 'bg-[#D8D3CA]/80',
    Icon: DoodleCoffee,
  },
  {
    num: '03',
    title: 'CONNECT',
    desc: 'Request connection through a direct creative note. Once accepted, an unmediated studio channel opens.',
    scribble: 'no algorithmic inbox, real studio notes',
    backstage: 'Send an actual letter with your project intent. No cold spam, no read-receipt games.',
    bg: 'bg-[#E8C5C8]',
    text: 'text-[#090909]',
    accent: 'text-[#7A1F2B]',
    tilt: '-rotate-1',
    tape: 'bg-[#FFFDF9]/85',
    Icon: DoodleConnect,
  },
  {
    num: '04',
    title: 'MAKE',
    desc: 'Instantiate a project inside your Workspace: independent film, album, publication, monograph, or exhibition.',
    scribble: 'the project is the unit',
    backstage: 'Spin up a PIN-lockable private creative room built around the work itself, not chat noise.',
    bg: 'bg-[#1D39C4]',
    text: 'text-[#F2ECE4]',
    accent: 'text-[#E8C5C8]',
    tilt: 'rotate-2',
    tape: 'bg-[#E8C5C8]/90',
    Icon: DoodleClapper,
  },
  {
    num: '05',
    title: 'BUILD',
    desc: 'A dedicated production atelier. Maintain call sheets, scripts, track lists, production milestones, and crew rosters.',
    scribble: 'call sheets, track lists & dailies',
    backstage: 'Twelve dedicated studio modules plus a freeform custom atelier for rough cuts, stems, and notes.',
    bg: 'bg-[#7A1F2B]',
    text: 'text-[#F2ECE4]',
    accent: 'text-[#E8C5C8]',
    tilt: '-rotate-2',
    tape: 'bg-[#D8D3CA]/85',
    Icon: DoodleFilmStrip,
  },
  {
    num: '06',
    title: 'PROTECT',
    desc: 'Structure clear rights, split sheets, and deal terms. Safeguard intellectual property before the work leaves the studio.',
    scribble: 'sign agreements before lighting fires',
    backstage: 'Generate immutable SHA-256 time-stamped IP Slip Sheets and structured ownership ledgers.',
    bg: 'bg-[#FFFDF9]',
    text: 'text-[#090909]',
    accent: 'text-[#7A1F2B]',
    tilt: 'rotate-1',
    tape: 'bg-[#1D39C4]/25',
    Icon: DoodleLock,
  },
  {
    num: '07',
    title: 'REMEMBER',
    desc: 'Preserve key creative decisions, milestones, and production notes in a permanent, immutable archive.',
    scribble: 'never forget why you made that cut',
    backstage: 'Keep a permanent production memory so months later you still know why scene 04 got recut.',
    bg: 'bg-[#090909]',
    text: 'text-[#F2ECE4]',
    accent: 'text-[#E8C5C8]',
    tilt: '-rotate-1',
    tape: 'bg-[#E8C5C8]/85',
    Icon: DoodleCassette,
  },
  {
    num: '08',
    title: 'COMPLETE',
    desc: 'Archive the finished piece. Generate cinema-grade credits, verified rights registry, and final master documentation.',
    scribble: 'permanent cinema slate in the archive',
    backstage: 'Walk away with verified contributor credits, distribution records, and a permanent dossier.',
    bg: 'bg-[#E8C5C8]',
    text: 'text-[#090909]',
    accent: 'text-[#1D39C4]',
    tilt: 'rotate-2',
    tape: 'bg-[#FFFDF9]/85',
    Icon: DoodleLaurel,
  },
];

const EARLY_WEB_STICKERS = [
  { label: 'ANTI-SLOP CLUB', bg: 'bg-[#090909] text-[#F2ECE4]', note: 'Zero AI-generated feeds, zero algorithmic outrage, zero filler.' },
  { label: 'HUMAN EYES ONLY', bg: 'bg-[#1D39C4] text-[#F2ECE4]', note: 'Every single practitioner application is read by a real human.' },
  { label: '16MM BRAIN', bg: 'bg-[#7A1F2B] text-[#F2ECE4]', note: 'Designed like a weird indie cinema lobby and risograph press.' },
  { label: 'NO FOLLOWER COUNTS', bg: 'bg-[#E8C5C8] text-[#090909]', note: 'Your craft speaks. Popularity scores do not exist here.' },
  { label: 'SHA-256 IP', bg: 'bg-[#FFFDF9] text-[#090909]', note: 'Time-stamped cryptographic slip sheets built directly into your studio.' },
];

const MARK_SYMBOLS = ['★', '✦', '✶', '◎', '※', '♡', '✺', '⚡'];
const MARK_COLORS = ['#1D39C4', '#7A1F2B', '#090909'];

export const Splash: React.FC<SplashProps> = ({ onComplete }) => {
  const [isExiting, setIsExiting] = useState(false);
  const [fortuneIdx, setFortuneIdx] = useState(0);
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});
  const [wallMarks, setWallMarks] = useState<WallMark[]>([]);
  const [wallDrawOn, setWallDrawOn] = useState(true);
  const [eyeBlinking, setEyeBlinking] = useState(false);
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });
  const [visitorCount, setVisitorCount] = useState(4819);
  const [stickerNote, setStickerNote] = useState<string | null>(null);
  const [invertedMood, setInvertedMood] = useState(false);

  // Draggable 1998 desktop windows
  const [winPos, setWinPos] = useState({
    main: { x: 0, y: 0 },
    oracle: { x: 0, y: 0 },
    tape: { x: 0, y: 0 },
  });
  const [topWin, setTopWin] = useState<'main' | 'oracle' | 'tape'>('main');
  const draggingWin = useRef<{
    key: 'main' | 'oracle' | 'tape';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Real Web Audio API weird warm analog tape hum (OFF by default)
  const [tapePlaying, setTapePlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  const eyeRef = useRef<HTMLDivElement>(null);
  const heroStageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // Track giant eyeball pupil smoothly toward cursor
      if (eyeRef.current) {
        const rect = eyeRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
        const dist = Math.min(9, Math.hypot(e.clientX - cx, e.clientY - cy) / 28);
        setPupilOffset({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist });
      }
      // Handle dragging windows
      if (draggingWin.current) {
        const { key, startX, startY, origX, origY } = draggingWin.current;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        setWinPos((prev) => ({
          ...prev,
          [key]: {
            x: Math.max(-220, Math.min(220, origX + dx)),
            y: Math.max(-140, Math.min(180, origY + dy)),
          },
        }));
      }
    };
    const onUp = () => {
      draggingWin.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        audioCtxRef.current?.close();
      } catch {}
    };
  }, []);

  const toggleTapeSound = () => {
    if (tapePlaying) {
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.exponentialRampToValueAtTime(0.0001, audioCtxRef.current.currentTime + 0.35);
        setTimeout(() => {
          try {
            audioCtxRef.current?.close();
          } catch {}
          audioCtxRef.current = null;
          gainNodeRef.current = null;
        }, 400);
      }
      setTapePlaying(false);
      return;
    }

    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextCtor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.8);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, ctx.currentTime);

      // Dreamy weird lo-fi minor-9th analog tape chord (A2, E3, B3, C4)
      const freqs = [110, 164.81, 246.94, 261.63];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, ctx.currentTime);
        // Subtle tape wow/flutter LFO
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.35 + idx * 0.17, ctx.currentTime);
        lfoGain.gain.setValueAtTime(1.1, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start();

        osc.connect(filter);
        osc.start();
      });

      filter.connect(master);
      master.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainNodeRef.current = master;
      setTapePlaying(true);
    } catch {
      setTapePlaying(false);
    }
  };

  const handleEnter = () => {
    if (tapePlaying) toggleTapeSound();
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 260);
  };

  const scrollToZine = () => {
    const el = document.getElementById('how-windervale-works');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const startDrag = (key: 'main' | 'oracle' | 'tape', e: React.PointerEvent) => {
    e.stopPropagation();
    setTopWin(key);
    draggingWin.current = {
      key,
      startX: e.clientX,
      startY: e.clientY,
      origX: winPos[key].x,
      origY: winPos[key].y,
    };
  };

  const handleStageClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!wallDrawOn || !heroStageRef.current) return;
    // Only drop a sticker if clicking empty canvas (not a button/window)
    const target = e.target as HTMLElement;
    if (target.closest('button, a, [data-window="true"]')) return;
    const rect = heroStageRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setWallMarks((prev) => [
      ...prev.slice(-28),
      {
        id: Date.now() + Math.random(),
        x,
        y,
        symbol: MARK_SYMBOLS[Math.floor(Math.random() * MARK_SYMBOLS.length)],
        color: MARK_COLORS[Math.floor(Math.random() * MARK_COLORS.length)],
        rotate: Math.floor(Math.random() * 50) - 25,
        scale: 0.9 + Math.random() * 0.7,
      },
    ]);
  };

  const triggerBlink = () => {
    setEyeBlinking(true);
    setTimeout(() => setEyeBlinking(false), 180);
  };

  const resetDesk = () => {
    setWinPos({ main: { x: 0, y: 0 }, oracle: { x: 0, y: 0 }, tape: { x: 0, y: 0 } });
    setWallMarks([]);
  };

  return (
    <div
      className={`min-h-screen w-full select-none overflow-x-hidden relative flex flex-col transition-all duration-300 ${
        invertedMood ? 'bg-[#090909] text-[#F2ECE4]' : 'riso-paper text-[#090909]'
      } ${isExiting ? 'animate-page-turn' : ''}`}
    >
      {/* Mobile Top Install Announcement */}
      <MobileInstallTopBanner />

      {/* ====================================================================
          WEIRD 1998 OS MENU BAR (ZERO GENERIC SAAS NAV!)
          ==================================================================== */}
      <header
        className={`w-full sticky top-0 z-50 border-b-[2px] border-[#090909] px-3 sm:px-6 h-11 flex items-center justify-between gap-2 ${
          invertedMood ? 'bg-[#090909] text-[#F2ECE4] border-[#F2ECE4]' : 'bg-[#FFFDF9] text-[#090909]'
        }`}
      >
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <span className="font-brand text-2xl sm:text-3xl leading-none lowercase tracking-normal">
            windervale
          </span>
          <span className="hidden md:inline font-pixel text-lg tracking-wider bg-[#1D39C4] text-[#F2ECE4] px-2 leading-none py-0.5">
            NET.ART // OS v1.98
          </span>
          <button
            type="button"
            onClick={() => setWallDrawOn((v) => !v)}
            className={`hidden sm:inline-flex items-center gap-1 font-pixel text-base px-2 py-0.5 border border-current cursor-pointer ${
              wallDrawOn ? 'bg-[#E8C5C8] text-[#090909]' : 'opacity-60'
            }`}
            title="Click empty paper anywhere in the hero to stamp ink marks"
          >
            <Sparkles className="w-3 h-3" />
            <span>WALL STAMPS: {wallDrawOn ? 'ON' : 'OFF'}</span>
          </button>
          {wallMarks.length > 0 && (
            <button
              type="button"
              onClick={() => setWallMarks([])}
              className="hidden sm:inline-flex items-center gap-1 font-pixel text-base px-2 py-0.5 border border-current hover:bg-[#7A1F2B] hover:text-white cursor-pointer"
            >
              <Eraser className="w-3 h-3" />
              <span>CLEAR ({wallMarks.length})</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setInvertedMood((v) => !v)}
            className="font-pixel text-base px-2.5 py-0.5 border border-current hover:bg-[#7A1F2B] hover:text-white cursor-pointer transition-colors"
            title="Flip ink & paper"
          >
            {invertedMood ? 'PAPER' : 'NEGATIVE'}
          </button>

          <button
            type="button"
            onClick={resetDesk}
            className="hidden lg:inline-flex items-center gap-1 font-pixel text-base px-2 py-0.5 border border-current hover:bg-[#090909] hover:text-white cursor-pointer"
            title="Reset dragged windows"
          >
            <RotateCcw className="w-3 h-3" />
            <span>RESET</span>
          </button>

          <InstallAppButton variant="masthead" />

          <button
            type="button"
            onClick={handleEnter}
            className="font-pixel text-lg px-3.5 py-0.5 bg-[#7A1F2B] hover:bg-[#1D39C4] text-[#F2ECE4] border border-[#090909] cursor-pointer transition-colors tracking-wider"
          >
            ENTER &rarr;
          </button>
        </div>
      </header>

      {/* ====================================================================
          HERO: WEIRD INTERACTIVE RISOGRAPH ZINE DESKTOP (CLICK PAPER TO STAMP!)
          ==================================================================== */}
      <section
        ref={heroStageRef}
        onClick={handleStageClick}
        className="relative w-full min-h-[88vh] px-4 sm:px-8 lg:px-12 pt-8 pb-16 overflow-hidden cursor-crosshair"
      >
        {/* User-stamped Risograph Ink Marks on the Wall */}
        {wallMarks.map((m) => (
          <span
            key={m.id}
            className="pointer-events-none absolute z-0 font-shrikhand select-none"
            style={{
              left: m.x,
              top: m.y,
              color: invertedMood && m.color === '#090909' ? '#E8C5C8' : m.color,
              transform: `translate(-50%, -50%) rotate(${m.rotate}deg) scale(${m.scale})`,
              fontSize: '28px',
            }}
          >
            {m.symbol}
          </span>
        ))}

        {/* Background Oversized Hand-Drawn Ink Spiral & Camera */}
        <DoodleSpiral
          className={`pointer-events-none absolute top-10 right-6 w-28 h-28 opacity-15 hidden lg:block ${
            invertedMood ? 'text-[#E8C5C8]' : 'text-[#1D39C4]'
          }`}
        />
        <DoodleCamera
          className={`pointer-events-none absolute bottom-12 left-8 w-24 h-20 opacity-15 hidden lg:block -rotate-12 ${
            invertedMood ? 'text-[#E8C5C8]' : 'text-[#7A1F2B]'
          }`}
        />

        <div className="max-w-7xl mx-auto relative z-10 space-y-10">
          {/* COLLAGED EXPRESSIVE MASTHEAD + GIANT MOUSE-WATCHING EYEBALL */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 relative">
              <div className="inline-flex flex-wrap items-center gap-2">
                <span className="font-pixel text-lg bg-[#090909] text-[#F2ECE4] px-2.5 py-0.5 tracking-wider -rotate-1 inline-block">
                  ISSUE #01 :: FOUNDING COHORT OPEN
                </span>
                <span className="font-scribble text-xl sm:text-2xl text-[#7A1F2B] font-bold">
                  (psst: click empty paper to stamp it, or drag the windows below!)
                </span>
              </div>

              <h1
                className={`font-brand text-[clamp(4.8rem,15vw,11.5rem)] leading-[0.82] lowercase tracking-normal relative z-10 ${
                  invertedMood ? 'text-[#F2ECE4]' : 'text-[#090909]'
                }`}
              >
                windervale
              </h1>

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1">
                <span className="font-shrikhand text-2xl sm:text-4xl lg:text-[42px] text-[#7A1F2B] leading-tight">
                  a complete infrastructure
                </span>
                <span
                  className={`font-arthouse italic text-3xl sm:text-5xl leading-none ${
                    invertedMood ? 'text-[#E8C5C8]' : 'text-[#1D39C4]'
                  }`}
                >
                  for weird, honest creative people.
                </span>
              </div>
            </div>

            {/* GIANT MOUSE-TRACKING EYEBALL + SPINNING PORTAL COIN */}
            <div className="flex items-center gap-5 shrink-0 self-start lg:self-end">
              {/* Interactive Watching Eyeball */}
              <div
                ref={eyeRef}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerBlink();
                }}
                data-window="true"
                className="w-28 h-20 sm:w-32 sm:h-24 bg-[#E8C5C8] border-[2.5px] border-[#090909] shadow-[5px_5px_0px_#090909] -rotate-3 flex flex-col items-center justify-center cursor-pointer relative overflow-hidden group"
                title="I see you. Click to blink!"
              >
                <svg viewBox="0 0 120 72" className="w-24 h-16">
                  {/* Eye White */}
                  <path
                    d={eyeBlinking ? 'M10,36 Q60,36 110,36 Q60,36 10,36 Z' : 'M10,36 Q60,4 110,36 Q60,68 10,36 Z'}
                    fill="#FFFDF9"
                    stroke="#090909"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                  />
                  {!eyeBlinking && (
                    <g transform={`translate(${pupilOffset.x}, ${pupilOffset.y})`}>
                      <circle cx="60" cy="36" r="14" fill="#1D39C4" stroke="#090909" strokeWidth="2.5" />
                      <circle cx="60" cy="36" r="6.5" fill="#090909" />
                      <circle cx="55" cy="31" r="2.5" fill="#FFFDF9" />
                    </g>
                  )}
                </svg>
                <span className="font-pixel text-[11px] uppercase tracking-widest text-[#090909] leading-none -mt-1">
                  HUMAN EYES
                </span>
              </div>

              {/* Spinning Circular Portal Button */}
              <button
                type="button"
                onClick={handleEnter}
                className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#1D39C4] hover:bg-[#7A1F2B] text-[#F2ECE4] border-[2.5px] border-[#090909] shadow-[5px_5px_0px_#090909] flex items-center justify-center cursor-pointer transition-colors group shrink-0"
                title="Enter Windervale"
              >
                <svg viewBox="0 0 100 100" className="w-full h-full animate-wv-spin absolute inset-0 p-1">
                  <defs>
                    <path
                      id="wvCirclePath"
                      d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
                    />
                  </defs>
                  <text fill="currentColor" fontSize="9.2" fontFamily="monospace" fontWeight="bold" letterSpacing="2.4">
                    <textPath href="#wvCirclePath">
                      ENTER STUDIO · WINDERVALE ·
                    </textPath>
                  </text>
                </svg>
                <span className="font-shrikhand text-sm sm:text-base tracking-wide group-hover:scale-110 transition-transform">
                  GO!
                </span>
              </button>
            </div>
          </div>

          {/* ====================================================================
              3 DRAGGABLE 1998-MAC / UNDERGROUND-ZINE FLOATING WINDOWS
              ==================================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
            {/* WINDOW 1: WINDERVALE.EXE (Main Portal Window) */}
            <div
              data-window="true"
              onMouseDown={() => setTopWin('main')}
              style={{
                transform: `translate(${winPos.main.x}px, ${winPos.main.y}px)`,
                zIndex: topWin === 'main' ? 30 : 12,
              }}
              className="lg:col-span-6 bg-[#FFFDF9] text-[#090909] border-[2.5px] border-[#090909] shadow-[7px_7px_0px_#090909] relative"
            >
              {/* Classic 1997 Striped Mac Titlebar (Drag Handle!) */}
              <div
                onPointerDown={(e) => startDrag('main', e)}
                style={{ touchAction: 'none' }}
                className="mac98-titlebar border-b-[2px] border-[#090909] px-2.5 py-1.5 flex items-center justify-between cursor-grab active:cursor-grabbing bg-[#F2ECE4]"
              >
                <span className="w-3.5 h-3.5 bg-[#FFFDF9] border-[1.5px] border-[#090909] inline-block" />
                <span className="bg-[#FFFDF9] px-2.5 font-pixel text-base tracking-widest uppercase border border-[#090909]">
                  WINDERVALE.EXE
                </span>
                <span className="bg-[#1D39C4] text-white px-1.5 font-pixel text-xs">
                  DRAG
                </span>
              </div>

              <div className="p-6 sm:p-7 space-y-5">
                <p className="font-fun text-lg sm:text-xl leading-relaxed text-[#090909]">
                  No algorithmic scoring. No vanity metrics. No corporate feed. Just filmmakers, musicians, writers, photographers, and designers building master works together in unmediated studio spaces.
                </p>

                <div className="flex flex-wrap gap-2 font-pixel text-base">
                  <span className="px-2 py-0.5 bg-[#E8C5C8] border border-[#090909]">HUMAN MAP</span>
                  <span className="px-2 py-0.5 bg-[#F2ECE4] border border-[#090909]">12 STUDIO MODULES</span>
                  <span className="px-2 py-0.5 bg-[#1D39C4] text-white border border-[#090909]">SHA-256 SLIP SHEETS</span>
                  <span className="px-2 py-0.5 bg-[#7A1F2B] text-white border border-[#090909]">RIGHTS &amp; SPLITS</span>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleEnter}
                    className="group inline-flex items-center gap-2.5 px-6 py-3 bg-[#090909] hover:bg-[#7A1F2B] text-[#F2ECE4] border-[2px] border-[#090909] font-shrikhand text-lg tracking-wide shadow-[4px_4px_0px_#1D39C4] hover:shadow-[2px_2px_0px_#090909] hover:translate-x-0.5 hover:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span>enter windervale</span>
                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={scrollToZine}
                    className="px-4 py-3 bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#090909] border-[2px] border-[#090909] font-pixel text-lg uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    OPEN ZINE &darr;
                  </button>

                  <InstallAppButton variant="hero" />
                </div>
              </div>
            </div>

            {/* RIGHT STACK: WINDOW 2 (STRANGE_ORACLE.TXT) + WINDOW 3 (TAPE_DECK.WAV) */}
            <div className="lg:col-span-6 space-y-6">
              {/* WINDOW 2: STRANGE_ORACLE.TXT */}
              <div
                data-window="true"
                onMouseDown={() => setTopWin('oracle')}
                style={{
                  transform: `translate(${winPos.oracle.x}px, ${winPos.oracle.y}px) rotate(1deg)`,
                  zIndex: topWin === 'oracle' ? 30 : 11,
                }}
                className="bg-[#E8C5C8] text-[#090909] border-[2.5px] border-[#090909] shadow-[6px_6px_0px_#090909] relative"
              >
                <div
                  onPointerDown={(e) => startDrag('oracle', e)}
                  style={{ touchAction: 'none' }}
                  className="bg-[#090909] text-[#F2ECE4] px-3 py-1.5 flex items-center justify-between cursor-grab active:cursor-grabbing font-pixel text-base tracking-widest"
                >
                  <span>STRANGE_ORACLE.TXT</span>
                  <span className="text-[#E8C5C8]">SLIP #{fortuneIdx + 1}/0{WEIRD_FORTUNES.length}</span>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <p className="font-arthouse italic text-2xl sm:text-3xl leading-snug text-[#090909]">
                    “{WEIRD_FORTUNES[fortuneIdx]}”
                  </p>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="font-scribble text-lg text-[#7A1F2B] font-bold">
                      pulled from the studio desk
                    </span>
                    <button
                      type="button"
                      onClick={() => setFortuneIdx((i) => (i + 1) % WEIRD_FORTUNES.length)}
                      className="px-3.5 py-1.5 bg-[#FFFDF9] hover:bg-[#090909] hover:text-[#FFFDF9] text-[#090909] border-[2px] border-[#090909] font-pixel text-base uppercase tracking-wider cursor-pointer transition-colors shrink-0"
                    >
                      PULL ANOTHER &rarr;
                    </button>
                  </div>
                </div>
              </div>

              {/* WINDOW 3: TAPE_DECK.WAV (Real Web Audio Ambient Lo-Fi Synth!) */}
              <div
                data-window="true"
                onMouseDown={() => setTopWin('tape')}
                style={{
                  transform: `translate(${winPos.tape.x}px, ${winPos.tape.y}px) rotate(-1deg)`,
                  zIndex: topWin === 'tape' ? 30 : 10,
                }}
                className="bg-[#090909] text-[#F2ECE4] border-[2.5px] border-[#090909] shadow-[6px_6px_0px_#7A1F2B] relative"
              >
                <div
                  onPointerDown={(e) => startDrag('tape', e)}
                  style={{ touchAction: 'none' }}
                  className="bg-[#1D39C4] text-[#F2ECE4] border-b-[2px] border-[#090909] px-3 py-1 flex items-center justify-between cursor-grab active:cursor-grabbing font-pixel text-base tracking-widest"
                >
                  <span>DARKROOM_TAPE.WAV</span>
                  <span>{tapePlaying ? '● ROLLING' : '■ STOPPED'}</span>
                </div>

                <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Spinning Tape Reel */}
                    <div
                      className={`w-12 h-12 rounded-full border-2 border-[#E8C5C8] flex items-center justify-center shrink-0 ${
                        tapePlaying ? 'animate-wv-spin' : ''
                      }`}
                    >
                      <DoodleStar className="w-6 h-6 text-[#E8C5C8]" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-pixel text-xl leading-none tracking-wider text-[#F2ECE4]">
                        SIDE A: STUDIO HUM
                      </p>
                      <p className="font-scribble text-base text-[#E8C5C8] truncate">
                        {tapePlaying
                          ? 'warm lo-fi analog synth playing live'
                          : 'click play for subtle darkroom tape drone'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleTapeSound}
                    className={`px-4 py-2 border-[2px] font-pixel text-lg uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                      tapePlaying
                        ? 'bg-[#7A1F2B] text-white border-[#F2ECE4]'
                        : 'bg-[#F2ECE4] text-[#090909] border-[#F2ECE4] hover:bg-[#E8C5C8]'
                    }`}
                  >
                    {tapePlaying ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span>{tapePlaying ? 'STOP' : 'PLAY'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          WEIRD DIAGONAL RISOGRAPH TICKER RIBBON
          ==================================================================== */}
      <div className="w-full bg-[#1D39C4] text-[#F2ECE4] border-y-[2.5px] border-[#090909] py-2.5 overflow-hidden relative z-10">
        <div className="animate-wv-marquee font-pixel text-xl sm:text-2xl tracking-[0.18em] uppercase whitespace-nowrap">
          <span className="pr-8">
            ★ FIND PEOPLE ★ MEET ★ CONNECT ★ MAKE ★ BUILD ★ PROTECT ★ REMEMBER ★ COMPLETE ★ ZERO ALGORITHMS ★ ZERO SLOP ★ HUMAN MAP ★
          </span>
          <span className="pr-8">
            ★ FIND PEOPLE ★ MEET ★ CONNECT ★ MAKE ★ BUILD ★ PROTECT ★ REMEMBER ★ COMPLETE ★ ZERO ALGORITHMS ★ ZERO SLOP ★ HUMAN MAP ★
          </span>
        </div>
      </div>

      {/* ====================================================================
          SECTION 2: PHOTOCOPIED UNDERGROUND ZINE FOLD-OUT (THE 8 MOVEMENTS)
          ==================================================================== */}
      <section
        id="how-windervale-works"
        className="w-full max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-16 sm:py-20 space-y-12 relative z-10 scroll-mt-12"
      >
        {/* Asymmetric Zine Spread Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b-[2.5px] border-current pb-6">
          <div className="space-y-1">
            <span className="font-pixel text-xl tracking-widest uppercase text-[#7A1F2B] block">
              FOLD-OUT ZINE // CLICK ANY CUTOUT TO FLIP IT OVER
            </span>
            <h2 className="font-shrikhand text-4xl sm:text-5xl lg:text-6xl leading-none">
              the 8 movements
            </h2>
          </div>
          <p className="font-scribble text-2xl sm:text-3xl max-w-sm leading-tight text-[#1D39C4]">
            how a stray idea turns into a finished, protected work.
          </p>
        </div>

        {/* Staggered Tilted Risograph Cutouts Taped to the Page */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-2">
          {ZINE_MOVEMENTS.map((m) => {
            const isFlipped = Boolean(flippedCards[m.num]);
            const Icon = m.Icon;
            return (
              <div
                key={m.num}
                onClick={() =>
                  setFlippedCards((prev) => ({ ...prev, [m.num]: !prev[m.num] }))
                }
                className={`${m.bg} ${m.text} ${m.tilt} hover:rotate-0 border-[2.5px] border-[#090909] p-6 shadow-[6px_6px_0px_#090909] hover:shadow-[9px_9px_0px_#090909] hover:-translate-y-1 transition-all duration-200 cursor-pointer relative flex flex-col justify-between min-h-[270px]`}
              >
                {/* Faux Translucent Zine Masking Tape (Dusty Rose / Silver — NO yellow!) */}
                <span
                  className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 w-16 h-5 ${m.tape} border border-[#090909]/25 -rotate-2`}
                />

                {!isFlipped ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-shrikhand text-4xl leading-none">
                          {m.num}
                        </span>
                        <Icon className={`w-7 h-7 ${m.accent}`} />
                      </div>

                      <h3 className="font-arthouse italic text-3xl sm:text-[34px] uppercase tracking-wide leading-none pt-1">
                        {m.title}
                      </h3>

                      <p className="font-fun text-sm leading-relaxed opacity-90">
                        {m.desc}
                      </p>
                    </div>

                    <div className="pt-4 mt-4 border-t border-current/20 flex items-center justify-between gap-2">
                      <span className={`font-scribble text-lg font-bold leading-tight ${m.accent}`}>
                        {m.scribble}
                      </span>
                      <span className="font-pixel text-sm opacity-60 shrink-0">FLIP &rarr;</span>
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between font-pixel text-base tracking-widest opacity-75">
                        <span>BACKSTAGE // {m.num}</span>
                        <span>[CLOSE ×]</span>
                      </div>
                      <h4 className="font-shrikhand text-2xl leading-tight">
                        {m.title}
                      </h4>
                      <p className="font-fun text-sm leading-relaxed opacity-95">
                        {m.backstage}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEnter();
                      }}
                      className="w-full py-2 bg-[#090909] text-[#F2ECE4] border border-current font-pixel text-lg uppercase tracking-wider hover:bg-[#7A1F2B] cursor-pointer"
                    >
                      TRY INSIDE WINDERVALE &rarr;
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ====================================================================
            GIANT WEIRD COLLAGE DOORWAY CTA
            ==================================================================== */}
        <div className="pt-10 max-w-3xl mx-auto">
          <div className="bg-[#090909] text-[#F2ECE4] border-[3px] border-[#090909] shadow-[10px_10px_0px_#7A1F2B] p-7 sm:p-10 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
              <div className="space-y-2">
                <span className="font-pixel text-xl text-[#E8C5C8] tracking-widest block">
                  DOORWAY // FOUNDING COHORT 2026
                </span>
                <h3 className="font-brand text-5xl sm:text-6xl lowercase leading-none text-[#F2ECE4]">
                  come inside.
                </h3>
                <p className="font-fun italic text-sm sm:text-base text-[#F2ECE4]/80 max-w-md">
                  Open the Human Map, submit your monograph, and build with people who actually care about craft.
                </p>
              </div>

              <button
                type="button"
                onClick={handleEnter}
                className="px-8 py-4 bg-[#E8C5C8] hover:bg-[#1D39C4] text-[#090909] hover:text-[#F2ECE4] border-[2.5px] border-[#F2ECE4] font-shrikhand text-2xl tracking-wide cursor-pointer transition-colors shrink-0 shadow-[4px_4px_0px_#F2ECE4]"
              >
                ENTER &rarr;
              </button>
            </div>
          </div>
        </div>

        {/* Dedicated Standalone Mobile Atelier Plaque */}
        <StandaloneAppPlaque />

        {/* ====================================================================
            1998 VISITOR HIT-COUNTER + EARLY-WEB BADGE WALL + COLOPHON FOOTER
            ==================================================================== */}
        <div className="pt-8 space-y-5 text-center">
          {/* Early-Web Clickable Stickers */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {EARLY_WEB_STICKERS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setStickerNote(stickerNote === s.note ? null : s.note)}
                className={`${s.bg} border-[2px] border-[#090909] px-3 py-1 font-pixel text-base tracking-widest uppercase shadow-[2px_2px_0px_#090909] hover:-translate-y-0.5 transition-transform cursor-pointer`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {stickerNote && (
            <p className="font-scribble text-2xl text-[#7A1F2B] font-bold animate-editorial-fade">
              {stickerNote}
            </p>
          )}

          {/* Classic 1998 Glowing Pixel Hit Counter */}
          <div className="pt-2 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setVisitorCount((c) => c + 1)}
              className="inline-flex items-center gap-3 bg-[#090909] text-[#E8C5C8] border-[2px] border-[#090909] px-4 py-1.5 font-pixel text-xl tracking-[0.22em] cursor-pointer hover:bg-[#1D39C4] hover:text-white transition-colors"
              title="Classic 1998 web hit counter (click to ring it!)"
            >
              <span className="text-xs tracking-widest opacity-70">GUESTBOOK COUNTER</span>
              <span className="bg-[#1b1b1b] px-2 py-0.5 text-[#F2ECE4] border border-white/20">
                {String(visitorCount).padStart(6, '0')}
              </span>
            </button>
          </div>
        </div>

        {/* Colophon Footer */}
        <footer className="pt-8 mt-6 border-t-[2px] border-current/25 flex flex-col sm:flex-row items-center justify-between gap-3 font-pixel text-lg uppercase tracking-widest text-center sm:text-left opacity-80">
          <span>WINDERVALE PRESS // HAND-BUILT</span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('windervale_open_cookies'))}
            className="hover:text-[#7A1F2B] underline underline-offset-4 cursor-pointer"
          >
            COOKIES &amp; PRIVACY PROTOCOL
          </button>
          <span>&copy; 2026 WINDERVALE</span>
        </footer>
      </section>
    </div>
  );
};
