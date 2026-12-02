const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("../node_modules/typescript");
process.env.TZ = "Asia/Shanghai";
function load(file) {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`, {
    Date,
    console,
  })((dep) => load(path.join(path.dirname(file), dep + ".ts")), m, m.exports);
  return m.exports;
}
const t = load("mobile/src/services/dayTimeline.ts"),
  s = load("mobile/src/services/splitTable.ts");
const night = (day, start, end) => ({
  day,
  sleep: { sleep_start: start, wake_time: end, duration_seconds: 28800 },
});
let r = t.timelineBlocks(
  "2026-12-01",
  [],
  [],
  [
    night("2026-12-01", "23:00", "07:00"),
    night("2026-12-02", "22:30", "06:30"),
  ],
);
assert.equal(r.blocks.length, 2);
assert.equal(r.blocks[0].start, 0);
assert.equal(r.blocks[0].end, 420);
assert.equal(r.blocks[1].start, 1350);
assert.equal(r.blocks[1].end, 1440);
r = t.timelineBlocks(
  "2026-12-01",
  [
    {
      id: "ride",
      date: "2026-11-30",
      start_time: "23:30:00",
      duration_seconds: 7200,
      duration_minutes: 120,
      sport: "cycling",
      name: "骑行",
    },
  ],
  [
    {
      id: "a",
      title: "日程",
      start: "2026-12-01T00:30:00+08:00",
      end: "2026-12-01T01:00:00+08:00",
    },
    { id: "b", title: "全天活动", allDay: true },
  ],
  [],
);
assert.equal(r.blocks.length, 2);
assert(r.blocks.every((b) => b.columns === 2));
assert.equal(r.blocks[0].start, 0);
assert.equal(r.blocks[0].end, 90);
assert.equal(r.untimed[0], "全天 · 全天活动");
r = t.timelineBlocks(
  "2026-12-01",
  [],
  [],
  [
    {
      day: "2026-12-01",
      sleep: { sleep_start: null, wake_time: null, duration_seconds: 1000 },
    },
  ],
);
assert.equal(r.blocks.length, 0);
assert(r.untimed.length);
assert.equal(t.adjacentDay("2026-12-01", -1), "2026-11-30");
const lap = (km, sec, cadence) => ({
  distance_km: km,
  duration_sec: sec,
  cycling_cadence: cadence,
  avg_hr: 140,
});
let rows = s.splitTableRows([lap(10, 1200, 80), lap(5.2, 624, 90)], 1, true);
assert.equal(rows.length, 16);
assert.equal(rows[0][2], "30.0");
assert.equal(rows[0][4], 80);
assert.equal(rows.at(-1)[1], 0.2);
assert.equal(rows.at(-1).length, 5);
rows = s.splitTableRows([lap(1, 120, 60), lap(1, 240, 90)], 2, true);
assert.equal(rows[0][4], 80);
assert.equal(rows[0][2], "20.0");
assert.equal(s.splitTableRows([lap(1, 300)], 1)[0][2], "5:00");
console.log(
  "day timeline: cross-midnight sleep/workout, overlap, all-day, missing data and full cycling splits passed",
);

assert.equal(s.fastestKilometerSeconds([{distance_km:1,duration_sec:310},{distance_km:1,duration_sec:280},{distance_km:0.2,duration_sec:35}]),280);
assert.equal(s.fastestKilometerSeconds([{distance_km:2,duration_sec:500},{distance_km:1,duration_sec:0}]),null);
assert.equal(s.fastestKilometerSeconds([]),null);
console.log('PASS: fastest kilometer uses complete actual laps, excludes fast tails, long averaged laps and missing times');
