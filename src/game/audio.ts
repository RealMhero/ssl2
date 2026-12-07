import { ClassId } from './types';

let AC: AudioContext | null = null;
let masterG: GainNode | null = null;
let reverbN: ConvolverNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let sfxOn = true;
const SFX_VOL_KEY = 'ssl_sfx_vol';
const BGM_VOL_KEY = 'ssl_bgm_vol';

function readStoredVolume(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Math.round(Number(raw));
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredVolume(key: string, val: number) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(Math.max(0, Math.min(100, Math.round(val)))));
  } catch {
    // ignore storage errors
  }
}

let sfxVol = readStoredVolume(SFX_VOL_KEY, 80);
let bgmVol = readStoredVolume(BGM_VOL_KEY, 40);

function applyMasterGain() {
  if (!masterG) return;
  masterG.gain.value = sfxOn && sfxVol > 0 ? (sfxVol / 100) * 0.95 : 0;
}

export const WORLD_BGM_VIDEO_ID = 'ndAdjHLVWvk';
export const DUNGEON_BGM_VIDEO_ID = 'OmEU68u2DEE';

interface YTPlayerLike {
  playVideo?: () => void;
  pauseVideo?: () => void;
  mute?: () => void;
  unMute?: () => void;
  setVolume?: (v: number) => void;
  loadVideoById?: (opts: { videoId: string; startSeconds?: number }) => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getPlayerState?: () => number;
  getVideoData?: () => { video_id?: string };
}

interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerLike }) => void;
        onStateChange?: (ev: { target: YTPlayerLike; data: number }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerLike;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytPlayer: YTPlayerLike | null = null;
let ytReady = false;
let ytCreating = false;
let ytScriptRequested = false;
let desiredVideoId: string | null = null;
let activeVideoId: string | null = null;
let bgmActiveCheck: (() => boolean) | null = null;
let bgmKeepAliveTimer: number | null = null;
let gestureHooked = false;

function ensureYtContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('ssl-bgm-yt-host');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ssl-bgm-yt-host';
    el.setAttribute('aria-hidden', 'true');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.style.top = '-9999px';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    el.style.overflow = 'hidden';
    document.body.appendChild(el);
  }
  return el;
}

function syncYtPlayerState() {
  if (!ytPlayer || !ytReady) return;
  try {
    if (!desiredVideoId || !sfxOn || bgmVol <= 0 || (typeof document !== 'undefined' && document.hidden)) {
      ytPlayer.mute?.();
      ytPlayer.pauseVideo?.();
      return;
    }
    if (bgmActiveCheck && !bgmActiveCheck()) {
      ytPlayer.pauseVideo?.();
      return;
    }
    ytPlayer.setVolume?.(Math.max(0, Math.min(100, Math.round(bgmVol))));
    ytPlayer.unMute?.();
    if (activeVideoId !== desiredVideoId) {
      activeVideoId = desiredVideoId;
      ytPlayer.loadVideoById?.({ videoId: desiredVideoId, startSeconds: 0 });
    } else {
      const state = ytPlayer.getPlayerState?.();
      if (state !== 1 && state !== 3) {
        ytPlayer.playVideo?.();
      }
    }
  } catch {
    // ignore YT bridge errors in restricted sandboxes
  }
}

function hookGestureUnlock() {
  if (gestureHooked || typeof window === 'undefined') return;
  gestureHooked = true;
  const onGesture = () => {
    audioInit();
    if (desiredVideoId && sfxOn && bgmVol > 0) {
      ensureYtPlayer(desiredVideoId);
      syncYtPlayerState();
    }
  };
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
  document.addEventListener('visibilitychange', () => {
    syncYtPlayerState();
  });
}

function createYtPlayerNow(initialVideoId: string) {
  if (ytPlayer || ytCreating || typeof window === 'undefined' || !window.YT?.Player) return;
  const host = ensureYtContainer();
  if (!host) return;
  ytCreating = true;
  activeVideoId = initialVideoId;
  try {
    ytPlayer = new window.YT.Player(host, {
      height: 1,
      width: 1,
      videoId: initialVideoId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        enablejsapi: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: (ev) => {
          ytReady = true;
          ytCreating = false;
          ytPlayer = ev.target;
          syncYtPlayerState();
        },
        onStateChange: (ev) => {
          // 0 = ENDED -> force instant loop replay of the currently active track
          if (ev.data === 0 && desiredVideoId && sfxOn && bgmVol > 0 && !document.hidden) {
            try {
              if (activeVideoId !== desiredVideoId) {
                activeVideoId = desiredVideoId;
                ev.target.loadVideoById?.({ videoId: desiredVideoId, startSeconds: 0 });
              } else {
                ev.target.seekTo?.(0, true);
                ev.target.playVideo?.();
              }
            } catch {
              // ignore
            }
          }
        },
        onError: () => {
          ytCreating = false;
        },
      },
    });
  } catch {
    ytCreating = false;
  }
}

