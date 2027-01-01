import { useState } from 'react';
import { ArtworkKey } from '../../types';

interface ProductArtworkProps {
  src?: string;
  alt: string;
  artworkKey?: ArtworkKey;
  className?: string;
  imgClassName?: string;
}

/**
 * Renders a real studio image when provided, with automatic fallback to a
 * tailored minimalist architectural product illustration matching the VYRAAN
 * stone/charcoal/brass studio lighting palette.
 */
export function ProductArtwork({
  src,
  alt,
  artworkKey,
  className = '',
  imgClassName = 'h-full w-full object-cover',
}: ProductArtworkProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F5F8FC] ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`${imgClassName} transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[#F5F8FC] ${className}`}
      role="img"
      aria-label={alt}
    >
      <StudioVectorIllustration artworkKey={artworkKey} label={alt} />
    </div>
  );
}

function StudioVectorIllustration({
  artworkKey,
  label,
}: {
  artworkKey?: ArtworkKey;
  label: string;
}) {
  switch (artworkKey) {
    case 'magsafe-case':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-ms" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ECEAE4" />
              <stop offset="100%" stopColor="#DFDDD6" />
            </linearGradient>
            <linearGradient id="case-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2C2C2A" />
              <stop offset="100%" stopColor="#101828" />
            </linearGradient>
            <filter id="sh-ms" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="14" dy="18" stdDeviation="14" floodColor="#101828" floodOpacity="0.18" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-ms)" />
          <g transform="translate(148, 36)" filter="url(#sh-ms)">
            <rect x="0" y="0" width="104" height="224" rx="22" fill="url(#case-body)" />
            <rect x="10" y="10" width="38" height="42" rx="10" fill="#1E1E1C" stroke="#3D3C38" strokeWidth="1.5" />
            <circle cx="21" cy="22" r="6" fill="#0E0E0D" stroke="#4F4D47" strokeWidth="1" />
            <circle cx="21" cy="40" r="6" fill="#0E0E0D" stroke="#4F4D47" strokeWidth="1" />
            <circle cx="37" cy="31" r="6" fill="#0E0E0D" stroke="#4F4D47" strokeWidth="1" />
            <circle cx="52" cy="112" r="24" fill="none" stroke="#8C8980" strokeOpacity="0.45" strokeWidth="4" />
            <rect x="49.5" y="143" width="5" height="17" rx="2.5" fill="#8C8980" fillOpacity="0.45" />
          </g>
        </svg>
      );

    case 'gan-charger':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-gc" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ECEAE5" />
              <stop offset="100%" stopColor="#DBD8D1" />
            </linearGradient>
            <filter id="sh-gc" x="-20%" y="-20%" width="150%" height="150%">
              <feDropShadow dx="12" dy="20" stdDeviation="12" floodColor="#101828" floodOpacity="0.2" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-gc)" />
          <g transform="translate(132, 74)" filter="url(#sh-gc)">
            {/* Prongs */}
            <rect x="116" y="42" width="32" height="10" rx="5" fill="#A8A49B" />
            <rect x="116" y="76" width="32" height="10" rx="5" fill="#A8A49B" />
            {/* Main body */}
            <rect x="14" y="12" width="108" height="104" rx="14" fill="#181817" />
            <rect x="0" y="18" width="26" height="92" rx="8" fill="#2A2A27" />
            {/* Dual USB-C ports */}
            <rect x="9" y="40" width="6" height="20" rx="3" fill="#090908" stroke="#2563FF" strokeOpacity="0.6" strokeWidth="1" />
            <rect x="9" y="68" width="6" height="20" rx="3" fill="#090908" stroke="#2563FF" strokeOpacity="0.6" strokeWidth="1" />
            <rect x="52" y="100" width="34" height="3" rx="1.5" fill="#2563FF" fillOpacity="0.55" />
          </g>
        </svg>
      );

    case 'usb-cable':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-uc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EFECE7" />
              <stop offset="100%" stopColor="#DFDCD4" />
            </linearGradient>
            <filter id="sh-uc" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="8" dy="16" stdDeviation="12" floodColor="#101828" floodOpacity="0.16" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-uc)" />
          <g filter="url(#sh-uc)">
            <circle cx="200" cy="148" r="76" fill="none" stroke="#242422" strokeWidth="12" />
            <circle cx="200" cy="148" r="64" fill="none" stroke="#363531" strokeWidth="9" strokeDasharray="4 4" />
            <circle cx="200" cy="148" r="53" fill="none" stroke="#181817" strokeWidth="7" />
            {/* Leather tie strap */}
            <rect x="188" y="200" width="24" height="34" rx="5" fill="#2563FF" />
            <circle cx="200" cy="217" r="3" fill="#5D461E" />
            {/* Connectors */}
            <rect x="92" y="138" width="38" height="16" rx="3" fill="#2A2A27" transform="rotate(-12 111 146)" />
            <rect x="78" y="146" width="16" height="9" rx="2" fill="#B5B2AA" transform="rotate(-12 86 150)" />
            <rect x="272" y="138" width="38" height="16" rx="3" fill="#2A2A27" transform="rotate(14 291 146)" />
            <rect x="307" y="146" width="16" height="9" rx="2" fill="#B5B2AA" transform="rotate(14 315 150)" />
          </g>
        </svg>
      );

    case 'knitwear':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-kw" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ECEAE4" />
              <stop offset="100%" stopColor="#DFDBD3" />
            </linearGradient>
            <filter id="sh-kw" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="10" dy="18" stdDeviation="14" floodColor="#101828" floodOpacity="0.14" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-kw)" />
          <g transform="translate(106, 48)" filter="url(#sh-kw)">
            <path d="M40 16 Q94 34 148 16 L176 48 L158 190 L30 190 L12 48 Z" fill="#FBF9F4" stroke="#E0DCD3" strokeWidth="1.5" />
            <path d="M62 16 Q94 52 126 16" fill="none" stroke="#E0DCD3" strokeWidth="7" strokeLinecap="round" />
            <path d="M62 16 Q94 52 126 16" fill="none" stroke="#F4F1EA" strokeWidth="4" strokeLinecap="round" />
            <rect x="30" y="176" width="128" height="14" rx="2" fill="#EFECE4" />
            {/* Folded sleeve */}
            <path d="M22 108 L112 108 L112 146 L26 146 Z" fill="#F6F4EE" stroke="#E5E1D8" strokeWidth="1" />
            <rect x="100" y="108" width="16" height="38" rx="2" fill="#EAE6DC" />
          </g>
        </svg>
      );

    case 'belt':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-bt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EFECE6" />
              <stop offset="100%" stopColor="#E1DDD5" />
            </linearGradient>
            <filter id="sh-bt" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="10" dy="16" stdDeviation="12" floodColor="#101828" floodOpacity="0.18" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-bt)" />
          <g filter="url(#sh-bt)">
            <circle cx="204" cy="146" r="78" fill="none" stroke="#181817" strokeWidth="22" />
            <circle cx="204" cy="146" r="64" fill="none" stroke="#2D2C29" strokeWidth="11" />
            <rect x="114" y="178" width="52" height="30" rx="5" fill="none" stroke="#A6A39B" strokeWidth="7" transform="rotate(24 140 193)" />
            <line x1="128" y1="186" x2="152" y2="196" stroke="#C5C2BA" strokeWidth="4" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'brass-ladle':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-bl" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F0ECE4" />
              <stop offset="100%" stopColor="#E2DDD3" />
            </linearGradient>
            <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#DEC07E" />
              <stop offset="50%" stopColor="#B89146" />
              <stop offset="100%" stopColor="#8A692C" />
            </linearGradient>
            <filter id="sh-bl" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="10" dy="14" stdDeviation="10" floodColor="#101828" floodOpacity="0.16" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-bl)" />
          <g filter="url(#sh-bl)">
            {/* Ladle */}
            <path d="M136 86 L252 212" stroke="url(#brass)" strokeWidth="8" strokeLinecap="round" />
            <ellipse cx="122" cy="80" rx="34" ry="24" transform="rotate(-38 122 80)" fill="url(#brass)" />
            <ellipse cx="120" cy="78" rx="26" ry="17" transform="rotate(-38 120 78)" fill="#9E7936" fillOpacity="0.55" />
            {/* Tongs */}
            <path d="M266 72 C240 120 226 168 292 216" fill="none" stroke="url(#brass)" strokeWidth="6" strokeLinecap="round" />
            <path d="M270 72 C264 128 258 172 316 204" fill="none" stroke="url(#brass)" strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="295" cy="218" rx="14" ry="9" transform="rotate(34 295 218)" fill="url(#brass)" />
            <ellipse cx="319" cy="206" rx="14" ry="9" transform="rotate(24 319 206)" fill="url(#brass)" />
          </g>
        </svg>
      );

    case 'glass-canister':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-gl" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EFECE6" />
              <stop offset="100%" stopColor="#DFDAD0" />
            </linearGradient>
            <linearGradient id="glass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#464540" stopOpacity="0.48" />
              <stop offset="28%" stopColor="#6D6B63" stopOpacity="0.22" />
              <stop offset="75%" stopColor="#3B3A35" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#2A2925" stopOpacity="0.56" />
            </linearGradient>
            <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7C5638" />
              <stop offset="50%" stopColor="#9A6F49" />
              <stop offset="100%" stopColor="#6B482E" />
            </linearGradient>
            <filter id="sh-gl" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="12" dy="18" stdDeviation="12" floodColor="#101828" floodOpacity="0.16" />
            </filter>
          </defs>
          <rect width="400" height="300" fill="url(#bg-gl)" />
          <g transform="translate(142, 62)" filter="url(#sh-gl)">
            {/* Jar body */}
            <rect x="6" y="34" width="104" height="144" rx="16" fill="url(#glass)" />
            {/* Coffee beans / contents fill */}
            <rect x="10" y="102" width="96" height="72" rx="12" fill="#4E3826" fillOpacity="0.72" />
            {/* Specular highlight */}
            <rect x="20" y="48" width="10" height="110" rx="5" fill="#FFFFFF" fillOpacity="0.26" />
            {/* Acacia lid */}
            <rect x="0" y="10" width="116" height="28" rx="7" fill="url(#wood)" />
            <rect x="6" y="34" width="104" height="5" fill="#2A2925" fillOpacity="0.4" />
          </g>
        </svg>
      );

    case 'desk-lamp':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="bg-dl" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#262827" />
              <stop offset="100%" stopColor="#181918" />
            </linearGradient>
            <linearGradient id="lamp-brass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E6CC8C" />
              <stop offset="55%" stopColor="#BC9547" />
              <stop offset="100%" stopColor="#856527" />
            </linearGradient>
            <radialGradient id="lamp-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFE5A5" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#FFE5A5" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="400" height="300" fill="url(#bg-dl)" />
          <circle cx="176" cy="148" r="88" fill="url(#lamp-glow)" />
          <rect x="148" y="236" width="128" height="12" rx="6" fill="url(#lamp-brass)" />
          <path d="M214 236 L252 136 L190 96" fill="none" stroke="url(#lamp-brass)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="252" cy="136" r="8" fill="#E6CC8C" />
          <g transform="translate(138, 66) rotate(28 32 32)">
            <rect x="14" y="0" width="38" height="60" rx="8" fill="url(#lamp-brass)" />
            <ellipse cx="33" cy="60" rx="18" ry="6" fill="#FFF1C2" />
          </g>
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#F5F8FC" />
          <rect x="44" y="44" width="312" height="212" rx="12" fill="none" stroke="#DCD8CE" strokeWidth="1" />
          <text
            x="200"
            y="148"
            textAnchor="middle"
            fill="#101828"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fontSize="26"
            fontWeight="600"
            letterSpacing="6"
          >
            VYRAAN
          </text>
          <text
            x="200"
            y="174"
            textAnchor="middle"
            fill="#667085"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="12"
          >
            {label.slice(0, 32)}
          </text>
        </svg>
      );
  }
}
