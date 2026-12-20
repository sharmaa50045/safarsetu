import { useState } from 'react';

interface MediaCardArtProps {
  imageUrl?: string;
  alt: string;
  theme: 'coastal' | 'heritage' | 'mountain' | 'backwater' | 'skyline' | 'forest';
  label: string;
  className?: string;
}

const THEME_STYLES: Record<
  MediaCardArtProps['theme'],
  { bg: string; accent: string; ridge: string }
> = {
  coastal: {
    bg: 'from-[#0E4F7A] via-[#1B7CA6] to-[#E9B97D]',
    accent: '#FDE68A',
    ridge: '#0A3352',
  },
  heritage: {
    bg: 'from-[#6C2B37] via-[#B45447] to-[#E5A77B]',
    accent: '#FEF3C7',
    ridge: '#431820',
  },
  mountain: {
    bg: 'from-[#0B2D52] via-[#1C5D8C] to-[#7CA7C9]',
    accent: '#E0F2FE',
    ridge: '#0B1F36',
  },
  backwater: {
    bg: 'from-[#0D3F3D] via-[#1A6B60] to-[#98B899]',
    accent: '#ECFDF5',
    ridge: '#092B29',
  },
  skyline: {
    bg: 'from-[#0A1F44] via-[#193A6F] to-[#4A6B9B]',
    accent: '#FDBA74',
    ridge: '#07152F',
  },
  forest: {
    bg: 'from-[#17332A] via-[#2B5946] to-[#87A88D]',
    accent: '#D1FAE5',
    ridge: '#0F241E',
  },
};

export function MediaCardArt({
  imageUrl,
  alt,
  theme,
  label,
  className = 'h-full w-full',
}: MediaCardArtProps) {
  const [failed, setFailed] = useState(false);
  const style = THEME_STYLES[theme];

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover transition-transform duration-500 group-hover:scale-[1.03]`}
      />
    );
  }

  return (
    <div
      className={`${className} relative overflow-hidden bg-gradient-to-br ${style.bg} flex items-end p-4`}
      role="img"
      aria-label={alt}
    >
      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-90"
        aria-hidden="true"
      >
        <circle cx="242" cy="54" r="24" fill={style.accent} fillOpacity="0.28" />
        {theme === 'mountain' && (
          <>
            <path d="M0 155 L78 88 L142 136 L218 68 L320 150 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.52" />
            <path d="M0 172 L96 116 L176 164 L264 102 L320 154 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.72" />
          </>
        )}
        {theme === 'coastal' && (
          <>
            <path d="M0 128 Q80 112 160 128 T320 124 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.45" />
            <path d="M0 154 Q85 138 170 154 T320 148 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.68" />
          </>
        )}
        {theme === 'heritage' && (
          <>
            <path d="M40 165 V122 Q70 90 100 122 V165 H130 V106 Q160 72 190 106 V165 H220 V126 Q250 94 280 126 V165 H320 V200 H0 V165 Z" fill={style.ridge} fillOpacity="0.65" />
          </>
        )}
        {theme === 'skyline' && (
          <>
            <path d="M0 200 V135 H32 V108 H64 V142 H98 V78 H132 V128 H172 V64 H206 V118 H242 V94 H276 V132 H320 V200 Z" fill={style.ridge} fillOpacity="0.72" />
          </>
        )}
        {(theme === 'backwater' || theme === 'forest') && (
          <>
            <path d="M0 142 C72 126 128 158 202 140 C252 128 288 134 320 142 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.52" />
            <path d="M0 166 C90 152 160 176 240 160 C278 152 300 158 320 164 L320 200 L0 200 Z" fill={style.ridge} fillOpacity="0.74" />
          </>
        )}
      </svg>
      <span className="relative z-10 font-display text-sm font-semibold tracking-tight text-white/95">
        {label}
      </span>
    </div>
  );
}
