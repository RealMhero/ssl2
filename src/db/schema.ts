import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AutoConfig, CharacterAppearance } from '../game/types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: varchar('uid', { length: 128 }).notNull().unique(),
  email: varchar('email', { length: 255 }),
  displayName: varchar('display_name', { length: 64 }).notNull().default('นักผจญภัย'),
  activeSlot: integer('active_slot').notNull().default(0),
  preferredServer: varchar('preferred_server', { length: 16 }).notNull().default('SL-1'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const characters = pgTable(
  'characters',
  {
    id: serial('id').primaryKey(),
    userUid: varchar('user_uid', { length: 128 })
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    slotIndex: integer('slot_index').notNull(),
    serverId: varchar('server_id', { length: 16 }).notNull().default('SL-1'),
    username: varchar('username', { length: 32 }).notNull(),
    classId: varchar('class_id', { length: 24 }).notNull().default('swordsman'),
    appearance: jsonb('appearance').$type<CharacterAppearance>().notNull(),
    lv: integer('lv').notNull().default(1),
    xp: integer('xp').notNull().default(0),
    hp: integer('hp').notNull().default(200),
    gold: bigint('gold', { mode: 'number' }).notNull().default(300),
    stones: integer('stones').notNull().default(5),
    potions: integer('potions').notNull().default(3),
    sp: integer('sp').notNull().default(1),
    statPts: integer('stat_pts').notNull().default(3),
    strStat: integer('str_stat').notNull().default(10),
    agiStat: integer('agi_stat').notNull().default(6),
    accStat: integer('acc_stat').notNull().default(5),
    cp: bigint('cp', { mode: 'number' }).notNull().default(120),
    pvpKills: integer('pvp_kills').notNull().default(0),
    dungeonTickets: jsonb('dungeon_tickets').$type<Record<string, number>>().notNull().default({}),
    mapIndex: integer('map_index').notNull().default(0),
    posX: doublePrecision('pos_x').notNull().default(0),
    posZ: doublePrecision('pos_z').notNull().default(0),
    equippedFashion: varchar('equipped_fashion', { length: 16 }).notNull().default('f0'),
    skillBar: jsonb('skill_bar').$type<(string | null)[]>().notNull(),
    autoConfig: jsonb('auto_config').$type<AutoConfig>().notNull(),
    settings: jsonb('settings').$type<{ sfx: number; zoom: number; envFx?: boolean } & Record<string, unknown>>().notNull(),
    clientTs: bigint('client_ts', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('characters_user_slot_uidx').on(table.userUid, table.slotIndex),
    index('characters_cp_idx').on(table.cp),
  ]
);

export const characterSkills = pgTable(
  'character_skills',
  {
    id: serial('id').primaryKey(),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    skillId: varchar('skill_id', { length: 32 }).notNull(),
    skillLevel: integer('skill_level').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('character_skills_char_skill_uidx').on(table.characterId, table.skillId)]
);

export const characterGear = pgTable(
  'character_gear',
  {
    id: serial('id').primaryKey(),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    partKey: varchar('part_key', { length: 16 }).notNull(),
    enhanceLevel: integer('enhance_level').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('character_gear_char_part_uidx').on(table.characterId, table.partKey)]
);

export const characterFashions = pgTable(
  'character_fashions',
  {
    id: serial('id').primaryKey(),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    fashionId: varchar('fashion_id', { length: 16 }).notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('character_fashions_char_fash_uidx').on(table.characterId, table.fashionId)]
);

export const characterQuests = pgTable(
  'character_quests',
  {
    id: serial('id').primaryKey(),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    mapIndex: integer('map_index').notNull(),
    kills: integer('kills').notNull().default(0),
    bossKills: integer('boss_kills').notNull().default(0),
    clearCount: integer('clear_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('character_quests_char_map_uidx').on(table.characterId, table.mapIndex)]
);

export const enhancementLogs = pgTable(
  'enhancement_logs',
  {
    id: serial('id').primaryKey(),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    partKey: varchar('part_key', { length: 16 }).notNull(),
    fromLevel: integer('from_level').notNull(),
    toLevel: integer('to_level').notNull(),
    success: boolean('success').notNull(),
    goldSpent: integer('gold_spent').notNull().default(0),
    stonesSpent: integer('stones_spent').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('enhancement_logs_char_idx').on(table.characterId)]
);
