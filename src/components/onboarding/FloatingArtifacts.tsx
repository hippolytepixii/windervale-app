import React from 'react';

interface ArtifactProps {
  className?: string;
}

/**
 * 1. Translucent Glossy Cobalt-Blue 1990s Audio Cassette
 * Clear acrylic shell, specular glass glare, brushed silver reels, dusty-rose tape core.
 */
export const ArtifactCobaltCassette: React.FC<ArtifactProps> = ({ className = 'w-36 h-24' }) => (
  <svg viewBox="0 0 220 146" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="casBody" x1="12" y1="8" x2="208" y2="138" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F74FF" stopOpacity="0.92" />
        <stop offset="48%" stopColor="#1D39C4" stopOpacity="0.86" />
        <stop offset="100%" stopColor="#0E1D6B" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="casGloss" x1="20" y1="10" x2="120" y2="95" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
        <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="casLabel" x1="28" y1="24" x2="192" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFDF9" />
        <stop offset="100%" stopColor="#E8C5C8" />
      </linearGradient>
      <radialGradient id="casReelMetal" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="50%" stopColor="#C8D0E0" />
        <stop offset="100%" stopColor="#6B748B" />
      </radialGradient>
      <filter id="casShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.6" />
      </filter>
    </defs>

    <g filter="url(#casShadow)">
      {/* Outer Clear Acrylic Casing */}
      <rect x="10" y="10" width="200" height="126" rx="14" fill="url(#casBody)" stroke="#8BA4FF" strokeOpacity="0.55" strokeWidth="1.5" />
      {/* Inner Bevel Rim */}
      <rect x="15" y="15" width="190" height="116" rx="10" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1" />

      {/* Top Printed Studio Strip */}
      <rect x="26" y="24" width="168" height="62" rx="6" fill="url(#casLabel)" fillOpacity="0.93" />
      <rect x="26" y="24" width="168" height="14" rx="5" fill="#7A1F2B" />
      <line x1="36" y1="31" x2="88" y2="31" stroke="#F2ECE4" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.85" />
      <circle cx="179" cy="31" r="3" fill="#E8C5C8" />

      {/* Translucent Center Tape Window */}
      <rect x="44" y="45" width="132" height="34" rx="17" fill="#0B133A" fillOpacity="0.85" stroke="#1D39C4" strokeWidth="1.2" />

      {/* Magnetic Tape Ribbon inside Window */}
      <rect x="78" y="54" width="64" height="16" rx="2" fill="#2A1118" />
      <rect x="86" y="57" width="48" height="10" rx="1" fill="#7A1F2B" fillOpacity="0.6" />

      {/* Left Metallic Spool */}
      <circle cx="71" cy="62" r="13" fill="#181D36" stroke="#E8C5C8" strokeWidth="1.8" />
      <circle cx="71" cy="62" r="8.5" fill="url(#casReelMetal)" />
      <circle cx="71" cy="62" r="3.5" fill="#0B133A" />
      <path d="M71 53.5V56.5M71 67.5V70.5M62.5 62H65.5M76.5 62H79.5" stroke="#0B133A" strokeWidth="1.5" strokeLinecap="round" />

      {/* Right Metallic Spool */}
      <circle cx="149" cy="62" r="13" fill="#181D36" stroke="#E8C5C8" strokeWidth="1.8" />
      <circle cx="149" cy="62" r="8.5" fill="url(#casReelMetal)" />
      <circle cx="149" cy="62" r="3.5" fill="#0B133A" />
      <path d="M149 53.5V56.5M149 67.5V70.5M140.5 62H143.5M154.5 62H157.5" stroke="#0B133A" strokeWidth="1.5" strokeLinecap="round" />

      {/* Bottom Raised Trapezoid Bridge */}
      <path d="M46 136 L58 102 H162 L174 136 Z" fill="#14298F" stroke="#8BA4FF" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx="74" cy="121" r="5" fill="#060B24" stroke="#8BA4FF" strokeOpacity="0.4" />
      <circle cx="146" cy="121" r="5" fill="#060B24" stroke="#8BA4FF" strokeOpacity="0.4" />
      <circle cx="101" cy="117" r="3.2" fill="#060B24" />
      <circle cx="119" cy="117" r="3.2" fill="#060B24" />

      {/* Corner Chrome Screws */}
      <circle cx="22" cy="22" r="3" fill="url(#casReelMetal)" />
      <circle cx="198" cy="22" r="3" fill="url(#casReelMetal)" />
      <circle cx="22" cy="124" r="3" fill="url(#casReelMetal)" />
      <circle cx="198" cy="124" r="3" fill="url(#casReelMetal)" />

      {/* Diagonal Acrylic Specular Glare */}
      <path d="M22 10 H124 L54 136 H22 C15 136 10 131 10 124 V22 C10 15 15 10 22 10 Z" fill="url(#casGloss)" />
    </g>
  </svg>
);

