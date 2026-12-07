import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import {
  FASHIONS,
  GEAR_PARTS,
  MAPS,
  MAX_CHARACTER_SLOTS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  petNeedExp,
  SP_PER_LEVEL,
  STAT_PTS_PER_LEVEL,
} from '../game/constants.ts';
import { calcCP, normGear, normPetData, sanitizePlayerState, sanitizeUsername } from '../game/stats.ts';
import type {
  AccountSlotsDoc,
  AdminPlayerPatch,
  AdminPlayerSnapshot,
  ClassId,
  LeaderboardEntry,
  PlayerData,
  ServerId,
} from '../game/types.ts';
import { db } from './index.ts';
import {
  characterFashions,
  characterGear,
  characterQuests,
  characters,
  characterSkills,
  enhancementLogs,
  users,
} from './schema.ts';

export interface AccountWithPreferences extends AccountSlotsDoc {
  preferredServer: ServerId;
  displayName: string;
}

export interface EnhancementLogInput {
  partKey: string;
  fromLevel: number;
  toLevel: number;
  success: boolean;
  goldSpent: number;
  stonesSpent: number;
}

export interface EnhancementHistoryRow {
  id: number;
  partKey: string;
  fromLevel: number;
  toLevel: number;
  success: boolean;
  goldSpent: number;
  stonesSpent: number;
  createdAt: string;
}

let pvpColumnReady: Promise<void> | null = null;
async function ensurePvpKillsColumn(): Promise<void> {
  if (!db) return;
  if (!pvpColumnReady) {
    pvpColumnReady = Promise.all([
      db.execute(sql`ALTER TABLE characters ADD COLUMN IF NOT EXISTS pvp_kills INTEGER NOT NULL DEFAULT 0`),
      db.execute(sql`ALTER TABLE characters ADD COLUMN IF NOT EXISTS dungeon_tickets jsonb NOT NULL DEFAULT '{}'::jsonb`),
    ])
      .then(() => {})
      .catch(() => {});
  }
  await pvpColumnReady;
}

function normalizeServerId(raw: unknown): ServerId {
  return raw === 'SL-2' ? 'SL-2' : 'SL-1';
}

function assertValidSlot(slotIndex: number): number {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= MAX_CHARACTER_SLOTS) {
    throw new Error('Invalid character slot index');
  }
  return slotIndex;
}

export async function upsertUser(uid: string, email: string | null, rawName: string) {
  const displayName = sanitizeUsername(rawName) || 'นักผจญภัย';
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (err) {
    throw new Error('Failed to sync user account', { cause: err });
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: { activeSlot?: number; preferredServer?: ServerId }
) {
  try {
    const patch: {
      activeSlot?: number;
      preferredServer?: string;
      updatedAt: Date;
    } = { updatedAt: new Date() };

    if (typeof prefs.activeSlot === 'number') {
      patch.activeSlot = assertValidSlot(prefs.activeSlot);
    }
    if (prefs.preferredServer !== undefined) {
      patch.preferredServer = normalizeServerId(prefs.preferredServer);
    }

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.uid, uid))
      .returning();

    if (!updated) {
      const [inserted] = await db
        .insert(users)
        .values({
          uid,
          displayName: 'นักผจญภัย',
          activeSlot: patch.activeSlot ?? 0,
          preferredServer: patch.preferredServer ?? 'SL-1',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: patch,
        })
        .returning();
      return inserted || null;
    }

    return updated;
  } catch (err) {
    throw new Error('Failed to update account preferences', { cause: err });
  }
}

