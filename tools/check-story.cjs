// Run with node tools/check-story.cjs. No Minecraft process or save files required.
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  ts = require("typescript");
let mode = "Creative",
  beforeMode,
  afterRule,
  settingsTick;
const declarations = fs.readFileSync(require.resolve("@minecraft/server/index.d.ts"), "utf8");
const enumBody = declarations.split("export enum GameRule {")[1].split("}")[0];
const gameRules = Object.fromEntries([...enumBody.matchAll(/(\w+) = '(\w+)'/g)].map(([, name, key]) => [name, key]));
assert.equal(Object.keys(gameRules).length, 37);
class Player {
  getGameMode() {
    return mode;
  }
  setGameMode(value) {
    mode = value;
  }
}
const properties = new Map(),
  snapshots = new Map(),
  timeouts = [],
  tags = new Set(),
  controls = new Map();
let spawn,
  event,
  monitor,
  npc,
  scene,
  busy = false,
  fail = false,
  restored = 0,
  loc,
  checkpoint,
  resetCount = 0;
const inventory = [{ typeId: "edu:hint" }, { typeId: "minecraft:stick" }];
const dim = {
  getBlock: () => true,
  getEntities: (q) =>
    q.tags ? (tags.has(q.tags[0]) ? [{ isValid: true, remove: () => tags.delete(q.tags[0]) }] : []) : npc ? [npc] : [],
  spawnEntity(typeId) {
    npc = {
      typeId,
      id: "santa",
      isValid: true,
      teleport(p) {
        this.pos = p;
      },
      runCommand(cmd) {
        if (fail) return { successCount: 0 };
        scene = cmd.split(" ").pop();
        return { successCount: 1 };
      },
    };
    return npc;
  },
};
const p = Object.assign(new Player(), {
  id: "one",
  isValid: true,
  playerPermissionLevel: 2,
  getDynamicProperty: (k) => properties.get(k),
  setDynamicProperty: (k, v) => properties.set(k, v),
  getComponent: () => ({
    container: { size: 2, getItem: (i) => inventory[i], setItem: (i) => (inventory[i] = undefined) },
  }),
  inputPermissions: { setPermissionCategory: (k, v) => controls.set(k, v) },
  camera: { clear() {} },
  stopMusic() {},
  sendMessage() {},
  onScreenDisplay: { setActionBar() {} },
  teleport(pos) {
    loc = pos;
  },
  setSpawnPoint(pos) {
    checkpoint = pos;
  },
});
const trees = [];
const treeSize = { x: 24, y: 36, z: 25 };
const api = {
  Player,
  GameMode: { Adventure: "Adventure" },
  GameRule: gameRules,
  PlayerPermissionLevel: { Operator: 2 },
  StructureSaveMode: { World: "World" },
  InputPermissionCategory: { Camera: 1, Movement: 2 },
  world: {
    getDimension: () => dim,
    gameRules: { showCoordinates: true, keepInventory: true, randomTickSpeed: 3 },
    beforeEvents: { playerGameModeChange: { subscribe: (f) => (beforeMode = f) } },
    getAllPlayers: () => [p],
    afterEvents: {
      gameRuleChange: { subscribe: (f) => (afterRule = f) },
      playerSpawn: { subscribe: (f) => (spawn = f) },
    },
    structureManager: {
      get: (k) =>
        ["edu:none", "edu:tree", "edu:decorated_tree"].includes(k) ? { id: k, size: treeSize } : snapshots.get(k),
      delete: (k) => snapshots.delete(k),
      createFromWorld(k, d, a, b, o) {
        assert.equal(o.includeEntities, false);
        assert.equal(o.saveMode, "World");
        snapshots.set(k, k);
      },
      place(structure, dimension, position, options) {
        if (structure.id) {
          assert.equal(dimension, dim);
          assert.deepEqual(position, { x: -865, y: 71, z: 731 });
          assert.equal(options.includeEntities, false);
          trees.push(structure.id);
          return;
        }
        restored++;
      },
    },
  },
  system: {
    afterEvents: { scriptEventReceive: { subscribe: (f) => (event = f) } },
    runTimeout: (f) => timeouts.push(f),
    runInterval: (f, ticks) => (ticks === 20 ? (settingsTick = f) : (monitor = f)),
  },
};
const cache = new Map();
function compile(file) {
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  const src = ts.transpileModule(fs.readFileSync(file + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function("exports", "require", src)(out, (key) => {
    if (key === "@minecraft/server") return api;
    if (key.endsWith("/utils/message")) return { broadcastTitle() {}, setActionBar() {} };
    return compile(path.resolve(path.dirname(file), key));
  });
  return out;
}
const moduleAt = (name) => compile(path.resolve(__dirname, "../scripts/" + name));
const story = moduleAt("managers/storyManager"),
  recovery = moduleAt("managers/recovery");
const locations = moduleAt("config/phaseLocations").phaseLocations;
const send = (message, sourceEntity = p) => event({ id: "edu:story", message, sourceEntity });
const state = () => story.load(p).state;
story.startStory(
  () => busy,
  () => resetCount++
);
spawn({ player: p, initialSpawn: true });
assert.equal(scene, "opening");
assert.deepEqual(trees, ["edu:none"]);
const rules = api.world.gameRules,
  settings = moduleAt("managers/worldSettings");
assert.equal(mode, "Adventure");
const change = { toGameMode: "Creative", cancel: false };
beforeMode(change);
assert(change.cancel);
assert.equal(rules.showCoordinates, false);
rules.keepInventory = false;
afterRule({ rule: "keepInventory" });
assert(rules.keepInventory);
rules.randomTickSpeed = 100;
afterRule({ rule: "randomTickSpeed" });
assert.equal(rules.randomTickSpeed, 3);
mode = "Creative";
settingsTick();
assert.equal(mode, "Adventure");
settings.missionCoordinates(true);
rules.showCoordinates = false;
afterRule({ rule: "showCoordinates" });
assert(rules.showCoordinates);
settings.missionCoordinates(false);
assert(!rules.showCoordinates);
const expected = moduleAt("config/gameRuleConfig").gameRuleConfig;
assert.equal(Object.keys(expected).length, 37);
for (const key of Object.values(gameRules)) {
  const value = expected[key];
  assert.equal(rules[key], value, key);
  rules[key] = typeof value === "number" ? value + 1 : !value;
  afterRule({ rule: key });
  assert.equal(rules[key], value, key);
}
assert.equal(rules.maxCommandChainLength, 0);
assert.equal(rules.functionCommandLimit, 5);
assert.equal(rules.fireDamage, false);
assert.equal(controls.size, 2);
assert(!inventory[0]);
assert(inventory[1]);
assert.equal(Object.keys(locations).length, 11);
assert(!story.canStart(p, story.load(p), "mission1"));
send("accept_request", npc);
assert.equal(scene, "mission1_intro");
send("ready_1", npc);
assert(story.canStart(p, story.load(p), "mission1"));
assert.equal(checkpoint.x, -811);
p.playerPermissionLevel = 1;
send("mission2 confirm");
assert.equal(state(), "MISSION_1");
p.playerPermissionLevel = 2;
send("mission2");
assert.equal(state(), "MISSION_1");
send("mission2 confirm");
assert.equal(state(), "MISSION2_INTRO");
assert.equal(trees.at(-1), "edu:tree");
assert.equal(npc.pos.z, 756);
assert.equal(loc.y, 33);
assert(story.load(p).missions.mission1.lv1);
assert(!story.load(p).missions.mission1.lv2);
npc = undefined;
monitor();
assert(npc);
assert.equal(scene, "mission2_intro");
fail = true;
story.guide(p, story.load(p));
fail = false;
send("ready_2", npc);
timeouts.shift()();
assert.equal(scene, "mission2");
fail = true;
story.guide(p, story.load(p));
fail = false;
scene = "";
timeouts.shift()();
assert.equal(scene, "mission2");
for (const tag of ["mission2_crane", "mission2_gift", "mission3_gift", "mission3_landmark"]) tags.add(tag);
for (const lava of [true, false]) recovery.backupStage("lv2", lava);
properties.set(recovery.ACTIVITY, "mission2");
spawn({ player: p, initialSpawn: true });
assert.equal(restored, 2);
assert(!snapshots.size);
assert(!tags.size);
assert.equal(loc.y, 33);
const before = JSON.stringify(story.load(p));
busy = true;
send("recover");
assert(recovery.isStopping());
busy = false;
timeouts.shift()();
assert(!story.isRecovering());
assert.equal(JSON.stringify(story.load(p)), before);
send("mission3 confirm");
assert.equal(trees.at(-1), "edu:decorated_tree");
send("ready_3", npc);
assert.equal(checkpoint.y, 80);
spawn({ player: p, initialSpawn: false });
assert.equal(scene, "mission3");
send("ending confirm");
assert.equal(state(), "ENDING");
assert.equal(trees.at(-1), "edu:decorated_tree");
change.cancel = false;
beforeMode(change);
assert(!change.cancel);
mode = "Creative";
rules.keepInventory = false;
rules.showCoordinates = true;
afterRule({ rule: "keepInventory" });
settingsTick();
spawn({ player: p, initialSpawn: true });
assert.equal(mode, "Creative");
assert(!rules.keepInventory);
assert(rules.showCoordinates);
assert(story.ids.every((k) => story.load(p).missions[k].lv1));
send("reset confirm");
assert.equal(state(), "OPENING");
assert.equal(resetCount, 4);
assert.equal(trees.at(-1), "edu:none");
const { syncTree } = moduleAt("managers/treeManager");
const progress = story.load(p);
progress.missions.mission1.lv1 = true;
syncTree(progress);
assert.equal(trees.at(-1), "edu:tree");
const count = trees.length;
progress.missions.mission1.lv2 = true;
syncTree(progress);
assert.equal(trees.length, count);
progress.missions.mission2.lv1 = true;
treeSize.x = 25;
syncTree(progress);
assert.equal(trees.length, count);
treeSize.x = 24;
syncTree(progress);
assert.equal(trees.at(-1), "edu:decorated_tree");
progress.missions.mission3.lv1 = true;
syncTree(progress);
assert.equal(trees.length, count + 1);
assert.equal(mode, "Adventure");
assert(rules.keepInventory);
assert(!rules.showCoordinates);
assert(story.ids.every((k) => !story.load(p).missions[k].lv1));
console.log("Story recovery checks passed");
