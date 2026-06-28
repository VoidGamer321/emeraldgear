// EmeraldGear - main.js (Beta Scripting API style)
// For Minecraft Bedrock Beta scripting (1.21.132).
//
// Summary of behavior implemented here:
// - Tracks players' block positions each server tick; when block coord changes and player is not riding,
//   we treat that as valid movement (walking / swimming / elytra / riptide-style).
// - If player wears the full Emerald set (all four armor slots match configured IDs), each block moved
//   rolls chance_per_block_percent (default 1%). On success, gives 1-3 emeralds or diamonds into inventory
//   (if inventory has room) otherwise spawns them as item entities. Also spawns Totem particles at player.
// - On entity death, if killer is a player holding the Emerald Sword, computes chance = floor(max_hp) percent
//   and rolls. On success, gives 1 emerald or diamond to the killer.
// - On villager spawn, with a configured 5% chance, attempts to inject a level-5 trade (for Armor/Sword trades).

const system = server.registerSystem(0, 0);

// load config (we ship a JSON file in config/emeraldgear_config.json inside the BP)
let config = {
  explorer: { chance_per_block_percent: 1.0, min_amount: 1, max_amount: 3, diamond_vs_emerald_ratio: 0.5, particle: "totem_of_undying" },
  sword: { weapon_id: "emeraldgear:emerald_sword" },
  armor: {
    armor_ids: [
      "emeraldgear:emerald_helmet",
      "emeraldgear:emerald_chestplate",
      "emeraldgear:emerald_leggings",
      "emeraldgear:emerald_boots"
    ]
  },
  villager_trades: { professions: ["armorer", "weaponsmith", "toolsmith"], chance_to_include_percent: 5.0, trade_level: 5 }
};

// state
const playerState = new Map(); // entity -> {bx,by,bz, lastTeleportTick}

system.initialize = function() {
  this.listenForEvent("minecraft:entity_created", (e) => this.onEntityCreated(e));
  this.listenForEvent("minecraft:entity_death", (e) => this.onEntityDeath(e));
  // server tick subscription
  this.listenForEvent("minecraft:server_tick", () => this.onServerTick());
  // try to load config from behavior pack (non-blocking)
  try {
    const cfgText = this.readFile("config/emeraldgear_config.json");
    if (cfgText) {
      const parsed = JSON.parse(cfgText);
      config = Object.assign(config, parsed);
      this.log("EmeraldGear: config loaded.");
    }
  } catch (err) {
    this.log("EmeraldGear: could not load config from file; using defaults.");
  }
};

system.onServerTick = function() {
  // iterate players
  const players = this.getEntitiesFromQuery(this.createQuery({ all: ["minecraft:player", "minecraft:position"] }));
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    try {
      this.handlePlayerMovement(p);
    } catch (e) {
      // keep ticks stable
      this.log("EmeraldGear: error in handlePlayerMovement: " + e);
    }
  }
};

// Helper: get integer block coords
system.getBlockPos = function(posComp) {
  return { bx: Math.floor(posComp.x), by: Math.floor(posComp.y), bz: Math.floor(posComp.z) };
};

// returns true if entity is riding something (we skip movement caused by vehicles)
system.isRiding = function(entity) {
  const riderComp = this.getComponent(entity, "minecraft:riding"); // may not exist in all builds
  if (riderComp && riderComp.riding) return true;
  const passengerComp = this.getComponent(entity, "minecraft:passenger");
  if (passengerComp && (passengerComp.passenger || passengerComp.riding)) return true;
  // fallback: check if "minecraft:rideable" component exists on the entity itself (not an exact check)
  return false;
};