/**
 * 2. Vintage Brushed-Chrome & Matte-Black 16mm Cinema / Compact Camera
 * Multi-coated optical lens with cobalt + rose sheen, metallic top plate, tactile shutter dial.
 */
export const ArtifactChromeCamera: React.FC<ArtifactProps> = ({ className = 'w-36 h-28' }) => (
  <svg viewBox="0 0 220 170" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="camChrome" x1="18" y1="26" x2="202" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5F7FC" />
        <stop offset="35%" stopColor="#C8CDD8" />
        <stop offset="68%" stopColor="#ECEEF5" />
        <stop offset="100%" stopColor="#7C8396" />
      </linearGradient>
      <linearGradient id="camLeather" x1="20" y1="60" x2="200" y2="152" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#26262E" />
        <stop offset="50%" stopColor="#121216" />
        <stop offset="100%" stopColor="#09090C" />
      </linearGradient>
      <radialGradient id="camLensGlass" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#A6BAFF" stopOpacity="0.95" />
        <stop offset="30%" stopColor="#1D39C4" stopOpacity="0.9" />
        <stop offset="62%" stopColor="#461530" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#07070B" />
      </radialGradient>
      <linearGradient id="camRing" x1="72" y1="54" x2="152" y2="134" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="45%" stopColor="#8E96A8" />
        <stop offset="100%" stopColor="#353945" />
      </linearGradient>
      <filter id="camShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#camShadow)">
      {/* Top Dials & Shutter Button */}
      <rect x="42" y="18" width="28" height="14" rx="4" fill="url(#camChrome)" stroke="#5A6070" strokeWidth="1" />
      <rect x="148" y="21" width="22" height="11" rx="3" fill="url(#camChrome)" stroke="#5A6070" strokeWidth="1" />
      <circle cx="159" cy="18" r="6" fill="#7A1F2B" stroke="#E8C5C8" strokeWidth="1.2" />

      {/* Camera Lower Matte-Black Body */}
      <rect x="18" y="32" width="184" height="118" rx="18" fill="url(#camLeather)" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.2" />

      {/* Top Brushed-Chrome Plate */}
      <path d="M18 50 C18 40 26 32 36 32 H184 C194 32 202 40 202 50 V68 H18 V50 Z" fill="url(#camChrome)" />
      <line x1="18" y1="68" x2="202" y2="68" stroke="#090909" strokeOpacity="0.55" strokeWidth="1.5" />

      {/* Optical Viewfinder Window */}
      <rect x="34" y="42" width="32" height="18" rx="4" fill="#0B133A" stroke="#5E6578" strokeWidth="1.5" />
      <rect x="38" y="45" width="14" height="6" rx="2" fill="#8BA4FF" fillOpacity="0.5" />

      {/* Dusty-Rose Studio Stripe Accent */}
      <rect x="18" y="72" width="184" height="4" fill="#E8C5C8" fillOpacity="0.72" />

      {/* Subtle Flash / Sensor Jewel */}
      <rect x="158" y="43" width="26" height="15" rx="4" fill="#E8C5C8" fillOpacity="0.85" stroke="#5A6070" strokeWidth="1.2" />
      <line x1="165" y1="44" x2="165" y2="57" stroke="#FFFFFF" strokeOpacity="0.7" />
      <line x1="172" y1="44" x2="172" y2="57" stroke="#FFFFFF" strokeOpacity="0.7" />
      <line x1="179" y1="44" x2="179" y2="57" stroke="#FFFFFF" strokeOpacity="0.7" />

      {/* Multi-Ring Tactile Lens Barrel */}
      <circle cx="114" cy="99" r="42" fill="#171820" stroke="url(#camRing)" strokeWidth="4" />
      <circle cx="114" cy="99" r="34" fill="#0E0F14" stroke="#6F778C" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="114" cy="99" r="27" fill="url(#camLensGlass)" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
      <circle cx="114" cy="99" r="13" fill="#060712" fillOpacity="0.85" stroke="#9BA8FF" strokeOpacity="0.45" strokeWidth="1" />

      {/* Lens Glass Specular Reflections */}
      <ellipse cx="102" cy="86" rx="9" ry="5" transform="rotate(-32 102 86)" fill="#FFFFFF" fillOpacity="0.7" />
      <circle cx="124" cy="110" r="3.5" fill="#E8C5C8" fillOpacity="0.75" />
      <circle cx="106" cy="93" r="2.2" fill="#8BA4FF" fillOpacity="0.9" />

      {/* Self-Timer Chrome Dot */}
      <circle cx="48" cy="102" r="6" fill="url(#camChrome)" stroke="#090909" strokeWidth="1" />
    </g>
  </svg>
);

