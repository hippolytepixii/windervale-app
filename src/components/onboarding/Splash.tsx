import React, { useState, useRef, useEffect } from 'react';
import { InstallAppButton, MobileInstallTopBanner, StandaloneAppPlaque } from '../common/InstallAppModal';
import {
  ArtifactCobaltCassette,
  ArtifactChromeCamera,
  ArtifactVinylDisc,
  ArtifactGlassPrism,
  ArtifactFilmCanister,
  ArtifactChromeStar,
  ArtifactStudioHeadphones,
  ArtifactFountainNib,
  ArtifactClapperSlate,
  ArtifactWaxSealLetter,
  ArtifactSculpturalCeramic,
  ArtifactFilmStripRibbon,
} from './FloatingArtifacts';
import { ArrowRight, ArrowDown } from 'lucide-react';

interface SplashProps {
  onComplete: () => void;
}

const MOVEMENTS = [
  {
    num: '01',
    title: 'Find People',
    desc: 'Browse the Human Map. Discover verified practitioners across cinema, sound, visual art, typography, and architecture.',
    detail: 'Search by discipline, medium, or city across the global map without an algorithm deciding who you meet.',
    numColor: 'text-[#9BA8FF]/75',
  },
  {
    num: '02',
    title: 'Meet',
    desc: 'Inspect their Creative Dossier: real background, working philosophy, past works, and active studio availability.',
    detail: 'Every monograph shows what they make, what they can offer, and what kind of project they are seeking.',
    numColor: 'text-[#E8C5C8]/80',
  },
  {
    num: '03',
    title: 'Connect',
    desc: 'Request connection through a direct creative note. Once accepted, an unmediated studio channel opens.',
    detail: 'Send an actual letter with your project intent. No cold spam, no read-receipt games.',
    numColor: 'text-[#E8C5C8]/80',
  },
  {
    num: '04',
    title: 'Make',
    desc: 'Instantiate a project inside your Workspace: independent film, album, publication, monograph, or exhibition.',
    detail: 'Spin up a PIN-lockable private creative room built around the work itself, not chat noise.',
    numColor: 'text-[#9BA8FF]/75',
  },
  {
    num: '05',
    title: 'Build',
    desc: 'A dedicated production atelier. Maintain call sheets, scripts, track lists, production milestones, and crew rosters.',
    detail: 'Twelve dedicated studio modules plus a freeform custom atelier for rough cuts, stems, and notes.',
    numColor: 'text-[#9BA8FF]/75',
  },
  {
    num: '06',
    title: 'Protect',
    desc: 'Structure clear rights, split sheets, and deal terms. Safeguard intellectual property before the work leaves the studio.',
    detail: 'Generate immutable SHA-256 time-stamped IP Slip Sheets and structured ownership ledgers.',
    numColor: 'text-[#E8C5C8]/80',
  },
  {
    num: '07',
    title: 'Remember',
    desc: 'Preserve key creative decisions, milestones, and production notes in a permanent, immutable archive.',
    detail: 'Keep a permanent production memory so months later you still know why scene 04 got recut.',
    numColor: 'text-[#E8C5C8]/80',
  },
  {
    num: '08',
    title: 'Complete',
    desc: 'Archive the finished piece. Generate cinema-grade credits, verified rights registry, and final master documentation.',
    detail: 'Walk away with verified contributor credits, distribution records, and a permanent dossier.',
    numColor: 'text-[#9BA8FF]/75',
  },
];

interface DraggableArtifactProps {
  id: string;
  label: string;
  className: string;
  floatClass: string;
  initialRotate: number;
  offset: { x: number; y: number };
  onStartDrag: (id: string, e: React.PointerEvent) => void;
  children: React.ReactNode;
}

const DraggableArtifact: React.FC<DraggableArtifactProps> = ({
  id,
  label,
  className,
  floatClass,
  initialRotate,
  offset,
  onStartDrag,
  children,
}) => (
  <div
    onPointerDown={(e) => onStartDrag(id, e)}
    style={{
      transform: `translate(${offset.x}px, ${offset.y}px) rotate(${initialRotate}deg)`,
      touchAction: 'none',
    }}
    className={`group cursor-grab active:cursor-grabbing select-none transition-transform duration-300 ease-out hover:scale-105 ${className}`}
    title={`${label} (drag to move)`}
  >
    <div className={floatClass}>
      {children}
    </div>
    <span className="pointer-events-none block text-center mt-1 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E8C5C8]/0 group-hover:text-[#E8C5C8]/75 transition-colors duration-200">
      {label}
    </span>
  </div>
);

