import React, { useState, useRef, useEffect } from 'react';
import { InstallAppButton, MobileInstallTopBanner, StandaloneAppPlaque } from '../common/InstallAppModal';
import { ArtPlateFrame, ArtPlateCornerStars, MovementEtching } from './ArtPlateEtchings';
import { ArrowRight, ArrowDown } from 'lucide-react';

interface SplashProps {
  onComplete: () => void;
}

const MOVEMENTS = [
  {
    num: '01',
    roman: 'I',
    title: 'Find People',
    desc: 'Browse the Human Map. Discover verified practitioners across cinema, sound, visual art, typography, and architecture.',
    detail: 'Search by discipline, medium, or city across the global map without an algorithm deciding who you meet.',
  },
  {
    num: '02',
    roman: 'II',
    title: 'Meet',
    desc: 'Inspect their Creative Dossier: real background, working philosophy, past works, and active studio availability.',
    detail: 'Every monograph shows what they make, what they can offer, and what kind of project they are seeking.',
  },
  {
    num: '03',
    roman: 'III',
    title: 'Connect',
    desc: 'Request connection through a direct creative note. Once accepted, an unmediated studio channel opens.',
    detail: 'Send an actual letter with your project intent. No cold spam, no read-receipt games.',
  },
  {
    num: '04',
    roman: 'IV',
    title: 'Make',
    desc: 'Instantiate a project inside your Workspace: independent film, album, publication, monograph, or exhibition.',
    detail: 'Spin up a PIN-lockable private creative room built around the work itself, not chat noise.',
  },
  {
    num: '05',
    roman: 'V',
    title: 'Build',
    desc: 'A dedicated production atelier. Maintain call sheets, scripts, track lists, production milestones, and crew rosters.',
    detail: 'Twelve dedicated studio modules plus a freeform custom atelier for rough cuts, stems, and notes.',
  },
  {
    num: '06',
    roman: 'VI',
    title: 'Protect',
    desc: 'Structure clear rights, split sheets, and deal terms. Safeguard intellectual property before the work leaves the studio.',
    detail: 'Generate immutable SHA-256 time-stamped IP Slip Sheets and structured ownership ledgers.',
  },
  {
    num: '07',
    roman: 'VII',
    title: 'Remember',
    desc: 'Preserve key creative decisions, milestones, and production notes in a permanent, immutable archive.',
    detail: 'Keep a permanent production memory so months later you still know why scene 04 got recut.',
  },
  {
    num: '08',
    roman: 'VIII',
    title: 'Complete',
    desc: 'Archive the finished piece. Generate cinema-grade credits, verified rights registry, and final master documentation.',
    detail: 'Walk away with verified contributor credits, distribution records, and a permanent dossier.',
  },
];

interface FloatingPhotoObjectProps {
  id: string;
  src: string;
  alt: string;
  label: string;
  imgClassName: string;
  className: string;
  floatClass: string;
  initialRotate: number;
  offset: { x: number; y: number };
  onStartDrag: (id: string, e: React.PointerEvent) => void;
}