function ensureYtPlayer(videoId: string) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  hookGestureUnlock();
  if (ytPlayer) return;
  if (window.YT?.Player) {
    createYtPlayerNow(videoId);
    return;
  }
  if (!ytScriptRequested) {
    ytScriptRequested = true;
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // ignore
      }
      if (desiredVideoId) {
        createYtPlayerNow(desiredVideoId);
      }
    };
    if (!document.getElementById('ssl-yt-iframe-api')) {
      const s = document.createElement('script');
      s.id = 'ssl-yt-iframe-api';
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  }
}

export function isSfxEnabled(): boolean {
  return sfxOn;
}

export function setSfxEnabled(enabled: boolean) {
  sfxOn = enabled;
  applyMasterGain();
  syncYtPlayerState();
}

export function getSfxVolume(): number {
  return sfxVol;
}

export function setSfxVolume(pct: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  sfxVol = clamped;
  writeStoredVolume(SFX_VOL_KEY, clamped);
  if (clamped > 0 && !sfxOn) {
    sfxOn = true;
  }
  audioInit();
  applyMasterGain();
  return sfxVol;
}

export function getBgmVolume(): number {
  return bgmVol;
}

export function setBgmVolume(pct: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  bgmVol = clamped;
  writeStoredVolume(BGM_VOL_KEY, clamped);
  if (clamped > 0 && !sfxOn) {
    sfxOn = true;
    applyMasterGain();
  }
  if (desiredVideoId && clamped > 0) {
    ensureYtPlayer(desiredVideoId);
  }
  syncYtPlayerState();
  return bgmVol;
}

export function audioInit() {
  hookGestureUnlock();
  if (AC) {
    if (AC.state === 'suspended') AC.resume().catch(() => {});
    return;
  }
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    AC = new Ctx();
    masterG = AC.createGain();
    applyMasterGain();
    const comp = AC.createDynamicsCompressor();
    masterG.connect(comp);
    comp.connect(AC.destination);

    const len = Math.floor(AC.sampleRate * 1.6);
    const ir = AC.createBuffer(2, len, AC.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let k = 0; k < len; k++) {
        d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / len, 2.8);
      }
    }
    reverbN = AC.createConvolver();
    reverbN.buffer = ir;
    const rg = AC.createGain();
    rg.gain.value = 0.28;
    reverbN.connect(rg);
    rg.connect(masterG);

    noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
  } catch {
    AC = null;
  }
}

export function toggleSound(): boolean {
  sfxOn = !sfxOn;
  applyMasterGain();
  audioInit();
  if (desiredVideoId && sfxOn && bgmVol > 0) ensureYtPlayer(desiredVideoId);
  syncYtPlayerState();
  return sfxOn;
}

export function tone(f: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0) {
  if (!AC || !masterG || !reverbN || !sfxOn || sfxVol <= 0) return;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator();
  const g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(masterG);
  g.connect(reverbN);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function noiseHit(
  dur: number,
  f0: number,
  f1: number,
  vol: number,
  ft: BiquadFilterType = 'bandpass',
  delay = 0
) {
  if (!AC || !masterG || !reverbN || !noiseBuf || !sfxOn || sfxVol <= 0) return;
  const t = AC.currentTime + delay;
  const s = AC.createBufferSource();
  const fl = AC.createBiquadFilter();
  const g = AC.createGain();
  s.buffer = noiseBuf;
  fl.type = ft;
  fl.Q.value = 1.2;
  fl.frequency.setValueAtTime(f0, t);
  fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl);
  fl.connect(g);
  g.connect(masterG);
  g.connect(reverbN);
  s.start(t, Math.random() * 0.7);
  s.stop(t + dur + 0.05);
}