/**
 * 3. Iridescent Oxblood & Chrome 7" Vinyl Record Disc
 * Micro-grooves, conical light sheen, brushed silver spindle label.
 */
export const ArtifactVinylDisc: React.FC<ArtifactProps> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <radialGradient id="vinBase" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#3B0D16" />
        <stop offset="55%" stopColor="#17060A" />
        <stop offset="86%" stopColor="#5A1522" />
        <stop offset="100%" stopColor="#120408" />
      </radialGradient>
      <linearGradient id="vinSheenA" x1="15" y1="20" x2="165" y2="160" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E8C5C8" stopOpacity="0.45" />
        <stop offset="35%" stopColor="#1D39C4" stopOpacity="0.06" />
        <stop offset="65%" stopColor="#9BA8FF" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="vinLabel" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#FFFDF9" />
        <stop offset="55%" stopColor="#E8C5C8" />
        <stop offset="100%" stopColor="#9E6F78" />
      </radialGradient>
      <filter id="vinShadow" x="-15%" y="-15%" width="130%" height="135%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#vinShadow)">
      <circle cx="90" cy="90" r="78" fill="url(#vinBase)" stroke="#E8C5C8" strokeOpacity="0.32" strokeWidth="1.5" />
      <circle cx="90" cy="90" r="78" fill="url(#vinSheenA)" />

      {/* Fine Vinyl Grooves */}
      <circle cx="90" cy="90" r="70" stroke="#F2ECE4" strokeOpacity="0.12" strokeWidth="0.9" />
      <circle cx="90" cy="90" r="63" stroke="#E8C5C8" strokeOpacity="0.16" strokeWidth="0.8" />
      <circle cx="90" cy="90" r="56" stroke="#9BA8FF" strokeOpacity="0.14" strokeWidth="0.8" />
      <circle cx="90" cy="90" r="49" stroke="#F2ECE4" strokeOpacity="0.14" strokeWidth="0.9" />
      <circle cx="90" cy="90" r="42" stroke="#E8C5C8" strokeOpacity="0.16" strokeWidth="0.8" />

      {/* Diagonal Light Fan Reflections */}
      <path d="M90 90 L32 34 A78 78 0 0 1 64 16 Z" fill="#FFFFFF" fillOpacity="0.14" />
      <path d="M90 90 L148 146 A78 78 0 0 1 116 164 Z" fill="#9BA8FF" fillOpacity="0.18" />

      {/* Center Pressed Label */}
      <circle cx="90" cy="90" r="28" fill="url(#vinLabel)" stroke="#090909" strokeOpacity="0.4" strokeWidth="1.2" />
      <circle cx="90" cy="90" r="22" stroke="#7A1F2B" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 3" />
      <circle cx="90" cy="90" r="6.5" fill="#08080A" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
    </g>
  </svg>
);

/**
 * 4. Cut Crystal Optical Glass Prism
 * Refracting cool cobalt-blue, dusty-rose, and pearlescent silver light beams (ZERO yellow).
 */
export const ArtifactGlassPrism: React.FC<ArtifactProps> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 170 170" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="prismFaceA" x1="85" y1="16" x2="26" y2="142" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
        <stop offset="45%" stopColor="#9BA8FF" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#1D39C4" stopOpacity="0.65" />
      </linearGradient>
      <linearGradient id="prismFaceB" x1="85" y1="16" x2="148" y2="142" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E8C5C8" stopOpacity="0.72" />
        <stop offset="55%" stopColor="#7A1F2B" stopOpacity="0.42" />
        <stop offset="100%" stopColor="#1D39C4" stopOpacity="0.58" />
      </linearGradient>
      <linearGradient id="prismBase" x1="26" y1="142" x2="148" y2="142" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E8C5C8" stopOpacity="0.55" />
        <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.8" />
        <stop offset="100%" stopColor="#9BA8FF" stopOpacity="0.6" />
      </linearGradient>
      <filter id="prismGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#1D39C4" floodOpacity="0.35" />
      </filter>
    </defs>

    <g filter="url(#prismGlow)">
      {/* Subtle Internal Light Ray exiting right */}
      <path d="M110 88 L164 74 L164 88 L116 98 Z" fill="#9BA8FF" fillOpacity="0.32" />
      <path d="M114 95 L164 90 L164 103 L119 105 Z" fill="#E8C5C8" fillOpacity="0.35" />

      {/* Left Facet */}
      <polygon points="85,18 24,136 85,114" fill="url(#prismFaceA)" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="1.2" />
      {/* Right Facet */}
      <polygon points="85,18 146,136 85,114" fill="url(#prismFaceB)" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.2" />
      {/* Bottom Facet */}
      <polygon points="24,136 146,136 85,114" fill="url(#prismBase)" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.2" />

      {/* Sharp Crystal Specular Ridge */}
      <line x1="85" y1="18" x2="85" y2="114" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="1.8" />
      <polygon points="85,30 56,102 85,92" fill="#FFFFFF" fillOpacity="0.22" />
      <circle cx="85" cy="18" r="3" fill="#FFFFFF" fillOpacity="0.9" />
    </g>
  </svg>
);

