import React, { useId } from 'react';
import { ClassId } from '../game/types';

interface ClassIconProps {
  classId?: ClassId;
  size?: number;
  className?: string;
}

export const ClassIcon: React.FC<ClassIconProps> = ({
  classId = 'swordsman',
  size = 24,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');

  const renderArtwork = () => {
    if (classId === 'mage') {
      // Bold Celestial Staff + Faceted Star Orb & Sweep Halo (crystal clear even at 14px)
      return (
        <g>
          {/* Outer subtle cosmic ring */}
          <ellipse
            cx="18"
            cy="12.5"
            rx="11.5"
            ry="4.2"
            transform="rotate(-24 18 12.5)"
            stroke={`url(#ci-mage-orb-${uid})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
            opacity="0.9"
          />
          {/* Staff shaft & golden collar */}
          <path
            d="M18 17.5 V32.5"
            stroke="#060913"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M18 17.5 V32.5"
            stroke={`url(#ci-gold-${uid})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M12.5 18.2 C14.5 21.4, 21.5 21.4, 23.5 18.2"
            stroke="#060913"
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M12.5 18.2 C14.5 21.4, 21.5 21.4, 23.5 18.2"
            stroke={`url(#ci-gold-${uid})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="14.5" y="28.2" width="7" height="2.4" rx="1.2" fill={`url(#ci-gold-${uid})`} />
          {/* Faceted Arcane Crystal Orb */}
          <polygon
            points="18,3.2 24.4,11.2 18,19.2 11.6,11.2"
            fill={`url(#ci-mage-orb-${uid})`}
            stroke="#060913"
            strokeWidth="2.2"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <polygon points="18,4.6 22.8,11.2 18,11.2" fill="#e0f2fe" opacity="0.7" />
          <circle cx="18" cy="11.2" r="2.2" fill="#ffffff" />
        </g>
      );
    }

    if (classId === 'assassin') {
      // Bold Twin Crossed Curved Shadow Daggers + Sharp Edge Glints
      return (
        <g>
          {/* Left-to-right dagger */}
          <path
            d="M29.5 5.5 C25 7.5, 19.5 11, 15.2 16.5 L18.8 19.8 C23.5 15.5, 27.5 10.5, 29.5 5.5 Z"
            fill={`url(#ci-sin-blade-${uid})`}
            stroke="#060913"
            strokeWidth="2.2"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <path
            d="M15.2 16.5 L18.8 19.8 L11 26.5 L8.5 24 Z"
            fill="#1e293b"
            stroke="#060913"
            strokeWidth="2"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <path d="M12 18.5 L18.5 24.5" stroke="#fb7185" strokeWidth="2.4" strokeLinecap="round" />

          {/* Right-to-left dagger */}
          <path
            d="M6.5 5.5 C11 7.5, 16.5 11, 20.8 16.5 L17.2 19.8 C12.5 15.5, 8.5 10.5, 6.5 5.5 Z"
            fill={`url(#ci-sin-blade-${uid})`}
            stroke="#060913"
            strokeWidth="2.2"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <path
            d="M20.8 16.5 L17.2 19.8 L25 26.5 L27.5 24 Z"
            fill="#1e293b"
            stroke="#060913"
            strokeWidth="2"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <path d="M24 18.5 L17.5 24.5" stroke="#fb7185" strokeWidth="2.4" strokeLinecap="round" />

          {/* Center crimson diamond glint */}
          <polygon
            points="18,12.5 20.6,17.2 18,21.8 15.4,17.2"
            fill="#ffffff"
            stroke="#e11d48"
            strokeWidth="1.4"
          />
          <circle cx="8.5" cy="27.5" r="1.9" fill="#f43f5e" />
          <circle cx="27.5" cy="27.5" r="1.9" fill="#f43f5e" />
        </g>
      );
    }

    // Swordsman: Sculpted Broadsword + Royal Kite Shield Crest (instantly recognizable!)
    return (
      <g>
        {/* Broadsword angled cleanly behind shield (tip top-right, hilt bottom-left) */}
        <polygon
          points="31.5,4.5 28.8,11.5 12.2,27.8 8.4,24 24.8,7.4"
          fill={`url(#ci-steel-${uid})`}
          stroke="#060913"
          strokeWidth="2.4"
          strokeLinejoin="round"
          paintOrder="stroke"
        />
        {/* Sword hilt & crossguard */}
        <path
          d="M6.8 21.8 L14.4 29.4"
          stroke="#060913"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M6.8 21.8 L14.4 29.4"
          stroke={`url(#ci-gold-${uid})`}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M9.6 26.4 L5.4 30.6"
          stroke="#060913"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M9.6 26.4 L5.4 30.6"
          stroke={`url(#ci-gold-${uid})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="5.2" cy="30.8" r="2.1" fill={`url(#ci-gold-${uid})`} stroke="#060913" strokeWidth="1.2" />

        {/* Royal Kite Shield centered cleanly in front */}
        <path
          d="M19.5 6.8 L29.2 10.2 V17.8 C29.2 24.4, 24.8 29.2, 19.5 31.8 C14.2 29.2, 9.8 24.4, 9.8 17.8 V10.2 Z"
          fill={`url(#ci-gold-${uid})`}
          stroke="#060913"
          strokeWidth="2.4"
          strokeLinejoin="round"
          paintOrder="stroke"
        />
        {/* Inner enameled shield face */}
        <path
          d="M19.5 9.6 L26.6 12.1 V17.7 C26.6 22.8, 23.3 26.6, 19.5 28.8 C15.7 26.6, 12.4 22.8, 12.4 17.7 V12.1 Z"
          fill={`url(#ci-shield-face-${uid})`}
        />
        {/* Heraldic cross ridge & center boss gem */}
        <path d="M19.5 10 V28.4 M12.8 16.8 H26.2" stroke={`url(#ci-gold-${uid})`} strokeWidth="2.1" />
        <polygon points="19.5,13.6 22.2,16.8 19.5,20 16.8,16.8" fill="#60a5fa" stroke="#ffffff" strokeWidth="1" />
      </g>
    );
  };

  const label =
    classId === 'mage' ? 'Mage Class' : classId === 'assassin' ? 'Assassin Class' : 'Swordsman Class';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`ci-gold-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`ci-steel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={`ci-shield-face-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="55%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={`ci-mage-orb-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <linearGradient id={`ci-sin-blade-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff1f2" />
          <stop offset="45%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
      </defs>
      {renderArtwork()}
    </svg>
  );
};
