// Run with node tools/check-story.cjs. No Minecraft process or save files required.
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  ts = require("typescript");
let modeWrites = 0;
let mode = "Creative",
  beforeMode,
  afterMode,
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
    modeWrites++;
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
const walked = [],
  shots = [],
  titles = [];
const inventory = [{ typeId: "edu:hint" }, { typeId: "minecraft:stick" }];
const grid = new Map(),
  worldProps = new Map();
const dim = {
  getBlock: ({ x, y, z }) => grid.get([x, y, z].join()) ?? { typeId: "minecraft:stone" },
  fillBlocks() {},
  getEntities: (q) =>
    q.tags ? (tags.has(q.tags[0]) ? [{ isValid: true, remove: () => tags.delete(q.tags[0]) }] : []) : npc ? [npc] : [],
  spawnEntity(typeId) {
    npc = {
      typeId,
      id: "santa",
      isValid: true,
      teleport(p) {
        this.pos = p;
        walked.push([p.x, p.y, p.z]);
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
const music = [];
const p = Object.assign(new Player(), {
  id: "one",
  isValid: true,
  playerPermissionLevel: 2,
  getDynamicProperty: (k) => properties.get(k),
  setDynamicProperty: (k, v) => properties.set(k, v),
  getComponent: () => ({
    container: { size: 2, getItem: (i) => inventory[i], setItem: (i) => (inventory[i] = undefined) },
  }),
  inputPermissions: {
    isPermissionCategoryEnabled: (k) => controls.get(k),
    setPermissionCategory: (k, v) => controls.set(k, v),
  },
  camera: { clear() {}, setCamera: (name, options) => shots.push(options) },
  playMusic(track, options) {
    assert.equal(options.loop, true);
    if (track === "edu.mission3_bgm") assert(api.world.gameRules.showCoordinates);
    music.push(track);
  },
  stopMusic() {
    music.push("stop");
  },
  sendMessage() {},
  onScreenDisplay: { setActionBar() {}, setTitle: (t) => titles.push(t.translate) },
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
  BlockVolume: class {},
  EasingType: { InOutSine: "InOutSine" },
  GameMode: { Adventure: "Adventure" },
  GameRule: gameRules,
  PlayerPermissionLevel: { Operator: 2 },
  StructureSaveMode: { World: "World" },
  InputPermissionCategory: { Camera: 1, Movement: 2 },
  world: {
    getDimension: () => dim,
    setDynamicProperty: (k, v) => worldProps.set(k, v),
    getDynamicProperty: (k) => worldProps.get(k),
    gameRules: { showCoordinates: true, keepInventory: true, randomTickSpeed: 3 },
    beforeEvents: { playerGameModeChange: { subscribe: (f) => (beforeMode = f) } },
    getAllPlayers: () => [p],
    afterEvents: {
      playerGameModeChange: { subscribe: (f) => (afterMode = f) },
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
    run: (f) => f(),
    waitTicks: async () => {},
    clearRun: () => {},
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
    if (key === "@minecraft/server-ui")
      return {
        ActionFormData: class {
          title() {
            return this;
          }
          body() {
            return this;
          }
          button() {}
          show() {
            return { selection: 0 };
          }
        },
      };
    if (key === "../missions/mission3/mission3Manager") return compile(path.resolve(path.dirname(file), key));
    if (key === "./giftManager")
      return {
        GiftManager: class {
          removeGifts() {}
          spawnGifts() {
            return [];
          }
        },
      };
    if (key === "./landmarkManager")
      return {
        LandmarkManager: class {
          removeLandmarks() {}
        },
      };
    if (key === "./hintGenerator")
      return {
        HintGenerator: class {
          generate() {
            return { correctGiftIds: [0] };
          }
        },
      };
    if (key.endsWith("Manager") && key.startsWith("../missions/")) {
      const name = key.split("/").pop();
      return {
        [name[0].toUpperCase() + name.slice(1)]: class {
          constructor(lv, onClear) {
            this.onClear = onClear;
          }
          runGame() {
            this.onClear();
          }
        },
      };
    }
    if (key.endsWith("/utils/message")) return { broadcastTitle() {}, setActionBar() {}, systemMessage() {} };
    return compile(path.resolve(path.dirname(file), key));
  });
  return out;
}
const moduleAt = (name) => compile(path.resolve(__dirname, "../scripts/" + name));
function checkQuestions() {
  const { Mission2Config: config } = moduleAt("config/mission2Config");
  const { GiftManager } = moduleAt("missions/mission2/giftManager");
  const { Mission2Manager } = moduleAt("missions/mission2/mission2Manager");
  assert.equal(config.gifts.length, 12);
  const evaluator = new GiftManager();
  const sample = config.rules.lv3.find(
    (r) =>
      r.operator === "AND" && r.conditions[0].not?.wrappingColor === "blue" && r.conditions[1].ribbonColor === "red"
  );
  assert(sample);
  assert(Mission2Manager.prototype.getRuleDescription(sample).includes("ではない"));
  for (const g of config.gifts)
    assert.equal(evaluator.evaluateCondition(g, sample), g.wrappingColor !== "blue" && g.ribbonColor === "red");
  for (const [lv, rules] of Object.entries(config.rules)) {
    const selected = new Set();
    for (const rule of rules) {
      selected.add(Mission2Manager.prototype.selectRandomRule.call({ lv }));
      const manager = new GiftManager();
      let diff = 0,
        last,
        run = 0;
      const seen = new Set();
      for (let i = 0; i < 1000; i++) {
        const g = manager.draw(rule);
        seen.add(g.id);
        const yes = manager.evaluateCondition(g, rule);
        diff += yes ? 1 : -1;
        run = last === yes ? run + 1 : 1;
        last = yes;
        assert(Math.abs(diff) <= 2 && run <= 3);
      }
      assert.equal(seen.size, 12);
    }
    assert.equal(selected.size, rules.length);
  }
  const { levelOneLayout } = moduleAt("missions/mission3/levelOne");
  const { HintGenerator } = moduleAt("missions/mission3/hintGenerator");
  for (let i = 0; i < 1000; i++) {
    const gifts = levelOneLayout();
    const q = new HintGenerator().generate("lv1", { gifts });
    assert.equal(new Set(gifts.map((g) => g.x + "," + g.z)).size, 10);
    assert.equal(q.correctGiftIds.length, 3);
    assert.equal(q.hints.length, 4);
    for (const skip of q.hints)
      assert(gifts.filter((g) => q.hints.every((h) => h === skip || h.evaluate(g))).length > 3);
  }
}
checkQuestions();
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
assert.deepEqual(music, ["stop", "edu.main_bgm"]);
assert.deepEqual(trees, ["edu:none"]);
const rules = api.world.gameRules,
  settings = moduleAt("managers/worldSettings");
assert.equal(mode, "Adventure");
mode = "Creative";
afterMode({ player: p, toGameMode: mode });
assert.equal(mode, "Adventure");
const rug = {
  typeId: "minecraft:red_carpet",
  setType(t) {
    this.typeId = t;
  },
};
grid.set("-813,71,749", rug);
recovery.hideCarpets();
assert.equal(rug.typeId, "minecraft:air");
recovery.restoreCarpets();
assert.equal(rug.typeId, "minecraft:red_carpet");
grid.clear();
for (const target of ["Creative", "Survival", "Spectator", "Adventure"]) {
  const writes = modeWrites;
  const change = { player: p, toGameMode: target, cancel: false };
  beforeMode(change);
  assert.equal(change.toGameMode, "Adventure");
  assert.equal(modeWrites, writes + (target === "Adventure" ? 0 : 1));
  assert.equal(mode, "Adventure");
}
const readonlyTarget = {
  player: p,
  get toGameMode() {
    return "Creative";
  },
  cancel: false,
};
beforeMode(readonlyTarget);
assert(readonlyTarget.cancel);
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
async function checkRoutes() {
  send("accept_request", npc);
  assert.equal(scene, "santa_moving");
  send("ready_1", npc);
  assert.equal(state(), "MISSION1_INTRO");
  assert(!story.canStart(p, story.load(p), "mission1"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual([npc.pos.x, npc.pos.y, npc.pos.z], [-816, 71, 748]);
  assert.equal(scene, "mission1_intro");
  send("ready_1", npc);
  assert(story.canStart(p, story.load(p), "mission1"));
  assert.equal(checkpoint.x, -811);
  assert.equal(music.length, 2);
  p.playerPermissionLevel = 1;
  send("mission2 confirm");
  assert.equal(state(), "MISSION_1");
  p.playerPermissionLevel = 2;
  send("mission2");
  assert.equal(state(), "MISSION_1");
  send("mission2 confirm");
  assert.equal(state(), "MISSION2_INTRO");
  assert.equal(trees.at(-1), "edu:tree");
  assert.deepEqual(npc.pos, { x: -791, y: 31, z: 754 });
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
  const change = { player: p, toGameMode: "Creative", cancel: false };
  beforeMode(change);
  assert(!change.cancel);
  assert.equal(change.toGameMode, "Creative");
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
  const effects = moduleAt("managers/storyEffectManager");
  const paths = moduleAt("config/phaseLocations").santaRoutes;
  const previousTimeout = api.system.runTimeout;
  api.system.runTimeout = (f) => queueMicrotask(f);
  for (const route of ["mission1", "mission2"]) {
    const run = effects.playRoute(p, route, () => true);
    assert(effects.isPresenting());
    send("accept_request", npc);
    assert.equal(state(), "OPENING");
    await run;
    assert(!effects.isPresenting());
    story.guide(p, { ...progress, state: route === "mission1" ? "MISSION1_CLEARED" : "MISSION2_CLEARED" });
    assert.deepEqual(npc.pos, route === "mission1" ? { x: -791, y: 31, z: 754 } : { x: -815, y: 80, z: 762 });
  }
  const { chooseMission } = moduleAt("managers/missionAccessManager");
  p.dimension = dim;
  const bars = ["copper", "exposed_copper", "weathered_copper", "oxidized_copper"]
    .flatMap((t) => [t, "waxed_" + t])
    .map((t) => "minecraft:" + t + "_bars");
  bars.forEach((typeId, i) =>
    grid.set([-796, 71 + Math.floor(i / 4), 752 + (i % 4)].join(), {
      typeId,
      setType(t) {
        this.typeId = t;
      },
    })
  );
  send("mission1 confirm");
  send("ready_1", npc);
  await chooseMission(p, "mission1");
  assert.deepEqual(
    [...grid.values()].map((b) => b.typeId),
    Array(8).fill("minecraft:air")
  );
  assert.deepEqual(JSON.parse(worldProps.get("edu:bars_mission1")), bars);
  assert.equal(scene, "mission1_cleared");
  assert.equal(music.at(-1), "edu.main_bgm");
  assert.deepEqual(npc.pos, { x: -791, y: 31, z: 754 });
  // 旧版でクリア済み、格子だけ残ったワールドを再読み込み。
  const previousMonitor = monitor;
  cache.delete(path.resolve(__dirname, "../scripts/managers/missionAccessManager"));
  const access = moduleAt("managers/missionAccessManager");
  grid.get("-796,71,752").typeId = "minecraft:copper_bars";
  const factoryBar = {
    typeId: "minecraft:iron_bars",
    setType(t) {
      this.typeId = t;
    },
  };
  grid.set("-786,31,743", factoryBar);
  dim.id = "minecraft:overworld";
  p.location = { x: -797, y: 71, z: 753 };
  api.system.currentTick = 20;
  access.watchFireplaces(() => false);
  await monitor();
  assert.equal(grid.get("-796,71,752").typeId, "minecraft:air");
  assert.equal(state(), "MISSION1_CLEARED");
  assert.equal(factoryBar.typeId, "minecraft:air");
  const fireplaceTick = monitor;
  monitor = previousMonitor;
  assert.equal(access.buttonMission({ x: -791, y: 32, z: 754 }), "mission2");
  assert.equal(access.buttonMission({ x: -792, y: 32, z: 753 }), undefined);
  const { mission1Config } = moduleAt("config/mission1Config");
  for (const level of Object.values(mission1Config)) assert.equal(level.rule.requiredSurvivals, 5);
  assert.equal(mission1Config.lv1.rule.timeLimitSeconds, 7);
  assert.equal(mission1Config.lv2.rule.timeLimitSeconds, 15);
  assert.equal(mission1Config.lv3.rule.timeLimitSeconds, 20);
  const afterClear = shots.length;
  await chooseMission(p, "mission1");
  assert.equal(shots.length, afterClear);
  p.camera.fade = () => {};
  p.setRotation = () => {};
  p.tryTeleport = (pos) => {
    p.location = pos;
    return true;
  };
  async function travel(from, to) {
    p.location = from;
    await fireplaceTick();
    assert.deepEqual(p.location, to);
    await fireplaceTick();
  }
  const toFactory = () => travel({ x: -795.5, y: 71, z: 753 }, { x: -785.5, y: 33, z: 758 });
  const toHall = () => travel({ x: -785.5, y: 31, z: 743 }, { x: -798, y: 71, z: 754.5 });
  await toFactory();
  await toHall();
  assert.equal(state(), "MISSION2_INTRO");
  assert(!story.canStart(p, story.load(p), "mission3"));
  await toFactory();
  assert.equal(scene, "mission2_intro");
  send("ready_2", npc);
  assert.deepEqual(npc.pos, { x: -791, y: 31, z: 754 });
  await toHall();
  assert.equal(state(), "MISSION_2");
  await toFactory();
  assert.equal(state(), "MISSION_2");
  await chooseMission(p, "mission2");
  assert(titles.includes("title.story.mission2_cleared"));
  assert.equal(trees.at(-1), "edu:decorated_tree");
  assert.equal(scene, "mission2_cleared");
  assert.equal(music.at(-1), "edu.main_bgm");
  assert.deepEqual(npc.pos, { x: -815, y: 80, z: 762 });
  await toHall();
  assert.equal(scene, "mission3_intro");
  assert(titles.includes("title.story.mission2_arrival") && titles.includes("title.story.return"));
  // Mission3 の制限時間を模擬的に終了させ、リザルトを閉じる前後の再生順を確認する。
  send("ready_3", npc);
  const { Mission3Manager } = moduleAt("missions/mission3/mission3Manager");
  const events = { subscribe() {}, unsubscribe() {} };
  api.world.afterEvents.itemUse = events;
  api.world.afterEvents.playerInteractWithEntity = events;
  api.ItemStack = class {};
  api.ItemLockMode = { inventory: 1 };
  p.playSound = () => {};
  p.runCommand = (cmd) => {
    assert.equal(cmd, "music stop 0");
    music.push(cmd);
    return { successCount: 1 };
  };
  const inventoryComponent = p.getComponent();
  inventoryComponent.container.addItem = () => undefined;
  p.getComponent = () => inventoryComponent;
  Mission3Manager.prototype.getElapsedTime = () => 99999;
  Mission3Manager.prototype.showResult = async () => music.push("result");
  await chooseMission(p, "mission3");
  assert(!rules.showCoordinates);
  assert.deepEqual(music.slice(-5), ["music stop 0", "edu.mission3_bgm", "stop", "result", "edu.main_bgm"]);
  let index = 0;
  for (const route of Object.values(paths))
    for (const { x, y, z } of route) {
      const next = walked.findIndex((pos, i) => i >= index && pos.join() === [x, y, z].join());
      assert(next >= 0, "missing " + [x, y, z]);
      index = next + 1;
    }
  assert.equal(shots.length, 8);
  assert.deepEqual(shots[0].location, { x: -869, y: 90, z: 735 });
  assert.equal(shots[1].easeOptions.easeTime, 6);
  assert(titles.includes("title.story.mission1_cleared"));
  assert(controls.get(1) && controls.get(2));
  api.system.runTimeout = previousTimeout;
  const interrupted = effects.playRoute(p, "mission1", () => true);
  recovery.requestStop();
  await interrupted;
  recovery.clearStop();
  assert(!effects.isPresenting());
  assert(controls.get(1) && controls.get(2));
  console.log("Story recovery and route checks passed");
}
checkRoutes().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
