import Image from "next/image";

interface LogoProps {
  className?: string;
  tone?: "dark" | "light";
  /** Replace the "Investment" wordmark with this text, keeping the arrow mark. */
  label?: string;
}

/**
 * Investment lockup (public/images/brand/investment-logo-badge.svg), cropped to the mark and
 * wordmark. Dark is drawn at the badge's scale inside the 46.6px header chip; light keeps the
 * previous light/dark size ratio.
 */
const DARK = { src: "/images/brand/investment-logo.svg", width: 142.55, height: 17.548 };
const LIGHT = { src: "/images/brand/investment-logo-light.svg", width: 121.66, height: 14.976 };

export function Logo({ className = "", tone = "dark", label = "Exclusive Seed" }: LogoProps) {
  if (label) return (
    <span className={`brand-logo-shell brand-logo-text ${tone === "light" ? "brand-logo-light" : ""} ${className}`} aria-label={label}>
      <Image className="brand-logo-image" src="/images/access/investment-mark.svg" alt="" width={16.8} height={17.548} />
      <span>{label}</span>
    </span>
  );
  const logo = tone === "light" ? LIGHT : DARK;
  return (
    <span className={`brand-logo-shell ${tone === "light" ? "brand-logo-light" : ""} ${className}`}>
      <Image className="brand-logo-image" src={logo.src} alt="Investment" width={logo.width} height={logo.height} />
    </span>
  );
}