const FloatingPhotoObject: React.FC<FloatingPhotoObjectProps> = ({
  id,
  src,
  alt,
  label,
  imgClassName,
  className,
  floatClass,
  initialRotate,
  offset,
  onStartDrag,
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
      <img
        src={src}
        alt={alt}
        draggable={false}
        loading="eager"
        className={`pointer-events-none object-contain drop-shadow-[0_22px_26px_rgba(0,0,0,0.88)] ${imgClassName}`}
      />
    </div>
    <span className="pointer-events-none block text-center mt-1.5 text-[10px] font-serif tracking-[0.2em] lowercase text-[#E8C5C8]/0 group-hover:text-[#E8C5C8]/75 transition-colors duration-200">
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
          ULTRA-CLEAN MINIMALIST HEADER
          ==================================================================== */}
      <header className="w-full sticky top-0 z-50 px-5 sm:px-10 py-5 flex items-center justify-between gap-4 bg-gradient-to-b from-[#08080A]/95 via-[#08080A]/70 to-transparent backdrop-blur-[2px]">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="font-brand text-3xl sm:text-[34px] leading-none lowercase tracking-normal text-[#F2ECE4] hover:text-[#E8C5C8] transition-colors cursor-pointer"
        >
          windervale
        </button>

        <div className="flex items-center gap-6 shrink-0">
          <div className="hidden sm:block">
            <InstallAppButton variant="minimal" />
          </div>
          <button
            type="button"
            onClick={handleEnter}
            className="group inline-flex items-center gap-2 text-[#F2ECE4] hover:text-[#E8C5C8] text-sm font-serif tracking-wide pb-0.5 border-b border-[#F2ECE4]/35 hover:border-[#E8C5C8] transition-colors cursor-pointer"
          >
            <span>Enter Windervale</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </header>

      {/* ====================================================================
          HERO: CLEAN CENTERPIECE + REAL PHOTOGRAPHIC FLOATING STUDIO OBJECTS
          ==================================================================== */}
      <section className="relative w-full min-h-[86vh] flex flex-col items-center justify-center px-6 sm:px-10 pt-8 pb-24">
        {/* Top-Left: Real Smoked-Glass & Burgundy Cassette */}
        <FloatingPhotoObject
          id="cassette"
          src="/artifacts/cassette-burgundy.png"
          alt="Vintage translucent burgundy cassette tape"
          label="studio tape"
          initialRotate={-8}
          offset={offsets.cassette || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          imgClassName="w-40 xl:w-48 h-auto"
          className="hidden lg:block absolute left-[4%] xl:left-[7%] top-[12%] z-20"
        />

        {/* Bottom-Left: Real 1960s 16mm Brushed-Silver Analog Cinema Camera */}
        <FloatingPhotoObject
          id="camera"
          src="/artifacts/camera-16mm.png"
          alt="Vintage 1960s 16mm analog cinema camera"
          label="16mm camera"
          initialRotate={6}
          offset={offsets.camera || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-drift-alt"
          imgClassName="w-44 xl:w-52 h-auto"
          className="hidden lg:block absolute left-[5%] xl:left-[9%] bottom-[10%] z-20"
        />

        {/* Top-Right: Real Deep-Oxblood 7-Inch Vinyl Record */}
        <FloatingPhotoObject
          id="vinyl"
          src="/artifacts/vinyl-oxblood.png"
          alt="Deep oxblood 7-inch vinyl record"
          label="7-inch pressing"
          initialRotate={8}
          offset={offsets.vinyl || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float-slow"
          imgClassName="w-44 xl:w-52 h-auto"
          className="hidden lg:block absolute right-[4%] xl:right-[8%] top-[10%] z-20"
        />

        {/* Bottom-Right: Real Dusty-Rose & Brushed-Silver 35mm Film Canister */}
        <FloatingPhotoObject
          id="canister"
          src="/artifacts/film-canister.png"
          alt="Vintage 35mm metal film canister with curling strip"
          label="35mm roll"
          initialRotate={-6}
          offset={offsets.canister || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          imgClassName="w-40 xl:w-44 h-auto"
          className="hidden lg:block absolute right-[6%] xl:right-[10%] bottom-[12%] z-20"
        />

        {/* Mobile-only Real Floating Trio */}
        <div className="flex lg:hidden items-center justify-center gap-5 mb-8">
          <img
            src="/artifacts/cassette-burgundy.png"
            alt="Vintage cassette"
            className="w-24 h-auto object-contain animate-wv-float -rotate-6 drop-shadow-[0_14px_18px_rgba(0,0,0,0.85)]"
          />
          <img
            src="/artifacts/camera-16mm.png"
            alt="16mm cinema camera"
            className="w-24 h-auto object-contain animate-wv-drift-alt rotate-3 drop-shadow-[0_14px_18px_rgba(0,0,0,0.85)]"
          />
          <img
            src="/artifacts/vinyl-oxblood.png"
            alt="Oxblood vinyl"
            className="w-24 h-auto object-contain animate-wv-float-slow rotate-6 drop-shadow-[0_14px_18px_rgba(0,0,0,0.85)]"
          />
        </div>

        {/* CENTERED CLEAN EDITORIAL COLUMN */}
        <div className="max-w-xl mx-auto text-center relative z-10 space-y-8">
          <h1 className="font-brand text-[clamp(4.8rem,13.5vw,9.4rem)] leading-[0.84] lowercase tracking-normal text-[#F2ECE4]">
            windervale
          </h1>

          <p className="font-serif text-lg sm:text-[21px] leading-[1.7] text-[#F2ECE4]/76 font-normal max-w-lg mx-auto">
            No algorithmic scoring. No vanity metrics. No corporate feed. Just filmmakers, musicians, writers, photographers, and designers building master works together in unmediated studio spaces.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-7">
            <button
              type="button"
              onClick={handleEnter}
              className="group inline-flex items-center gap-2.5 bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#08080A] px-7 py-3 text-base font-serif tracking-wide transition-colors cursor-pointer"
            >
              <span>Enter Windervale</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={scrollToMovements}
              className="inline-flex items-center gap-1.5 text-[#F2ECE4]/65 hover:text-[#E8C5C8] text-base font-serif tracking-wide pb-0.5 border-b border-[#F2ECE4]/25 hover:border-[#E8C5C8] transition-colors cursor-pointer"
            >
              <span>How it works</span>
              <ArrowDown className="w-3.5 h-3.5 opacity-75" />
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: FINE-ART BOOKPLATE GALLERY PLATES (THE 8 MOVEMENTS)
          ==================================================================== */}
      <section
        id="how-windervale-works"
        className="relative w-full max-w-6xl mx-auto px-6 sm:px-10 py-24 sm:py-32 scroll-mt-12"
      >
        {/* Real Floating Ceramic Studio Vessel on Outer Left Margin */}
        <FloatingPhotoObject
          id="ceramic"
          src="/artifacts/ceramic-vessel.png"
          alt="Hand-thrown bone and oxblood stoneware ceramic vessel"
          label="studio stoneware"
          initialRotate={-6}
          offset={offsets.ceramic || { x: 0, y: 0 }}
          onStartDrag={handleStartDrag}
          floatClass="animate-wv-float"
          imgClassName="w-32 xl:w-36 h-auto"
          className="hidden xl:block absolute -left-8 top-[44%] z-20"
        />

        <div className="max-w-4xl mx-auto">
          {/* Section Intro + Real Floating Retro Studio Headphones */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 pb-16">
            <div className="max-w-md space-y-2">
              <h2 className="font-serif text-3xl sm:text-4xl leading-[1.24] text-[#F2ECE4] font-normal">
                How a stray idea becomes a finished, protected work.
              </h2>
            </div>

            <FloatingPhotoObject
              id="headphones"
              src="/artifacts/headphones-rose.png"
              alt="Retro brushed-silver and dusty-rose analog studio headphones"
              label="studio monitor"
              initialRotate={5}
              offset={offsets.headphones || { x: 0, y: 0 }}
              onStartDrag={handleStartDrag}
              floatClass="animate-wv-float-slow"
              imgClassName="w-36 lg:w-40 h-auto"
              className="hidden md:block shrink-0 z-20"
            />
          </div>

          {/* 8 Minimalistic Fine-Art Ex-Libris Gallery Plates (Notched Corners + Hand-Etched Vignettes) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10">
            {MOVEMENTS.map((m) => {
              const isOpen = expandedNum === m.num;
              return (
                <article
                  key={m.num}
                  onClick={() => setExpandedNum(isOpen ? null : m.num)}
                  className="group relative px-8 py-9 sm:px-10 sm:py-10 bg-white/[0.014] hover:bg-white/[0.03] cursor-pointer transition-all duration-300"
                >
                  {/* Delicate Inward-Notched Archival Bookplate Outline + Corner Micro-Stars */}
                  <ArtPlateFrame />
                  <ArtPlateCornerStars />

                  <div className="relative z-10 space-y-4">
                    {/* Top Row: Graceful Roman/Arabic Numeral + Bespoke Fine-Art Line Etching */}
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-arthouse text-3xl leading-none text-[#E8C5C8]/70 tracking-wider">
                        {m.num}
                      </span>
                      <MovementEtching num={m.num} />
                    </div>

                    {/* Title & Calm Serif Copy */}
                    <div className="space-y-2.5 pt-1">
                      <h3 className="font-serif text-2xl sm:text-[26px] text-[#F2ECE4] font-normal tracking-tight group-hover:text-[#E8C5C8] transition-colors">
                        {m.title}
                      </h3>
                      <p className="font-serif text-[15px] leading-[1.82] text-[#F2ECE4]/66">
                        {m.desc}
                      </p>
                      {isOpen && (
                        <p className="font-serif text-[15px] leading-[1.8] text-[#E8C5C8]/92 pt-2 animate-editorial-fade">
                          {m.detail}
                        </p>
                      )}
                    </div>

                    {/* Whisper-Subtle Hover Cue */}
                    <span className="inline-block font-serif text-xs tracking-widest lowercase text-[#E8C5C8]/35 group-hover:text-[#E8C5C8]/85 transition-colors">
                      {isOpen ? 'close note' : 'open note'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: QUIET CLOSING DOORWAY + REAL BOOKEND ARTIFACTS + FOOTER
          ==================================================================== */}
      <section className="relative w-full max-w-5xl mx-auto px-6 sm:px-10 pt-14 pb-20 space-y-16">
        <div className="relative py-16 sm:py-24 text-center space-y-6">
          {/* Left Bookend: Real Glossy Burgundy Fountain Pen */}
          <FloatingPhotoObject
            id="fountain"
            src="/artifacts/fountain-pen.png"
            alt="Glossy burgundy lacquer fountain pen with engraved silver nib"
            label="archival ink"
            initialRotate={-8}
            offset={offsets.fountain || { x: 0, y: 0 }}
            onStartDrag={handleStartDrag}
            floatClass="animate-wv-float"
            imgClassName="w-40 xl:w-44 h-auto"
            className="hidden lg:block absolute left-0 xl:left-2 top-1/2 -translate-y-1/2 z-20"
          />

          {/* Right Bookend: Real Cotton Archival Letter with Glossy Oxblood Wax Seal */}
          <FloatingPhotoObject
            id="letter"
            src="/artifacts/wax-letter.png"
            alt="Cream cotton archival envelope with glossy oxblood wax seal"
            label="studio note"
            initialRotate={7}
            offset={offsets.letter || { x: 0, y: 0 }}
            onStartDrag={handleStartDrag}
            floatClass="animate-wv-drift-alt"
            imgClassName="w-40 xl:w-44 h-auto"
            className="hidden lg:block absolute right-0 xl:right-2 top-1/2 -translate-y-1/2 z-20"
          />

          <h3 className="font-brand text-6xl sm:text-7xl lowercase leading-none text-[#F2ECE4]">
            come inside.
          </h3>
          <p className="font-serif text-base sm:text-lg text-[#F2ECE4]/68 max-w-md mx-auto leading-relaxed">
            Open the Human Map, submit your monograph, and build with people who care about craft.
          </p>
          <div className="pt-4">
            <button
              type="button"
              onClick={handleEnter}
              className="group inline-flex items-center gap-2.5 bg-[#F2ECE4] hover:bg-[#E8C5C8] text-[#08080A] px-8 py-3 text-base font-serif tracking-wide transition-colors cursor-pointer"
            >
              <span>Enter Windervale</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Dedicated Standalone Mobile Atelier Plaque */}
        <StandaloneAppPlaque />

        {/* Quiet Single-Line Footer */}
        <footer className="pt-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-serif tracking-[0.14em] lowercase text-[#F2ECE4]/45">
          <span>windervale studio</span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('windervale_open_cookies'))}
            className="hover:text-[#E8C5C8] transition-colors cursor-pointer"
          >
            cookies &amp; privacy
          </button>
          <span>&copy; 2026 windervale</span>
        </footer>
      </section>
    </div>
  );
};
