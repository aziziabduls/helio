export type DisplayMode = 'dark' | 'light';

export interface FontOption {
  id: string;
  name: string;
  label: string;
  className: string;
}

export const FONT_OPTIONS: FontOption[] = [
  { id: 'sans', name: 'Plus Jakarta', label: 'Modern Sans', className: 'font-style-sans' },
  { id: 'serif', name: 'Playfair', label: 'Editorial Serif', className: 'font-style-serif' },
  { id: 'mono', name: 'JetBrains', label: 'Hacker Mono', className: 'font-style-mono' },
  { id: 'grotesk', name: 'Space Grotesk', label: 'Bold Tech', className: 'font-style-grotesk' },
  { id: 'nunito', name: 'Nunito', label: 'Rounded Friendly', className: 'font-style-nunito' },
  { id: 'museo', name: 'MuseoModerno', label: 'Geometric Museo', className: 'font-style-museo' },
  { id: 'inter', name: 'Inter', label: 'Clean UI', className: 'font-style-inter' },
  { id: 'poppins', name: 'Poppins', label: 'Geometric Sans', className: 'font-style-poppins' },
  { id: 'dm-sans', name: 'DM Sans', label: 'Minimalist Sans', className: 'font-style-dm-sans' },
  { id: 'outfit', name: 'Outfit', label: 'Modern Geometric', className: 'font-style-outfit' },
  { id: 'montserrat', name: 'Montserrat', label: 'Urban Classic', className: 'font-style-montserrat' },
  { id: 'jost', name: 'Jost', label: 'Futura Inspired', className: 'font-style-jost' },
  { id: 'syne', name: 'Syne', label: 'Artistic Display', className: 'font-style-syne' },
  { id: 'lora', name: 'Lora', label: 'Contemporary Serif', className: 'font-style-lora' },
  { id: 'instrument-serif', name: 'Instrument Serif', label: 'Luxury Editorial', className: 'font-style-instrument-serif' },
  { id: 'bebas', name: 'Bebas Neue', label: 'Condensed Poster', className: 'font-style-bebas' },
];

export function getFontOption(fontId?: string | null): FontOption {
  return FONT_OPTIONS.find((f) => f.id === fontId) ?? FONT_OPTIONS[0];
}

export function getFontClass(fontId?: string | null): string {
  return getFontOption(fontId).className;
}

export function getPalette(hex?: string | null, displayMode: DisplayMode = 'dark') {
  const fallbackHex = '#0e1626';
  const effectiveHex = hex && hex.startsWith('#') ? hex : fallbackHex;
  let c = effectiveHex.replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const r = parseInt(c.substring(0, 2), 16) / 255;
  const g = parseInt(c.substring(2, 4), 16) / 255;
  const b = parseInt(c.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  const deg = Math.round(h * 360);
  const sat = Math.round(s * 100);

  if (displayMode === 'light') {
    const lightSat = Math.min(sat, 36);
    const pageBg = `hsl(${deg}, ${lightSat}%, 95%)`;
    const cardBg = `hsla(${deg}, ${Math.min(sat, 28)}%, 100%, 0.86)`;
    const squircleBg = `hsl(${deg}, ${Math.min(sat, 32)}%, 91%)`;
    const cardBorder = `hsla(${deg}, ${Math.min(sat, 30)}%, 70%, 0.45)`;
    const footerBorder = `hsla(${deg}, ${Math.min(sat, 30)}%, 75%, 0.55)`;

    return {
      pageBg,
      cardBg,
      squircleBg,
      cardBorder,
      footerBorder,
    };
  }

  // Dark mode (default)
  const isAlreadyDark = l <= 0.20;
  const pageBg = isAlreadyDark ? effectiveHex : `hsl(${deg}, ${sat}%, 11%)`;
  const cardLightness = isAlreadyDark ? Math.min(22, Math.round(l * 100) + 4) : 15;
  const cardBg = `hsl(${deg}, ${Math.round(sat * 0.85)}%, ${cardLightness}%)`;
  const squircleBg = `hsl(${deg}, ${Math.round(sat * 0.8)}%, ${Math.max(10, cardLightness - 2)}%)`;
  const cardBorder = `hsla(${deg}, ${sat}%, 35%, 0.25)`;
  const footerBorder = `hsla(${deg}, ${sat}%, 25%, 0.35)`;

  return {
    pageBg,
    cardBg,
    squircleBg,
    cardBorder,
    footerBorder,
  };
}