export async function getAccountData(uid: string, fallbackName: string): Promise<AccountWithPreferences> {
  try {
    await ensurePvpKillsColumn();
    const [userRow] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const charRows = await db
      .select()
      .from(characters)
      .where(eq(characters.userUid, uid));

    const slots: (PlayerData | null)[] = [null, null, null];

    if (charRows.length > 0) {
      const charIds = charRows.map((c) => c.id);
      const [skillRows, gearRows, fashionRows, questRows] = await Promise.all([
        db.select().from(characterSkills).where(inArray(characterSkills.characterId, charIds)),
        db.select().from(characterGear).where(inArray(characterGear.characterId, charIds)),
        db.select().from(characterFashions).where(inArray(characterFashions.characterId, charIds)),
        db.select().from(characterQuests).where(inArray(characterQuests.characterId, charIds)),
      ]);

      for (const c of charRows) {
        if (c.slotIndex < 0 || c.slotIndex >= MAX_CHARACTER_SLOTS) continue;

        const skMap: Record<string, number> = {};
        for (const s of skillRows) {
          if (s.characterId === c.id) skMap[s.skillId] = s.skillLevel;
        }

        const rawGearMap: Record<string, number> = {};
        for (const g of gearRows) {
          if (g.characterId === c.id) {
            rawGearMap[g.partKey] = g.enhanceLevel;
          }
        }
        const gearMap = normGear(rawGearMap);

        const ownedFash: string[] = [];
        for (const f of fashionRows) {
          if (f.characterId === c.id) ownedFash.push(f.fashionId);
        }

        const clr = MAPS.map(() => 0);
        const qs = MAPS.map(() => ({ k: 0, b: 0 }));
        for (const q of questRows) {
          if (q.characterId === c.id && q.mapIndex >= 0 && q.mapIndex < MAPS.length) {
            clr[q.mapIndex] = q.clearCount;
            qs[q.mapIndex] = { k: q.kills, b: q.bossKills ? 1 : 0 };
          }
        }

        const settingsRaw = (c.settings || { sfx: 1, zoom: 1 }) as {
          sfx?: number;
          zoom?: number;
          envFx?: boolean;
          sfxVol?: number;
          bgmVol?: number;
          visitedMaps?: number[];
          potTiers?: PlayerData['potTiers'];
          selectedPotTier?: PlayerData['selectedPotTier'];
          unlockedClassTier?: PlayerData['unlockedClassTier'];
          pet?: PlayerData['pet'];
        };
        const hydrated = sanitizePlayerState(
          {
            slotIndex: c.slotIndex,
            username: c.username,
            classId: c.classId as ClassId,
            appearance: c.appearance,
            lv: c.lv,
            xp: c.xp,
            hp: c.hp,
            gold: Number(c.gold),
            st: c.stones,
            pot: c.potions,
            potTiers: settingsRaw.potTiers,
            selectedPotTier: settingsRaw.selectedPotTier,
            unlockedClassTier: settingsRaw.unlockedClassTier,
            pet: settingsRaw.pet,
            sp: c.sp,
            statPts: c.statPts,
            stats: { str: c.strStat, agi: c.agiStat, acc: c.accStat },
            map: c.mapIndex,
            visitedMaps: settingsRaw.visitedMaps,
            pos: { x: c.posX, z: c.posZ },
            fashion: c.equippedFashion,
            ownedFash: ownedFash.length ? ownedFash : ['f0'],
            sk: skMap,
            bar: c.skillBar,
            gear: gearMap as PlayerData['gear'],
            clr,
            qs,
            pvpKills: Number(c.pvpKills || 0),
            dungeonTickets: c.dungeonTickets || {},
            auto: c.autoConfig,
            settings: {
              sfx: Number(settingsRaw.sfx ?? 1),
              zoom: Number(settingsRaw.zoom ?? 1),
              envFx: settingsRaw.envFx !== false,
              sfxVol: typeof settingsRaw.sfxVol === 'number' ? settingsRaw.sfxVol : 80,
              bgmVol: typeof settingsRaw.bgmVol === 'number' ? settingsRaw.bgmVol : 40,
            },
            clientTs: Number(c.clientTs || 0),
            updatedAt: c.updatedAt.getTime(),
          },
          c.username || fallbackName,
          c.slotIndex
        );

        slots[c.slotIndex] = hydrated;
      }
    }

    const activeSlot = Math.max(
      0,
      Math.min(MAX_CHARACTER_SLOTS - 1, Number(userRow?.activeSlot ?? 0))
    );

    return {
      activeSlot,
      preferredServer: normalizeServerId(userRow?.preferredServer),
      displayName: userRow?.displayName || sanitizeUsername(fallbackName) || 'นักผจญภัย',
      slots,
    };
  } catch (err) {
    throw new Error('Failed to load account characters', { cause: err });
  }
}

