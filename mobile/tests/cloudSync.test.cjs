// Run with: node mobile/tests/cloudSync.test.cjs (from repository root).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ts = require('../node_modules/typescript');
const folder = new Map();
let failWrite = false;
function device(seed = {}) {
  const values = new Map(Object.entries(seed)); const secrets = new Map(); const modules = new Map();
  const store = {getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{values.set(k,v);},removeItem:async k=>{values.delete(k);},multiSet:async pairs=>{for(const [k,v] of pairs)values.set(k,v);},multiRemove:async keys=>{for(const k of keys)values.delete(k);}};
  const keyObject = bytes=>({bytes,encoded:async()=>bytes.toString('hex')});
  const cryptoAPI = {
    randomUUID:crypto.randomUUID,
    AESEncryptionKey:{generate:async()=>keyObject(crypto.randomBytes(32)),import:async(hex)=>keyObject(Buffer.from(hex,'hex'))},
    AESSealedData:{fromCombined: value=>Buffer.from(value,'base64')},
    aesEncryptAsync:async(data,key)=>{const iv=crypto.randomBytes(12);const cipher=crypto.createCipheriv('aes-256-gcm',key.bytes,iv);const value=Buffer.concat([iv,cipher.update(data),cipher.final(),cipher.getAuthTag()]);return{combined:async()=>value.toString('base64')};},
    aesDecryptAsync:async(value,key)=>{const decipher=crypto.createDecipheriv('aes-256-gcm',key.bytes,value.subarray(0,12));decipher.setAuthTag(value.subarray(-16));return Buffer.concat([decipher.update(value.subarray(12,-16)),decipher.final()]);},
  };
  const folderAPI = {pickFolder:async()=>({uri:'memory://icloud'}),restoreFolder:async access=>access,folderNames:async()=>[...folder.keys()],readText:async(_,name)=>folder.get(name)??null,writeText:async(_,name,value)=>{if(failWrite)throw Error('offline');folder.set(name,value);}};
  function load(name) {
    name=path.resolve(name);
    if(modules.has(name))return modules.get(name).exports;
    const module={exports:{}};modules.set(name,module);
    function requireMock(dep) {
      if(dep==='@react-native-async-storage/async-storage')return store;
      if(dep==='expo-crypto')return cryptoAPI;
      if(dep==='expo-secure-store')return {getItemAsync:async k=>secrets.get(k)??null,setItemAsync:async(k,v)=>{secrets.set(k,v);}};
      if(dep==='expo-file-system')return {File:class{}};
      if(dep==='react-native')return {Platform:{OS:'ios'},AppState:{currentState:'active',addEventListener:()=>({remove(){}})}};
      if(dep==='./cloudFolder')return folderAPI;
      if(dep.startsWith('.'))return load(path.resolve(path.dirname(name),dep+'.ts'));
      throw Error('Unexpected dependency '+dep);
    }
    const source=ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    vm.runInNewContext(`(function(require,module,exports){${source}\n})`,{TextEncoder,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval,console,Date})(requireMock,module,module.exports);
    return module.exports;
  }
  return {values,load,storage:load('mobile/src/services/syncedStorage.ts'),cloud:load('mobile/src/services/icloudSync.ts'),schema:load('mobile/src/services/cloudData.ts')};
}
const mealKey='mydaily.mealDiary.v1';
const entry=(id,grams=100)=>({id,meal:'午饭',food:{id:'rice',name:'米饭',kcal:116,fat:0.3,carb:25.6,protein:2.6},grams,sync:'synced'});
const diary=entries=>JSON.stringify({custom:[],days:{'2026-11-30':entries}});
(async()=>{
 const a=device({[mealKey]:diary([entry('a')]),mydaily_api_token_v1:'private-owner-token'});
 const b=device({[mealKey]:diary([entry('b')])});
 await a.cloud.connectCloud(''); const key=await a.cloud.savedSyncKey();assert.equal(key.length,64);
 await b.cloud.connectCloud(key);await a.cloud.syncCloud();
 assert.equal(JSON.parse(await a.storage.default.getItem(mealKey)).days['2026-11-30'].length,2,'independent offline entries merge');
 assert(![...folder.values()].join('').includes('private-owner-token'),'secrets are encrypted');
 await a.storage.default.setItem(mealKey,diary([entry('b')]));await a.cloud.syncCloud();
 // B still has A's old entry, but edits only its own record while offline.
 await b.storage.default.setItem(mealKey,diary([entry('a'),entry('b',200)]));await b.cloud.syncCloud();await a.cloud.syncCloud();
 const rows=JSON.parse(await a.storage.default.getItem(mealKey)).days['2026-11-30'];
 assert.deepEqual(rows.map(r=>r.id),['b'],'deleted entry must not resurrect');assert.equal(rows[0].grams,200);
 const c=device();await c.cloud.connectCloud(key);
 assert.equal(JSON.parse(await c.storage.default.getItem(mealKey)).days['2026-11-30'][0].grams,200,'new device restores');
 assert.equal(await c.storage.default.getItem('mydaily_api_token_v1'),'private-owner-token');
 await c.storage.default.setItem('mydaily_api_token_v1','');await c.cloud.syncCloud();await a.cloud.syncCloud();
 assert.equal(await a.storage.default.getItem('mydaily_api_token_v1'),'','explicit empty setting propagates');
 const d=device();await assert.rejects(d.cloud.connectCloud('a'.repeat(64)));assert.equal(await d.storage.default.getItem(mealKey),null,'wrong key never applies data');
 failWrite=true;await a.storage.default.setItem('mydaily.gearPreferences.running',JSON.stringify({hidden:['shoe'],order:['shoe']}));await a.cloud.syncCloud();
 assert.equal(a.cloud.getCloudStatus().state,'error');assert((await a.storage.default.getItem('mydaily.gearPreferences.running')).includes('shoe'),'offline write retained');
 failWrite=false;await a.cloud.syncCloud();assert.equal(a.cloud.getCloudStatus().state,'saved');
 const corrupt='device-'+crypto.randomUUID()+'.mdsync';folder.set(corrupt,'broken');
 const before=await a.storage.default.getItem(mealKey);await a.cloud.syncCloud();assert.equal(a.cloud.getCloudStatus().state,'error');assert.equal(await a.storage.default.getItem(mealKey),before);folder.delete(corrupt);
 const tombstone=(await a.storage.getSyncSnapshot()).records['meal:2026-11-30:a'];assert.equal(tombstone.value,null);
 const schema=a.schema;
 assert.throws(()=>schema.parseSnapshot(JSON.stringify({format:'MyDailySync',version:1,records:{evil:{key:'evil',value:'x',clock:1,mutation:'x'}}})),'arbitrary storage keys rejected');
 assert.equal(schema.materialize({},'runnerAvatar',null),null);
 const prefs=a.load('mobile/src/services/reminderPreferences.ts');
 const oldLists=[{id:'old-device-id',title:'工作'}], newLists=[{id:'new-device-id',title:'工作'}];
 const normalized=prefs.normalizeHiddenLists(['old-device-id'],oldLists);
 assert(prefs.hiddenLocalIds(normalized,newLists).includes('new-device-id'),'folder preferences survive EventKit ID changes');
 assert.equal(prefs.toggleHiddenList(normalized,'new-device-id',newLists).length,0);
 await a.storage.default.setItem('mydaily_subscriptions_v1',JSON.stringify([{id:'sub-1',name:'会员',price:240,shareCount:4,icloudReminderId:'local-id'}]));await a.cloud.syncCloud();await b.cloud.syncCloud();
 const subs=JSON.parse(await b.storage.default.getItem('mydaily_subscriptions_v1'));assert.equal(subs[0].icloudReminderId,null,'EventKit identifiers are device local');assert.equal(subs[0].shareCount,4,'shared participants survive encrypted device restore');assert.equal(subs[0].price,240);
 await a.storage.default.setItem('mydaily_subscriptions_v1','[]');await a.cloud.syncCloud();await b.cloud.syncCloud();assert(await b.storage.deletedSubscription('sub-1'));

 const backup=a.load('mobile/src/services/localBackup.ts');
 const backupHex=await backup.backupKey();assert.equal(backupHex.length,64);assert.equal(await backup.backupKey(),backupHex);
 await a.storage.default.setItem('mydaily_api_token_v1','local-backup-token');
 await a.storage.default.setItem('mydaily.nutritionPreferences.v1',JSON.stringify({goals:{protein:120,water:2000},water:{'2026-12-01':500}}));
 await a.storage.default.setItem('mydaily.strengthDisplay.records',JSON.stringify({expanded:false,pinned:['bench-press']}));
 await a.storage.default.setItem('mydaily.gearPrices.v1',JSON.stringify({'shoe-1':89900,'shoe-2':0,'bike-1':699900}));
 await a.storage.default.setItem('mydaily.bikeAccessories.v1',JSON.stringify({'bike-1':[{id:'acc-1',name:'后轮内胎',category:'replacement',costCents:3500,date:'2026-12-02',note:'扎胎更换'},{id:'acc-2',name:'码表',category:'accessory',costCents:199900,date:null,note:''}]}));
 const archive=await backup.createBackup();
 assert(archive.includes('local-backup-token'),'new backup is readable without encryption');
 assert.equal(JSON.parse(archive).version,2);
 const fresh=device();const restore=fresh.load('mobile/src/services/localBackup.ts');
 await restore.restoreBackup(archive);
 assert.equal(await fresh.storage.default.getItem('mydaily.gearPreferences.running'),await a.storage.default.getItem('mydaily.gearPreferences.running'));
 assert(await fresh.storage.deletedSubscription('sub-1'),'backup preserves deletion markers');
 assert.equal(JSON.parse(await fresh.storage.default.getItem(mealKey)).days['2026-11-30'].length,1,'restores meals on a fresh device');
 await fresh.storage.default.setItem('mydaily_api_token_v1','newer-local-token');
 await restore.restoreBackup(archive);
 assert.equal(await fresh.storage.default.getItem('mydaily_api_token_v1'),'newer-local-token','restoring old archive keeps newer local edits');
 const beforeBackup=await fresh.storage.default.getItem(mealKey);
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.nutritionPreferences.v1')).water['2026-12-01'],500);
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.strengthDisplay.records')).pinned[0],'bench-press');
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.gearPrices.v1'))['shoe-1'],89900);
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.gearPrices.v1'))['shoe-2'],0);
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.gearPrices.v1'))['bike-1'],699900);
 assert.equal(JSON.parse(await fresh.storage.default.getItem('mydaily.bikeAccessories.v1'))['bike-1'].length,2);
 // Build a genuine legacy AES-GCM v1 fixture, preserving encrypted backup compatibility.
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',Buffer.from(backupHex,'hex'),iv);
 const encrypted=Buffer.concat([iv,cipher.update(JSON.stringify(JSON.parse(archive).snapshot)),cipher.final(),cipher.getAuthTag()]).toString('base64');
 const legacy=JSON.stringify({format:'MyDailyBackup',version:1,encrypted});
 await restore.restoreBackup(legacy,backupHex);
 await assert.rejects(restore.restoreBackup(legacy,'b'.repeat(64)));
 await assert.rejects(restore.restoreBackup('{broken',backupHex));
 const damaged=JSON.parse(archive);damaged.snapshot.records.evil={key:'evil',value:'broken',clock:1,mutation:'x'};
 await assert.rejects(restore.restoreBackup(JSON.stringify(damaged),backupHex));
 assert.equal(await fresh.storage.default.getItem(mealKey),beforeBackup,'failed restore changes no data');
 console.log('PASS: plaintext manual backup without key, nutrition restore, encrypted legacy compatibility, tombstones, newer edits and atomic validation');
 console.log('PASS: multi-device merge, tombstones, offline retry, new-device restore, encrypted secrets, wrong key, corrupt file, schema validation');
})().catch(error=>{console.error(error);process.exitCode=1;});