export const Splash: React.FC<SplashProps> = ({ onComplete }) => {
  const [isExiting, setIsExiting] = useState(false);
  const [expandedNum, setExpandedNum] = useState<string | null>(null);
  const [offsets, setOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const { id, startX, startY, origX, origY } = dragRef.current;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      setOffsets((prev) => ({
        ...prev,
        [id]: {
          x: Math.max(-260, Math.min(260, origX + dx)),
          y: Math.max(-220, Math.min(220, origY + dy)),
        },
      }));
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleStartDrag = (id: string, e: React.PointerEvent) => {
    e.stopPropagation();
    const cur = offsets[id] || { x: 0, y: 0 };
    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
    };
  };

  const handleEnter = () => {
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 260);
  };

  const scrollToMovements = () => {
    const el = document.getElementById('how-windervale-works');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div
      className={`min-h-screen w-full wv-obsidian-canvas text-[#F2ECE4] overflow-x-hidden relative flex flex-col selection:bg-[#E8C5C8] selection:text-[#08080A] ${
        isExiting ? 'animate-page-turn' : ''
      }`}
    >
      {/* Mobile Top Install Announcement */}
      <MobileInstallTopBanner />

      {/* ====================================================================
          ULTRA-CLEAN FLOATING HEADER (ZERO CLUTTER)
          ==================================================================== */}
      <header className="w-full sticky top-0 z-50 px-5 sm:px-10 py-5 flex items-center justify-between gap-4 bg-gradient-to-b from-[#08080A]/95 via-[#08080A]/70 to-transparent backdrop-blur-[2px]">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="font-brand text-3xl sm:text-[34px] leading-none lowercase tracking-normal text-[#F2ECE4] hover:text-[#E8C5C8] transition-colors cursor-pointer"
        >
          windervale
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:block">
            <InstallAppButton variant="minimal" />
          </div>
          <button
            type="button"
            onClick={handleEnter}
            className="group inline-flex items-center gap-2 rounded-full bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#08080A] px-5 py-2.5 text-xs font-sans font-medium tracking-wide transition-all cursor-pointer"
          >
            <span>Enter Windervale</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </header>

      {/* ====================================================================
          HERO: CLEAN EDITORIAL CENTERPIECE + FLOATING TACTILE STUDIO OBJECTS
          ==================================================================== */}
      <section className="relative w-full min-h-[86vh] flex flex-col items-center justify-center px-6 sm:px-10 pt-8 pb-24">
        {/* FLOATING STUDIO ARTIFACTS (DESKTOP OUTER MARGINS — AIRY, NEVER OVERCROWDED) */}
        {/* Left Top: Translucent Cobalt Cassette */}
        <DraggableArtifact
          id="cassette"
          label="cobalt tape"
          initialRotate={-11}
          offset={offsets.cassette || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          className="hidden lg:block absolute left-[5%] xl:left-[8%] top-[14%] z-20"
        >
          <ArtifactCobaltCassette className="w-40 xl:w-44 h-auto" />
        </DraggableArtifact>

        {/* Left Bottom: Brushed-Chrome & Matte-Black 16mm Camera */}
        <DraggableArtifact
          id="camera"
          label="16mm camera"
          initialRotate={8}
          offset={offsets.camera || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-drift-alt"
          className="hidden lg:block absolute left-[7%] xl:left-[11%] bottom-[13%] z-20"
        >
          <ArtifactChromeCamera className="w-40 xl:w-44 h-auto" />
        </DraggableArtifact>

        {/* Subtle Floating Chrome Star Left-Mid */}
        <DraggableArtifact
          id="star-left"
          label="studio charm"
          initialRotate={-8}
          offset={offsets['star-left'] || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float-slow"
          className="hidden xl:block absolute left-[20%] top-[44%] z-10 opacity-90"
        >
          <ArtifactChromeStar className="w-10 h-10" />
        </DraggableArtifact>

        {/* Right Top: Iridescent Oxblood & Chrome 7" Vinyl Disc */}
        <DraggableArtifact
          id="vinyl"
          label='7" master'
          initialRotate={12}
          offset={offsets.vinyl || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float-slow"
          className="hidden lg:block absolute right-[6%] xl:right-[9%] top-[12%] z-20"
        >
          <ArtifactVinylDisc className="w-36 xl:w-40 h-auto" />
        </DraggableArtifact>

        {/* Right Mid-Bottom: Cut Crystal Optical Glass Prism */}
        <DraggableArtifact
          id="prism"
          label="optical prism"
          initialRotate={-9}
          offset={offsets.prism || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          className="hidden lg:block absolute right-[7%] xl:right-[11%] bottom-[14%] z-20"
        >
          <ArtifactGlassPrism className="w-36 xl:w-40 h-auto" />
        </DraggableArtifact>

        {/* Subtle Floating Chrome Star Right-Mid */}
        <DraggableArtifact
          id="star-right"
          label="prism spark"
          initialRotate={14}
          offset={offsets['star-right'] || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-drift-alt"
          className="hidden xl:block absolute right-[21%] top-[46%] z-10 opacity-90"
        >
          <ArtifactChromeStar className="w-9 h-9" />
        </DraggableArtifact>

        {/* Floating Curved 35mm Film Strip Ribbon drifting softly below hero */}
        <DraggableArtifact
          id="film-strip"
          label="35mm negative"
          initialRotate={-6}
          offset={offsets['film-strip'] || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          className="hidden lg:block absolute left-[24%] xl:left-[26%] bottom-[3%] z-20"
        >
          <ArtifactFilmStripRibbon className="w-40 xl:w-44 h-auto" />
        </DraggableArtifact>

        {/* Mobile-only Clean Floating Trio above Wordmark */}
        <div className="flex lg:hidden items-center justify-center gap-5 mb-8">
          <div className="animate-wv-float -rotate-12">
            <ArtifactCobaltCassette className="w-24 h-auto" />
          </div>
          <div className="animate-wv-drift-alt rotate-6">
            <ArtifactChromeCamera className="w-24 h-auto" />
          </div>
          <div className="animate-wv-float-slow rotate-12">
            <ArtifactVinylDisc className="w-20 h-auto" />
          </div>
        </div>

        {/* CENTERED CLEAN EDITORIAL COLUMN */}
        <div className="max-w-xl mx-auto text-center relative z-10 space-y-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.03] px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.2em] text-[#E8C5C8]/90">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1D39C4]" />
            <span>Founding Cohort 2026</span>
          </div>

          <h1 className="font-brand text-[clamp(4.6rem,13vw,9.2rem)] leading-[0.84] lowercase tracking-normal text-[#F2ECE4]">
            windervale
          </h1>

          <p className="font-serif text-lg sm:text-[21px] leading-[1.68] text-[#F2ECE4]/75 font-normal max-w-lg mx-auto">
            No algorithmic scoring. No vanity metrics. No corporate feed. Just filmmakers, musicians, writers, photographers, and designers building master works together in unmediated studio spaces.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={handleEnter}
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#08080A] px-7 py-3.5 text-sm font-sans font-medium tracking-wide transition-all cursor-pointer"
            >
              <span>Enter Windervale</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={scrollToMovements}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 hover:border-white/40 text-[#F2ECE4]/80 hover:text-[#F2ECE4] px-6 py-3.5 text-sm font-sans font-normal transition-all cursor-pointer"
            >
              <span>How it works</span>
              <ArrowDown className="w-3.5 h-3.5 opacity-70" />
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: UNBOXED ARTISTIC MONOGRAPH SPREAD — THE 8 MOVEMENTS
          ==================================================================== */}
      <section
        id="how-windervale-works"
        className="relative w-full max-w-6xl mx-auto px-6 sm:px-10 py-24 sm:py-32 scroll-mt-12"
      >
        {/* Floating Artistic Studio Artifacts in Outer Margins (Airy, Never Crowded) */}
        <DraggableArtifact
          id="clapper"
          label="cinema slate"
          initialRotate={-10}
          offset={offsets.clapper || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-drift-alt"
          className="hidden lg:block absolute left-1 xl:-left-6 top-[36%] z-20"
        >
          <ArtifactClapperSlate className="w-28 xl:w-32 h-auto" />
        </DraggableArtifact>

        <DraggableArtifact
          id="ceramic"
          label="studio vessel"
          initialRotate={9}
          offset={offsets.ceramic || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          className="hidden lg:block absolute right-1 xl:-right-4 top-[54%] z-20"
        >
          <ArtifactSculpturalCeramic className="w-24 xl:w-28 h-auto" />
        </DraggableArtifact>

        <DraggableArtifact
          id="letter"
          label="studio note"
          initialRotate={-7}
          offset={offsets.letter || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float-slow"
          className="hidden lg:block absolute left-2 xl:-left-4 bottom-[8%] z-20"
        >
          <ArtifactWaxSealLetter className="w-28 xl:w-32 h-auto" />
        </DraggableArtifact>

        <div className="max-w-3xl mx-auto">
          {/* Section Intro + Floating Studio Headphones Artifact */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 pb-20">
            <div className="max-w-md space-y-3">
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-[#E8C5C8]/75">
                01 TO 08 / THE STUDIO LIFECYCLE
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl leading-[1.22] text-[#F2ECE4] font-normal">
                How a stray idea becomes a finished, protected work.
              </h2>
            </div>

            <DraggableArtifact
              id="headphones"
              label="studio monitor"
              initialRotate={-8}
              offset={offsets.headphones || { x: 0, y: 0 }}
              onStartDrag={handleStartDrag}
              floatClass="animate-wv-float-slow"
              className="hidden md:block shrink-0 z-20"
            >
              <ArtifactStudioHeadphones className="w-32 lg:w-36 h-auto" />
            </DraggableArtifact>
          </div>

          {/* Pure Floating Editorial Typography (Zero Boxes, Zero Thin Lines, Zero Tech UI) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 lg:gap-x-20 gap-y-16 sm:gap-y-20 pb-10">
            {MOVEMENTS.map((m, idx) => {
              const isOpen = expandedNum === m.num;
              const isRightCol = idx % 2 === 1;
              return (
                <article
                  key={m.num}
                  onClick={() => setExpandedNum(isOpen ? null : m.num)}
                  className={`group cursor-pointer space-y-3.5 transition-opacity duration-300 ${
                    isRightCol ? 'md:translate-y-10' : ''
                  }`}
                >
                  <div className="flex items-baseline gap-4">
                    <span
                      className={`font-arthouse text-5xl sm:text-[54px] leading-none select-none transition-transform duration-300 group-hover:-translate-y-0.5 ${m.numColor}`}
                    >
                      {m.num}
                    </span>
                    <h3 className="font-serif text-2xl sm:text-[28px] text-[#F2ECE4] font-normal tracking-tight group-hover:text-[#E8C5C8] transition-colors">
                      {m.title}
                    </h3>
                  </div>

                  <p className="font-serif text-[15px] sm:text-base leading-[1.82] text-[#F2ECE4]/62 max-w-sm pl-1">
                    {m.desc}
                  </p>

                  {isOpen && (
                    <p className="font-serif text-[15px] leading-[1.8] text-[#E8C5C8]/92 max-w-sm pl-1 pt-1 animate-editorial-fade">
                      {m.detail}
                    </p>
                  )}

                  <span className="inline-block pl-1 font-mono text-[10px] uppercase tracking-[0.22em] text-[#F2ECE4]/0 group-hover:text-[#E8C5C8]/75 transition-colors duration-200">
                    {isOpen ? 'close' : 'read more'}
                  </span>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: QUIET CLOSING DOORWAY + FLOATING BOOKEND ARTIFACTS + FOOTER
          ==================================================================== */}
      <section className="relative w-full max-w-5xl mx-auto px-6 sm:px-10 pt-14 pb-20 space-y-16">
        <div className="relative py-16 sm:py-20 text-center space-y-6">
          {/* Left Bookend Artifact: Fountain Pen + Cobalt Ink Droplet */}
          <DraggableArtifact
            id="fountain"
            label="studio ink"
            initialRotate={-10}
            offset={offsets.fountain || { x: 0, y: 0 }}
            onStartDrag={handleStartDrag}
            floatClass="animate-wv-float"
            className="hidden lg:block absolute left-2 xl:left-4 top-1/2 -translate-y-1/2 z-20"
          >
            <ArtifactFountainNib className="w-32 xl:w-36 h-auto" />
          </DraggableArtifact>

          {/* Right Bookend Artifact: Dusty-Rose 35mm Film Canister */}
          <DraggableArtifact
            id="canister"
            label="35mm roll"
            initialRotate={12}
            offset={offsets.canister || { x: 0, y: 0 }}
            onStartDrag={handleStartDrag}
            floatClass="animate-wv-drift-alt"
            className="hidden lg:block absolute right-2 xl:right-4 top-1/2 -translate-y-1/2 z-20"
          >
            <ArtifactFilmCanister className="w-32 xl:w-36 h-auto" />
          </DraggableArtifact>

          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#9BA8FF]/80">
            HUMAN-CURATED / ZERO NOISE
          </p>
          <h3 className="font-brand text-6xl sm:text-7xl lowercase leading-none text-[#F2ECE4]">
            come inside.
          </h3>
          <p className="font-serif text-base sm:text-lg text-[#F2ECE4]/65 max-w-md mx-auto leading-relaxed">
            Open the Human Map, submit your monograph, and build with people who care about craft.
          </p>
          <div className="pt-3">
            <button
              type="button"
              onClick={handleEnter}
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#08080A] px-8 py-3.5 text-sm font-sans font-medium tracking-wide transition-all cursor-pointer"
            >
              <span>Enter Windervale</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Dedicated Standalone Mobile Atelier Plaque */}
        <StandaloneAppPlaque />

        {/* Quiet Single-Line Footer (Zero Thin Divider Line) */}
        <footer className="pt-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono uppercase tracking-[0.16em] text-[#F2ECE4]/45">
          <span>Windervale Studio</span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('windervale_open_cookies'))}
            className="hover:text-[#E8C5C8] transition-colors cursor-pointer"
          >
            Cookies &amp; Privacy
          </button>
          <span>&copy; 2026 Windervale</span>
        </footer>
      </section>
    </div>
  );
};