export async function saveCharacterSlotToDb(
  uid: string,
  slotIndex: number,
  rawData: Partial<PlayerData>,
  rawServerId: unknown,
  fallbackName: string
): Promise<PlayerData> {
  const validSlot = assertValidSlot(slotIndex);
  const serverId = normalizeServerId(rawServerId);
  const clean = sanitizePlayerState(rawData, rawData.username || fallbackName, validSlot);
  clean.cp = calcCP(clean);
  clean.clientTs = Date.now();
  clean.updatedAt = clean.clientTs;

  const persistedSettings = {
    ...(clean.settings || { sfx: 1, zoom: 1 }),
    visitedMaps: clean.visitedMaps,
    potTiers: clean.potTiers,
    selectedPotTier: clean.selectedPotTier,
    unlockedClassTier: clean.unlockedClassTier,
    pet: clean.pet,
  };

  try {
    await ensurePvpKillsColumn();
    await db.transaction(async (tx) => {
      await tx
        .insert(users)
        .values({
          uid,
          displayName: sanitizeUsername(fallbackName) || clean.username || 'นักผจญภัย',
          activeSlot: validSlot,
          preferredServer: serverId,
        })
        .onConflictDoNothing();

      const [charRow] = await tx
        .insert(characters)
        .values({
          userUid: uid,
          slotIndex: validSlot,
          serverId,
          username: clean.username,
          classId: clean.classId,
          appearance: clean.appearance,
          lv: Math.floor(clean.lv),
          xp: Math.floor(clean.xp),
          hp: Math.round(clean.hp),
          gold: Math.floor(clean.gold),
          stones: Math.floor(clean.st),
          potions: Math.floor(clean.pot),
          sp: Math.floor(clean.sp),
          statPts: Math.floor(clean.statPts),
          strStat: Math.floor(clean.stats.str),
          agiStat: Math.floor(clean.stats.agi),
          accStat: Math.floor(clean.stats.acc),
          cp: Math.floor(clean.cp),
          pvpKills: Math.floor(clean.pvpKills || 0),
          dungeonTickets: clean.dungeonTickets || {},
          mapIndex: Math.floor(clean.map),
          posX: clean.pos.x,
          posZ: clean.pos.z,
          equippedFashion: clean.fashion,
          skillBar: clean.bar,
          autoConfig: clean.auto,
          settings: persistedSettings,
          clientTs: Math.floor(clean.clientTs || Date.now()),
        })
        .onConflictDoUpdate({
          target: [characters.userUid, characters.slotIndex],
          set: {
            serverId,
            username: clean.username,
            classId: clean.classId,
            appearance: clean.appearance,
            lv: Math.floor(clean.lv),
            xp: Math.floor(clean.xp),
            hp: Math.round(clean.hp),
            gold: Math.floor(clean.gold),
            stones: Math.floor(clean.st),
            potions: Math.floor(clean.pot),
            sp: Math.floor(clean.sp),
            statPts: Math.floor(clean.statPts),
            strStat: Math.floor(clean.stats.str),
            agiStat: Math.floor(clean.stats.agi),
            accStat: Math.floor(clean.stats.acc),
            cp: Math.floor(clean.cp),
            pvpKills: Math.floor(clean.pvpKills || 0),
            dungeonTickets: clean.dungeonTickets || {},
            mapIndex: Math.floor(clean.map),
            posX: clean.pos.x,
            posZ: clean.pos.z,
            equippedFashion: clean.fashion,
            skillBar: clean.bar,
            autoConfig: clean.auto,
            settings: persistedSettings,
            clientTs: Math.floor(clean.clientTs || Date.now()),
            updatedAt: new Date(),
          },
        })
        .returning({ id: characters.id });

      const characterId = charRow.id;

      await tx
        .update(users)
        .set({
          activeSlot: validSlot,
          preferredServer: serverId,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid));

      // Sync skills (replace removed skills on class/reset and upsert active ones)
      await tx.delete(characterSkills).where(eq(characterSkills.characterId, characterId));
      const skillEntries = Object.entries(clean.sk);
      if (skillEntries.length > 0) {
        await tx.insert(characterSkills).values(
          skillEntries.map(([skillId, skillLevel]) => ({
            characterId,
            skillId,
            skillLevel,
            updatedAt: new Date(),
          }))
        );
      }

      // Sync all 7 gear slots (+0..+15)
      for (const part of GEAR_PARTS) {
        const enhanceLevel = Math.max(
          0,
          Math.min(MAX_ENHANCE, Math.floor(Number(clean.gear[part.key] || 0)))
        );
        await tx
          .insert(characterGear)
          .values({
            characterId,
            partKey: part.key,
            enhanceLevel,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [characterGear.characterId, characterGear.partKey],
            set: {
              enhanceLevel,
              updatedAt: new Date(),
            },
          });
      }

      // Sync unlocked fashion sets
      if (clean.ownedFash.length > 0) {
        await tx
          .insert(characterFashions)
          .values(
            clean.ownedFash.map((fashionId) => ({
              characterId,
              fashionId,
            }))
          )
          .onConflictDoNothing();
      }

      // Sync all 10 map quests & clear counts
      for (let mapIdx = 0; mapIdx < MAPS.length; mapIdx++) {
        const q = clean.qs[mapIdx] || { k: 0, b: 0 };
        const clearCount = Math.max(0, Math.floor(Number(clean.clr[mapIdx] || 0)));
        await tx
          .insert(characterQuests)
          .values({
            characterId,
            mapIndex: mapIdx,
            kills: Math.max(0, Math.floor(Number(q.k || 0))),
            bossKills: q.b ? 1 : 0,
            clearCount,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [characterQuests.characterId, characterQuests.mapIndex],
            set: {
              kills: Math.max(0, Math.floor(Number(q.k || 0))),
              bossKills: q.b ? 1 : 0,
              clearCount,
              updatedAt: new Date(),
            },
          });
      }
    });

    return clean;
  } catch (err) {
    throw new Error('Failed to save character slot', { cause: err });
  }
}