/**
 * 5. Glossy Dusty-Rose & Chrome 35mm Analog Film Roll Canister
 * Brushed-metal top cap, rose-pink metallic shell, dark film leader tongue peeking out.
 */
export const ArtifactFilmCanister: React.FC<ArtifactProps> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 175 160" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="filmShell" x1="28" y1="36" x2="108" y2="144" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5DDE0" />
        <stop offset="38%" stopColor="#E8C5C8" />
        <stop offset="76%" stopColor="#B87E86" />
        <stop offset="100%" stopColor="#7A1F2B" />
      </linearGradient>
      <linearGradient id="filmCap" x1="24" y1="26" x2="112" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="48%" stopColor="#C4CAD8" />
        <stop offset="100%" stopColor="#6E758A" />
      </linearGradient>
      <linearGradient id="filmStrip" x1="102" y1="54" x2="164" y2="128" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#261A2E" />
        <stop offset="50%" stopColor="#461C34" />
        <stop offset="100%" stopColor="#1D39C4" />
      </linearGradient>
      <filter id="filmShadow" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="#000000" floodOpacity="0.6" />
      </filter>
    </defs>

    <g filter="url(#filmShadow)">
      {/* Extending 35mm Film Leader Tongue */}
      <path d="M100 56 H156 C160 56 162 60 160 66 L146 118 C144 124 140 126 135 126 H100 V56 Z" fill="url(#filmStrip)" stroke="#E8C5C8" strokeOpacity="0.45" strokeWidth="1.2" />
      {/* Sprocket Holes on Film Tongue */}
      <rect x="108" y="62" width="7" height="5" rx="1" fill="#08080A" />
      <rect x="122" y="62" width="7" height="5" rx="1" fill="#08080A" />
      <rect x="136" y="62" width="7" height="5" rx="1" fill="#08080A" />
      <rect x="108" y="114" width="7" height="5" rx="1" fill="#08080A" />
      <rect x="122" y="114" width="7" height="5" rx="1" fill="#08080A" />
      {/* Subtle Film Frame Lines */}
      <rect x="108" y="73" width="24" height="35" rx="1.5" stroke="#E8C5C8" strokeOpacity="0.35" strokeWidth="1" />

      {/* Spool Top Spindle */}
      <rect x="55" y="12" width="24" height="18" rx="4" fill="url(#filmCap)" stroke="#545B6E" strokeWidth="1" />
      <rect x="52" y="26" width="30" height="8" rx="3" fill="#2A2D38" />

      {/* Main Cylinder Canister */}
      <rect x="28" y="34" width="78" height="106" rx="8" fill="url(#filmShell)" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.2" />
      {/* Top & Bottom Chrome Caps */}
      <rect x="25" y="32" width="84" height="12" rx="4" fill="url(#filmCap)" />
      <rect x="25" y="132" width="84" height="12" rx="4" fill="url(#filmCap)" />

      {/* Graphic Band on Canister */}
      <rect x="28" y="62" width="78" height="36" fill="#0D0D12" fillOpacity="0.88" />
      <line x1="38" y1="74" x2="76" y2="74" stroke="#E8C5C8" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="38" y1="84" x2="62" y2="84" stroke="#9BA8FF" strokeWidth="2" strokeLinecap="round" />
      <circle cx="91" cy="80" r="5" fill="#1D39C4" />

      {/* Vertical Glossy Highlight */}
      <rect x="37" y="44" width="11" height="88" rx="5" fill="#FFFFFF" fillOpacity="0.35" />
    </g>
  </svg>
);

