import React from 'react';

/**
 * Delicate Fine-Art Bookplate / Ex-Libris Corner Ornaments
 * Curved inward gallery notches + engraved four-point corner micro-stars (zero techy borders).
 */
export const ArtPlateFrame: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 w-full h-full text-[#E8C5C8]/30 group-hover:text-[#E8C5C8]/65 transition-colors duration-500"
    preserveAspectRatio="none"
    viewBox="0 0 400 240"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Subtle Inward-Notched Gallery Ticket / Archival Plate Outline */}
    <path
      d="M22 4 H378 C378 14 386 22 396 22 V218 C386 218 378 226 378 236 H22 C22 226 14 218 4 218 V22 C14 22 22 14 22 4 Z"
      stroke="currentColor"
      strokeWidth="0.9"
      strokeOpacity="0.65"
      vectorEffect="non-scaling-stroke"
    />
    {/* Whisper-Delicate Inner Double-Mat Corner Accents */}
    <path
      d="M28 11 H66 M334 11 H372 M28 229 H66 M334 229 H372"
      stroke="currentColor"
      strokeWidth="0.7"
      strokeOpacity="0.45"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

/**
 * Corner Micro-Star Filigree Dots (rendered cleanly without aspect distortion)
 */
export const ArtPlateCornerStars: React.FC = () => (
  <>
    <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 text-[9px] leading-none text-[#E8C5C8]/45 group-hover:text-[#E8C5C8]/85 transition-colors">
      ✦
    </span>
    <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-3 text-[9px] leading-none text-[#E8C5C8]/45 group-hover:text-[#E8C5C8]/85 transition-colors">
      ✦
    </span>
    <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-3 text-[9px] leading-none text-[#E8C5C8]/45 group-hover:text-[#E8C5C8]/85 transition-colors">
      ✦
    </span>
    <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-3 text-[9px] leading-none text-[#E8C5C8]/45 group-hover:text-[#E8C5C8]/85 transition-colors">
      ✦
    </span>
  </>
);

/**
 * 8 Bespoke Minimalist Fine-Art Woodcut / Line-Etching Vignettes (one per movement)
 */
export const MovementEtching: React.FC<{ num: string; className?: string }> = ({
  num,
  className = 'w-8 h-8 text-[#E8C5C8]/60 group-hover:text-[#E8C5C8] transition-colors duration-300',
}) => {
  switch (num) {
    case '01': // Compass Rose (Find People)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <circle cx="20" cy="20" r="14" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.55" />
          <path d="M20 4 L22.5 17.5 L36 20 L22.5 22.5 L20 36 L17.5 22.5 L4 20 L17.5 17.5 Z" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="2" fill="currentColor" />
        </svg>
      );
    case '02': // Oval Cameo / Gallery Frame (Meet)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <ellipse cx="20" cy="20" rx="11" ry="15" stroke="currentColor" strokeWidth="1" />
          <ellipse cx="20" cy="20" rx="7.5" ry="11.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 2.5" />
          <path d="M20 2.5 V5.5 M20 34.5 V37.5" stroke="currentColor" strokeWidth="0.9" />
          <circle cx="20" cy="20" r="2" stroke="currentColor" strokeWidth="0.9" />
        </svg>
      );
    case '03': // Sealed Letter & Star (Connect)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <rect x="6" y="10" width="28" height="20" rx="1.5" stroke="currentColor" strokeWidth="1" />
          <path d="M6 11 L20 22 L34 11" stroke="currentColor" strokeWidth="0.95" />
          <circle cx="20" cy="22" r="3.2" fill="#08080A" stroke="currentColor" strokeWidth="1" />
          <circle cx="20" cy="22" r="1" fill="currentColor" />
        </svg>
      );
    case '04': // Interlocking Studio Rings (Make)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <circle cx="15.5" cy="20" r="9.5" stroke="currentColor" strokeWidth="1" />
          <circle cx="24.5" cy="20" r="9.5" stroke="currentColor" strokeWidth="1" />
          <path d="M20 12.5 V27.5" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.6" />
        </svg>
      );
    case '05': // Vaulted Atelier Arch (Build)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <path d="M10 34 V18 C10 11.5 14.5 7 20 7 C25.5 7 30 11.5 30 18 V34" stroke="currentColor" strokeWidth="1" />
          <path d="M14 34 V19 C14 14.5 16.7 11.5 20 11.5 C23.3 11.5 26 14.5 26 19 V34" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.65" />
          <line x1="7" y1="34" x2="33" y2="34" stroke="currentColor" strokeWidth="1" />
          <line x1="20" y1="7" x2="20" y2="26" stroke="currentColor" strokeWidth="0.75" strokeDasharray="1.8 2" />
          <circle cx="20" cy="27.5" r="1.5" fill="currentColor" />
        </svg>
      );
    case '06': // Archival Key & Crest (Protect)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <circle cx="20" cy="13.5" r="6" stroke="currentColor" strokeWidth="1" />
          <circle cx="20" cy="13.5" r="2.2" stroke="currentColor" strokeWidth="0.8" />
          <path d="M20 19.5 V34 M20 27 H25 M20 31.5 H24" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
        </svg>
      );
    case '07': // Fine-Art Hourglass (Remember)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <line x1="11" y1="7" x2="29" y2="7" stroke="currentColor" strokeWidth="1" />
          <line x1="11" y1="33" x2="29" y2="33" stroke="currentColor" strokeWidth="1" />
          <path d="M13 7 C13 15 20 17.5 20 20 C20 22.5 13 25 13 33" stroke="currentColor" strokeWidth="0.95" />
          <path d="M27 7 C27 15 20 17.5 20 20 C20 22.5 27 25 27 33" stroke="currentColor" strokeWidth="0.95" />
          <circle cx="20" cy="28.5" r="1.3" fill="currentColor" />
        </svg>
      );
    default: // Botanical Laurel Sprig (Complete)
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className}>
          <path d="M20 34 C19 25 19.5 15 21 7" stroke="currentColor" strokeWidth="0.95" strokeLinecap="round" />
          <path d="M20 27 C15 26 12.5 22.5 12 19.5 C15.5 20.5 18.5 23 20 27 Z" stroke="currentColor" strokeWidth="0.85" />
          <path d="M20 21 C25 19.5 27.5 16.5 28 13.5 C24.5 14.5 21.5 17 20 21 Z" stroke="currentColor" strokeWidth="0.85" />
          <path d="M20.3 15.5 C16 14 14 11.5 13.5 8.8 C17 9.5 19 12 20.3 15.5 Z" stroke="currentColor" strokeWidth="0.85" />
          <circle cx="21.5" cy="6.5" r="1.4" fill="currentColor" />
        </svg>
      );
  }
};
