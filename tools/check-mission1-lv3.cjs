// Minecraft の代わりに小さな立体ステージを用意し、実際のラウンド処理を実行する。
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
function load(file, imports) {
  const js = ts.transpileModule(fs.readFileSync("scripts/" + file + ".ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  new Function("require", "exports", js)((id) => imports[id], exports);
  return exports;
}
const config = load("config/mission1Config", {}).mission1Config;
class Unloaded extends Error {}
class Outside extends Error {}
const blocks = new Map();
let movement = true,
  damage = 0,
  respawns = 0,
  rounds = 0,
  win = false,
  reads = 0,
  game;
const sounds = [],
  particles = [];
const player = {
  isValid: true,
  dimension: {
    heightRange: { min: -64, max: 319 },
    getBlock({ x, y, z }) {
      reads++;
      assert(y >= -64 && y <= 319);
      if (x === 3 && z === 4) throw new Unloaded();
      const typeId = blocks.get([x, y, z].join()) ?? "minecraft:air";
      return { typeId, isAir: typeId === "minecraft:air" };
    },
  },
  inputPermissions: {
    isPermissionCategoryEnabled: () => movement,
    setPermissionCategory(_, v) {
      movement = v;
    },
  },
  sendMessage() {},
  stopMusic() {},
  playMusic() {},
  setRotation() {},
  setSpawnPoint() {
    respawns++;
  },
  playSound(s) {
    sounds.push(s);
  },
  spawnParticle(p) {
    particles.push(p);
  },
  applyDamage() {
    damage++;
  },
};
const { Mission1StageManager } = load("missions/mission1/mission1StageManager", {
  "@minecraft/server": {
    BlockVolume: class {
      constructor(from, to) {
        this.from = from;
        this.to = to;
      }
    },
    InputPermissionCategory: { Movement: 1 },
    EntityDamageCause: { entityExplosion: 1 },
    LocationInUnloadedChunkError: Unloaded,
    LocationOutOfWorldBoundariesError: Outside,
    system: { waitTicks: async () => {} },
  },
  "@minecraft/vanilla-data": { MinecraftBlockTypes: new Proxy({}, { get: (_, name) => name }) },
  "../../config/mission1Config": { mission1Config: config },
  "../../utils/message": { systemMessage() {}, broadcastTitle() {}, setActionBar() {} },
  "../../utils/location": {
    convertToDLoc: (_, pos) => pos,
    toBlockLocation: (p) => p,
    isSameLocation: (p, q) => p.x === q.x && p.y === q.y && p.z === q.z,
  },
  "../../utils/teleport": {
    fadeTp: async (p, start) => {
      rounds++;
      if (game.lv === "lv1") {
        assert.deepEqual(start, { x: -813, y: 71, z: 749 });
        const { x, y, z } = game.correctPos;
        assert(y === 71 && x >= -812 && x <= -804 && z >= 750 && z <= 758);
        assert(game.makeCorrectPosText().includes("(~" + (x - start.x) + ", ~" + (z - start.z) + ")"));
        p.location = game.correctPos;
        return;
      }
      assert.equal(start.x % 1, 0.5);
      assert.equal(start.z % 1, 0.5);
      assert.notEqual(game.correctPos.y, start.y);
      p.location = win ? game.correctPos : start;
    },
  },
});
async function testStageStart() {
  let fills = 0;
  player.setSpawnPoint = (pos) => assert.deepEqual(pos, { x: -811, y: 71, z: 745 });
  player.dimension.fillBlocks = (area, type, options) => {
    fills++;
    assert.deepEqual(area.from, { x: -813, y: 71, z: 749 });
    assert.deepEqual(area.to, { x: -804, y: 71, z: 758 });
    assert.equal(type, "Air");
    const types = new Set(options.blockFilter.includeTypes);
    assert.equal(types.size, 16);
    for (const name of types) assert(name.endsWith("Carpet") && !name.includes("Moss"));
  };
  for (const lv of ["lv2", "lv3"]) new Mission1StageManager(lv).initialize(player);
  assert.equal(fills, 0);
  game = new Mission1StageManager("lv1");
  rounds = 0;
  assert(await game.runGame(player));
  assert.equal(rounds, 5);
  assert.equal(fills, 1);
  assert(await game.runGame(player));
  assert.equal(fills, 2);
  console.log("Mission1 spawn, Lv1 carpet bounds, filter, relative targets and retry OK");
}
async function test() {
  game = new Mission1StageManager("lv3");
  const [green, red, yellow] = ["green", "red", "yellow"].map((c) => "minecraft:" + c + "_concrete");
  assert.equal(await game.runGame(player), false);
  blocks.set("0,-61,0", green);
  blocks.set("1,-57,1", red);
  blocks.set("1,-56,1", "stone");
  blocks.set("2,-57,2", yellow);
  blocks.set("2,-55,2", "stone");
  blocks.set("4,-57,4", "minecraft:stone");
  assert.equal(await game.runGame(player), false);
  assert.equal(respawns, 0);
  assert.equal(rounds, 0);
  blocks.set("9,-57,9", yellow);
  blocks.set("8,-57,8", red);
  assert(game.prepare(player));
  assert.deepEqual(
    game.validPositions.map((p) => [p.x, p.y, p.z]),
    [
      [0, -60, 0],
      [8, -56, 8],
      [9, -56, 9],
    ]
  );
  const initial = reads;
  for (let i = 0; i < 1000; i++) await game.runRound(player);
  assert.equal(reads, initial);
  rounds = 0;
  assert.equal(await game.runGame(player), false);
  assert.equal(rounds, 3);
  assert.equal(damage, 1);
  assert(movement);
  assert(sounds.includes("random.explode"));
  assert(particles.includes("minecraft:huge_explosion_emitter"));
  blocks.delete("0,-61,0");
  assert.equal(await game.runGame(player), false);
  assert.equal(respawns, 1);
  blocks.set("5,-61,5", red);
  win = true;
  rounds = 0;
  assert.equal(await game.runGame(player), true);
  assert.equal(rounds, 9);
  assert.equal(respawns, 2);
  assert(movement);
  await testStageStart();
  console.log("Mission1 Lv3: floor bounds, obstacles, 1000 draws, failure, retry and clear OK");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
