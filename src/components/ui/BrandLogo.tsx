interface BrandLogoProps {
  name: string;
  logoUrl?: string;
  inverted?: boolean;
  compact?: boolean;
}

export function BrandLogo({ name, logoUrl, inverted = false, compact = false }: BrandLogoProps) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className={`${compact ? 'h-7 max-w-[120px]' : 'h-8 max-w-[150px]'} object-contain`}
      />
    );
  }

  return (
    <span className="group inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 40 40"
        className={`${compact ? 'h-7 w-7' : 'h-8 w-8'} shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vyraan-mark-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2563FF" />
            <stop offset="100%" stopColor="#00C8FF" />
          </linearGradient>
        </defs>
        <rect
          width="40"
          height="40"
          rx="11"
          fill={inverted ? 'rgba(255,255,255,0.1)' : '#101828'}
          stroke={inverted ? 'rgba(0,200,255,0.35)' : 'rgba(37,99,255,0.22)'}
          strokeWidth="1"
        />
        <path
          d="M10.5 11.5h5.1L20 24.8l4.4-13.3h5.1L22.2 30h-4.4L10.5 11.5z"
          fill="url(#vyraan-mark-grad)"
        />
        <circle cx="20" cy="9.4" r="1.8" fill="#00C8FF" />
      </svg>
      <span
        className={`font-display font-bold tracking-[0.14em] ${
          compact ? 'text-[19px]' : 'text-[21px]'
        } ${inverted ? 'text-white' : 'text-[#101828]'}`}
      >
        {name}
      </span>
    </span>
  );
}
