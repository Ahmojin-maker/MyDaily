const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('../node_modules/typescript');
const cache=new Map(), reminders=[];let raw=null;
const calendar={EntityTypes:{REMINDER:'reminder'},SourceType:{CALDAV:'caldav'},requestRemindersPermissionsAsync:async()=>({granted:true}),getCalendarsAsync:async()=>[{id:'cal',title:'MyDaily 订阅管家',allowsModifications:true,source:{name:'iCloud',type:'caldav'}}],getRemindersAsync:async()=>reminders,getReminderAsync:async id=>reminders.find(r=>r.id===id),createReminderAsync:async(_,item)=>{const id='rem'+reminders.length;reminders.push({...item,id});return id;},updateReminderAsync:async(id,item)=>{Object.assign(reminders.find(r=>r.id===id),item);}};
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;function req(dep){if(dep==='./syncedStorage')return{__esModule:true,default:{getItem:async()=>raw,setItem:async(_,v)=>{raw=v;}},deletedSubscription:async()=>false};if(dep==='react-native')return{Platform:{OS:'ios'}};if(dep==='expo-calendar/legacy')return calendar;if(dep.startsWith('expo-'))return{};if(dep.startsWith('.'))return load(path.join(path.dirname(file),dep+'.ts'));throw Error(dep);}vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{console,Date})(req,module,module.exports);return module.exports;}
(async()=>{
 const billing=load('mobile/src/services/subscriptionBilling.ts'),sync=load('mobile/src/services/subscriptionSync.ts');
 const at=date=>new Date(date+'T12:00:00');
 assert.equal(billing.computeNextBilling('2026-01-31','custom',{cycleCount:2,cycleUnit:'month'},at('2026-04-01')).nextDateStr,'2026-05-31');
 assert.equal(billing.computeNextBilling('2024-02-29','custom',{cycleCount:2,cycleUnit:'year'},at('2026-03-01')).nextDateStr,'2028-02-29');
 assert.equal(billing.computeNextBilling('1900-01-31','monthly',{},at('2026-11-30')).nextDateStr,'2026-11-30');
 assert.equal(billing.computeNextBilling('2026-03-01','weekly',{},at('2026-03-15')).daysRemaining,0);
 assert.equal(billing.computeNextBilling('2026-02-31','monthly',{},at('2026-11-30')).daysRemaining,Infinity);
 assert.equal(billing.validStartDate('2026-02-31'),false);assert.equal(billing.validCustomCycle({cycleCount:2.5,cycleUnit:'year'}),false);
 const base={id:'sub',name:'测试软件',price:240,currency:'CNY',cycle:'custom',cycleCount:2,cycleUnit:'year',startDate:'2026-01-31',remindDaysBefore:3,category:'other'};
 assert.equal(billing.toMonthlyCny(base),10);
 assert.equal(billing.toMonthlyCny({...base,cycleCount:4,cycleUnit:'month'}),60);
 assert.equal(billing.toMonthlyCny({...base,cycle:'lifetime'}),0);
 assert.equal(billing.computeNextBilling(base.startDate,'lifetime').nextDate,null);
 assert.equal(billing.lifetimeAverage({price:120,startDate:'2026-11-30'},at('2026-11-30')),120);
 assert.equal(billing.lifetimeAverage({price:120,startDate:'2027-01-01'},at('2026-11-30')),null);
 assert(Math.abs(billing.lifetimeAverage({price:120,startDate:'2025-11-30'},at('2026-11-30'))-10)<0.02);
 let saved=await sync.saveSubscriptionItem(base,[]);assert(reminders[0].dueDate instanceof Date);assert(reminders[0].notes.includes('"cycleCount":2'));
 raw=null;let restored=await sync.loadAndSyncSubscriptions();assert.equal(restored.items[0].cycleCount,2);assert.equal(restored.items[0].cycleUnit,'year');
 saved=await sync.saveSubscriptionItem({...saved.items[0],cycle:'lifetime'},saved.items);
 assert.equal(reminders[0].completed,true);assert.equal(reminders[0].alarms.length,0);
 raw=null;restored=await sync.loadAndSyncSubscriptions();assert.equal(restored.items[0].cycle,'lifetime','completed buyout metadata restores');
 console.log('PASS: multi-month/year cycles, leap/month-end anchoring, old dates, weekly DST-safe dates, lifetime averages, reminder conversion and iCloud metadata restore');
})().catch(e=>{console.error(e);process.exitCode=1;});
