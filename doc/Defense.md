# Defense and Recovery System

This document describes how the TooAngel bot handles attacks, defends rooms, and recovers from spawn loss.

> **Code Location**: Primary logic in `src/prototype_room_my.js`, towers and nukes in `src/prototype_room_defense.js`

## Attack Detection

### Attack Timer (`attackTimer`)
- Location: `Memory.rooms[name].attackTimer`
- Increments each tick when hostile creeps are present
- Decrements by 5 each tick when no hostiles (min 0)
- `underSiege` flag clears when timer reaches 0
- Logged every 5 ticks when `attackTimer > config.myRoom.underAttackMinAttackTimer`

### Under Attack State
```javascript
Room.prototype.isUnderAttack = function() {
  return this.memory.attackTimer > config.myRoom.underAttackMinAttackTimer;
}
```

## Defense Mechanisms

### 1. Tower Defense
- Towers automatically attack hostile creeps
- Priority: hostile creeps > heal own creeps (`config.tower.healMyCreeps`) > repair structures (from RCL 4, `config.tower.repairStructures`)
- Location: `Room.prototype.handleTower()` in `prototype_room_defense.js`

### 2. Safe Mode Activation
- Triggered when `attackTimer > 100` and creeps of a hostile player are present (`checkForSafeMode()`). Invaders, Source Keepers and friends don't trigger it
- Triggered during `isRampingUp()` state with any hostiles, including Invaders (`handleReviveRoom()`)
- Triggered when a nuke lands in less than 100 ticks (`handleNukeAttack()`)

### 3. Defender Spawning
When `attackTimer > 15`:
- Every 250 ticks, spawns a defender
- `attackTimer <= 300`: spawns `defendranged`
- `attackTimer > 300`: spawns `defendmelee`
- Defenders target the current room

```javascript
Room.prototype.spawnDefender = function() {
  if (this.memory.attackTimer > 15) {
    if (this.executeEveryTicks(250)) {
      const role = this.memory.attackTimer > 300 ? 'defendmelee' : 'defendranged';
      this.checkRoleToSpawn(role, 1, {targetRoom: this.name});
    }
  }
}
```

### 4. Notification
- Every 10 ticks `handleDefence()` checks who attacks
- Hostile player: sends a mail with `Game.notify`
- Only Invaders or Source Keepers: debug log (`config.debug.invader`)

### 5. Reputation System
- Hostile creeps decrease attacker's reputation
- Damaged creeps track reputation changes
- Severe attacks trigger retaliatory behavior
- See [Diplomacy.md](Diplomacy.md) for details

## Recovery System

### Room States

#### `isStruggling()`
Returns true if any of:
- `isRampingUp()` is true
- `memory.active` is false
- Storage energy is low (`storage.isLow()`)

#### `isRampingUp()`
Returns true if any of:
- `memory.misplacedSpawn` is set
- `energyCapacityAvailable` is below `config.room.reviveEnergyCapacity`
- The room has no own storage

#### `isHealthy()`
Returns true if:
- Not struggling
- Storage energy >= `config.room.isHealthyStorageThreshold`

### Spawn Loss Recovery

The recovery process activates when a struggling room has no spawns or is ramping up:

#### 1. Detection
```javascript
Room.prototype.handleReviveRoom = function(hostiles) {
  // Runs every config.carryHelpers.ticksUntilHelpCheck ticks, only if isStruggling()
  this.handleReviveRoomSendCarry();

  const spawns = this.findMySpawns();
  if (spawns.length === 0) {
    return this.reviveRoom();
  }
  if (this.isRampingUp()) {
    if (hostiles.length > 0) {
      this.controller.activateSafeMode();
    }
    return this.reviveRoom();
  }
  this.memory.active = true;
}
```

#### 2. Revival Process (`reviveRoom()`)
- Runs every `config.revive.nextroomerInterval` ticks
- Sets an active room to inactive (`setRoomInactive()`), which costs the players with hostile creeps in the room a lot of reputation
- Still runs the towers and the terminal
- Stops here if `config.revive.disabled` is set
- Gives up the room (`clearRoom()`) at RCL 1 with less than 100 ticks to downgrade
- Calls `reviveMyNow()` to request help from other rooms

