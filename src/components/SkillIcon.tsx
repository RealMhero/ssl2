import React, { useId } from 'react';
import { ClassId, SkillDef } from '../game/types';

interface SkillIconProps {
  skill: Pick<SkillDef, 'id' | 't' | 'c' | 'n'> & {
    iconKey?: string;
    category?: SkillDef['category'];
  };
  classId?: ClassId;
  size?: number;
  className?: string;
}

type PaletteTheme = {
  from: string;
  mid: string;
  to: string;
  glow: string;
  accent: string;
  dark: string;
};

function resolveSkillPalette(
  key: string,
  fallback: string,
  classId: ClassId,
  category?: SkillDef['category']
): PaletteTheme {
  // High-contrast RPG themes tailored per skill element & class identity
  if (
    /(nova|volc|meteor|dragon|crimson|war_banner)/.test(key) ||
    fallback === 'nova' ||
    fallback === 'volc' ||
    fallback === 'meteor' ||
    fallback === 'dragon'
  ) {
    return {
      from: '#fff7ed',
      mid: '#fb923c',
      to: '#dc2626',
      glow: 'rgba(249,115,22,0.5)',
      accent: '#fde047',
      dark: '#431407',
    };
  }
  if (/(frost|tidal|gale|tempest)/.test(key) || fallback === 'frost' || fallback === 'tidal') {
    return {
      from: '#f0f9ff',
      mid: '#38bdf8',
      to: '#0369a1',
      glow: 'rgba(56,189,248,0.5)',
      accent: '#a5f3fc',
      dark: '#082f49',
    };
  }
  if (/(bolt|storm|chain)/.test(key) || fallback === 'bolt' || fallback === 'storm') {
    return {
      from: '#fefce8',
      mid: '#facc15',
      to: '#0284c7',
      glow: 'rgba(250,204,21,0.5)',
      accent: '#fef08a',
      dark: '#172554',
    };
  }
  if (/(heal|ironwill|transcend|manaflow|shadow_step|void_reflex)/.test(key) || fallback === 'heal') {
    return {
      from: '#ecfdf5',
      mid: '#34d399',
      to: '#047857',
      glow: 'rgba(52,211,153,0.48)',
      accent: '#a7f3d0',
      dark: '#022c22',
    };
  }
  if (
    /(sanctum|solar|valkyrie|emperor|imperium|aegis|eternity|genesis|star_blessing|stone)/.test(key) ||
    fallback === 'solar' ||
    fallback === 'aegis' ||
    fallback === 'stone'
  ) {
    if (classId === 'mage') {
      return {
        from: '#f0f9ff',
        mid: '#67e8f9',
        to: '#4f46e5',
        glow: 'rgba(103,232,249,0.5)',
        accent: '#fde047',
        dark: '#1e1b4b',
      };
    }
    if (classId === 'assassin') {
      return {
        from: '#f5f3ff',
        mid: '#a855f7',
        to: '#881337',
        glow: 'rgba(168,85,247,0.5)',
        accent: '#fda4af',
        dark: '#1e1b4b',
      };
    }
    return {
      from: '#fef9c3',
      mid: '#fbbf24',
      to: '#d97706',
      glow: 'rgba(251,191,36,0.52)',
      accent: '#93c5fd',
      dark: '#271704',
    };
  }
  if (
    /(astral|arcane|sand|singularity|cosmic|omniscience|chronos|ether|soul_siphon|lunar)/.test(key) ||
    fallback === 'lunar' ||
    fallback === 'sand'
  ) {
    return {
      from: '#f5f3ff',
      mid: '#c084fc',
      to: '#4f46e5',
      glow: 'rgba(168,85,247,0.52)',
      accent: '#67e8f9',
      dark: '#1e1b4b',
    };
  }
  if (
    /(blood|lethal|eclipse|phantom|soul_harvest|nightmare|void_shroud|oblivion|bloodthirst)/.test(key)
  ) {
    return {
      from: '#ffe4e6',
      mid: '#fb7185',
      to: '#9f1239',
      glow: 'rgba(244,63,94,0.52)',
      accent: '#f0abfc',
      dark: '#2d0615',
    };
  }
  if (/(rift|dash)/.test(key) || fallback === 'rift' || fallback === 'dash') {
    return {
      from: '#ecfeff',
      mid: '#22d3ee',
      to: '#2563eb',
      glow: 'rgba(34,211,238,0.52)',
      accent: '#ffffff',
      dark: '#0c1b3d',
    };
  }
  if (category === 'buff') {
    return {
      from: '#eff6ff',
      mid: '#60a5fa',
      to: '#4338ca',
      glow: 'rgba(96,165,250,0.5)',
      accent: '#fde68a',
      dark: '#172554',
    };
  }
  if (category === 'passive') {
    return {
      from: '#ecfdf5',
      mid: '#2dd4bf',
      to: '#0369a1',
      glow: 'rgba(45,212,191,0.5)',
      accent: '#fde68a',
      dark: '#042f2e',
    };
  }
  if (classId === 'mage') {
    return {
      from: '#eef2ff',
      mid: '#818cf8',
      to: '#0284c7',
      glow: 'rgba(129,140,248,0.52)',
      accent: '#67e8f9',
      dark: '#1e1b4b',
    };
  }
  if (classId === 'assassin') {
    return {
      from: '#fff1f2',
      mid: '#f43f5e',
      to: '#9f1239',
      glow: 'rgba(244,63,94,0.52)',
      accent: '#fecdd3',
      dark: '#2b0714',
    };
  }
  return {
    from: '#fffbeb',
    mid: '#fbbf24',
    to: '#ea580c',
    glow: 'rgba(245,158,11,0.52)',
    accent: '#93c5fd',
    dark: '#2a1205',
  };
}

