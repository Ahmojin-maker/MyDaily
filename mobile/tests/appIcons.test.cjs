const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  ts = require("../node_modules/typescript");
function load(platform, native) {
  const m = { exports: {} };
  const code = ts.transpileModule(
    fs.readFileSync("mobile/src/services/appIcons.ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  vm.runInNewContext(`(function(module,exports,require){${code}\n})`)(
    m,
    m.exports,
    (name) =>
      name === "react-native"
        ? { Platform: { OS: platform } }
        : name === "expo-modules-core"
          ? { requireOptionalNativeModule: () => native }
          : name,
  );
  return m.exports;
}
(async () => {
  for (const platform of ["ios", "web", "android"]) {
    const p = load(platform, null);
    assert.equal((await p.readAppIcon()).supported, false);
    await assert.rejects(() => p.changeAppIcon("Photo01"));
    assert.equal(p.appIcons.length, 12);
  }
  let active = "default";
  const native = {
    getIconAsync: async () => ({ supported: true, name: active }),
    setIconAsync: async (name) => {
      if (name === "Photo02") throw Error("system rejected");
      active = name;
      return active;
    },
  };
  const p = load("ios", native);
  await p.changeAppIcon("Photo01");
  assert.equal((await p.readAppIcon()).name, "Photo01");
  await assert.rejects(() => p.changeAppIcon("unknown"));
  await assert.rejects(() => p.changeAppIcon("Photo02"));
  assert.equal((await p.readAppIcon()).name, "Photo01");
  await p.changeAppIcon("default");
  assert.equal((await p.readAppIcon()).name, "default");
  const configured = JSON.parse(fs.readFileSync("mobile/app.json")).expo.ios
    .infoPlist.CFBundleIcons.CFBundleAlternateIcons;
  for (const icon of p.appIcons.slice(1)) {
    const file = configured[icon.name].CFBundleIconFiles[0];
    for (const scale of [2, 3])
      assert.ok(
        fs.existsSync(
          `mobile/modules/mydaily-appearance/ios/Resources/${file}@${scale}x.png`,
        ),
      );
  }
  console.log(
    "PASS: 12 icons, native success/failure/default restore, unsupported preview and all bundled resource references",
  );
})();
