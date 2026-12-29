import React from 'react';

export type GlyphName =
  | 'logo'
  | 'overview'
  | 'rules'
  | 'ledger'
  | 'calendar'
  | 'search'
  | 'bell'
  | 'plus'
  | 'freeze'
  | 'eye'
  | 'gauge'
  | 'send'
  | 'close'
  | 'check'
  | 'sliders'
  | 'chevron'
  | 'replay';

interface MintGlyphProps {
  name: GlyphName;
  size?: number;
  className?: string;
}

export const MintGlyph: React.FC<MintGlyphProps> = ({
  name,
  size = 18,
  className,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className,
  };

  switch (name) {
    case 'logo':
      return (
        <svg {...common} strokeWidth={2.2}>
          <rect x="3" y="7" width="18" height="10" rx="5" transform="rotate(-18 12 12)" />
          <line x1="8.5" y1="13.2" x2="15.5" y2="10.8" />
        </svg>
      );
    case 'overview':
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
      );
    case 'rules':
      return (
        <svg {...common}>
          <path d="M6 5v6a6 6 0 0 0 6 6v2" />
          <path d="M18 5v6a6 6 0 0 1-6 6" />
          <circle cx="6" cy="4.5" r="1.5" />
          <circle cx="18" cy="4.5" r="1.5" />
          <circle cx="12" cy="19.5" r="1.5" />
        </svg>
      );
    case 'ledger':
      return (
        <svg {...common}>
          <path d="M6 3.5h9l3.5 3.5V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V5A1.5 1.5 0 0 1 6 3.5Z" />
          <path d="M8.5 11.5h7" />
          <path d="M8.5 15.5h5" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M8 3.5v3" />
          <path d="M16 3.5v3" />
          <path d="M3.5 10h17" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path d="M18 15.5H6l1.4-2.2V10a4.6 4.6 0 1 1 9.2 0v3.3L18 15.5Z" />
          <path d="M10 18.5a2 2 0 0 0 4 0" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
      );
    case 'freeze':
      return (
        <svg {...common}>
          <path d="M12 3v18" />
          <path d="M4.5 7.5 19.5 16.5" />
          <path d="M19.5 7.5 4.5 16.5" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...common}>
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      );
    case 'gauge':
      return (
        <svg {...common}>
          <path d="M4.5 17a8 8 0 1 1 15 0" />
          <path d="m12 13 3.5-3.5" />
          <circle cx="12" cy="13" r="1.4" />
        </svg>
      );
    case 'send':
      return (
        <svg {...common}>
          <path d="M21 3 10 14" />
          <path d="m21 3-6.5 18-3.5-7-7-3.5L21 3Z" />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <path d="m6 6 12 12" />
          <path d="m18 6-12 12" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      );
    case 'sliders':
      return (
        <svg {...common}>
          <path d="M4 7h16" />
          <path d="M4 17h16" />
          <circle cx="9" cy="7" r="2" />
          <circle cx="15" cy="17" r="2" />
        </svg>
      );
    case 'chevron':
      return (
        <svg {...common}>
          <path d="m8 10 4 4 4-4" />
        </svg>
      );
    case 'replay':
      return (
        <svg {...common}>
          <path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" />
          <path d="M4.5 16.5v-4.5H9" />
        </svg>
      );
  }
};
