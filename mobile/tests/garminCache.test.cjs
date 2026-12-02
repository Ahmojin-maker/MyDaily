const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('../node_modules/typescript');
const values=new Map(),modules=new Map();let finishNetwork;
const store={getItem:async k=>values.get(k)??null,setItem:async(k,v)=>values.set(k,v),getAllKeys:async()=>[...values.keys()],multiRemove:async keys=>keys.forEach(k=>values.delete(k))};
const response=data=>({ok:true,status:200,json:async()=>data});
function load(file){file=path.resolve(file);if(modules.has(file))return modules.get(file).exports;const module={exports:{}};modules.set(file,module);const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const req=dep=>dep==='@react-native-async-storage/async-storage'?store:dep==='./syncedStorage'?{__esModule:true,default:store}:dep==='react-native'?{Platform:{OS:'ios'}}:load(path.join(path.dirname(file),dep+'.ts'));
vm.runInNewContext(`(function(require,module,exports){${source}\n})`,{console,process:{env:{}},AbortController,setTimeout,clearTimeout,fetch:()=>new Promise(resolve=>{finishNetwork=resolve;})})(req,module,module.exports);return module.exports;}
(async()=>{
 const cache=load('mobile/src/services/garminCache.ts'),api=load('mobile/src/services/api.ts');
 const key='mydaily_running_hub_cache_v1';values.set(key,JSON.stringify({count:4}));
 let preview;const request=api.fetchGarminRunningHub(false,'running',value=>preview=value);
 await new Promise(r=>setImmediate(r));assert.equal(preview.count,4,'saved sport data is delivered before network responds');
 for(const k of ['mydaily_subscriptions_v1','mydaily.mealDiary.v1','runnerAvatar','mydaily_api_token_v1','mydaily.strengthDisplay.records','mydaily.gearPrices.v1','mydaily.bikeAccessories.v1'])values.set(k,'preserve');
 values.set('mydaily_calendar_2026-11','{}');values.set('mydaily_strength_hub_v3','{}');
 let events=0;cache.subscribeGarminReset(()=>events++);
 await cache.clearLocalGarminCache();assert.equal(events,1);assert(!values.has(key));assert(!values.has('mydaily_calendar_2026-11'));assert(!values.has('mydaily_strength_hub_v3'));
 finishNetwork(response({count:999}));await request;assert(!values.has(key),'old in-flight response cannot recreate deleted cache');
 for(const k of ['mydaily_subscriptions_v1','mydaily.mealDiary.v1','runnerAvatar','mydaily_api_token_v1','mydaily.strengthDisplay.records','mydaily.gearPrices.v1','mydaily.bikeAccessories.v1'])assert.equal(values.get(k),'preserve');
 const epoch=cache.garminCacheEpoch();await cache.writeGarminCache(key,{count:5},epoch);assert.equal((await cache.readGarminCache(key)).count,5);
 await cache.clearLocalGarminCache();await cache.writeGarminCache(key,{count:888},epoch);assert(!values.has(key));
 values.set('mydaily_garmin_cache_2026-12-02',JSON.stringify({date:'2026-12-02'}));values.set('mydaily_subscriptions_v1','[]');
 const local=await api.readStartupCache('2026-12-02');assert.equal(local.health.date,'2026-12-02','startup hydration needs no network');
 console.log('PASS: immediate cached preview, offline startup hydration, cache reset scoping, preserved user data and stale response fencing');
})().catch(e=>{console.error(e);process.exitCode=1;});