export function sfx(name: string, classId?: ClassId) {
  if (!AC || !sfxOn || sfxVol <= 0) return;
  switch (name) {
    case 'swing':
      if (classId === 'mage') {
        // Ethereal arcane cast shimmer (no steel blade whoosh)
        tone(660, 0.2, 'sine', 0.12, 1320);
        tone(990, 0.16, 'triangle', 0.075, 1650, 0.03);
        noiseHit(0.18, 2200, 4400, 0.11, 'bandpass');
      } else if (classId === 'assassin') {
        // Rapid twin-dagger steel slices
        noiseHit(0.1, 2600, 5400, 0.22, 'highpass');
        tone(920, 0.07, 'triangle', 0.07, 1480);
        noiseHit(0.1, 3000, 5800, 0.18, 'highpass', 0.065);
      } else {
        // Swordsman heavy steel sword cleave
        noiseHit(0.22, 420, 2400, 0.24, 'bandpass');
        tone(340, 0.12, 'sawtooth', 0.065, 170);
        tone(1120, 0.14, 'triangle', 0.05, 760, 0.02);
      }
      break;
    case 'hit':
      if (classId === 'mage') {
        // Arcane mana pulse impact + crystal chime
        tone(250, 0.15, 'sine', 0.15, 95);
        tone(1046, 0.14, 'triangle', 0.08, 1568);
        noiseHit(0.12, 1400, 2800, 0.14, 'bandpass');
      } else if (classId === 'assassin') {
        // Sharp twin-dagger puncture snap
        noiseHit(0.11, 2400, 700, 0.24, 'bandpass');
        tone(680, 0.09, 'triangle', 0.09, 260);
      } else {
        // Swordsman heavy steel blade clash
        noiseHit(0.16, 1700, 280, 0.3, 'lowpass');
        tone(145, 0.15, 'square', 0.12, 52);
        tone(880, 0.11, 'triangle', 0.06, 540);
      }
      break;
    case 'crit':
      if (classId === 'mage') {
        // Resonant astral burst + deep arcane pulse
        tone(140, 0.24, 'sine', 0.2, 46);
        [1046.5, 1318.5, 1975.5].forEach((f, idx) => tone(f, 0.22, 'sine', 0.08, f * 1.15, idx * 0.025));
        noiseHit(0.18, 2200, 4800, 0.16, 'bandpass');
      } else if (classId === 'assassin') {
        // Razor lethal cross-slice crit
        noiseHit(0.16, 3600, 850, 0.3, 'bandpass');
        tone(1420, 0.14, 'sawtooth', 0.09, 480);
        tone(2100, 0.12, 'triangle', 0.08, 2800, 0.03);
      } else {
        // Swordsman crushing greatsword cleave crit
        noiseHit(0.22, 2800, 260, 0.36, 'lowpass');
        tone(185, 0.22, 'sawtooth', 0.16, 42);
        tone(1320, 0.2, 'triangle', 0.1, 880);
      }
      break;
    case 'hurt':
      tone(110, 0.25, 'sawtooth', 0.2, 55);
      noiseHit(0.2, 900, 150, 0.25, 'lowpass');
      break;
    case 'kill':
      tone(260, 0.25, 'triangle', 0.12, 90);
      noiseHit(0.3, 1200, 120, 0.2, 'lowpass');
      break;
    case 'boss':
      tone(90, 1.1, 'sawtooth', 0.3, 35);
      tone(60, 1.2, 'square', 0.18, 30);
      noiseHit(0.9, 800, 60, 0.35, 'lowpass');
      break;
    case 'levelup':
      [523, 659, 784, 1047, 1319].forEach((f, k) => tone(f, 0.5, 'triangle', 0.16, 0, k * 0.09));
      break;
    case 'drop':
    case 'loot':
      tone(988, 0.12, 'sine', 0.12);
      tone(1319, 0.2, 'sine', 0.12, 0, 0.08);
      break;
    case 'enhance_ok':
      [587.3, 880, 1174.7].forEach((f, k) => tone(f, 0.32, 'triangle', 0.14, f * 1.04, k * 0.065));
      noiseHit(0.18, 3200, 5200, 0.12, 'highpass');
      break;
    case 'enhance_fail':
      tone(220, 0.28, 'sawtooth', 0.14, 110);
      noiseHit(0.24, 900, 180, 0.18, 'lowpass');
      break;
    case 'chest':
      [660, 880, 1100, 1320].forEach((f, k) => tone(f, 0.25, 'triangle', 0.13, 0, k * 0.06));
      noiseHit(0.25, 4000, 1500, 0.1, 'highpass');
      break;
    case 'potion':
      tone(300, 0.12, 'sine', 0.14, 600);
      tone(420, 0.12, 'sine', 0.14, 800, 0.09);
      tone(560, 0.15, 'sine', 0.12, 900, 0.18);
      break;
    case 'evade':
      noiseHit(0.25, 900, 3500, 0.2);
      break;
    case 'death':
      tone(330, 1.2, 'sawtooth', 0.2, 60);
      noiseHit(1, 1500, 80, 0.3, 'lowpass');
      break;
    case 'warp':
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
        tone(f, 0.65, 'triangle', 0.13, f * 1.12, idx * 0.085)
      );
      noiseHit(0.9, 600, 3400, 0.2, 'bandpass', 0.05);
      tone(220, 0.9, 'sine', 0.15, 440, 0.85);
      break;
    case 'countdown':
      tone(660, 0.14, 'triangle', 0.16, 698);
      break;
    case 'dungeon_start':
      tone(85, 0.45, 'sine', 0.34, 38);
      noiseHit(0.35, 1200, 180, 0.28, 'lowpass');
      [293.66, 440, 587.33, 880].forEach((f, idx) =>
        tone(f, 0.55, 'sawtooth', 0.075, f * 1.01, idx * 0.055)
      );
      break;
  }
}