/**
 * 6. Small Floating Chrome Four-Point Star Charm
 * Delicate Y2K-indie sculptural silver charm drifting in open space.
 */
export const ArtifactChromeStar: React.FC<ArtifactProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="starChrome" x1="12" y1="10" x2="68" y2="70" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="45%" stopColor="#E8C5C8" />
        <stop offset="78%" stopColor="#9BA8FF" />
        <stop offset="100%" stopColor="#4656A8" />
      </linearGradient>
      <filter id="starGlow" x="-25%" y="-25%" width="150%" height="150%">
        <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#9BA8FF" floodOpacity="0.4" />
      </filter>
    </defs>
    <g filter="url(#starGlow)">
      <path
        d="M40 6 C42 28 52 38 74 40 C52 42 42 52 40 74 C38 52 28 42 6 40 C28 38 38 28 40 6 Z"
        fill="url(#starChrome)"
        stroke="#FFFFFF"
        strokeOpacity="0.85"
        strokeWidth="1.2"
      />
      <circle cx="40" cy="40" r="4" fill="#FFFFFF" />
    </g>
  </svg>
);

/**
 * 7. Retro Brushed-Chrome & Dusty-Rose Analog Studio Monitor Headphones
 * Tactile sculpted headband, metallic yokes, plush dusty-rose earcups, cobalt coiled cord accent.
 */
export const ArtifactStudioHeadphones: React.FC<ArtifactProps> = ({ className = 'w-36 h-36' }) => (
  <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="hpChrome" x1="30" y1="20" x2="170" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="38%" stopColor="#C4CBD9" />
        <stop offset="72%" stopColor="#ECEEF6" />
        <stop offset="100%" stopColor="#6D7489" />
      </linearGradient>
      <linearGradient id="hpCup" x1="26" y1="90" x2="72" y2="162" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5DDE0" />
        <stop offset="42%" stopColor="#E8C5C8" />
        <stop offset="82%" stopColor="#9E626C" />
        <stop offset="100%" stopColor="#5C1A26" />
      </linearGradient>
      <linearGradient id="hpPad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#262630" />
        <stop offset="100%" stopColor="#0E0E13" />
      </linearGradient>
      <filter id="hpShadow" x="-15%" y="-15%" width="130%" height="135%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#hpShadow)">
      {/* Coiled Cobalt Studio Cable curling out bottom-left */}
      <path
        d="M52 158 C46 174 62 178 56 188 C51 196 34 190 26 184"
        stroke="#4F74FF"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M52 158 C46 174 62 178 56 188 C51 196 34 190 26 184"
        stroke="#A6BAFF"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity="0.7"
        fill="none"
      />

      {/* Sculpted Chrome Outer Headband Arch */}
      <path
        d="M38 112 C38 48 64 24 100 24 C136 24 162 48 162 112"
        stroke="url(#hpChrome)"
        strokeWidth="11"
        strokeLinecap="round"
      />
      {/* Matte Inner Cushion Band */}
      <path
        d="M54 68 C66 42 82 34 100 34 C118 34 134 42 146 68"
        stroke="#1B1C24"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M58 64 C69 44 84 37 100 37 C116 37 131 44 142 64"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Left Metallic Yoke & Earcup */}
      <rect x="28" y="96" width="22" height="58" rx="11" fill="url(#hpCup)" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
      <rect x="46" y="92" width="18" height="66" rx="9" fill="url(#hpPad)" stroke="#E8C5C8" strokeOpacity="0.3" strokeWidth="1" />
      <rect x="33" y="106" width="6" height="36" rx="3" fill="#FFFFFF" fillOpacity="0.35" />
      <circle cx="39" cy="125" r="4" fill="#1D39C4" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1" />

      {/* Right Metallic Yoke & Earcup */}
      <rect x="150" y="96" width="22" height="58" rx="11" fill="url(#hpCup)" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
      <rect x="136" y="92" width="18" height="66" rx="9" fill="url(#hpPad)" stroke="#E8C5C8" strokeOpacity="0.3" strokeWidth="1" />
      <rect x="160" y="106" width="6" height="36" rx="3" fill="#FFFFFF" fillOpacity="0.35" />
      <circle cx="161" cy="125" r="4" fill="#1D39C4" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1" />
    </g>
  </svg>
);

/**
 * 8. Sculptural Chrome & Oxblood Studio Fountain Pen with Suspended Cobalt Ink Droplet
 * Iconic tactile writing & screenplay artifact floating diagonally.
 */