#### 3. Helper Room Selection (`reviveMyNow()`)
Helper rooms are selected based on:
- Not the same room
- Not struggling themselves
- Has spawn capacity (`config.room.nextroomerSpawnIdleThreshold`)
- Is healthy (unless the controller of the struggling room downgrades within `CREEP_LIFE_TIME` ticks)
- Within `config.nextRoom.maxDistance` linear distance
- Has valid route to the struggling room

#### 4. Help Sent
For each valid helper room:
- If hostiles present: spawns `defender` targeting the struggling room
- Always spawns `nextroomer` targeting the struggling room

```javascript
if (hostileCreep.length > 0) {
  helperRoom.checkRoleToSpawn('defender', 1, {targetRoom: this.name});
}
helperRoom.checkRoleToSpawn('nextroomer', 1, {targetRoom: this.name});
```

### Nextroomer Role

The `nextroomer` creep (from `role_nextroomer.js`):
1. Travels to target room
2. Builds spawn construction sites (priority)
3. Upgrades controller if needed (especially if `ticksToDowngrade < 1500`)
4. Handles `underSiege` situations:
   - Moves to source position
   - Builds towers and ramparts
   - Harvests energy and transfers to towers

Key behaviors:
- Prioritizes spawn construction when no spawns exist
- Dismantles blocking structures in path
- Falls back to defensive building when under siege

### Energy Support

Helper rooms also send energy via `carry` creeps:
```javascript
Room.prototype.handleReviveRoomSendCarry = function() {
  // Sends carry creeps from healthy rooms within 10 linear distance
  room.checkRoleToSpawn('carry', config.carryHelpers.maxHelpersAmount,
    {targetId: room.storage.id, targetRoom: room.name, base: this.name});
}
```

## Configuration

Key config values in `src/config.js`:
- `config.revive.nextroomerInterval` - How often to request nextroomers
- `config.revive.disabled` - Disable recovery system
- `config.room.nextroomerSpawnIdleThreshold` - Min spawn idle for helpers
- `config.nextRoom.maxDistance` - Max linear distance for help
- `config.carryHelpers.ticksUntilHelpCheck` - Interval for help checks
- `config.carryHelpers.maxHelpersAmount` - Max carry helpers to spawn
- `config.myRoom.underAttackMinAttackTimer` - Threshold for "under attack" state

## Flow Summary

```
Attack Detected
     ↓
attackTimer++ → spawnDefender (if >15)
     ↓                    ↓
checkForSafeMode    handleDefence
     ↓                    ↓
     ←←←←←←←←←←←←←←←←←←←←←
     ↓
handleReviveRoom (if struggling)
     ↓
handleReviveRoomSendCarry() → spawn carry helpers
     ↓
spawns.length === 0 or isRampingUp()?
     ↓ yes
reviveRoom()
     ↓
setRoomInactive()
     ↓
reviveMyNow() → for each helper room:
     ↓              spawn defender (if hostiles)
                    spawn nextroomer
```

## Limitations

1. **Defense timing**: Defenders only spawn every 250 ticks, which may be too slow against coordinated attacks
2. **No proactive defense**: No pre-emptive defender spawning based on threat detection
3. **Helper room requirements**: Helper must be healthy and have spawn capacity
4. **Distance limits**: Helpers must be within `maxDistance` linear rooms
5. **Single defender per interval**: Only one defender spawned per 250 ticks

## Related Files

| File | Key Functions | Purpose |
|------|---------------|---------|
| `src/prototype_room_my.js` | `handleAttack()`, `checkForSafeMode()`, `spawnDefender()`, `reviveRoom()`, `reviveMyNow()` | Main defense and recovery |
| `src/prototype_room_defense.js` | `handleTower()`, `handleNukeAttack()` | Towers and nukes |
| `src/role_nextroomer.js` | `settle()`, `underSiege()` | Rebuild spawn, handle siege |
| `src/role_defendmelee.js` | `action()` | Melee defender behavior |
| `src/role_defendranged.js` | `action()` | Ranged defender behavior |
| `src/config.js` | `revive.*`, `myRoom.*` | Configuration values |

## Debugging Tips

When investigating defense issues:
1. Check `Memory.rooms[name].attackTimer` - how long has attack been going?
2. Check `Memory.rooms[name].queue` - are defenders queued?
3. Enable debug logging: `config.debug.revive = true`
4. Watch for "Under attack" console messages (logged every 5 ticks)
5. Check helper room `spawnIdle` values - are they available to help?
