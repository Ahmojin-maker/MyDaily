const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('../node_modules/typescript');
const code = ts.transpileModule(fs.readFileSync('mobile/src/services/cloudFolder.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function bridge(native,expoGo=false) {
 const calls=[]; const module={exports:{}};
 const Directory={pickDirectoryAsync:async()=>{calls.push('expo-picker');return{uri:'file:///legacy/'};}};
 vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{})(name=>name==='expo'?{isRunningInExpoGo:()=>expoGo}:name==='expo-file-system'?{Directory,File:class{}}:{requireOptionalNativeModule:()=>native},module,module.exports);
 return {...module.exports,calls};
}
(async()=>{
 const direct=bridge({pickAsync:async()=>({uri:'file:///native/',bookmark:'saved'})});
 const result=await direct.pickFolder();assert.equal(result.uri,'file:///native/');assert.equal(result.bookmark,'saved');assert.equal(direct.calls.length,0,'IPA uses native picker instead of Expo shared picker');
 const legacy=bridge({bookmarkAsync:async()=> 'legacy-bookmark'});await assert.rejects(legacy.pickFolder(),/最新 IPA/);assert.equal(legacy.calls.length,0);
 const missing=bridge(null);await assert.rejects(missing.pickFolder(),/最新 IPA/);assert.equal(missing.calls.length,0);
 const go=bridge(null,true);assert.equal((await go.pickFolder()).uri,'file:///legacy/');
 const cancelled=bridge({pickAsync:async()=>{throw Error('cancelled');}});await assert.rejects(cancelled.pickFolder(),/cancelled/);assert.equal(cancelled.calls.length,0,'cancel/error must not open a second picker');
 console.log('PASS: native picker routing, missing native interface rejection, Expo-only fallback, bookmark forwarding, cancellation propagation');
})().catch(error=>{console.error(error);process.exitCode=1;});
