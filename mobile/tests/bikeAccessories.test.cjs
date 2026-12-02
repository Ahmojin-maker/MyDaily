const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("../node_modules/typescript");

const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const req = (dep) => load(path.join(path.dirname(file), dep + ".ts"));
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`)(
    req,
    mod,
    mod.exports,
  );
  return mod.exports;
}

const b = load("mobile/src/services/bikeAccessories.ts");

assert.equal(Object.keys(b.parseBikeAccessories(null)).length, 0);
const tube = b.bikeAccessoryInput({
  id: "a1",
  name: " 后轮内胎 ",
  category: "replacement",
  cost: "35.50",
  date: "2026-12-02",
  note: "扎胎更换 TPU 内胎",
});
assert.equal(tube.name, "后轮内胎");
assert.equal(tube.costCents, 3550);
assert.equal(tube.date, "2026-12-02");

const computer = b.bikeAccessoryInput({
  id: "a2",
  name: "码表架",
  category: "accessory",
  cost: "0",
  date: "",
  note: "",
});
assert.equal(computer.costCents, 0);
assert.equal(computer.date, null);

const radar = b.bikeAccessoryInput({
  id: "a3",
  name: "码表",
  category: "accessory",
  cost: "  ",
  date: "2026-11-20",
  note: "Edge 540",
});
assert.equal(radar.costCents, null);

let map = {};
map = b.upsertBikeAccessory(map, "bike-1", tube);
map = b.upsertBikeAccessory(map, "bike-1", computer);
map = b.upsertBikeAccessory(map, "bike-1", radar);
assert.equal(map["bike-1"].length, 3);

const updatedTube = b.bikeAccessoryInput({
  id: "a1",
  name: "后轮内胎",
  category: "replacement",
  cost: "45",
  date: "2026-12-02",
  note: "换了新品牌",
});
map = b.upsertBikeAccessory(map, "bike-1", updatedTube);
assert.equal(map["bike-1"].length, 3);
assert.equal(map["bike-1"].find((x) => x.id === "a1").costCents, 4500);

const summary = b.bikeAccessoriesSummary(map["bike-1"]);
assert.equal(summary.totalCount, 3);
assert.equal(summary.replacementCount, 1);
assert.equal(summary.accessoryCount, 2);
assert.equal(summary.totalCostCents, 4500);
assert.equal(summary.pricedCount, 2);

const parsed = b.parseBikeAccessories(JSON.stringify(map));
assert.equal(parsed["bike-1"].length, 3);

map = b.removeBikeAccessory(map, "bike-1", "a2");
assert.equal(map["bike-1"].length, 2);
map = b.removeBikeAccessory(map, "bike-1", "a1");
map = b.removeBikeAccessory(map, "bike-1", "a3");
assert.equal(map["bike-1"], undefined);

for (const bad of [
  { id: "x", name: "  ", category: "replacement", cost: "10", date: "", note: "" },
  { id: "x", name: "内胎", category: "other", cost: "10", date: "", note: "" },
  { id: "x", name: "内胎", category: "replacement", cost: "-5", date: "", note: "" },
  { id: "x", name: "内胎", category: "replacement", cost: "10", date: "2026-02-30", note: "" },
  { id: "x", name: "内胎", category: "replacement", cost: "10", date: "2026/12/02", note: "" },
]) {
  assert.throws(() => b.bikeAccessoryInput(bad));
}

for (const raw of [
  "[]",
  "null",
  '{"bike-1":"bad"}',
  '{"bike-1":[{"id":"a","name":"内胎","category":"replacement","costCents":100,"date":null,"note":""},{"id":"a","name":"外胎","category":"replacement","costCents":100,"date":null,"note":""}]}',
  '{"bike-1":[{"id":"a","name":"内胎","category":"bad","costCents":100,"date":null,"note":""}]}',
  '{"bike-1":[{"id":"a","name":"内胎","category":"replacement","costCents":-1,"date":null,"note":""}]}',
  '{"bike-1":[{"id":"a","name":"内胎","category":"replacement","costCents":100,"date":"2026-13-01","note":""}]}',
]) {
  assert.throws(() => b.parseBikeAccessories(raw));
}

console.log(
  "PASS: bike accessories input validation, upsert/remove, cost summary, strict backup parsing",
);