export async function deleteCharacterSlotFromDb(uid: string, slotIndex: number): Promise<void> {
  const validSlot = assertValidSlot(slotIndex);
  try {
    await db
      .delete(characters)
      .where(and(eq(characters.userUid, uid), eq(characters.slotIndex, validSlot)));
  } catch (err) {
    throw new Error('Failed to delete character slot', { cause: err });
  }
}

export async function recordEnhancementLogInDb(
  uid: string,
  slotIndex: number,
  input: EnhancementLogInput
): Promise<void> {
  const validSlot = assertValidSlot(slotIndex);
  const validPart = GEAR_PARTS.some((g) => g.key === input.partKey);
  if (!validPart) {
    throw new Error('Invalid gear part');
  }

  try {
    const [charRow] = await db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.userUid, uid), eq(characters.slotIndex, validSlot)))
      .limit(1);

    if (!charRow) return;

    await db.insert(enhancementLogs).values({
      characterId: charRow.id,
      partKey: input.partKey,
      fromLevel: Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(input.fromLevel) || 0))),
      toLevel: Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(input.toLevel) || 0))),
      success: Boolean(input.success),
      goldSpent: Math.max(0, Math.floor(Number(input.goldSpent) || 0)),
      stonesSpent: Math.max(0, Math.floor(Number(input.stonesSpent) || 0)),
    });
  } catch (err) {
    throw new Error('Failed to record enhancement log', { cause: err });
  }
}

