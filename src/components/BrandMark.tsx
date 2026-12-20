interface BrandMarkProps {
  inverted?: boolean;
  label?: string;
}

export function BrandMark({ inverted = false, label = 'Safarsetu' }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="9"
          fill={inverted ? '#FFFFFF' : '#0B3B70'}
        />
        <path
          d="M6.5 21.5C9.5 14.2 14.2 10.5 25.5 10.5"
          stroke={inverted ? '#0B3B70' : '#FFFFFF'}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M8.5 21.5H23.5"
          stroke={inverted ? '#EA580C' : '#F97316'}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="10.5" r="2.2" fill={inverted ? '#EA580C' : '#F97316'} />
      </svg>
      <span
        className={`font-display text-[1.15rem] font-bold tracking-tight whitespace-nowrap shrink-0 ${
          inverted ? 'text-white' : 'text-[#0B3B70] dark:text-white'
        }`}
      >
        {label}
      </span>
    </span>
  );
}