export const ArtifactFountainNib: React.FC<ArtifactProps> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="penBarrel" x1="154" y1="22" x2="66" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#9E2A3B" />
        <stop offset="45%" stopColor="#7A1F2B" />
        <stop offset="82%" stopColor="#3B0D16" />
        <stop offset="100%" stopColor="#1B060B" />
      </linearGradient>
      <linearGradient id="penNib" x1="78" y1="98" x2="28" y2="148" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="42%" stopColor="#CFD6E6" />
        <stop offset="76%" stopColor="#E8C5C8" />
        <stop offset="100%" stopColor="#6D758C" />
      </linearGradient>
      <radialGradient id="inkDrop" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#A6BAFF" />
        <stop offset="48%" stopColor="#1D39C4" />
        <stop offset="100%" stopColor="#0C195C" />
      </radialGradient>
      <filter id="penShadow" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#penShadow)">
      {/* Floating Cobalt Ink Droplet suspended off nib tip */}
      <path
        d="M25 144 C25 144 35 156 35 163 C35 168.5 30.5 173 25 173 C19.5 173 15 168.5 15 163 C15 156 25 144 25 144 Z"
        fill="url(#inkDrop)"
        stroke="#9BA8FF"
        strokeOpacity="0.65"
        strokeWidth="1"
      />
      <ellipse cx="22" cy="160" rx="2.2" ry="3.5" fill="#FFFFFF" fillOpacity="0.65" />

      {/* Glossy Oxblood Resin Pen Barrel */}
      <path
        d="M148 18 C154 24 156 34 148 42 L86 104 L68 86 L130 24 C138 16 144 14 148 18 Z"
        fill="url(#penBarrel)"
        stroke="#E8C5C8"
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
      {/* Specular Gloss Streak along Barrel */}
      <path d="M138 26 L80 84" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="3.5" strokeLinecap="round" />

      {/* Chrome Collar Rings */}
      <path d="M89 107 L65 83 L73 75 L97 99 Z" fill="url(#penNib)" stroke="#090909" strokeOpacity="0.35" strokeWidth="1" />

      {/* Sculpted Chrome Calligraphy Nib */}
      <path
        d="M68 86 L86 104 L66 124 L31 139 L46 104 Z"
        fill="url(#penNib)"
        stroke="#FFFFFF"
        strokeOpacity="0.7"
        strokeWidth="1.2"
      />
      {/* Nib Center Slit & Breather Hole */}
      <line x1="33" y1="137" x2="57" y2="113" stroke="#181A24" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="59" cy="111" r="3.4" fill="#1D39C4" stroke="#090909" strokeWidth="1" />
    </g>
  </svg>
);

/**
 * 9. Miniature Glossy Cinema Clapperboard Slate
 * Matte obsidian acrylic slate with bone-white and dusty-rose diagonal clapper bars & chrome hinge.
 */
export const ArtifactClapperSlate: React.FC<ArtifactProps> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 190 175" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="clapBody" x1="22" y1="62" x2="168" y2="160" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#23232D" />
        <stop offset="55%" stopColor="#121218" />
        <stop offset="100%" stopColor="#09090D" />
      </linearGradient>
      <linearGradient id="clapSheen" x1="22" y1="62" x2="110" y2="145" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <filter id="clapShadow" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#clapShadow)">
      {/* Upper Angled Clapper Stick (slightly open!) */}
      <g transform="rotate(-14 26 62)">
        <rect x="24" y="34" width="142" height="24" rx="5" fill="#181820" stroke="#E8C5C8" strokeOpacity="0.4" strokeWidth="1.2" />
        <path d="M40 34 H58 L48 58 H30 Z" fill="#F2ECE4" />
        <path d="M74 34 H92 L82 58 H64 Z" fill="#E8C5C8" />
        <path d="M108 34 H126 L116 58 H98 Z" fill="#F2ECE4" />
        <path d="M142 34 H160 L150 58 H132 Z" fill="#9BA8FF" />
      </g>

      {/* Main Lower Slate Body */}
      <rect x="22" y="64" width="146" height="94" rx="10" fill="url(#clapBody)" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.2" />

      {/* Stationary Top Stripe Bar */}
      <rect x="22" y="64" width="146" height="22" rx="4" fill="#16161E" />
      <path d="M36 64 H54 L64 86 H46 Z" fill="#F2ECE4" />
      <path d="M70 64 H88 L98 86 H80 Z" fill="#E8C5C8" />
      <path d="M104 64 H122 L132 86 H114 Z" fill="#F2ECE4" />
      <path d="M138 64 H156 L166 86 H148 Z" fill="#9BA8FF" />

      {/* Minimalist Chalk Marks on Slate */}
      <line x1="36" y1="106" x2="154" y2="106" stroke="#F2ECE4" strokeOpacity="0.22" strokeWidth="1.2" />
      <line x1="36" y1="128" x2="154" y2="128" stroke="#F2ECE4" strokeOpacity="0.22" strokeWidth="1.2" />
      <line x1="95" y1="106" x2="95" y2="148" stroke="#F2ECE4" strokeOpacity="0.22" strokeWidth="1.2" />
      <line x1="42" y1="98" x2="82" y2="98" stroke="#E8C5C8" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="42" y1="118" x2="72" y2="118" stroke="#9BA8FF" strokeOpacity="0.6" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="106" y1="118" x2="138" y2="118" stroke="#F2ECE4" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />

      {/* Chrome Hinge Rivet */}
      <circle cx="31" cy="75" r="4.5" fill="#DCE2F0" stroke="#090909" strokeWidth="1.2" />

      {/* Diagonal Acrylic Sheen */}
      <path d="M22 74 C22 68 26 64 32 64 H104 L42 158 H32 C26 158 22 154 22 148 V74 Z" fill="url(#clapSheen)" />
    </g>
  </svg>
);