export async function getEnhancementHistoryFromDb(
  uid: string,
  slotIndex: number,
  limit = 25
): Promise<EnhancementHistoryRow[]> {
  const validSlot = assertValidSlot(slotIndex);
  try {
    const [charRow] = await db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.userUid, uid), eq(characters.slotIndex, validSlot)))
      .limit(1);

    if (!charRow) return [];

    const rows = await db
      .select()
      .from(enhancementLogs)
      .where(eq(enhancementLogs.characterId, charRow.id))
      .orderBy(desc(enhancementLogs.createdAt))
      .limit(Math.max(1, Math.min(50, limit)));

    return rows.map((r) => ({
      id: r.id,
      partKey: r.partKey,
      fromLevel: r.fromLevel,
      toLevel: r.toLevel,
      success: r.success,
      goldSpent: r.goldSpent,
      stonesSpent: r.stonesSpent,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    throw new Error('Failed to load enhancement history', { cause: err });
  }
}

export async function getLeaderboardFromDb(limit = 1000): Promise<LeaderboardEntry[]> {
  try {
    await ensurePvpKillsColumn();
    const safeLimit = Math.max(50, Math.min(2000, limit));
    const rows = await db
      .select({
        uid: characters.userUid,
        slotIndex: characters.slotIndex,
        username: characters.username,
        lv: characters.lv,
        cp: characters.cp,
        gold: characters.gold,
        st: characters.stones,
        pvpKills: characters.pvpKills,
        serverId: characters.serverId,
        classId: characters.classId,
      })
      .from(characters)
      .orderBy(desc(characters.cp), desc(characters.lv))
      .limit(safeLimit);

    const seenKeys = new Set<string>();
    const entries: LeaderboardEntry[] = [];
    for (const r of rows) {
      const slotIdx = Math.max(0, Math.min(2, Math.floor(Number(r.slotIndex) || 0)));
      const entryKey = `${r.uid}_s${slotIdx}`;
      if (seenKeys.has(entryKey)) continue;
      seenKeys.add(entryKey);
      entries.push({
        uid: r.uid,
        entryKey,
        slotIndex: slotIdx,
        user: sanitizeUsername(r.username) || 'นักผจญภัย',
        lv: r.lv,
        cp: Number(r.cp || 0),
        gold: Number(r.gold || 0),
        st: Number(r.st || 0),
        pvpKills: Number(r.pvpKills || 0),
        server: r.serverId === 'SL-2' ? 'SL-2' : 'SL-1',
        classId:
          r.classId === 'mage' || r.classId === 'assassin' || r.classId === 'swordsman'
            ? r.classId
            : 'swordsman',
      });
      if (entries.length >= safeLimit) break;
    }
    return entries;
  } catch (err) {
    throw new Error('Failed to load leaderboard', { cause: err });
  }
}

export async function listCharactersFromDb(search = '', limit = 2000): Promise<AdminPlayerSnapshot[]> {
  try {
    await ensurePvpKillsColumn();
    const cleanSearch = sanitizeUsername(search);
    const safeLimit = Math.max(1, Math.min(2000, limit));
    const rows = cleanSearch
      ? await db
          .select()
          .from(characters)
          .where(ilike(characters.username, `%${cleanSearch}%`))
          .orderBy(desc(characters.updatedAt))
          .limit(safeLimit)
      : await db
          .select()
          .from(characters)
          .orderBy(desc(characters.updatedAt))
          .limit(safeLimit);

    if (!rows.length) return [];
    const charIds = rows.map((r) => r.id);
    const [gearRows, fashionRows] = await Promise.all([
      db.select().from(characterGear).where(inArray(characterGear.characterId, charIds)),
      db.select().from(characterFashions).where(inArray(characterFashions.characterId, charIds)),
    ]);

    return rows.map((c) => {
      const rawGear: Record<string, number> = {};
      for (const g of gearRows) {
        if (g.characterId === c.id) {
          rawGear[g.partKey] = g.enhanceLevel;
        }
      }
      const gear = normGear(rawGear);
      const ownedFash: string[] = [];
      for (const f of fashionRows) {
        if (f.characterId === c.id) ownedFash.push(f.fashionId);
      }
      const settingsRaw = (c.settings || {}) as { pet?: PlayerData['pet'] };
      const petLv = settingsRaw.pet?.acquired
        ? Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(settingsRaw.pet.lv || 1))))
        : 0;
      return {
        key: `${c.userUid}:${c.slotIndex}`,
        uid: c.userUid,
        slotIndex: c.slotIndex,
        username: c.username,
        classId:
          c.classId === 'mage' || c.classId === 'assassin' || c.classId === 'swordsman'
            ? c.classId
            : 'swordsman',
        lv: c.lv,
        cp: Number(c.cp || 50),
        gold: Number(c.gold || 0),
        st: Number(c.stones || 0),
        pvpKills: Number(c.pvpKills || 0),
        statPts: Number(c.statPts || 0),
        petLv,
        gear,
        fashion: c.equippedFashion || 'f0',
        ownedFash: ownedFash.length ? ownedFash : ['f0'],
        serverId: c.serverId === 'SL-2' ? 'SL-2' : 'SL-1',
        mapIdx: Number(c.mapIndex || 0),
        online: false,
        banned: false,
        updatedAt: c.updatedAt.getTime(),
      };
    });
  } catch (err) {
    console.error('[listCharactersFromDb]', err);
    return [];
  }
}

