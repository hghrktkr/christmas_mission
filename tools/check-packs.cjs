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
        lang.split(/\r?\n/).some((line) => line.startsWith(key + "." + id + (type === "item" ? "=" : ".name="))),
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
// Summary
console.log(packs.length + " JSON files, " + models.length + " unique models, pack references OK");

const tags = [
  "opening",
  "mission1_intro",
  "mission1",
  "mission1_cleared",
  "mission1_fireplace",
  "mission2_intro",
  "mission2",
  "mission2_cleared",
  "mission3_intro",
  "mission3",
  "mission3_cleared",
  "ending",
];
const commands = {
  opening: "/scriptevent edu:story accept_request",
  mission1_cleared: "/dialogue change @s mission1_fireplace @initiator",
  mission3_cleared: "/scriptevent edu:story finish_story",
};
const locales = json(rp + "texts/languages.json");
for (const locale of ["ja_JP", "en_US"]) assert(locales.includes(locale));
const translations = locales.map((locale) => {
  const lines = fs
    .readFileSync(rp + "texts/" + locale + ".lang", "utf8")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("dialog.santa."));
  const keys = lines.map((line) => line.split("=")[0]);
  assert.equal(new Set(keys).size, keys.length, locale);
  return new Set(lines.filter((line) => /=.\S*/.test(line)).map((line) => line.split("=")[0]));
});
function translated(field, key) {
  assert.deepEqual(field.rawtext, [{ translate: key }]);
  for (const keys of translations) assert(keys.has(key), key);
}
assert.equal(files(bp + "dialogue/").length, tags.length);
for (const tag of tags) {
  const scenes = json(bp + "dialogue/santa_" + tag + ".json")["minecraft:npc_dialogue"].scenes;
  assert.equal(scenes.length, 1);
  const scene = scenes[0];
  assert.equal(scene.scene_tag, tag);
  translated(scene.npc_name, "dialog.santa.name");
  translated(scene.text, "dialog.santa." + tag + ".text");
  assert.equal(scene.buttons?.length ?? 0, commands[tag] ? 1 : 0);
  if (commands[tag]) {
    translated(scene.buttons[0].name, "dialog.santa." + tag + ".button");
    assert.deepEqual(scene.buttons[0].commands, [commands[tag]]);
  }
}
const controllers = files(rp + "render_controllers/").flatMap((p) => Object.keys(json(p).render_controllers));
for (const c of clients)
  for (const id of c.render_controllers) assert(id === "controller.render.default" || controllers.includes(id), id);
const sounds = json(rp + "sounds/sound_definitions.json").sound_definitions;
for (const sound of Object.values(sounds))
  for (const entry of sound.sounds) assert(fs.existsSync(rp + entry.name + ".ogg"), entry.name);
const resources = json(rp + "manifest.json");
assert(
  resources.dependencies.some(
    (dep) => dep.uuid === manifest.header.uuid && dep.version.join(".") === manifest.header.version.join(".")
  )
);
assert.deepEqual(manifest.dependencies.map((d) => d.module_name).sort(), ["@minecraft/server", "@minecraft/server-ui"]);
const uuids = [manifest, resources].flatMap((pack) => [pack.header, ...pack.modules].map((m) => m.uuid));
assert.equal(new Set(uuids).size, uuids.length);
console.log(
  tags.length +
    " scenes, " +
    Object.keys(commands).length +
    " commands, " +
    Object.keys(sounds).length +
    " sounds, controllers and manifests OK"
);