/**
 * 10. Archival Studio Letter Sealed with Glossy Oxblood Wax Seal
 * Warm bone folded parchment envelope with dimensional crimson wax seal.
 */
export const ArtifactWaxSealLetter: React.FC<ArtifactProps> = ({ className = 'w-32 h-24' }) => (
  <svg viewBox="0 0 200 144" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="envPaper" x1="14" y1="14" x2="186" y2="130" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFDF9" />
        <stop offset="55%" stopColor="#EFE8E2" />
        <stop offset="100%" stopColor="#D6C9C4" />
      </linearGradient>
      <linearGradient id="envFlap" x1="14" y1="16" x2="100" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#E4D8D4" />
      </linearGradient>
      <radialGradient id="waxSeal" cx="35%" cy="32%" r="68%">
        <stop offset="0%" stopColor="#B83347" />
        <stop offset="55%" stopColor="#7A1F2B" />
        <stop offset="100%" stopColor="#3B0B13" />
      </radialGradient>
      <filter id="envShadow" x="-15%" y="-15%" width="135%" height="140%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.6" />
      </filter>
    </defs>

    <g filter="url(#envShadow)">
      {/* Envelope Body */}
      <rect x="14" y="16" width="172" height="112" rx="8" fill="url(#envPaper)" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.2" />

      {/* Fold Creases */}
      <path d="M16 125 L82 72 M184 125 L118 72" stroke="#9B8A84" strokeOpacity="0.35" strokeWidth="1.2" />

      {/* Top Triangular Flap */}
      <path d="M18 18 L100 84 L182 18 Z" fill="url(#envFlap)" stroke="#B5A49E" strokeOpacity="0.45" strokeWidth="1.2" />

      {/* Cobalt Air-Mail Stamp Corner Accent */}
      <rect x="148" y="28" width="24" height="18" rx="2" fill="#1D39C4" fillOpacity="0.85" />
      <rect x="152" y="32" width="16" height="10" rx="1" stroke="#F2ECE4" strokeOpacity="0.65" strokeWidth="1" />

      {/* Dimensional Organic Oxblood Wax Seal */}
      <path
        d="M100 60 C112 59 121 67 120 79 C122 89 112 98 100 97 C89 99 79 90 80 79 C78 68 88 59 100 60 Z"
        fill="url(#waxSeal)"
        stroke="#E8C5C8"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <circle cx="100" cy="79" r="12" stroke="#E8C5C8" strokeOpacity="0.42" strokeWidth="1.2" />
      {/* Tiny 4-point Star Emboss on Seal */}
      <path
        d="M100 71 C100.8 76 103 78.2 108 79 C103 79.8 100.8 82 100 87 C99.2 82 97 79.8 92 79 C97 78.2 99.2 76 100 71 Z"
        fill="#E8C5C8"
        fillOpacity="0.82"
      />
    </g>
  </svg>
);

/**
 * 11. Sculptural Cobalt & Pearl Ceramic Studio Vessel
 * Glossy avant-garde modernist ceramic art vessel with organic silhouette & glaze sheen.
 */