export async function applyAdminEditInDb(
  uid: string,
  slotIndex: number,
  patch: Omit<AdminPlayerPatch, 'id' | 'createdAt'>
): Promise<boolean> {
  try {
    await ensurePvpKillsColumn();
    const validSlot = assertValidSlot(slotIndex);
    return await db.transaction(async (tx) => {
      const [charRow] = await tx
        .select()
        .from(characters)
        .where(and(eq(characters.userUid, uid), eq(characters.slotIndex, validSlot)))
        .limit(1);
      if (!charRow) return false;

      let nextGold = Number(charRow.gold || 0);
      if (patch.goldSet !== undefined) nextGold = patch.goldSet;
      if (patch.goldDelta !== undefined) nextGold += patch.goldDelta;
      nextGold = Math.max(0, Math.min(1000000000, Math.floor(nextGold)));

      let nextSt = Number(charRow.stones || 0);
      if (patch.stSet !== undefined) nextSt = patch.stSet;
      if (patch.stDelta !== undefined) nextSt += patch.stDelta;
      nextSt = Math.max(0, Math.min(10000000, Math.floor(nextSt)));

      const oldLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(charRow.lv || 1))));
      let nextLv = oldLv;
      if (patch.lvSet !== undefined) nextLv = patch.lvSet;
      if (patch.lvDelta !== undefined) nextLv += patch.lvDelta;
      nextLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(nextLv)));

      let nextSp = Math.max(0, Math.min(1000, Math.floor(Number(charRow.sp || 0))));
      let nextStatPts = Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(Number(charRow.statPts || 0))));
      if (nextLv > oldLv) {
        const gained = nextLv - oldLv;
        nextSp = Math.min(1000, nextSp + gained * SP_PER_LEVEL);
        nextStatPts = Math.min(MAX_STAT_PTS, nextStatPts + gained * STAT_PTS_PER_LEVEL);
      }

      if (patch.statPtsSet !== undefined) nextStatPts = patch.statPtsSet;
      if (patch.statPtsDelta !== undefined) nextStatPts += patch.statPtsDelta;
      nextStatPts = Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(nextStatPts)));

      let nextPvpKills = Math.max(0, Math.min(1000000, Math.floor(Number(charRow.pvpKills || 0))));
      if (patch.pvpKillsSet !== undefined) nextPvpKills = patch.pvpKillsSet;
      if (patch.pvpKillsDelta !== undefined) nextPvpKills += patch.pvpKillsDelta;
      nextPvpKills = Math.max(0, Math.min(1000000, Math.floor(nextPvpKills)));

      let nextFashion = charRow.equippedFashion || 'f0';
      if (patch.fashionId && FASHIONS.some((f) => f.id === patch.fashionId)) {
        nextFashion = patch.fashionId;
        await tx
          .insert(characterFashions)
          .values({ characterId: charRow.id, fashionId: nextFashion })
          .onConflictDoNothing();
      }

      if (patch.gearAllSet !== undefined) {
        const gLv = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(patch.gearAllSet)));
        for (const gp of GEAR_PARTS) {
          await tx
            .insert(characterGear)
            .values({ characterId: charRow.id, partKey: gp.key, enhanceLevel: gLv, updatedAt: new Date() })
            .onConflictDoUpdate({
              target: [characterGear.characterId, characterGear.partKey],
              set: { enhanceLevel: gLv, updatedAt: new Date() },
            });
        }
      }
      if (patch.gearSlot) {
        const gLv = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(patch.gearSlot.level)));
        await tx
          .insert(characterGear)
          .values({
            characterId: charRow.id,
            partKey: patch.gearSlot.key,
            enhanceLevel: gLv,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [characterGear.characterId, characterGear.partKey],
            set: { enhanceLevel: gLv, updatedAt: new Date() },
          });
      }

      const existingSettings = (charRow.settings || { sfx: 1, zoom: 1 }) as {
        sfx: number;
        zoom: number;
        envFx?: boolean;
      } & Record<string, unknown>;
      let nextSettings = existingSettings;
      if (patch.petLvSet !== undefined) {
        const targetPetLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(patch.petLvSet)));
        const basePet = normPetData(existingSettings.pet);
        const maxExp = Math.max(0, petNeedExp(targetPetLv) - 1);
        nextSettings = {
          ...existingSettings,
          pet: {
            ...basePet,
            acquired: true,
            lv: targetPetLv,
            exp: Math.max(0, Math.min(maxExp, basePet.exp)),
          },
        };
      }

      const gearRowsAll = await tx.select().from(characterGear).where(eq(characterGear.characterId, charRow.id));
      const fashRowsAll = await tx.select().from(characterFashions).where(eq(characterFashions.characterId, charRow.id));
      const rawGearAll: Record<string, number> = {};
      for (const g of gearRowsAll) {
        rawGearAll[g.partKey] = g.enhanceLevel;
      }
      const gearMap = normGear(rawGearAll);
      const ownedFash = fashRowsAll.map((f) => f.fashionId);
      if (!ownedFash.includes(nextFashion)) ownedFash.push(nextFashion);
      const nextCp = calcCP({
        classId: charRow.classId as ClassId,
        lv: nextLv,
        stats: { str: charRow.strStat, agi: charRow.agiStat, acc: charRow.accStat },
        gear: gearMap,
        fashion: nextFashion,
        ownedFash,
        unlockedClassTier: nextSettings.unlockedClassTier as PlayerData['unlockedClassTier'],
        pet: nextSettings.pet as PlayerData['pet'],
      });

      await tx
        .update(characters)
        .set({
          gold: nextGold,
          stones: nextSt,
          lv: nextLv,
          sp: nextSp,
          statPts: nextStatPts,
          pvpKills: nextPvpKills,
          cp: Math.floor(nextCp),
          equippedFashion: nextFashion,
          settings: nextSettings,
          clientTs: Date.now(),
          updatedAt: new Date(),
        })
        .where(eq(characters.id, charRow.id));

      return true;
    });
  } catch (err) {
    console.error('[applyAdminEditInDb]', err);
    return false;
  }
}

