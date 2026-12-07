# Security Specification

## Collections & Access Control

1. **`servers/{serverId}`** (`SL-1`, `SL-2`)
   - **Read**: Public `get, list` so visitors and both auth realms can fetch live server configurations and statuses.
   - **Create**: Verified authenticated users may bootstrap missing `SL-1` / `SL-2` documents matching `isValidServerDoc` (including `goldMult`, `diamondMult`, and optional `petExpMult`) with `updatedAt == request.time`.
   - **Update / Delete**: Denied (`false`) from clients to prevent realm multiplier or status tampering.

2. **`servers/{serverId}/online/{uid}`**
   - **Read**: Public `get, list` to render live realm counts and player lists.
   - **Create / Update / Delete**: Strictly verified-owner-only (`request.auth.uid == uid && email_verified == true`, with admin delete override), enforcing `uid` immutability, `lv` (1..120), `cp` (50..2,000,000,000), `mapIdx` (0..16), `lastSeen`, and `updatedAt == request.time`.

3. **`accounts/{uid}`** & **`accounts/{uid}/characters/{slotIndex}`** (`slotIndex` in `0, 1, 2`)
   - **Read / Write**: Strictly owner-only (`request.auth.uid == uid`) or verified admin (`sova2519@gmail.com` with `email_verified == true`); writes require `email_verified == true`. Cross-user access is denied.
   - **Validation**: Enforces `uid` and `slotIndex` immutability and bounded progression fields: `lv` (1..120), `map` (0..16), `visitedMaps` (1..17), `cp` (50..2,000,000,000), `bar` (0..40 slots across 5 pages), `auto.mask` (<= 40 chars), `gear` (7 slots: `weapon`, `helm`, `armor`, `arms`, `legs`, `ring`, `necklace` 0..15), `potTiers` (`t1..t3` 0..999), `selectedPotTier` (1..3), `unlockedClassTier` (1..3), `pet` (`lv` 1..50, `freeRollsLeft` 0..50, `options` list up to 35 slots), `dungeonTickets` (`dg_z2..dg_z12` 0..999), `settings` (`sfx`, `zoom`, `envFx`, `sfxVol`, `bgmVol`), and `clientTs`.

4. **`leaderboard/{entryId}`** (`uid` or `{uid}_s{0..2}`)
   - **Read**: Public `get, list` for top CP and wealth (Gold/Diamonds) rankings.
   - **Create / Update / Delete**: Strictly verified-owner-only (`request.auth.uid == uid`) or verified admin with `uid` immutability, bounded `lv` (1..120), `cp` (50..2,000,000,000), `gold` (0..1,000,000,000), `st` (0..10,000,000), valid `classId`, and `server` (`SL-1` | `SL-2`).

5. **`test/connection`**
   - **Read**: `get` allowed for SDK connectivity check; `list` and `write` denied.
