const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('../node_modules/typescript');
function load(file){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,x=>load(path.resolve(path.dirname(file),x+'.ts')));return m.exports;}
const p=load(path.resolve('mobile/src/services/cigarettes.ts')),c=load(path.resolve('mobile/src/services/cloudData.ts'));
const row=p.cigaretteInput('one','测试香烟','0','0','8.5');assert.equal(row.remaining,0);assert.equal(row.priceCents,0);assert.equal(row.tarMg,8.5);
assert.equal(p.cigaretteInput('two','第二种','20','29.90','').priceCents,2990);assert.equal(p.cigaretteInput('two','第二种','20','','').tarMg,null);
for(const args of [['','1','',''],['a','1.5','',''],['a','-1','',''],['a','2','1e3',''],['a','2','','NaN'],['a','2','','-1']])assert.throws(()=>p.cigaretteInput('id',...args));
const raw=JSON.stringify([row]);assert.deepEqual(p.parseCigarettes(raw),[row]);assert.throws(()=>p.parseCigarettes(JSON.stringify([row,row])));
const key='setting:'+p.CIGARETTES_KEY,records={[key]:{key,value:raw,clock:10,mutation:'device'}};
assert.equal(c.parseSnapshot(JSON.stringify({format:'MyDailySync',version:1,records})).records[key].value,raw);
assert.equal(c.materialize(records,p.CIGARETTES_KEY,null),raw);
assert.throws(()=>c.parseSnapshot(JSON.stringify({format:'MyDailySync',version:1,records:{[key]:{...records[key],value:'[{"id":"bad"}]'}}})));
console.log('PASS: cigarette validation, free/unknown values, zero inventory, duplicate IDs and backup restore validation');

const stock=[{...row,remaining:2},{...row,id:'other',remaining:8}];
let next=p.deductCigarette(stock,'one');assert.equal(next[0].remaining,1);assert.equal(next[1].remaining,8);assert.equal(stock[0].remaining,2);
next=p.deductCigarette(next,'one');next=p.deductCigarette(next,'one');assert.equal(next[0].remaining,0);assert.throws(()=>p.deductCigarette(next,'missing'));
console.log('PASS: smoking and sharing deduct one, zero floor, preserve other inventory and original rows');
