// Security rules verification cases for firestore.rules
// 1. Public reads allowed on /servers/{serverId}, /servers/{serverId}/online/{uid}, /leaderboard/{uid}, /test/connection.
// 2. Client updates/deletes denied on /servers/{serverId} so realm multipliers and capacities remain immutable.
// 3. Cross-user reads and writes denied on /accounts/{uid}, /accounts/{uid}/characters/{slotIndex}, /servers/{serverId}/online/{uid}, and /leaderboard/{uid}.
// 4. Owner reads and bounded writes allowed on /accounts/{uid}, /accounts/{uid}/characters/{0..2}, /servers/{serverId}/online/{uid}, and /leaderboard/{uid}.
export const FIRESTORE_RULES_TEST_CASES = [
  'public can read servers and leaderboard',
  'owner can read and write own account and character slots 0..2',
  'non-owner denied reading or writing another user account or character slot',
  'client update on servers/{serverId} denied',
];