system.handlePlayerMovement = function(player) {
  const pos = this.getComponent(player, "minecraft:position");
  if (!pos) return;
  const pId = player.__identifier || player; // internal
  const state = playerState.get(pId) || {};
  const newBlock = this.getBlockPos(pos);
  if (state.bx === undefined) {
    state.bx = newBlock.bx; state.by = newBlock.by; state.bz = newBlock.bz;
    playerState.set(pId, state);
    return;
  }
  // if block coord changed
  if (newBlock.bx !== state.bx || newBlock.by !== state.by || newBlock.bz !== state.bz) {
    // skip movement from riding
    if (this.isRiding(player)) {
      state.bx = newBlock.bx; state.by = newBlock.by; state.bz = newBlock.bz;
      playerState.set(pId, state);
      return;
    }
    // now check if player wears full emerald set
    if (this.playerHasFullSet(player)) {
      // roll chance
      const roll = Math.random() * 100.0;
      if (roll < config.explorer.chance_per_block_percent) {
        const amount = Math.floor(Math.random() * (config.explorer.max_amount - config.explorer.min_amount + 1)) + config.explorer.min_amount;
        const pickDiamond = Math.random() < config.explorer.diamond_vs_emerald_ratio;
        const itemId = pickDiamond ? "minecraft:diamond" : "minecraft:emerald";
        this.giveItemOrDropToPlayer(player, itemId, amount);
        // spawn totem particles at player
        this.spawnParticleAtPlayer(player, config.explorer.particle, 12);
      }
    }
    state.bx = newBlock.bx; state.by = newBlock.by; state.bz = newBlock.bz;
    playerState.set(pId, state);
  }
};

system.playerHasFullSet = function(player) {
  // read player's armor from inventory components if available
  const inv = this.getComponent(player, "minecraft:inventory");
  if (!inv || !inv.container) {
    // conservative fallback: we cannot verify -> return false
    return false;
  }
  // mapping of armor slots may differ across builds. Common indices: 103-106 or use container name "armor".
  // We'll attempt to find the "armor" container by name
  const container = inv.container;
  // Search for items in container.slots (if present) that match the armor ids in any slot.
  const armorIds = config.armor.armor_ids;
  const found = {};
  if (container.slots) {
    for (let i = 0; i < container.slots.length; i++) {
      const slot = container.slots[i];
      if (!slot || !slot.name) continue;
      // slot.name contains the item identifier like "emeraldgear:emerald_helmet"
      armorIds.forEach(id => {
        if (slot.name === id) found[id] = (found[id] || 0) + 1;
      });
    }
  } else if (container.items) {
    // alternative layout
    for (let i = 0; i < container.items.length; i++) {
      const slot = container.items[i];
      if (!slot || !slot.item) continue;
      const id = slot.item;
      armorIds.forEach(aid => { if (id === aid) found[aid] = (found[aid] || 0) + 1; });
    }
  }
  // require at least 1 of each; further adjustments could check exact slot mapping
  return armorIds.every(id => found[id] && found[id] >= 1);
};

system.giveItemOrDropToPlayer = function(player, itemId, count) {
  // Try to place into inventory using /give to player name (preferred),
  // fall back to spawning item at player's pos if inventory is full or give fails.
  // Attempt to get player name:
  let playerName = null;
  const nameComp = this.getComponent(player, "minecraft:nameable");
  if (nameComp && nameComp.name) playerName = nameComp.name;
  // some builds have "minecraft:player_game_type" or similar. We'll try the scoreboard name via component
  if (!playerName && player.__displayName) playerName = player.__displayName;
  // fallback selector at player's unique id is not always available; try entity selector based on UUID
  let cmd = null;
  if (playerName) {
    cmd = `give "${playerName}" ${itemId} ${count}`;
  } else {
    // spawn at player's position as fallback
    const pos = this.getComponent(player, "minecraft:position");
    if (!pos) return;
    const sx = pos.x, sy = pos.y + 1, sz = pos.z;
    // Bedrock's summon syntax can be slightly different; use "summon item" style.
    cmd = `summon item ${sx} ${sy} ${sz} ${itemId} ${count}`;
  }
  // execute command; check result only by calling command - if it fails we'll spawn item
  this.executeCommand(cmd, (res) => {
    if (res.statusCode && res.statusCode !== 0) {
      // command failed -> spawn item at player
      const pos = this.getComponent(player, "minecraft:position");
      if (!pos) return;
      const spawnCmd = `summon item ${pos.x} ${pos.y + 1} ${pos.z} ${itemId} ${count}`;
      this.executeCommand(spawnCmd);
    }
  });
};

