import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterCreateScreen } from './components/CharacterCreateScreen';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { GameHud } from './components/GameHud';
import { ServerSelectScreen } from './components/ServerSelectScreen';
import { WebsitePortal } from './components/WebsitePortal';
import {
  BannedAccountError,
  fetchLeaderboardApi,
  fetchWorldRuntimeApi,
  fetchWorldServersApi,
  updateAccountPreferencesApi,
} from './game/api';
import { ADMIN_GOOGLE_EMAIL, MAX_CHARACTER_SLOTS, SERVER_DEFINITIONS } from './game/constants';
import {
  deleteCharacterSlot,
  getActiveLegacyMember,
  legacyAuth,
  loadAndSyncAccountSlots,
  loginLegacyAccount,
  logoutLegacyAccount,
  mergeLeaderboards,
  mergeOnlineLists,
  pullLegacyAccountByCredentials,
  registerLegacyAccount,
  saveAccountPreferences,
  saveCharacterSlot,
  wipeOwnFirestoreCharacterSlots,
} from './game/firebase';
import { sanitizeUsername } from './game/stats';
import {
  LeaderboardEntry,
  OnlinePlayerSummary,
  PlayerData,
  RuntimeServerConfigMap,
  ServerConfig,
  ServerId,
  ServerSnapshot,
} from './game/types';
import { worldSocket } from './game/worldSocket';
import { enterGameFullscreen } from './lib/fullscreen';
import {
  auth,
  ensureFirestoreServersSeeded,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
  subscribeFirestoreLeaderboard,
  subscribeFirestoreServerOnline,
  subscribeFirestoreServers,
} from './lib/firebase';

type AppScreen = 'portal' | 'server' | 'select' | 'create' | 'game';

