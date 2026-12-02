const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('../node_modules/typescript');
function load(name){const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(`mobile/src/services/${name}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(`(function(module,exports,require){${code}\n})`)(m,m.exports,p=>load(p.replace('./','')));return m.exports;}
const p=load('runningPlan');const input={referenceKm:5,referenceSeconds:1200,referenceDate:'2026-11-28',goalKm:10,start:'2026-12-02',target:'2027-02-23',weekdays:[0,2,4,6],longDay:0,weeklyKm:40,time:'18:00'};
assert.ok(Math.abs(p.vdot(5,1200)-49.8)<.1);
const plan=p.generatePlan(input,'test');assert.equal(p.parseRunningPlan(JSON.stringify(plan)).sessions.length,plan.sessions.length);
assert.ok(plan.paces.R<plan.paces.I && plan.paces.I<plan.paces.T && plan.paces.T<plan.paces.M && plan.paces.M<plan.paces.E);
for(const session of plan.sessions){assert.ok(input.weekdays.includes(new Date(session.date+'T12:00').getDay()));assert.ok(session.km>0);assert.ok(session.date<=input.target);}
const hard=plan.sessions.filter(s=>s.kind!=='E');for(let i=1;i<hard.length;i++)assert.ok(p.dayCount(hard[i-1].date,hard[i].date)>=2);
assert.ok(p.planEvents(plan).every(e=>e.title.startsWith('计划')&&Date.parse(e.end)>Date.parse(e.start)));
for(const change of [{weekdays:[1,2]},{target:'2026-12-08'},{referenceDate:'2025-01-01'},{goalKm:42.195,weeklyKm:20}])assert.throws(()=>p.generatePlan({...input,...change},'bad'));
for(const mutate of [x=>x.sessions.push(x.sessions[0]),x=>x.sessions[0].date='2026-02-30',x=>x.sessions[0].km=NaN,x=>x.sessions[0].status='bad']){const copy=JSON.parse(JSON.stringify(plan));mutate(copy);assert.throws(()=>p.parseRunningPlan(JSON.stringify(copy)));}
console.log('PASS: VDOT benchmark, pace ordering, schedule constraints, local calendar events and malformed backup rejection');

const cloud=load('cloudData');const snapshot={format:'MyDailySync',version:1,records:{['setting:'+p.RUNNING_PLAN_KEY]:{key:'setting:'+p.RUNNING_PLAN_KEY,value:JSON.stringify(plan),clock:1,mutation:'test'}}};
assert.ok(cloud.DURABLE_KEYS.includes(p.RUNNING_PLAN_KEY));assert.equal(cloud.parseSnapshot(JSON.stringify(snapshot)).records['setting:'+p.RUNNING_PLAN_KEY].value,JSON.stringify(plan));
snapshot.records['setting:'+p.RUNNING_PLAN_KEY].value=JSON.stringify({...plan,sessions:[...plan.sessions,plan.sessions[0]]});assert.throws(()=>cloud.parseSnapshot(JSON.stringify(snapshot)));console.log('PASS: running plan durable backup roundtrip and atomic corrupt plan rejection');

const partial=p.generatePlan({...input,target:'2027-02-18'},'partial');assert.ok(partial.sessions.at(-1).km<=input.weeklyKm*.55*.7/3*1.2+.01);console.log('PASS: partial taper weeks do not concentrate the weekly distance into one day');
