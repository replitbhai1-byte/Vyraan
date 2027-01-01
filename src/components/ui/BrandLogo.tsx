interface BrandLogoProps {
  name: string;
  logoUrl?: string;
  inverted?: boolean;
  compact?: boolean;
  markOnly?: boolean;
  className?: string;
}

export const DEFAULT_VYRAAN_EMBLEM_WEBP = '/assets/vyraan-emblem.webp';
export const DEFAULT_VYRAAN_EMBLEM_PNG = '/assets/vyraan-emblem.png';

export function BrandEmblem({
  alt = 'VYRAAN',
  className = 'h-9 w-auto',
}: {
  alt?: string;
  className?: string;
}) {
  return (
    <picture className="inline-flex shrink-0 items-center justify-center">
      <source srcSet={DEFAULT_VYRAAN_EMBLEM_WEBP} type="image/webp" />
      <img
        src={DEFAULT_VYRAAN_EMBLEM_PNG}
        alt={alt}
        className={`${className} select-none object-contain transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
        decoding="async"
      />
    </picture>
  );
}

export function BrandLogo({
  name,
  logoUrl,
  inverted = false,
  compact = false,
  markOnly = false,
  className = '',
}: BrandLogoProps) {
  if (logoUrl) {
    return (
      <span className={`group inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${className}`}>
        <img
          src={logoUrl}
          alt={name}
          className={`${compact ? 'h-8 max-w-[130px]' : 'h-10 max-w-[170px]'} object-contain transition-transform duration-300 group-hover:scale-[1.03]`}
        />
      </span>
    );
  }

  return (
    <span className={`group inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${className}`}>
      <BrandEmblem
        alt={`${name} emblem`}
        className={compact ? 'h-7 w-auto' : 'h-9 w-auto'}
      />
      {!markOnly && (
        <span
          className={`font-display font-bold tracking-[0.18em] ${
            compact ? 'text-[17px]' : 'text-[20px]'
          } ${inverted ? 'text-[#F5D78E]' : 'text-[#101828]'}`}
        >
          {name}
        </span>
      )}
    </span>
  );
}