export const SkillIcon: React.FC<SkillIconProps> = ({
  skill,
  classId = 'swordsman',
  size = 28,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const key = skill.iconKey || skill.id || skill.t;
  const fallback = skill.t;
  const pal = resolveSkillPalette(key, fallback, classId, skill.category);

  const gMain = `url(#sk-main-${uid})`;
  const gWarm = `url(#sk-warm-${uid})`;
  const gSteel = `url(#sk-steel-${uid})`;
  const gBg = `url(#sk-bg-${uid})`;

  // Bold dark border helper for crisp silhouette legibility at 18-34px
  const strokeOpts = {
    stroke: '#060913',
    strokeWidth: 2.3,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
    paintOrder: 'stroke' as const,
  };

  // Subtle category corner / frame cue (Passive = diamond emblem ring, Buff = radiant shield crest arc)
  const renderCategoryCue = () => {
    if (skill.category === 'passive') {
      return (
        <polygon
          points="18,2.2 33.8,18 18,33.8 2.2,18"
          fill={gBg}
          stroke={pal.mid}
          strokeWidth="1.2"
          opacity="0.48"
        />
      );
    }
    if (skill.category === 'buff') {
      return (
        <circle
          cx="18"
          cy="18"
          r="15.2"
          fill={gBg}
          stroke={pal.accent}
          strokeWidth="1.2"
          opacity="0.45"
        />
      );
    }
    return null;
  };

  // Helper: Bold Sword silhouette (angled diagonal bottom-left -> top-right)
  const renderSwordDiagonal = (bladeFill = gSteel, guardFill = gWarm) => (
    <g>
      <polygon
        points="29.5,5.5 27.2,12 12.8,26.4 9.6,23.2 24,8.8"
        fill={bladeFill}
        {...strokeOpts}
      />
      <path d="M12 24.5 L26.5 9.8" stroke="#ffffff" strokeWidth="1.2" opacity="0.7" />
      <path d="M7.5 19.5 L16.5 28.5" stroke="#060913" strokeWidth="4" strokeLinecap="round" />
      <path d="M7.5 19.5 L16.5 28.5" stroke={guardFill} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M10.5 25.5 L6.2 29.8" stroke="#060913" strokeWidth="3.8" strokeLinecap="round" />
      <path d="M10.5 25.5 L6.2 29.8" stroke={guardFill} strokeWidth="2" strokeLinecap="round" />
    </g>
  );

  // Helper: Bold Upright Royal Kite Shield
  const renderKiteShield = (rimFill = gSteel, faceFill = gMain, crossFill = gWarm) => (
    <g>
      <path
        d="M18 4.8 L29.2 8.8 V17.6 C29.2 24.8, 24.4 29.8, 18 32.4 C11.6 29.8, 6.8 24.8, 6.8 17.6 V8.8 Z"
        fill={rimFill}
        {...strokeOpts}
      />
      <path
        d="M18 7.8 L26.4 10.8 V17.5 C26.4 23.1, 22.7 27.1, 18 29.2 C13.3 27.1, 9.6 23.1, 9.6 17.5 V10.8 Z"
        fill={faceFill}
      />
      <path d="M18 8.2 V28.8 M10 16.5 H26" stroke={crossFill} strokeWidth="2.1" />
    </g>
  );

  const renderArtwork = () => {
    switch (key) {
      // ==================== SWORDSMAN (30 SKILLS) ====================
      case 'arc':
        return (
          <g>
            <path
              d="M6.5 23 C8.5 10.5, 20 5.5, 30.5 11.5 C23.5 12.2, 15.5 17.2, 11.8 26.5 Z"
              fill={gMain}
              {...strokeOpts}
            />
            {renderSwordDiagonal(gSteel, gWarm)}
          </g>
        );
      case 'dash':
        if (classId === 'swordsman') {
          return (
            <g>
              <path d="M3.5 12 H11 M2.5 18 H10 M4.5 24 H11.5" stroke={pal.accent} strokeWidth="2.3" strokeLinecap="round" />
              <path
                d="M27.5 8.5 C32.5 13.5, 32.5 22.5, 27.5 27.5"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />
              <g transform="translate(3,0)">{renderKiteShield(gSteel, gMain, '#ffffff')}</g>
            </g>
          );
        }
        return (
          <g>
            <path d="M4.5 12 H15 M3.5 18 H18 M6.5 24 H14" stroke={pal.accent} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="16,8 31.5,18 16,28 21,18" fill={gMain} {...strokeOpts} />
            <polygon points="21,18 31,18 18.5,11" fill="#ffffff" opacity="0.65" />
          </g>
        );
      case 'gale':
        return (
          <g>
            <path
              d="M6.5 16 C9 7, 24 6, 28.5 14 C31 19, 25 26.5, 17 26.5 C12 26.5, 9 22.5, 12 18.5 C14.5 15, 20 15.5, 21.5 19"
              stroke={pal.mid}
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M8.5 15 C11 8.5, 23 8, 27 14.5 C28.5 18.5, 24 24.5, 17.5 24.5"
              stroke="#ffffff"
              strokeWidth="1.8"
              strokeLinecap="round"
              fill="none"
            />
            <polygon points="27.5,9.5 32,16.5 24,16" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'nova':
        return (
          <g>
            <path
              d="M18 4.5 C22 10.5, 28.5 13, 28.5 21 C28.5 27, 23.8 31, 18 31 C12.2 31, 7.5 27, 7.5 21 C7.5 13, 14 10.5, 18 4.5 Z"
              fill={gMain}
              {...strokeOpts}
            />
            <path d="M18 9 V27 M13.5 21 H22.5" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="18" cy="14" r="2.2" fill={pal.accent} />
          </g>
        );
      case 'stone':
        return (
          <g>
            {renderKiteShield(gWarm, gMain, pal.from)}
            <polygon points="18,12.5 22.5,16.8 18,22.5 13.5,16.8" fill={pal.from} stroke="#060913" strokeWidth="1.4" />
          </g>
        );
      case 'lance':
        if (classId === 'swordsman') {
          return (
            <g>
              <path d="M4 29 L14 19 M6.5 21 L12 15.5 M15 30.5 L20.5 25" stroke={pal.accent} strokeWidth="2.2" strokeLinecap="round" />
              <g transform="translate(22 14) rotate(35) scale(0.68) translate(-18 -18)">
                {renderKiteShield(gSteel, gMain, '#ffffff')}
              </g>
              <circle cx="22" cy="14" r="10.5" stroke="#ffffff" strokeWidth="1.4" strokeDasharray="4 3" fill="none" opacity="0.8" />
            </g>
          );
        }
        return (
          <g>
            <path d="M5.5 30.5 L22 14" stroke="#060913" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M5.5 30.5 L22 14" stroke={gWarm} strokeWidth="2.6" strokeLinecap="round" />
            <polygon points="31.5,4.5 16.5,9.5 21.5,14.5 26.5,19.5" fill={gMain} {...strokeOpts} />
            <path d="M12 18 L18 24" stroke={pal.accent} strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      case 'flurry':
        return (
          <g>
            <polygon points="6,27 25,6 22,12 9,29" fill={gMain} {...strokeOpts} />
            <polygon points="10,30 30,10 27,16 13,31" fill={gSteel} {...strokeOpts} />
            <polygon points="6,15 29,21 24,24 7,18" fill={pal.accent} {...strokeOpts} />
          </g>
        );
      case 'bolt':
        return (
          <g>
            <polygon
              points="21,3.5 9.5,19 17.5,19 14,32.5 27.5,15.5 19.5,15.5"
              fill={gMain}
              {...strokeOpts}
            />
            <polygon points="20,6 13,17.5 18.5,17.5" fill="#ffffff" opacity="0.7" />
          </g>
        );
      case 's_ironwill':
        return (
          <g>
            {renderKiteShield(gSteel, gMain, gWarm)}
            <circle cx="18" cy="16.5" r="3" fill="#ffffff" stroke="#060913" strokeWidth="1.3" />
          </g>
        );
      case 'heal':
        return (
          <g>
            {renderKiteShield(gWarm, gMain, pal.from)}
            <path d="M15.6 11.5 H20.4 V15.2 H24 V19.8 H20.4 V23.5 H15.6 V19.8 H12 V15.2 H15.6 Z" fill="#ffffff" stroke="#060913" strokeWidth="1.3" />
          </g>
        );
      case 's_sanctum':
        return (
          <g>
            <path
              d="M6 17 C9.5 11.5, 13.5 11, 16.5 14 L16.5 21 C12 20.5, 8.5 20.5, 6 17 Z"
              fill={pal.accent}
              {...strokeOpts}
            />
            <path
              d="M30 17 C26.5 11.5, 22.5 11, 19.5 14 L19.5 21 C24 20.5, 27.5 20.5, 30 17 Z"
              fill={pal.accent}
              {...strokeOpts}
            />
            <polygon points="18,3.8 21.5,11 20.8,24 15.2,24 14.5,11" fill={gMain} {...strokeOpts} />
            <rect x="11" y="23.2" width="14" height="3.2" rx="1.4" fill={gWarm} {...strokeOpts} />
            <rect x="16.2" y="26.4" width="3.6" height="5.5" rx="1" fill={gWarm} {...strokeOpts} />
          </g>
        );
      case 'tidal':
        if (classId === 'swordsman') {
          return (
            <g>
              <circle cx="18" cy="18" r="11.5" stroke={pal.mid} strokeWidth="2.4" strokeDasharray="7 4" fill="none" />
              <g transform="translate(18 7.5) scale(0.42) translate(-18 -18)">{renderKiteShield(gSteel, gMain, '#ffffff')}</g>
              <g transform="translate(8.5 24.5) scale(0.42) translate(-18 -18)">{renderKiteShield(gSteel, gMain, '#ffffff')}</g>
              <g transform="translate(27.5 24.5) scale(0.42) translate(-18 -18)">{renderKiteShield(gSteel, gMain, '#ffffff')}</g>
              <circle cx="18" cy="18" r="3" fill="#ffffff" />
            </g>
          );
        }
        return (
          <g>
            <path
              d="M5 23.5 C8 11, 20.5 7, 27.5 13.5 C23 13.5, 19.5 16, 20.8 19 C22.5 22, 28 20.5, 31 17.5 C29.5 27, 17 31, 6.5 27.5 Z"
              fill={gMain}
              {...strokeOpts}
            />
            <path d="M9 24.5 C15 27.5, 23 26.5, 27.5 22" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
        );
      case 's_mastery':
        return (
          <g>
            <polygon points="7.5,27 26.5,6.5 28.5,8.5 9.5,29" fill={gSteel} {...strokeOpts} />
            <polygon points="28.5,27 9.5,6.5 7.5,8.5 26.5,29" fill={gSteel} {...strokeOpts} />
            <path d="M6.5 22.5 L12.5 28.5 M29.5 22.5 L23.5 28.5" stroke={pal.mid} strokeWidth="2.8" strokeLinecap="round" />
            <polygon
              points="18,4 20,9 25,9.5 21,12.8 22.4,17.8 18,15 13.6,17.8 15,12.8 11,9.5 16,9"
              fill={gWarm}
              {...strokeOpts}
            />
          </g>
        );
      case 'solar':
        if (classId === 'swordsman') {
          return (
            <g>
              <ellipse cx="18" cy="24.5" rx="13.5" ry="5.5" stroke={pal.accent} strokeWidth="2.4" fill="none" />
              <ellipse cx="18" cy="24.5" rx="9" ry="3.4" stroke="#ffffff" strokeWidth="1.6" fill="none" />
              <g transform="translate(18 15.5) scale(0.76) translate(-18 -18)">
                {renderKiteShield(gWarm, gMain, '#ffffff')}
              </g>
              <path d="M18 3 V7 M9.5 6 L12 8.5 M26.5 6 L24 8.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <path
              d="M18 4 V32 M4 18 H32 M8.5 8.5 L27.5 27.5 M27.5 8.5 L8.5 27.5"
              stroke={pal.accent}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="18" cy="18" r="8" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="3.4" fill="#ffffff" />
          </g>
        );
      case 'aegis':
        return (
          <g>
            <path d="M11 8.5 L14 4.5 L18 7.5 L22 4.5 L25 8.5 Z" fill={gWarm} {...strokeOpts} />
            {renderKiteShield(gWarm, gMain, '#ffffff')}
            <circle cx="18" cy="16.5" r="2.6" fill="#60a5fa" stroke="#ffffff" strokeWidth="1.2" />
          </g>
        );
      case 'sand':
        return (
          <g>
            <ellipse cx="18" cy="10" rx="12" ry="4" fill={gMain} {...strokeOpts} />
            <ellipse cx="18" cy="17.5" rx="9" ry="3.4" fill={gWarm} {...strokeOpts} />
            <ellipse cx="18" cy="24.5" rx="6" ry="2.6" fill={gMain} {...strokeOpts} />
            <polygon points="18,32 14.5,27 21.5,27" fill={pal.accent} {...strokeOpts} />
          </g>
        );
      case 's_valkyrie':
        return (
          <g>
            <path d="M16 15 C9.5 7, 4 10, 4.5 18.5 C8.5 16.5, 12.5 18.5, 16 22 Z" fill={gMain} {...strokeOpts} />
            <path d="M20 15 C26.5 7, 32 10, 31.5 18.5 C27.5 16.5, 23.5 18.5, 20 22 Z" fill={gMain} {...strokeOpts} />
            <polygon points="18,4 20.8,12 20,25 16,25 15.2,12" fill={gSteel} {...strokeOpts} />
            <rect x="12.5" y="24" width="11" height="2.8" rx="1.2" fill={gWarm} {...strokeOpts} />
            <rect x="16.4" y="26.8" width="3.2" height="5" rx="1" fill={gWarm} {...strokeOpts} />
          </g>
        );
      case 's_tempest':
        return (
          <g>
            <polygon points="18,3.8 21,12 20.5,26 15.5,26 15,12" fill={gSteel} {...strokeOpts} />
            <ellipse cx="18" cy="13.5" rx="12" ry="4.2" stroke={pal.mid} strokeWidth="2.8" fill="none" />
            <ellipse cx="18" cy="20.5" rx="9" ry="3.2" stroke={pal.accent} strokeWidth="2.4" fill="none" />
            <rect x="12.5" y="25.5" width="11" height="2.8" rx="1.2" fill={gWarm} {...strokeOpts} />
          </g>
        );
      case 's_emperor_aura':
        return (
          <g>
            <path d="M7.5 21 L10.5 9.5 L15.5 14.5 L18 6 L20.5 14.5 L25.5 9.5 L28.5 21 Z" fill={gMain} {...strokeOpts} />
            <polygon points="18,15 21,22 18,31.5 15,22" fill={gSteel} {...strokeOpts} />
            <path d="M12.5 24 H23.5" stroke={gWarm} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'rift':
        return (
          <g>
            <polygon points="18,4 23.5,18 18,32 12.5,18" fill={gMain} {...strokeOpts} />
            {renderSwordDiagonal(gSteel, gWarm)}
          </g>
        );
      case 's_war_banner':
        return (
          <g>
            <path d="M9.5 4.5 V31.5" stroke="#060913" strokeWidth="4.4" strokeLinecap="round" />
            <path d="M9.5 4.5 V31.5" stroke={gWarm} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M10.5 6.5 L29.5 10.5 L24 15.5 L29.5 20.5 L10.5 23 Z" fill={gMain} {...strokeOpts} />
            <path d="M14.5 14.8 H21.5 M18 11.3 V18.3" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      case 'volc':
        return (
          <g>
            <polygon points="5,31 13,14.5 23,14.5 31,31" fill={gMain} {...strokeOpts} />
            <path d="M18 14.5 L15 24 H21 Z" fill="#fef08a" />
            <path d="M18 12.5 V4.5 M13.5 12 L9.5 6.5 M22.5 12 L26.5 6.5" stroke={pal.accent} strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="18" cy="5.5" r="2.5" fill="#fef08a" stroke="#060913" strokeWidth="1.2" />
          </g>
        );
      case 'meteor':
        return (
          <g>
            <path d="M7 9 L20 22 M13 5.5 L25 17.5 M5.5 15 L17 26.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="23.5" cy="23.5" r="7.5" fill={gMain} {...strokeOpts} />
            <circle cx="22" cy="22" r="2.8" fill="#ffffff" opacity="0.8" />
          </g>
        );
      case 's_bloodthirst':
        return (
          <g>
            {renderSwordDiagonal(gMain, gWarm)}
            <path d="M26 19 C29.5 23.5, 29.5 28.5, 26 30.5 C22.5 28.5, 22.5 23.5, 26 19 Z" fill="#f43f5e" {...strokeOpts} />
          </g>
        );
      case 'dragon':
        if (classId === 'swordsman') {
          return (
            <g>
              <path
                d="M5 29 C11 23, 12 16, 17 12"
                stroke="#fde047"
                strokeWidth="2.6"
                strokeDasharray="3.5 2.5"
                strokeLinecap="round"
                fill="none"
              />
              <polygon
                points="28,4 20.5,14 25,14 21,25 31,12.5 26.5,12.5"
                fill="#fef08a"
                stroke="#060913"
                strokeWidth="1.4"
              />
              <g transform="translate(15 19) rotate(22) scale(0.72) translate(-18 -18)">
                {renderKiteShield(gWarm, gMain, '#ffffff')}
              </g>
            </g>
          );
        }
        return (
          <g>
            <path
              d="M8.5 26 C5.5 16.5, 11 8, 21 7.5 C28 7.5, 31 14, 26.5 20.5 C22.5 26, 14 24.5, 15.5 17.5 C16.5 13.5, 21.5 13.5, 22.5 17"
              stroke={pal.mid}
              strokeWidth="4.4"
              strokeLinecap="round"
              fill="none"
            />
            <polygon points="26,6.5 31.5,13 23,13" fill={gMain} {...strokeOpts} />
            <circle cx="21.5" cy="11.2" r="1.8" fill="#ffffff" />
          </g>
        );
      case 'sword':
        return (
          <g>
            <polygon points="18,3 23,11.5 21.8,24 14.2,24 13,11.5" fill={gMain} {...strokeOpts} />
            <path d="M18 5.5 V23" stroke="#ffffff" strokeWidth="1.5" opacity="0.75" />
            <rect x="9.5" y="23.5" width="17" height="3.6" rx="1.4" fill={gWarm} {...strokeOpts} />
            <rect x="16" y="27" width="4" height="5.5" rx="1" fill={gWarm} {...strokeOpts} />
          </g>
        );
      case 's_immortal_body':
        return (
          <g>
            <path d="M11 14 C6 10, 4.5 15.5, 8.5 20" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M25 14 C30 10, 31.5 15.5, 27.5 20" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            {renderKiteShield(gWarm, gMain, '#ffffff')}
            <polygon points="18,12.5 21.2,16.5 18,20.5 14.8,16.5" fill="#ffffff" />
          </g>
        );
      case 's_imperium':
        return (
          <g>
            <path d="M8.5 14 L11.5 6.5 L15.5 10.5 L18 4.5 L20.5 10.5 L24.5 6.5 L27.5 14 Z" fill={gMain} {...strokeOpts} />
            <polygon points="18,15.5 20.2,20 19.5,31 16.5,31 15.8,20" fill={gSteel} {...strokeOpts} />
            <polygon points="10.5,17.5 12.2,21 11.6,29 9.4,29 8.8,21" fill={gSteel} {...strokeOpts} />
            <polygon points="25.5,17.5 27.2,21 26.6,29 24.4,29 23.8,21" fill={gSteel} {...strokeOpts} />
          </g>
        );
      case 's_transcend':
        return (
          <g>
            <circle cx="18" cy="14" r="9" stroke={pal.accent} strokeWidth="2.6" fill="none" />
            <polygon points="18,4 21,11.5 20.2,24 15.8,24 15,11.5" fill={gMain} {...strokeOpts} />
            <rect x="12" y="23.5" width="12" height="3" rx="1.2" fill={gWarm} {...strokeOpts} />
            <rect x="16.4" y="26.5" width="3.2" height="5" rx="1" fill={gWarm} {...strokeOpts} />
          </g>
        );
      case 's_eternity':
        return (
          <g>
            <circle cx="18" cy="17" r="11" stroke={pal.accent} strokeWidth="2.4" fill="none" />
            <polygon points="18,3.2 22,12 21,24.5 15,24.5 14,12" fill={gMain} {...strokeOpts} />
            <rect x="10.5" y="24" width="15" height="3.2" rx="1.3" fill={gWarm} {...strokeOpts} />
            <rect x="16" y="27.2" width="4" height="5" rx="1" fill={gWarm} {...strokeOpts} />
          </g>
        );

      // ==================== MAGE (30 SKILLS) ====================
      case 'm_arc':
        return (
          <g>
            <path d="M7 27.5 L23 11.5" stroke={pal.mid} strokeWidth="3.6" strokeLinecap="round" />
            <polygon points="30.5,5.5 27.5,15.5 23.5,12.5 20.5,8.5" fill={gMain} {...strokeOpts} />
            <circle cx="10.5" cy="24.5" r="3.6" fill={pal.accent} stroke="#060913" strokeWidth="1.8" />
          </g>
        );
      case 'm_dash':
        return (
          <g>
            <path d="M5 13 H16 M3.5 18 H17.5 M7 23 H15" stroke={pal.accent} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="24" cy="18" r="8" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <polygon points="24,11.5 28.5,18 24,24.5 19.5,18" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_gale':
        return (
          <g>
            <circle cx="18" cy="18" r="11.5" stroke={pal.mid} strokeWidth="2.6" fill="none" />
            <path d="M18 8 C24.5 8, 28 13, 25 19 C22 24, 14 23.5, 13.5 18 C13 13.5, 18.5 12, 20.5 15" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <circle cx="18" cy="18" r="3.2" fill={gMain} />
          </g>
        );
      case 'm_nova':
        return (
          <g>
            <circle cx="18" cy="18" r="11.5" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <polygon points="18,6 21,14 29,12.5 23,19 28,27 19,23 14.5,30.5 14.5,21 6.5,18.5 14,14" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="3.2" fill="#ffffff" />
          </g>
        );
      case 'm_stone':
        return (
          <g>
            <polygon points="18,4.5 29.5,11.5 29.5,24.5 18,31.5 6.5,24.5 6.5,11.5" fill={gBg} stroke={pal.mid} strokeWidth="2.6" />
            <polygon points="18,9.5 25,14.5 22.5,24.5 13.5,24.5 11,14.5" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_frost':
        return (
          <g>
            <path
              d="M18 4.5 V31.5 M6.5 11.2 L29.5 24.8 M29.5 11.2 L6.5 24.8"
              stroke={pal.mid}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <polygon points="18,11 23,18 18,25 13,18" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="2.2" fill="#ffffff" />
          </g>
        );
      case 'm_bolt':
        return (
          <g>
            <polygon points="17,4 8.5,18.5 14.5,18.5 11.5,31.5 23,15.5 16.5,15.5" fill={gMain} {...strokeOpts} />
            <polygon points="25.5,7 19.5,18 23.5,18 21.5,28 29.5,16 24.5,16" fill={pal.accent} {...strokeOpts} />
          </g>
        );
      case 'm_flurry':
        return (
          <g>
            <polygon points="13,6 16.5,12.5 13,19 9.5,12.5" fill={gMain} {...strokeOpts} />
            <polygon points="24,8 27.5,14.5 24,21 20.5,14.5" fill={gMain} {...strokeOpts} />
            <polygon points="18,16 22,23 18,30 14,23" fill={pal.accent} {...strokeOpts} />
            <ellipse cx="18" cy="29" rx="11" ry="2.6" stroke={pal.mid} strokeWidth="2" fill="none" />
          </g>
        );
      case 'm_manaflow':
        return (
          <g>
            <path
              d="M9.5 19 C9.5 14, 15 14, 18 19 C21 24, 26.5 24, 26.5 19 C26.5 14, 21 14, 18 19 C15 24, 9.5 24, 9.5 19 Z"
              stroke={pal.mid}
              strokeWidth="3.4"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M18 5 L21.5 10.5 C21.5 12.8, 14.5 12.8, 14.5 10.5 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_heal':
        return (
          <g>
            <circle cx="18" cy="18" r="12" fill={gBg} stroke={pal.mid} strokeWidth="2.6" />
            <path d="M15 9 H21 V15 H27 V21 H21 V27 H15 V21 H9 V15 H15 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_astral_prism':
        return (
          <g>
            <polygon points="18,5.5 29,26.5 7,26.5" fill={gMain} {...strokeOpts} />
            <ellipse cx="18" cy="18.5" rx="13.5" ry="4.6" transform="rotate(-22 18 18.5)" stroke={pal.accent} strokeWidth="2.4" fill="none" />
            <circle cx="18" cy="18.5" r="3.2" fill="#ffffff" stroke="#060913" strokeWidth="1.2" />
          </g>
        );
      case 'm_chain':
        return (
          <g>
            <rect x="5.5" y="20" width="11" height="6.5" rx="3.2" transform="rotate(-40 11 23)" fill={gMain} {...strokeOpts} />
            <rect x="12.5" y="14" width="11" height="6.5" rx="3.2" transform="rotate(-40 18 17)" fill={gMain} {...strokeOpts} />
            <rect x="19.5" y="8" width="11" height="6.5" rx="3.2" transform="rotate(-40 25 11)" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="17.5" r="2.8" fill={pal.accent} stroke="#060913" strokeWidth="1.4" />
          </g>
        );
      case 'm_arcane_mind':
        return (
          <g>
            <path d="M5.5 15 C9.5 13, 14.5 14, 18 17 C21.5 14, 26.5 13, 30.5 15 V29 C26.5 27, 21.5 28, 18 31 C14.5 28, 9.5 27, 5.5 29 Z" fill={gBg} stroke={pal.mid} strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M18 17 V30.5" stroke={pal.accent} strokeWidth="2" />
            <path d="M18 3.5 L20.2 8.2 L25 10 L20.2 11.8 L18 16.5 L15.8 11.8 L11 10 L15.8 8.2 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_lunar':
        return (
          <g>
            <circle cx="18" cy="18" r="12.5" fill={gBg} stroke={pal.mid} strokeWidth="2.2" />
            <path
              d="M22.5 7.5 C13.5 9, 9.5 17.5, 12.8 25 C16 30, 24.5 30.5, 27.5 26 C21 27, 17 22.8, 17 16.8 C17 11.8, 20 8.8, 22.5 7.5 Z"
              fill={gMain}
              {...strokeOpts}
            />
            <polygon points="24.5,11 26,14 29,14.5 26.5,16.5 27,19.5 24.5,18 22,19.5 22.5,16.5 20,14.5 23,14" fill="#ffffff" />
          </g>
        );
      case 'm_aegis':
        return (
          <g>
            <polygon points="18,4.5 30,11.2 30,24.8 18,31.5 6,24.8 6,11.2" fill={gBg} stroke={pal.mid} strokeWidth="2.6" />
            <polygon points="18,9.5 24.5,18 18,26.5 11.5,18" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="2.6" fill="#ffffff" />
          </g>
        );
      case 'm_sand':
        return (
          <g>
            <circle cx="18" cy="18" r="12" fill={gBg} stroke={pal.mid} strokeWidth="2.2" />
            <path d="M18 7 C25 7, 29 13, 27.5 20 C26 26, 19 29, 13 26.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <circle cx="18" cy="18" r="5" fill="#060913" stroke={pal.mid} strokeWidth="2.2" />
          </g>
        );
      case 'm_singularity':
        return (
          <g>
            <circle cx="18" cy="18" r="6" fill={gMain} {...strokeOpts} />
            <ellipse cx="18" cy="18" rx="14" ry="5" transform="rotate(-28 18 18)" stroke={pal.accent} strokeWidth="2.5" fill="none" />
            <ellipse cx="18" cy="18" rx="14" ry="5" transform="rotate(28 18 18)" stroke={pal.mid} strokeWidth="2.2" fill="none" />
          </g>
        );
      case 'm_chronos':
        return (
          <g>
            <circle cx="18" cy="18" r="12.5" fill={gBg} stroke={pal.accent} strokeWidth="2.2" />
            <path d="M12 8.5 H24 L18 18 L24 27.5 H12 L18 18 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'm_cosmic_core':
        return (
          <g>
            <ellipse cx="18" cy="18" rx="13" ry="5.2" transform="rotate(42 18 18)" stroke={pal.accent} strokeWidth="2.4" fill="none" />
            <ellipse cx="18" cy="18" rx="13" ry="5.2" transform="rotate(-42 18 18)" stroke={pal.mid} strokeWidth="2.4" fill="none" />
            <circle cx="18" cy="18" r="5.2" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="2" fill="#ffffff" />
          </g>
        );
      case 'm_rift':
        return (
          <g>
            <polygon points="18,4 24.5,18 18,32 11.5,18" fill={gMain} {...strokeOpts} />
            <path d="M6 21 L30 14" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'm_star_blessing':
        return (
          <g>
            <path d="M18 4.5 L21.5 14 L31 16.5 L21.5 19 L18 28.5 L14.5 19 L5 16.5 L14.5 14 Z" fill={gMain} {...strokeOpts} />
            <circle cx="9.5" cy="27.5" r="2.8" fill={pal.accent} stroke="#060913" strokeWidth="1.4" />
            <circle cx="26.5" cy="26.5" r="2.8" fill={pal.accent} stroke="#060913" strokeWidth="1.4" />
          </g>
        );
      case 'm_storm':
        return (
          <g>
            <path d="M9.5 16.5 C6.5 16.5, 5.5 11.5, 9.5 10.5 C10.8 6, 17 5, 20.2 8.2 C24.5 7.2, 29.5 10.5, 27.5 16.5 Z" fill={gSteel} {...strokeOpts} />
            <polygon points="15,17 10.5,24.5 15.5,24.5 12.5,32 21,22 16,22" fill={gMain} {...strokeOpts} />
            <polygon points="24,17 20,23.5 24,23.5 22,30 28.5,21.5 24,21.5" fill={pal.accent} {...strokeOpts} />
          </g>
        );
      case 'm_meteor':
        return (
          <g>
            <path d="M7 9 L20 22 M13 5.5 L25 17.5 M5.5 15 L17 26.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="23.5" cy="23.5" r="7.5" fill={gMain} {...strokeOpts} />
            <circle cx="22" cy="22" r="2.6" fill="#ffffff" />
          </g>
        );
      case 'm_soul_siphon':
        return (
          <g>
            <circle cx="18" cy="18" r="8" fill={gMain} {...strokeOpts} />
            <path d="M6.5 9.5 C10 10.5, 12 12.5, 13.5 15.5 M29.5 9.5 C26 10.5, 24 12.5, 22.5 15.5 M7.5 27.5 C10.5 25.5, 12.5 23.5, 13.5 20.5 M28.5 27.5 C25.5 25.5, 23.5 23.5, 22.5 20.5" stroke={pal.accent} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <circle cx="18" cy="18" r="3" fill="#ffffff" />
          </g>
        );
      case 'm_dragon':
        return (
          <g>
            <path d="M8.5 26 C5.5 16.5, 11 8, 21 7.5 C28 7.5, 31 14, 26.5 20.5 C22.5 26, 14 24.5, 15.5 17.5" stroke={pal.mid} strokeWidth="4.2" strokeLinecap="round" fill="none" />
            <polygon points="26,6.5 31.5,13 23,13" fill={gMain} {...strokeOpts} />
            <circle cx="21.5" cy="11.2" r="1.8" fill="#ffffff" />
          </g>
        );
      case 'm_sword':
        return (
          <g>
            <polygon points="18,4 22.5,27 18,32 13.5,27" fill={gMain} {...strokeOpts} />
            <path d="M18 6 V29" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
            <ellipse cx="18" cy="29.5" rx="11" ry="2.8" stroke={pal.accent} strokeWidth="2.2" fill="none" />
          </g>
        );
      case 'm_ether_avatar':
        return (
          <g>
            <path d="M9.5 10.5 L13.5 5.5 L18 8.8 L22.5 5.5 L26.5 10.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="18" cy="20" r="9.5" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <path d="M11.5 20 C14.5 16, 21.5 16, 24.5 20 C21.5 24, 14.5 24, 11.5 20 Z" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="20" r="2.2" fill="#ffffff" />
          </g>
        );
      case 'm_genesis':
        return (
          <g>
            <circle cx="18" cy="18" r="10.5" stroke={pal.accent} strokeWidth="2.2" fill="none" />
            <path d="M18 3.5 L21 14.5 L32 18 L21 21.5 L18 32.5 L15 21.5 L4 18 L15 14.5 Z" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="2.8" fill="#ffffff" />
          </g>
        );
      case 'm_omniscience':
        return (
          <g>
            <circle cx="18" cy="18" r="12.5" fill={gBg} stroke={pal.accent} strokeWidth="2.2" />
            <path d="M8.5 18 C12.5 11.5, 23.5 11.5, 27.5 18 C23.5 24.5, 12.5 24.5, 8.5 18 Z" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="3.4" fill="#ffffff" stroke="#060913" strokeWidth="1.2" />
          </g>
        );
      case 'm_eternity':
        return (
          <g>
            <circle cx="18" cy="18" r="12.5" stroke={pal.accent} strokeWidth="2.2" fill="none" />
            <polygon points="18,4.5 27.5,18 18,31.5 8.5,18" fill={gMain} {...strokeOpts} />
            <path d="M11.5 18 C11.5 14.5, 15.5 14.5, 18 18 C20.5 21.5, 24.5 21.5, 24.5 18" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </g>
        );

      // ==================== ASSASSIN (30 SKILLS) ====================
      case 'a_arc':
        return (
          <g>
            <path d="M6.5 24.5 C11 10, 21.5 7, 30 11 C23 14, 15.5 18.5, 11 27.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M9.5 27.5 L28 8.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'a_dash':
        return (
          <g>
            <path d="M4.5 12 H15.5 M3.5 18 H19 M7 24 H15" stroke={pal.accent} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="17.5,8.5 31.5,18 17.5,27.5 22,18" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_gale':
        return (
          <g>
            <path d="M18 4.5 L21.5 14.5 L31.5 18 L21.5 21.5 L18 31.5 L14.5 21.5 L4.5 18 L14.5 14.5 Z" fill={gMain} {...strokeOpts} />
            <circle cx="18" cy="18" r="3" fill="#060913" stroke="#ffffff" strokeWidth="1.4" />
          </g>
        );
      case 'a_nova':
        return (
          <g>
            <circle cx="18" cy="20.5" r="8.5" fill={gMain} {...strokeOpts} />
            <path d="M18 11.5 V6.5 M13.5 9.5 L18 6 L22.5 9.5 M10 20 L5.5 16.5 M26 20 L30.5 16.5" stroke={pal.accent} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M14.8 17.5 L21.2 23.5 M21.2 17.5 L14.8 23.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      case 'a_stone':
        return (
          <g>
            <path d="M18 5.5 C11.5 9.5, 8.5 17, 8.5 28 L14 24.5 L18 29 L22 24.5 L27.5 28 C27.5 17, 24.5 9.5, 18 5.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M13 17 L16.2 18.5 M23 17 L19.8 18.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      case 'a_lance':
        return (
          <g>
            <polygon points="7,26 27.5,6.5 23.5,16 11,28.5" fill={gMain} {...strokeOpts} />
            <polygon points="12.5,30 30.5,12.5 26.5,21 16,31" fill={gSteel} {...strokeOpts} />
          </g>
        );
      case 'a_flurry':
        return (
          <g>
            <path d="M6.5 28 L27.5 7" stroke={pal.from} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M8.5 10 L29.5 26" stroke={pal.mid} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M5.5 18.5 L30.5 17.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'a_bolt':
        return (
          <g>
            <polygon points="21,4 10,19 17.5,19 14,32 27.5,15.5 19.5,15.5" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_shadow_step':
        return (
          <g>
            <path d="M5.5 18 C10.5 11, 25.5 11, 30.5 18 C25.5 25, 10.5 25, 5.5 18 Z" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <polygon points="18,12 21,18 18,24 15,18" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_heal':
        return (
          <g>
            <circle cx="18" cy="18" r="12" fill={gBg} stroke={pal.mid} strokeWidth="2.6" />
            <path d="M7.5 18 H13 L15.5 11.5 L19.5 24.5 L22 18 H28.5" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );
      case 'a_blood_lotus':
        return (
          <g>
            <path d="M18 5.5 C13.5 13, 13.5 21.5, 18 26.5 C22.5 21.5, 22.5 13, 18 5.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M18 26.5 C10.5 23.5, 7.5 16, 7.5 9.5 C13 13, 15 18, 18 26.5 Z" fill={pal.mid} {...strokeOpts} />
            <path d="M18 26.5 C25.5 23.5, 28.5 16, 28.5 9.5 C23 13, 21 18, 18 26.5 Z" fill={pal.mid} {...strokeOpts} />
            <path d="M8 29.5 H28" stroke={pal.accent} strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'a_tidal':
        return (
          <g>
            <path d="M8.5 11 C15 5.5, 25.5 8, 28.5 16.5 C22 14, 15 15, 11 20.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M27.5 25 C21 30.5, 10.5 28, 7.5 19.5 C14 22, 21 21, 25 15.5 Z" fill={gSteel} {...strokeOpts} />
          </g>
        );
      case 'a_lethal_edge':
        return (
          <g>
            <path d="M8.5 28.5 L27.5 6.5 L23.5 19.5 L13.5 23.5 Z" fill={gSteel} {...strokeOpts} />
            <path d="M6.5 22 L14 29.5" stroke={pal.mid} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M26 20 C29 24, 29 28, 26 30 C23 28, 23 24, 26 20 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_lunar':
        return (
          <g>
            <path
              d="M23.5 6.5 C13 8.5, 8.5 18, 12.5 26 C16.5 30.5, 25 30.5, 29 25.5 C22 26.5, 17 21.5, 18 14.5 C19 10.5, 21 8, 23.5 6.5 Z"
              fill={gMain}
              {...strokeOpts}
            />
            <path d="M7 25.5 L27 10.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'a_aegis':
        return (
          <g>
            <circle cx="18" cy="18" r="12.5" fill={gBg} stroke={pal.accent} strokeWidth="2.2" />
            <circle cx="18" cy="12" r="4.2" fill={gMain} {...strokeOpts} />
            <path d="M9.5 29 C9.5 21, 13.5 18, 18 18 C22.5 18, 26.5 21, 26.5 29 Z" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_sand':
        return (
          <g>
            <ellipse cx="18" cy="10.5" rx="11.5" ry="3.8" fill={gMain} {...strokeOpts} />
            <ellipse cx="18" cy="18" rx="8.5" ry="3.2" fill={gSteel} {...strokeOpts} />
            <ellipse cx="18" cy="25" rx="5.5" ry="2.4" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_eclipse':
        return (
          <g>
            <circle cx="18" cy="18" r="10.5" fill="#060913" stroke={pal.mid} strokeWidth="2.4" />
            <path d="M21.5 8 C13 10, 11 22, 20 28 C16 23, 17 13, 21.5 8 Z" fill={gMain} />
            <path d="M6.5 28.5 L29.5 7.5" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      case 'a_phantom':
        return (
          <g>
            <path d="M6.5 27 L20.5 7 L18.5 19 L10.5 23 Z" fill={pal.to} opacity="0.75" {...strokeOpts} />
            <path d="M11.5 29 L25.5 9 L23.5 21 L15.5 25 Z" fill={gMain} {...strokeOpts} />
            <path d="M17.5 30.5 L30 12.5 L28 23.5 L21 27 Z" fill={gSteel} {...strokeOpts} />
          </g>
        );
      case 'a_void_reflex':
        return (
          <g>
            <path d="M5 18 C10 10.5, 26 10.5, 31 18 C26 25.5, 10 25.5, 5 18 Z" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <circle cx="18" cy="18" r="4.6" fill={gMain} {...strokeOpts} />
            <polygon points="18,14 19.6,18 18,22 16.4,18" fill="#ffffff" />
          </g>
        );
      case 'a_rift':
        return (
          <g>
            <polygon points="18,5 23,18 18,31 13,18" fill={gMain} {...strokeOpts} />
            <path d="M7.5 27.5 L28.5 8.5" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      case 'a_crimson_frenzy':
        return (
          <g>
            <path d="M18 5 C24.5 10, 29.5 15.5, 27 23.5 C25 27.5, 21.5 30, 18 30.5 C14.5 30, 11 27.5, 9 23.5 C6.5 15.5, 11.5 10, 18 5 Z" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <path d="M10 28.5 L26 9.5 M26 28.5 L10 9.5" stroke={gMain} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'a_storm':
        return (
          <g>
            <path d="M9.5 16.5 C6.5 16.5, 5.5 11.5, 9.5 10.5 C10.8 6, 17 5, 20.2 8.2 C24.5 7.2, 29.5 10.5, 27.5 16.5 Z" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <polygon points="15,17 10.5,24.5 15.5,24.5 12.5,32 21,22 16,22" fill={gMain} {...strokeOpts} />
            <polygon points="24,17 20,23.5 24,23.5 22,30 28.5,21.5 24,21.5" fill={pal.accent} {...strokeOpts} />
          </g>
        );
      case 'a_volc':
        return (
          <g>
            <polygon points="6,30 13.5,14.5 22.5,14.5 30,30" fill={gMain} {...strokeOpts} />
            <path d="M18 13.5 V5 M13.5 12.5 L9.5 7 M22.5 12.5 L26.5 7" stroke={pal.accent} strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      case 'a_soul_harvest':
        return (
          <g>
            <path d="M8.5 30 L24 8.5" stroke={pal.accent} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M24.5 8.5 C15.5 5.5, 8.5 9, 5.5 16.5 C12 13, 18.5 13, 22.5 16.5 Z" fill={gMain} {...strokeOpts} />
            <circle cx="26.5" cy="24.5" r="3.6" fill={pal.mid} stroke="#060913" strokeWidth="1.8" />
          </g>
        );
      case 'a_dragon':
        return (
          <g>
            <path d="M8.5 26 C5.5 16.5, 11 8, 21 7.5 C28 7.5, 31 14, 26.5 20.5 C22.5 26, 14 24.5, 15.5 17.5" stroke={pal.mid} strokeWidth="4.2" strokeLinecap="round" fill="none" />
            <polygon points="26,6.5 31.5,13 23,13" fill={gMain} {...strokeOpts} />
            <circle cx="21.5" cy="11.2" r="1.8" fill="#ffffff" />
          </g>
        );
      case 'a_sword':
        return (
          <g>
            <polygon points="18,4 22.8,15.5 18,28.5 13.2,15.5" fill={gMain} {...strokeOpts} />
            <path d="M10.5 26.5 H25.5" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'a_void_shroud':
        return (
          <g>
            <path d="M18 4.5 C10.5 9, 7.5 17.5, 6.5 30 L12.5 26.5 L18 31 L23.5 26.5 L29.5 30 C28.5 17.5, 25.5 9, 18 4.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M13 16 L16.2 17.8 M23 16 L19.8 17.8" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      case 'a_oblivion':
        return (
          <g>
            <polygon points="18,4.5 29.5,11 29.5,25 18,31.5 6.5,25 6.5,11" fill={gBg} stroke={pal.mid} strokeWidth="2.4" />
            <path d="M8.5 11 L27.5 25 M27.5 11 L8.5 25 M18 5.5 V30.5" stroke={pal.accent} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="18" cy="18" r="3.4" fill={gMain} {...strokeOpts} />
          </g>
        );
      case 'a_nightmare':
        return (
          <g>
            <path d="M8.5 10 C8.5 5.5, 13 7.5, 15 11.5 H21 C23 7.5, 27.5 5.5, 27.5 10 V21.5 C27.5 27, 22.5 30.5, 18 31.5 C13.5 30.5, 8.5 27, 8.5 21.5 Z" fill={gMain} {...strokeOpts} />
            <path d="M12.5 17.5 L16 19.5 M23.5 17.5 L20 19.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M14.5 24.8 H21.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      case 'a_eternity':
        return (
          <g>
            <circle cx="18" cy="18" r="12" stroke={pal.accent} strokeWidth="2.2" fill="none" />
            <path d="M8 29 L28 7 M28 29 L8 7" stroke={gMain} strokeWidth="3.2" strokeLinecap="round" />
            <polygon points="18,13 21.2,18 18,23 14.8,18" fill="#ffffff" stroke="#060913" strokeWidth="1.2" />
          </g>
        );

      default:
        break;
    }

    // Fallback silhouettes by skill.t (`fallback`) & classId
    switch (fallback) {
      case 'stone':
      case 'aegis':
        if (classId === 'swordsman') {
          return renderKiteShield(gWarm, gMain, '#ffffff');
        }
        return (
          <polygon
            points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5"
            fill={gMain}
            {...strokeOpts}
          />
        );
      case 'arc':
      case 'sword':
        if (classId === 'mage') {
          return <circle cx="18" cy="18" r="9.5" fill={gMain} {...strokeOpts} />;
        }
        if (classId === 'assassin') {
          return <polygon points="18,4 22.5,15.5 18,28.5 13.5,15.5" fill={gMain} {...strokeOpts} />;
        }
        return renderSwordDiagonal(gMain, gWarm);
      default:
        return (
          <polygon
            points="18,4.5 22,14 31.5,18 22,22 18,31.5 14,22 4.5,18 14,14"
            fill={gMain}
            {...strokeOpts}
          />
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-label={skill.n}
      style={{ filter: `drop-shadow(0 0 4px ${pal.glow})` }}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`sk-main-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.from} />
          <stop offset="48%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.to} />
        </linearGradient>
        <linearGradient id={`sk-warm-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`sk-steel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <radialGradient id={`sk-bg-${uid}`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={pal.mid} stopOpacity="0.34" />
          <stop offset="100%" stopColor={pal.dark} stopOpacity="0.88" />
        </radialGradient>
      </defs>
      {renderCategoryCue()}
      {renderArtwork()}
    </svg>
  );
};
