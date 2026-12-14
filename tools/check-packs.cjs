const fs = require("node:fs");
const assert = require("node:assert/strict");
const bp = "behavior_packs/christmas_mission/";
const rp = "resource_packs/christmas_mission/";
const json = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const files = (dir) =>
  fs
    .readdirSync(dir, { recursive: true })
    .filter((name) => name.endsWith(".json"))
    .map((name) => dir + name);
const packs = [...files(bp), ...files(rp)];
packs.forEach(json);
const manifest = json(bp + "manifest.json");
for (const { module_name: name, version } of manifest.dependencies) {
  assert.equal(version, { "@minecraft/server": "2.2.0", "@minecraft/server-ui": "2.1.0" }[name]);
  assert.equal(json("package.json").dependencies[name], version);
  const lock = json("package-lock.json").packages;
  assert.equal(lock[""].dependencies[name], version);
  assert.equal(lock["node_modules/" + name].version, version);
}
assert(manifest.modules.some((m) => m.type === "data"));
const models = files(rp + "models/").flatMap((p) => json(p)["minecraft:geometry"].map((m) => m.description.identifier));
assert.equal(new Set(models).size, models.length);
const terrain = json(rp + "textures/terrain_texture.json").texture_data;
const items = json(rp + "textures/item_texture.json").texture_data;
function png(path) {
  assert(fs.existsSync(rp + path.replace(/\.png$/, "") + ".png"), path);
}
for (const { textures } of Object.values({ ...terrain, ...items })) png(textures);
for (const tile of json(rp + "textures/flipbook_textures.json")) {
  assert.equal(terrain[tile.atlas_tile].textures, tile.flipbook_texture);
}
const blocks = json(rp + "blocks.json");
const clients = files(rp + "entity/").map((p) => json(p)["minecraft:client_entity"].description);
const animations = files(rp + "animations/").flatMap((p) => Object.keys(json(p).animations));
for (const c of clients) {
  Object.values(c.textures).forEach(png);
  for (const id of Object.values(c.geometry)) assert(models.includes(id), id);
  for (const id of Object.values(c.animations ?? {})) assert(animations.includes(id), id);
}
for (const [dir, type, key] of [
  ["blocks", "block", "tile"],
  ["entities", "entity", "entity"],
  ["items", "item", "item"],
]) {
  for (const p of files(bp + dir + "/")) {
    const {
      description: { identifier: id },
      components,
    } = json(p)["minecraft:" + type];
    for (const locale of ["ja_JP", "en_US"]) {
      const lang = fs.readFileSync(rp + "texts/" + locale + ".lang", "utf8");
      assert(
        lang.split(/\r?\n/).some((line) => line.startsWith(key + "." + id + ".name=")),
        id
      );
    }
    if (type === "block") {
      assert(blocks[id], id);
      assert(models.includes(components["minecraft:geometry"]), id);
      for (const mat of Object.values(components["minecraft:material_instances"])) assert(terrain[mat.texture], id);
      for (const name of components["minecraft:custom_components"] ?? []) {
        assert(fs.readFileSync("scripts/main.ts", "utf8").includes('registerCustomComponent("' + name + '"'), name);
      }
    }
    if (type === "entity")
      assert(
        clients.some((c) => c.identifier === id),
        id
      );
    if (type === "item") assert(items[components["minecraft:icon"]], id);
  }
}
assert.equal(Object.keys(blocks).length, files(bp + "blocks/").length + 1);
console.log(packs.length + " JSON files, " + models.length + " unique models, pack references OK");