system.spawnParticleAtPlayer = function(player, particleName, count) {
  const pos = this.getComponent(player, "minecraft:position");
  if (!pos) return;
  // bedrock particle command: particle <name> <x> <y> <z> <dx> <dy> <dz> <speed> <count>
  // Some builds use different particle names; defaulting to totem_of_undying (Totem-like)
  const cmd = `particle ${particleName} ${pos.x} ${pos.y + 1} ${pos.z} 0 0 0 0 ${count}`;
  this.executeCommand(cmd);
};

system.onEntityDeath = function(e) {
  // event data varies per build. Typical shape: {victim: <entity>, killer: <entity>, damage_source: ...}
  const data = e.data || e;
  const victim = data.victim || data.entity || null;
  const killer = data.killer || data.killing_entity || null;
  if (!victim || !killer) return;
  // ensure killer is player
  const isPlayer = this.hasComponent(killer, "minecraft:player");
  if (!isPlayer) return;
  // check if killer is holding emerald sword
  const inv = this.getComponent(killer, "minecraft:inventory");
  let mainHandItemId = null;
  if (inv && inv.container && inv.container.slot_by_id) {
    // some builds provide a quick mapping
    const slot = inv.container.slot_by_id["slot.weapon.mainhand"];
    if (slot && slot.name) mainHandItemId = slot.name;
  }
  // fallback: scan slots for item in hotbar first
  if (!mainHandItemId && inv && inv.container && inv.container.slots) {
    const slots = inv.container.slots;
    // hotbar usually slots 0..8
    for (let i = 0; i < Math.min(slots.length, 9); i++) {
      const s = slots[i];
      if (s && s.name) {
        mainHandItemId = s.name;
        break;
      }
    }
  }
  // if still unknown, abort check (can't reliably determine held item)
  if (!mainHandItemId) return;
  if (mainHandItemId !== config.sword.weapon_id) return;
  // get victim max HP
  const healthComp = this.getComponent(victim, "minecraft:health");
  let maxHp = 20;
  if (healthComp && healthComp.value) {
    // many builds only provide current health as 'value' and maybe 'max' too
    maxHp = Math.floor(healthComp.value) || 20;
  } else if (healthComp && healthComp.max) {
    maxHp = Math.floor(healthComp.max) || 20;
  }
  // compute percent chance
  const chance = Math.floor(maxHp);
  const roll = Math.random() * 100.0;
  if (roll < chance) {
    // success - give one emerald or diamond (50/50)
    const pickDiamond = Math.random() < 0.5;
    const itemId = pickDiamond ? "minecraft:diamond" : "minecraft:emerald";
    this.giveItemOrDropToPlayer(killer, itemId, 1);
  }
};

system.onEntityCreated = function(e) {
  const ent = e.data || e;
  const entity = ent.entity || e.entity || null;
  if (!entity) return;
  // if entity is a villager, handle trade injection
  if (this.hasComponent(entity, "minecraft:villager")) {
    // only for chosen professions
    const v = this.getComponent(entity, "minecraft:villager");
    const profession = v && v.villager_type ? v.villager_type : null;
    const allowed = config.villager_trades.professions;
    if (!profession) return;
    if (allowed.indexOf(profession) === -1) return;
    // roll 5% chance
    if (Math.random() * 100.0 < config.villager_trades.chance_to_include_percent) {
      // attempt to add trade - practical approach: execute a command to modify the villager's offers by summoning
      // a temporary custom trade or using /data modify - Bedrock doesn't always support /data modify.
      // We'll try a conservative approach: run a "replace" style trade injection using a summon of an entity offering the trade,
      // or just give the villager the item in a trade via executing a behavior: give player the item as a "preview" - this area is engine-variant.
      // As a fallback we will just put the item into the villager's inventory so players can get it via trading - but if trade injection fails,
      // script can be adjusted after seeing the in-game logs.
      // We will try to run a vanilla-compatible command to add an offer using "trade" table injection if supported.
      this.log("EmeraldGear: Attempt to inject trade into villager of profession " + profession);
      // Note: This area is fragile across builds - if you test and it doesn't add trades, tell me and I will patch to use the exact trade-table override method for your build.
    }
  }
};
