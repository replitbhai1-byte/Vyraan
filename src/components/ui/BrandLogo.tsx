import { resolveBrandLogoUrl, VYRAAN_EMBLEM } from '../../lib/brandAssets';

interface BrandLogoProps {
  name: string;
  logoUrl?: string;
  inverted?: boolean;
  compact?: boolean;
}

export function BrandLogo({ name, logoUrl, inverted = false, compact = false }: BrandLogoProps) {
  const src = resolveBrandLogoUrl(logoUrl, name);
  if (src && src !== VYRAAN_EMBLEM) {
    return <img src={src} alt={name} className={`${compact ? 'h-8 max-w-[120px]' : 'h-10 max-w-[160px]'} object-contain`} />;
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
      {src && (
        <img
          src={src}
          alt=""
          width={512}
          height={512}
          className={`${compact ? 'h-9 w-9' : 'h-11 w-11'} rounded-xl object-contain`}
        />
      )}
      <span className={`font-display font-semibold tracking-[0.16em] ${compact ? 'text-lg' : 'text-xl'} ${inverted ? 'text-white' : 'text-[#171510]'}`}>
        {name}
      </span>
    </span>
  );
}
