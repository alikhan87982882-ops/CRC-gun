# Security Specification for CRC Gun

## 1. Data Invariants
1. **User Profile Ownership**: A user profile document `/users/{userId}` can only be created and updated by the authenticated user whose `request.auth.uid == userId`.
2. **Display Name Length & Cleanliness**: Display name must be a string between 1 and 32 characters.
3. **Identity Protection**: A user cannot modify another user's profile, coin balance, or equipped weapons.
4. **Leaderboard Integrity**: A user can only write their own entry at `/leaderboard/{userId}` matching `request.auth.uid == userId`.
5. **Leaderboard Public Visibility**: Any authenticated user can read public leaderboard entries.
6. **Multiplayer Rooms**: Any signed-in user can create a room `/rooms/{roomId}` where `incoming().hostId == request.auth.uid`.
7. **Room Host Authority**: Only the room's host can update room status (`waiting`, `in_game`, `finished`) or room metadata.
8. **Catch-All Deny**: All other collections and unauthenticated writes are strictly denied.

## 2. The Dirty Dozen Payloads (Designed to Fail)
1. **Unauthenticated User Profile Creation**: Anonymous/unauthenticated client writing to `/users/user_123` -> DENIED.
2. **Impersonated User Profile Write**: Auth UID `user_abc` writing to `/users/user_xyz` -> DENIED.
3. **Oversized Display Name Attack**: Auth UID `user_abc` writing `displayName` with 5,000 characters -> DENIED (max 32).
4. **Invalid Character Document ID**: Writing to path `/users/user$$%##malicious!` -> DENIED (regex guard).
5. **Direct Leaderboard Spoofing**: Auth UID `user_1` attempting to update `/leaderboard/user_2` with fake score -> DENIED.
6. **Room Hijacking by Non-Host**: Auth UID `player_2` updating `/rooms/room_1` status to `finished` when host is `player_1` -> DENIED.
7. **Room Host Spoofing on Create**: Auth UID `player_2` creating `/rooms/room_1` with `hostId: 'player_1'` -> DENIED.
8. **Negative Coins Injection**: Auth UID `player_1` setting `coins: -999999` -> DENIED.
9. **Negative Score on Leaderboard**: Attempting to set `score: -100` on leaderboard -> DENIED.
10. **Arbitrary Collection Write**: Attempting to write to `/admin_secrets/master_key` -> DENIED by default catch-all.
11. **Non-String Weapon Equipping**: Setting `equippedGun: 12345` -> DENIED.
12. **Malformed Room Status**: Setting `status: 'hacked_status'` -> DENIED (must be in enum).
