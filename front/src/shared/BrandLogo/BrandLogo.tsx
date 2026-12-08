import die from "../../assets/logo/raclotto-die.svg";
import dieDark from "../../assets/logo/raclotto-die-dark.svg";
import wordmark from "../../assets/logo/raclotto-wordmark.svg";
import wordmarkDark from "../../assets/logo/raclotto-wordmark-dark.svg";

// The viewBoxes' proportions, so each image keeps its shape before it loads.
const WORDMARK_ASPECT = 112.12 / 358;
const DIE_ASPECT = 101.28 / 73.52;
// Below antd's lg breakpoint the wordmark crowds the toolbar.
const NARROW = "(max-width: 991px)";
const DARK = "(prefers-color-scheme: dark)";

type BrandLogoProps = {
  width: number;
  /** Where given, narrow screens show the die alone, this wide. */
  dieWidth?: number;
  /** Empty where the logo only decorates a page that names itself. */
  alt?: string;
  className?: string;
};

/** The melting die from the logo on its own, e.g. as a playful marker. */
export function BrandDie({ width, className }: { width: number; className?: string }) {
  return (
    <picture className={className}>
      <source media={DARK} srcSet={dieDark} />
      <img src={die} alt="" width={width} height={Math.round(width * DIE_ASPECT)} />
    </picture>
  );
}

/** The Raclotto wordmark, in the colours of the scheme the system prefers. */
export function BrandLogo({ width, dieWidth, alt = "Raclotto", className }: BrandLogoProps) {
  return (
    <picture className={className}>
      {dieWidth !== undefined && (
        <>
          <source media={`${NARROW} and ${DARK}`} srcSet={dieDark} width={dieWidth} height={Math.round(dieWidth * DIE_ASPECT)} />
          <source media={NARROW} srcSet={die} width={dieWidth} height={Math.round(dieWidth * DIE_ASPECT)} />
        </>
      )}
      <source media={DARK} srcSet={wordmarkDark} />
      <img src={wordmark} alt={alt} width={width} height={Math.round(width * WORDMARK_ASPECT)} className="brand-logo" />
    </picture>
  );
}