export async function resetAllPlayersInDb(): Promise<void> {
  try {
    await ensurePvpKillsColumn();
    await db.transaction(async (tx) => {
      await tx.delete(characters);
      await tx.update(users).set({
        activeSlot: 0,
        preferredServer: 'SL-1',
        updatedAt: new Date(),
      });
    });
  } catch (err) {
    console.error('[resetAllPlayersInDb]', err);
    throw new Error('Failed to reset player data in SQL', { cause: err });
  }
}

export async function transferCurrencyInDb(
  fromUid: string,
  fromSlot: number,
  toUid: string,
  toSlot: number,
  goldAmount: number,
  stAmount: number
): Promise<{ ok: boolean; error?: string }> {
  try {
    return await db.transaction(async (tx) => {
      const [src] = await tx
        .select()
        .from(characters)
        .where(and(eq(characters.userUid, fromUid), eq(characters.slotIndex, fromSlot)))
        .limit(1);
      const [dst] = await tx
        .select()
        .from(characters)
        .where(and(eq(characters.userUid, toUid), eq(characters.slotIndex, toSlot)))
        .limit(1);

      if (!src || !dst) return { ok: false, error: 'not_in_sql' };
      const srcGold = Number(src.gold || 0);
      const srcSt = Number(src.stones || 0);
      if (srcGold < goldAmount) return { ok: false, error: 'ยอด Gold ของผู้ส่งไม่เพียงพอ' };
      if (srcSt < stAmount) return { ok: false, error: 'ยอดเพชรของผู้ส่งไม่เพียงพอ' };

      await tx
        .update(characters)
        .set({
          gold: srcGold - goldAmount,
          stones: srcSt - stAmount,
          updatedAt: new Date(),
        })
        .where(eq(characters.id, src.id));

      await tx
        .update(characters)
        .set({
          gold: Math.min(1000000000, Number(dst.gold || 0) + goldAmount),
          stones: Math.min(10000000, Number(dst.stones || 0) + stAmount),
          updatedAt: new Date(),
        })
        .where(eq(characters.id, dst.id));

      return { ok: true };
    });
  } catch (err) {
    console.error('[transferCurrencyInDb]', err);
    return { ok: false, error: 'SQL transfer failed' };
  }
}

export async function getTotalAccountCountFromDb(): Promise<number> {
  try {
    const [uRow, cRow] = await Promise.all([
      db.select({ cnt: sql<number>`count(*)::int` }).from(users),
      db.select({ cnt: sql<number>`count(distinct ${characters.userUid})::int` }).from(characters),
    ]);
    return Math.max(Number(uRow[0]?.cnt || 0), Number(cRow[0]?.cnt || 0));
  } catch (err) {
    console.error('[getTotalAccountCountFromDb]', err);
    return 0;
  }
}