export function skillSfx(k: string, classId?: ClassId) {
  if (!AC || !sfxOn || sfxVol <= 0) return;
  const isMage = classId === 'mage';
  const isAssn = classId === 'assassin';

  if (isMage) {
    // Pure arcane / elemental / cosmic casting & crystal impacts (no sword clangs)
    if (k === 'flurry') {
      // Ice Star Seal Meteor invocation + 6 crystalline falling star seal chimes
      tone(880, 0.32, 'sine', 0.13, 1760);
      tone(1318.5, 0.28, 'triangle', 0.09, 2093, 0.04);
      const starNotes = [1568, 1760, 1975.5, 2093, 2349.3, 2637];
      starNotes.forEach((f, idx) => {
        const d = 0.2 + idx * 0.105;
        tone(f, 0.28, 'sine', 0.11, f * 0.96, d);
        tone(f * 0.5, 0.18, 'triangle', 0.08, 160, d);
        noiseHit(0.14, 4200, 1800, 0.12, 'highpass', d);
      });
      return;
    }
    if (k === 'frost' || k === 'm_lv30' || k === 'chain' || k === 'lunar') {
      [1174.7, 1568, 1976, 2349].forEach((f, idx) => tone(f, 0.48, 'sine', 0.1, f * 1.03, idx * 0.065));
      noiseHit(0.34, 4800, 1800, 0.14, 'highpass');
      tone(180, 0.35, 'sine', 0.16, 75, 0.08);
      return;
    }
    if (k === 'bolt' || k === 'storm') {
      tone(1280, 0.24, 'sine', 0.12, 240);
      tone(1920, 0.22, 'triangle', 0.09, 480, 0.05);
      noiseHit(0.28, 5200, 1400, 0.22, 'bandpass');
      tone(95, 0.45, 'sine', 0.22, 42, 0.08);
      return;
    }
    if (['heal', 'aegis', 'stone', 'm_blessing', 'm_avatar'].includes(k)) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => tone(f, 0.58, 'sine', 0.11, f * 1.02, idx * 0.075));
      noiseHit(0.25, 2400, 4800, 0.1, 'bandpass');
      return;
    }
    if (['nova', 'meteor', 'dragon', 'sword', 'imperium', 'eternity', 'valkyrie', 'tempest'].includes(k)) {
      [440, 659.25, 880, 1318.5].forEach((f, idx) => tone(f, 0.52, 'triangle', 0.09, f * 1.12, idx * 0.055));
      tone(82, 0.85, 'sine', 0.28, 34, 0.22);
      noiseHit(0.55, 2800, 520, 0.22, 'bandpass', 0.18);
      return;
    }
    // General Mage spell (arc, gale, dash, sand, rift)
    tone(587.3, 0.36, 'sine', 0.13, 1174.7);
    tone(880, 0.32, 'triangle', 0.09, 1568, 0.05);
    noiseHit(0.32, 1800, 4600, 0.15, 'bandpass');
    return;
  }

  if (isAssn) {
    // High-speed twin dagger slices, shadow zips & venom pops
    if (k === 'flurry' || k === 'a_lv30' || k === 'tempest' || k === 'valkyrie') {
      for (let i = 0; i < 4; i++) {
        noiseHit(0.11, 2600 + i * 350, 5600, 0.2, 'highpass', i * 0.075);
        tone(1080 + i * 120, 0.08, 'triangle', 0.07, 460, i * 0.075);
      }
      return;
    }
    if (['heal', 'aegis', 'stone', 'a_frenzy', 'a_shroud'].includes(k)) {
      noiseHit(0.25, 1400, 3800, 0.18, 'bandpass');
      [587.3, 880, 1174.7].forEach((f, idx) => tone(f, 0.38, 'triangle', 0.1, 0, idx * 0.065));
      return;
    }
    noiseHit(0.24, 2400, 5600, 0.26, 'highpass');
    tone(740, 0.18, 'sawtooth', 0.08, 220);
    if (['sword', 'imperium', 'eternity', 'dragon', 'volc'].includes(k)) {
      tone(75, 0.65, 'sine', 0.26, 32, 0.22);
      noiseHit(0.35, 3200, 600, 0.26, 'bandpass', 0.22);
    }
    return;
  }

  // Swordsman (Heavy steel sword cleaves, metallic blade chimes & earthshaker slams)
  if (['nova', 'meteor', 'volc', 'dragon', 'lance', 'solar', 's_lv30', 'imperium'].includes(k)) {
    noiseHit(0.62, 2600, 160, 0.34, 'lowpass');
    tone(125, 0.52, 'sawtooth', 0.14, 48);
    tone(940, 0.22, 'triangle', 0.08, 520);
    if (k !== 'nova' && k !== 'lance') tone(58, 0.95, 'sine', 0.28, 30, 0.1);
  } else if (k === 'bolt' || k === 'storm' || k === 'tempest') {
    noiseHit(0.14, 4200, 750, 0.34, 'bandpass');
    tone(1180, 0.22, 'sawtooth', 0.11, 140);
    noiseHit(0.5, 700, 90, 0.26, 'lowpass', 0.08);
  } else if (['heal', 'aegis', 's_banner', 's_immortal'].includes(k)) {
    [523, 659, 784, 988].forEach((f, idx) => tone(f, 0.62, 'triangle', 0.11, 0, idx * 0.08));
  } else if (k === 'stone') {
    tone(70, 0.5, 'sine', 0.35, 35);
    noiseHit(0.35, 500, 80, 0.3, 'lowpass');
  } else if (['gale', 'dash', 'tidal', 'sand', 'flurry', 'arc', 'valkyrie'].includes(k)) {
    noiseHit(0.42, 420, 2600, 0.26);
    tone(240, 0.28, 'sawtooth', 0.075, 420);
    tone(1020, 0.16, 'triangle', 0.06, 620, 0.04);
  } else {
    tone(360, 0.55, 'sawtooth', 0.1, 720);
    tone(980, 0.3, 'triangle', 0.08, 540, 0.05);
    noiseHit(0.45, 1800, 420, 0.2);
    if (k === 'sword' || k === 'eternity') {
      tone(44, 1.15, 'sine', 0.36, 26, 0.65);
      noiseHit(0.75, 1400, 65, 0.32, 'lowpass', 0.65);
    }
  }
}