export default function App() {
  const [uid, setUid] = useState<string>('');
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [accountName, setAccountName] = useState<string>('นักผจญภัย');
  const [slots, setSlots] = useState<(PlayerData | null)[]>([null, null, null]);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [createSlotIndex, setCreateSlotIndex] = useState<number>(0);

  const [screen, setScreen] = useState<AppScreen>('portal');
  const [serverId, setServerId] = useState<ServerId>('SL-1');

  const [firestoreServerConfigs, setFirestoreServerConfigs] =
    useState<ServerConfig[]>(SERVER_DEFINITIONS);
  const [fsSl1Online, setFsSl1Online] = useState<OnlinePlayerSummary[]>([]);
  const [fsSl2Online, setFsSl2Online] = useState<OnlinePlayerSummary[]>([]);
  const [wsSl1Online, setWsSl1Online] = useState<OnlinePlayerSummary[]>([]);
  const [wsSl2Online, setWsSl2Online] = useState<OnlinePlayerSummary[]>([]);
  const [httpServers, setHttpServers] = useState<ServerSnapshot[]>([]);
  const [runtimeMultipliers, setRuntimeMultipliers] = useState<RuntimeServerConfigMap | null>(null);
  const [banNotice, setBanNotice] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [isAdminGoogle, setIsAdminGoogle] = useState<boolean>(false);

  const [sqlLeaderboard, setSqlLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [fsLeaderboard, setFsLeaderboard] = useState<LeaderboardEntry[]>([]);

  const goServerOnAuthRef = useRef<boolean>(false);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const entries = await fetchLeaderboardApi();
      setSqlLeaderboard(entries);
    } catch {
      // Keep existing cache if transient failure
    }
  }, []);

  const refreshWorldServers = useCallback(async () => {
    try {
      const [list, runtime] = await Promise.all([
        fetchWorldServersApi(),
        fetchWorldRuntimeApi().catch(() => null),
      ]);
      if (list.length > 0) setHttpServers(list);
      if (runtime?.multipliers) setRuntimeMultipliers(runtime.multipliers);
    } catch {
      // Fallback to Firebase/WebSocket streams
    }
  }, []);

  const persistPreferences = useCallback(
    (nextSlot: number, nextServer: ServerId, displayNameOverride?: string) => {
      if (uid) {
        saveAccountPreferences(uid, displayNameOverride || accountName, nextSlot, nextServer).catch(
          () => {}
        );
      }
      updateAccountPreferencesApi({ activeSlot: nextSlot, preferredServer: nextServer }).catch(
        () => {}
      );
    },
    [uid, accountName]
  );

  const hydrateSession = useCallback(async (userUid: string, rawName: string) => {
    const fallbackName = sanitizeUsername(rawName) || 'นักผจญภัย';
    setUid(userUid);
    setAccountName(fallbackName);
    setIsLoggedIn(true);

    try {
      const account = await loadAndSyncAccountSlots(userUid, fallbackName);
      setBanNotice(null);
      setAccountName(account.displayName || fallbackName);
      setSlots(account.slots);
      setActiveSlot(account.activeSlot);
      setServerId(account.preferredServer);
      if (goServerOnAuthRef.current) {
        goServerOnAuthRef.current = false;
        setScreen('server');
      }
    } catch (err) {
      if (err instanceof BannedAccountError) {
        goServerOnAuthRef.current = false;
        setBanNotice(err.reason);
        setIsLoggedIn(false);
        setUid('');
        setSlots([null, null, null]);
        setScreen('portal');
        await Promise.allSettled([signOutAccount(), logoutLegacyAccount()]);
        return;
      }
      setSlots([null, null, null]);
    }
  }, []);

  const uidRef = useRef(uid);
  uidRef.current = uid;
  const isLoggedInRef = useRef(isLoggedIn);
  isLoggedInRef.current = isLoggedIn;

  const handleServerReset = useCallback(
    (message: string) => {
      const curUid = uidRef.current;
      if (curUid) {
        wipeOwnFirestoreCharacterSlots(curUid).catch(() => {});
      }
      setSlots([null, null, null]);
      setActiveSlot(0);
      setResetNotice(message || 'เซิร์ฟเวอร์ถูกรีเซ็ตใหม่ทั้งหมดแล้ว');
      refreshLeaderboard();
      refreshWorldServers();
      setScreen(isLoggedInRef.current ? 'select' : 'portal');
    },
    [refreshLeaderboard, refreshWorldServers]
  );

  useEffect(() => {
    refreshLeaderboard();
    refreshWorldServers();
    const lbInterval = window.setInterval(refreshLeaderboard, 30000);
    const srvInterval = window.setInterval(refreshWorldServers, 20000);

    let lastAuthKey: string | null = null;
    const resolveActiveAuth = () => {
      const googleUser = auth.currentUser;
      const legacyUser = getActiveLegacyMember();
      const verifiedAdmin = Boolean(
        googleUser &&
          googleUser.email?.toLowerCase() === ADMIN_GOOGLE_EMAIL &&
          googleUser.emailVerified === true &&
          (!googleUser.providerData?.length ||
            googleUser.providerData.some((p) => p.providerId === 'google.com'))
      );
      setIsAdminGoogle(verifiedAdmin);

      if (googleUser) {
        const key = `google:${googleUser.uid}`;
        if (lastAuthKey === key) return;
        lastAuthKey = key;
        ensureFirestoreServersSeeded().catch(() => {});
        const emailPrefix = (googleUser.email || '').split('@')[0];
        hydrateSession(googleUser.uid, googleUser.displayName || emailPrefix);
        return;
      }
      if (legacyUser) {
        const key = `legacy:${legacyUser.uid}`;
        if (lastAuthKey === key) return;
        lastAuthKey = key;
        const emailPrefix = (legacyUser.email || '').split('@')[0].replace(/^u_/, '');
        hydrateSession(legacyUser.uid, legacyUser.displayName || emailPrefix);
        return;
      }
      if (lastAuthKey === 'none') return;
      lastAuthKey = 'none';
      setIsLoggedIn(false);
      setUid('');
      setSlots([null, null, null]);
      setScreen('portal');
    };

    const unsubGoogle = subscribeAuth(() => resolveActiveAuth());
    const unsubLegacy = legacyAuth.onAuthStateChanged(() => resolveActiveAuth());

    const unsubRoster = worldSocket.subscribeRoster((ws1, ws2) => {
      setWsSl1Online(ws1);
      setWsSl2Online(ws2);
    });
    const unsubRuntime = worldSocket.subscribeRuntime((runtime) => {
      if (runtime?.multipliers) {
        setRuntimeMultipliers(runtime.multipliers);
      }
    });
    const unsubServerReset = worldSocket.subscribeServerReset((message) => {
      handleServerReset(message);
    });

    const unsubFsServers = subscribeFirestoreServers((configs) => {
      if (configs.length > 0) setFirestoreServerConfigs(configs);
    });
    const unsubFsSl1 = subscribeFirestoreServerOnline('SL-1', setFsSl1Online);
    const unsubFsSl2 = subscribeFirestoreServerOnline('SL-2', setFsSl2Online);
    const unsubFsLb = subscribeFirestoreLeaderboard(setFsLeaderboard);

    return () => {
      window.clearInterval(lbInterval);
      window.clearInterval(srvInterval);
      unsubRoster();
      unsubRuntime();
      unsubServerReset();
      unsubFsServers();
      unsubFsSl1();
      unsubFsSl2();
      unsubFsLb();
      unsubGoogle();
      unsubLegacy();
    };
  }, [hydrateSession, refreshLeaderboard, refreshWorldServers, handleServerReset]);

  const handleLogin = useCallback(
    async (usernameOrEmail: string, password: string) => {
      goServerOnAuthRef.current = true;
      try {
        if (auth.currentUser) {
          await signOutAccount().catch(() => {});
        }
        const cred = await loginLegacyAccount(usernameOrEmail, password);
        const user = cred.user;
        if (user && !user.isAnonymous) {
          const name =
            sanitizeUsername(user.displayName || usernameOrEmail.split('@')[0]) || 'นักผจญภัย';
          await hydrateSession(user.uid, name);
        }
      } catch (err) {
        goServerOnAuthRef.current = false;
        throw err;
      }
    },
    [hydrateSession]
  );

  const handleRegister = useCallback(
    async (username: string, password: string) => {
      goServerOnAuthRef.current = true;
      try {
        if (auth.currentUser) {
          await signOutAccount().catch(() => {});
        }
        const cred = await registerLegacyAccount(username, password);
        const user = cred.user;
        if (user && !user.isAnonymous) {
          const cleanName = sanitizeUsername(username) || 'นักผจญภัย';
          await hydrateSession(user.uid, cleanName);
        }
      } catch (err) {
        goServerOnAuthRef.current = false;
        throw err;
      }
    },
    [hydrateSession]
  );

  const handleGoogleLogin = useCallback(async () => {
    goServerOnAuthRef.current = true;
    try {
      await logoutLegacyAccount().catch(() => {});
      const cred = await signInWithGoogle();
      const user = cred.user;
      if (user) {
        await ensureFirestoreServersSeeded().catch(() => {});
        const emailPrefix = (user.email || '').split('@')[0];
        await hydrateSession(user.uid, user.displayName || emailPrefix);
      }
    } catch (err) {
      goServerOnAuthRef.current = false;
      throw err;
    }
  }, [hydrateSession]);

  const handleLogout = useCallback(async () => {
    setScreen('portal');
    setIsLoggedIn(false);
    setSlots([null, null, null]);
    await Promise.allSettled([signOutAccount(), logoutLegacyAccount()]);
  }, []);

  const handleSaveNewSlot = useCallback(
    async (slotIndex: number, charData: PlayerData) => {
      if (!uid || !isLoggedIn) return;
      const saved = await saveCharacterSlot(uid, slotIndex, charData, serverId);
      setSlots((prev) => {
        const next = [...prev];
        next[slotIndex] = saved;
        return next;
      });
      setActiveSlot(slotIndex);
      persistPreferences(slotIndex, serverId);
      setScreen('select');
      refreshLeaderboard();
    },
    [uid, isLoggedIn, serverId, persistPreferences, refreshLeaderboard]
  );

  const handleDeleteSlot = useCallback(
    async (slotIndex: number) => {
      if (!uid) return;
      await deleteCharacterSlot(uid, slotIndex);
      setSlots((prev) => {
        const next = [...prev];
        next[slotIndex] = null;
        return next;
      });
      if (screen === 'game' && activeSlot === slotIndex) {
        setScreen('select');
      }
      refreshLeaderboard();
    },
    [uid, screen, activeSlot, refreshLeaderboard]
  );

  const handleImportLegacyChars = useCallback(
    async (usernameOrEmail: string, password: string): Promise<number> => {
      if (!uid || !isLoggedIn) throw new Error('กรุณาเข้าสู่ระบบก่อน');
      const pulled = await pullLegacyAccountByCredentials(usernameOrEmail, password);
      const validChars = pulled.filter((c): c is PlayerData => c !== null);
      if (validChars.length === 0) {
        return 0;
      }

      const nextSlots = [...slots];
      let imported = 0;
      for (const ch of validChars) {
        const emptyIdx = nextSlots.findIndex((s) => s === null);
        if (emptyIdx === -1) break;
        const saved = await saveCharacterSlot(
          uid,
          emptyIdx,
          { ...ch, slotIndex: emptyIdx },
          serverId
        );
        nextSlots[emptyIdx] = saved;
        imported++;
      }

      if (imported > 0) {
        setSlots(nextSlots);
        const firstOccupied = nextSlots.findIndex(Boolean);
        if (firstOccupied !== -1) {
          setActiveSlot(firstOccupied);
          persistPreferences(firstOccupied, serverId);
        }
        refreshLeaderboard();
      }
      return imported;
    },
    [uid, isLoggedIn, slots, serverId, persistPreferences, refreshLeaderboard]
  );

  const handlePlayerSnapshot = useCallback((latestData: PlayerData) => {
    setSlots((prev) => {
      const next = [...prev];
      next[latestData.slotIndex] = latestData;
      return next;
    });
  }, []);

  const sl1Online = useMemo(() => {
    const httpSl1 = httpServers.find((s) => s.id === 'SL-1')?.players || [];
    return mergeOnlineLists(wsSl1Online, mergeOnlineLists(fsSl1Online, httpSl1));
  }, [wsSl1Online, fsSl1Online, httpServers]);

  const sl2Online = useMemo(() => {
    const httpSl2 = httpServers.find((s) => s.id === 'SL-2')?.players || [];
    return mergeOnlineLists(wsSl2Online, mergeOnlineLists(fsSl2Online, httpSl2));
  }, [wsSl2Online, fsSl2Online, httpServers]);

  const servers: ServerSnapshot[] = useMemo(() => {
    const configs =
      firestoreServerConfigs.length >= 2 ? firestoreServerConfigs : SERVER_DEFINITIONS;
    return configs.map((cfg) => {
      const players = cfg.id === 'SL-2' ? sl2Online : sl1Online;
      const httpMatch = httpServers.find((h) => h.id === cfg.id);
      const rtMult = runtimeMultipliers?.[cfg.id];
      const expMult = rtMult?.expMult ?? httpMatch?.expMult ?? cfg.expMult;
      const goldMult = rtMult?.goldMult ?? httpMatch?.goldMult ?? cfg.goldMult ?? expMult;
      const diamondMult = rtMult?.diamondMult ?? httpMatch?.diamondMult ?? cfg.diamondMult ?? cfg.dropMult;
      const petExpMult = rtMult?.petExpMult ?? httpMatch?.petExpMult ?? cfg.petExpMult ?? 1;
      return {
        ...cfg,
        expMult,
        goldMult,
        diamondMult,
        petExpMult,
        dropMult: diamondMult,
        onlineCount: players.length,
        players,
        source: 'firebase',
      };
    });
  }, [firestoreServerConfigs, sl1Online, sl2Online, httpServers, runtimeMultipliers]);

  const leaderboard = useMemo(() => {
    return mergeLeaderboards(sqlLeaderboard, fsLeaderboard);
  }, [sqlLeaderboard, fsLeaderboard]);

  const activeCharacter = slots[activeSlot] || slots.find(Boolean) || null;
  const activeServerConfig = servers.find((s) => s.id === serverId);

  // Step 4: Game World
  if (screen === 'game' && activeCharacter && uid && isLoggedIn) {
    return (
      <GameHud
        uid={uid}
        serverId={serverId}
        initialChar={activeCharacter}
        leaderboard={leaderboard}
        sl1Count={sl1Online.length}
        sl2Count={sl2Online.length}
        sl1Online={sl1Online}
        sl2Online={sl2Online}
        serverMultipliers={
          activeServerConfig
            ? {
                expMult: activeServerConfig.expMult,
                goldMult: activeServerConfig.goldMult ?? activeServerConfig.expMult,
                diamondMult: activeServerConfig.diamondMult ?? activeServerConfig.dropMult,
                petExpMult: activeServerConfig.petExpMult ?? runtimeMultipliers?.[activeServerConfig.id]?.petExpMult ?? 1,
              }
            : undefined
        }
        runtimeMultipliers={runtimeMultipliers ?? undefined}
        onKickedBan={async (reason) => {
          setBanNotice(reason);
          setScreen('portal');
          setIsLoggedIn(false);
          setUid('');
          setSlots([null, null, null]);
          await Promise.allSettled([signOutAccount(), logoutLegacyAccount()]);
        }}
        onServerReset={handleServerReset}
        onPlayerSnapshot={handlePlayerSnapshot}
        onExitToPortal={async (latest) => {
          handlePlayerSnapshot(latest);
          if (uid) {
            await Promise.race([
              saveCharacterSlot(uid, latest.slotIndex, latest, serverId).catch(() => {}),
              new Promise((resolve) => window.setTimeout(resolve, 1500)),
            ]);
          }
          refreshLeaderboard();
          setScreen('portal');
        }}
        onOpenLobby={async (latest) => {
          handlePlayerSnapshot(latest);
          if (uid) {
            await Promise.race([
              saveCharacterSlot(uid, latest.slotIndex, latest, serverId).catch(() => {}),
              new Promise((resolve) => window.setTimeout(resolve, 1500)),
            ]);
          }
          refreshLeaderboard();
          setActiveSlot(latest.slotIndex);
          setScreen('select');
        }}
        onSwitchServer={async (nextSrv, latest) => {
          handlePlayerSnapshot(latest);
          if (uid) {
            await Promise.race([
              saveCharacterSlot(uid, latest.slotIndex, latest, serverId).catch(() => {}),
              new Promise((resolve) => window.setTimeout(resolve, 1500)),
            ]);
          }
          setServerId(nextSrv);
          await persistPreferences(latest.slotIndex, nextSrv);
        }}
      />
    );
  }

  // Step 2: Select Server
  if (screen === 'server' && isLoggedIn) {
    return (
      <ServerSelectScreen
        accountName={accountName}
        selectedServer={serverId}
        servers={servers}
        onSelectServer={(nextSrv) => {
          setServerId(nextSrv);
          let nextSlot = activeSlot;
          if (!slots[activeSlot]) {
            const firstOccupied = slots.findIndex(Boolean);
            nextSlot = firstOccupied !== -1 ? firstOccupied : 0;
            setActiveSlot(nextSlot);
          }
          persistPreferences(nextSlot, nextSrv);
          setScreen('select');
        }}
        onBackToPortal={() => setScreen('portal')}
        onLogout={handleLogout}
      />
    );
  }

  // Step 3: Select Character
  if (screen === 'select' && isLoggedIn) {
    const hasEmptySlot = slots.filter(Boolean).length < MAX_CHARACTER_SLOTS;
    return (
      <CharacterSelectScreen
        accountName={accountName}
        serverId={serverId}
        slots={slots}
        selectedSlot={activeSlot}
        onSelectSlot={(slotIdx) => {
          setActiveSlot(slotIdx);
          persistPreferences(slotIdx, serverId);
        }}
        onGoToCreate={(slotIdx) => {
          setCreateSlotIndex(slotIdx);
          setScreen('create');
        }}
        onDeleteSlot={handleDeleteSlot}
        onStartGame={(slotIdx) => {
          enterGameFullscreen();
          setActiveSlot(slotIdx);
          persistPreferences(slotIdx, serverId);
          setScreen('game');
        }}
        onChangeServer={() => setScreen('server')}
        onBackToPortal={() => setScreen('portal')}
        onImportLegacy={hasEmptySlot ? handleImportLegacyChars : undefined}
        resetNotice={resetNotice}
        onDismissResetNotice={() => setResetNotice(null)}
      />
    );
  }

  // Step 3B: Separate Character Creation Screen
  if (screen === 'create' && isLoggedIn) {
    return (
      <CharacterCreateScreen
        accountName={accountName}
        serverId={serverId}
        slotIndex={createSlotIndex}
        onCreateSave={handleSaveNewSlot}
        onCancelBack={() => setScreen('select')}
      />
    );
  }

  // Step 1: Website Portal
  return (
    <WebsitePortal
      isLoggedIn={isLoggedIn}
      isAdminGoogle={isAdminGoogle}
      accountName={accountName}
      selectedServer={serverId}
      servers={servers}
      slots={slots}
      activeSlot={activeSlot}
      leaderboard={leaderboard}
      banNotice={banNotice}
      onDismissBanNotice={() => setBanNotice(null)}
      resetNotice={resetNotice}
      onDismissResetNotice={() => setResetNotice(null)}
      onRefreshData={() => {
        refreshLeaderboard();
        refreshWorldServers();
      }}
      onLogin={handleLogin}
      onRegister={handleRegister}
      onGoogleLogin={handleGoogleLogin}
      onLogout={handleLogout}
      onProceedToServers={() => setScreen('server')}
      onProceedToCharacters={() => setScreen('select')}
      onQuickPlaySlot={(slotIdx, srvOverride) => {
        enterGameFullscreen();
        const nextSrv = srvOverride || serverId;
        setActiveSlot(slotIdx);
        setServerId(nextSrv);
        persistPreferences(slotIdx, nextSrv);
        setScreen('game');
      }}
    />
  );
}
