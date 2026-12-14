// 実際のTSソースをメモリ上で読み、Minecraftと各ゲームの境界を置き換える。
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const events = {};
function signal(name) {
  return {
    subscribe(fn) {
      assert(!events[name]);
      events[name] = fn;
    },
  };
}
const tags = new Set(),
  titles = [],
  scenes = [],
  props = new Map();
let guide = "",
  registered,
  valid = true,
  games = 0,
  success = true,
  finish,
  canceled = false,
  recovered = 0;
class Player {
  id = "p";
  get isValid() {
    return valid;
  }
  getDynamicProperty(k) {
    return props.get(k);
  }
  setDynamicProperty(k, v) {
    props.set(k, v);
  }
  hasTag(k) {
    return tags.has(k);
  }
  addTag(k) {
    tags.add(k);
  }
  removeTag(k) {
    tags.delete(k);
  }
  stopMusic() {}
  onScreenDisplay = {
    setTitle(t) {
      if (t) titles.push(t);
    },
    setActionBar(t) {
      guide = t;
    },
  };
  dimension = { getEntities: () => [santa] };
}
const player = new Player();
const santa = {
  id: "s",
  typeId: "edu:santa_claus_red",
  isValid: true,
  runCommand(cmd) {
    scenes.push(cmd.split(" ").pop());
    return { successCount: 1 };
  },
};
const world = {
  afterEvents: {
    playerSpawn: signal("spawn"),
    playerLeave: signal("leave"),
    worldLoad: signal("load"),
    itemUse: signal("item"),
    playerInteractWithEntity: signal("talk"),
  },
  getAllPlayers: () => [player],
  getDynamicProperty: () => registered,
  setDynamicProperty: (_, v) => (registered = v),
  getEntity: (id) => (id === santa.id ? santa : undefined),
  sendMessage(m) {
    throw Error(m);
  },
};
const system = {
  currentTick: 0,
  afterEvents: { scriptEventReceive: signal("story") },
  runInterval(fn) {
    events.tick = fn;
  },
};
let selected,
  ready = true,
  testMode = false;
class Game {
  constructor(level) {
    selected = level;
  }
  prepare() {
    return ready;
  }
  static recover() {
    recovered++;
  }
  async runGame() {
    games++;
    return new Promise((resolve) => {
      finish = () => resolve(success);
    });
  }
}
class Form {
  title() {
    return this;
  }
  body() {
    return this;
  }
  button() {
    return this;
  }
  async show() {
    return { canceled, selection: 0 };
  }
}
const cache = new Map();
function load(file) {
  if (path.basename(file) === "testMode")
    return {
      get isTestMode() {
        return testMode;
      },
    };
  if (file === "@minecraft/server") return { world, system, Player };
  if (file === "@minecraft/server-ui") return { ActionFormData: Form };
  if (file === "@minecraft/vanilla-data") return { MinecraftItemTypes: { Stick: "stick" } };
  if (path.basename(file).match(/^mission[123](Stage)?Manager$/))
    return { Mission1StageManager: Game, Mission2Manager: Game, Mission3Manager: Game };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const js = ts.transpileModule(fs.readFileSync(file + ".ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function("require", "exports", js)(
    (id) => load(id.startsWith(".") ? path.resolve(path.dirname(file), id) : id),
    exports
  );
  return exports;
}
load(path.resolve("scripts/main"));
const send = (message) => events.story({ id: "edu:story", message, initiator: player, sourceEntity: santa });
const state = () => JSON.parse(props.get("edu:story_progress")).state;
const flush = () => new Promise((resolve) => setImmediate(resolve));
async function play(id, level) {
  const before = games;
  send("start mission" + id + " lv" + level);
  send("start mission" + id + " lv" + level);
  assert.equal(games, before + 1);
  assert.equal(guide, "");
  events.tick();
  assert.equal(guide, "");
  finish();
  await flush();
  assert(guide);
}
async function test() {
  events.load();
  events.spawn({ player, initialSpawn: true });
  assert.equal(state(), "OPENING");
  assert.equal(titles.length, 1);
  send("finish_story");
  send("arrive_mission2");
  send("start mission1 lv1");
  assert.equal(games, 0);
  send("accept_request");
  send("accept_request");
  canceled = true;
  events.item({ source: player, itemStack: { typeId: "stick" } });
  await flush();
  assert.equal(state(), "MISSION1_INTRO");
  assert.equal(games, 0);
  testMode = true;
  ready = false;
  player.isSneaking = true;
  const stick = () => events.item({ source: player, itemStack: { typeId: "stick" } });
  stick();
  assert.equal(selected, "lv3");
  assert.equal(state(), "MISSION1_INTRO");
  assert.equal(games, 0);
  player.isSneaking = false;
  stick();
  assert.equal(selected, "lv1");
  ready = true;
  testMode = false;
  for (let id = 1; id <= 3; id++) {
    assert.equal(state(), "MISSION" + id + "_INTRO");
    success = false;
    await play(id, 1);
    assert.equal(state(), "MISSION_" + id);
    assert.match(guide, /0\/2/);
    success = true;
    await play(id, 3);
    assert.match(guide, /0\/2/);
    await play(id, 1);
    assert.match(guide, /1\/2/);
    events.spawn({ player, initialSpawn: false });
    assert.match(guide, /1\/2/);
    await play(id, 2);
    assert.equal(state(), "MISSION" + id + "_CLEARED");
    const before = titles.length;
    await play(id, 3);
    assert.equal(titles.length, before);
    if (id === 1) {
      assert(tags.has("edu:fireplace_open"));
      events.talk({ player, target: santa });
      assert.match(guide, /ツリー/);
      send("tree_seen");
      assert.match(guide, /だんろ/);
      assert.equal(scenes.at(-1), "mission1_fireplace");
    }
    events.leave({ playerId: player.id });
    events.spawn({ player, initialSpawn: true });
    assert.equal(titles.length, before);
    if (id < 3) send("arrive_mission" + (id + 1));
  }
  send("finish_story");
  assert.equal(state(), "ENDING");
  assert(tags.has("edu:tree_complete") && tags.has("edu:upstairs_open") && tags.has("edu:story_ending"));
  const n = games;
  send("start mission3 lv3");
  assert.equal(games, n);
  assert.equal(titles.length, 8);
  assert.equal(new Set(scenes).size, 12);
  props.set("edu:running_mission", "mission3");
  events.leave({ playerId: player.id });
  events.spawn({ player, initialSpawn: true });
  events.tick();
  assert.equal(recovered, 1);
  assert.equal(titles.length, 8);
  console.log("11 phases, 12 scenes, level gating, retries, double starts, restore and recovery OK");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