export function stopAmbience() {
  desiredVideoId = null;
  bgmActiveCheck = null;
  if (bgmKeepAliveTimer !== null) {
    window.clearInterval(bgmKeepAliveTimer);
    bgmKeepAliveTimer = null;
  }
  if (ytPlayer && ytReady) {
    try {
      ytPlayer.pauseVideo?.();
    } catch {
      // ignore
    }
  }
}

function startYtBgm(videoId: string, isActiveFn: () => boolean) {
  desiredVideoId = videoId;
  bgmActiveCheck = isActiveFn;
  ensureYtPlayer(videoId);
  syncYtPlayerState();
  if (bgmKeepAliveTimer !== null) {
    window.clearInterval(bgmKeepAliveTimer);
  }
  bgmKeepAliveTimer = window.setInterval(() => {
    if (!desiredVideoId || !isActiveFn()) {
      stopAmbience();
      return;
    }
    if (sfxOn && bgmVol > 0 && !document.hidden) {
      syncYtPlayerState();
    }
  }, 2500);
}

export function startAmbience(_mi: number, isActiveFn: () => boolean) {
  startYtBgm(WORLD_BGM_VIDEO_ID, isActiveFn);
}

export function startDungeonMusic(isActiveFn: () => boolean) {
  startYtBgm(DUNGEON_BGM_VIDEO_ID, isActiveFn);
}