export const ArtifactSculpturalCeramic: React.FC<ArtifactProps> = ({ className = 'w-28 h-32' }) => (
  <svg viewBox="0 0 165 190" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="cerBody" x1="36" y1="26" x2="128" y2="168" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6D8CFF" />
        <stop offset="45%" stopColor="#1D39C4" />
        <stop offset="86%" stopColor="#102070" />
        <stop offset="100%" stopColor="#08103D" />
      </linearGradient>
      <linearGradient id="cerGlaze" x1="48" y1="42" x2="72" y2="152" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
        <stop offset="55%" stopColor="#E8C5C8" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="cerRim" x1="52" y1="22" x2="112" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFDF9" />
        <stop offset="100%" stopColor="#E8C5C8" />
      </linearGradient>
      <filter id="cerShadow" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#000000" floodOpacity="0.65" />
      </filter>
    </defs>

    <g filter="url(#cerShadow)">
      {/* Curved Sculptural Side Handle */}
      <path
        d="M116 68 C144 68 148 118 118 124"
        stroke="url(#cerRim)"
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M118 72 C140 73 143 114 119 120"
        stroke="#1D39C4"
        strokeOpacity="0.28"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Organic Curved Ceramic Amphora Silhouette */}
      <path
        d="M58 30 C58 50 36 74 36 112 C36 146 54 168 82 168 C110 168 128 146 128 112 C128 74 106 50 106 30 Z"
        fill="url(#cerBody)"
        stroke="#9BA8FF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />

      {/* Soft Dusty-Rose Mid-Waist Glaze Dip */}
      <path
        d="M38 126 C56 138 108 138 126 126 C122 152 104 168 82 168 C60 168 42 152 38 126 Z"
        fill="#E8C5C8"
        fillOpacity="0.88"
      />

      {/* Top Ceramic Mouth & Rim */}
      <ellipse cx="82" cy="30" rx="24" ry="8" fill="url(#cerRim)" />
      <ellipse cx="82" cy="30" rx="16" ry="4.5" fill="#0B133A" />

      {/* Glossy Ceramic Highlight Reflection */}
      <path
        d="M64 46 C52 68 46 92 48 118 C49 126 55 126 56 118 C55 94 60 72 70 50 C72 45 66 43 64 46 Z"
        fill="url(#cerGlaze)"
      />
    </g>
  </svg>
);

/**
 * 12. Floating Curved 35mm Iridescent Celluloid Film Strip Ribbon
 * Translucent cobalt & rose negative frames drifting gracefully in an S-curve.
 */
export const ArtifactFilmStripRibbon: React.FC<ArtifactProps> = ({ className = 'w-40 h-20' }) => (
  <svg viewBox="0 0 240 110" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="stripGrad" x1="10" y1="20" x2="230" y2="90" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1D39C4" stopOpacity="0.88" />
        <stop offset="48%" stopColor="#261329" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#7A1F2B" stopOpacity="0.9" />
      </linearGradient>
      <filter id="stripShadow" x="-15%" y="-20%" width="130%" height="145%">
        <feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="#000000" floodOpacity="0.6" />
      </filter>
    </defs>

    <g filter="url(#stripShadow)">
      {/* Curved Ribbon Body */}
      <path
        d="M12 46 C68 12 132 18 228 52 L218 96 C128 62 66 56 18 88 Z"
        fill="url(#stripGrad)"
        stroke="#E8C5C8"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Translucent Tinted Film Frames */}
      <path d="M36 44 L76 34 L73 66 L34 74 Z" fill="#9BA8FF" fillOpacity="0.32" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" />
      <path d="M90 34 L134 36 L130 68 L87 66 Z" fill="#E8C5C8" fillOpacity="0.3" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" />
      <path d="M148 39 L194 50 L187 82 L143 70 Z" fill="#9BA8FF" fillOpacity="0.28" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" />

      {/* Crisp Sprocket Perforations */}
      <circle cx="28" cy="44" r="2.4" fill="#08080A" />
      <circle cx="58" cy="34" r="2.4" fill="#08080A" />
      <circle cx="88" cy="30" r="2.4" fill="#08080A" />
      <circle cx="118" cy="31" r="2.4" fill="#08080A" />
      <circle cx="148" cy="35" r="2.4" fill="#08080A" />
      <circle cx="178" cy="42" r="2.4" fill="#08080A" />
      <circle cx="208" cy="51" r="2.4" fill="#08080A" />

      <circle cx="28" cy="80" r="2.4" fill="#08080A" />
      <circle cx="58" cy="70" r="2.4" fill="#08080A" />
      <circle cx="88" cy="68" r="2.4" fill="#08080A" />
      <circle cx="118" cy="70" r="2.4" fill="#08080A" />
      <circle cx="148" cy="76" r="2.4" fill="#08080A" />
      <circle cx="178" cy="83" r="2.4" fill="#08080A" />
      <circle cx="206" cy="91" r="2.4" fill="#08080A" />
    </g>
  </svg>
);


