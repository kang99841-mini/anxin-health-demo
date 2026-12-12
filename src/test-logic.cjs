/* 使用 Node.js 标准库验证业务逻辑及视图生成。无浏览器、网络或第三方依赖。 */
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'), path=require('node:path');
const data=fs.readFileSync(path.join(__dirname,'sample-data.json'),'utf8');
const source=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
const saved=new Map(), elements=new Map(), handlers={};
function classList(){
 const values=new Set();return {add:x=>values.add(x),remove:x=>values.delete(x),contains:x=>values.has(x),toggle:(x,v)=>v?values.add(x):values.delete(x)};
}
function element(id){
 if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:id==='data'?data:'',classList:classList(),setAttribute(){},querySelector(){return null;},isConnected:true,focus(){}});
 return elements.get(id);
}
const globals={
 console,document:{getElementById:element,documentElement:{classList:classList()},activeElement:null,addEventListener:(name,fn)=>handlers[name]=fn},
 localStorage:{getItem:key=>saved.get(key)||null,setItem:(key,v)=>saved.set(key,v)},window:{scrollTo(){}},
 navigator:{},setTimeout:()=>0,clearTimeout:()=>{}
};
let ctx=vm.createContext(globals);vm.runInContext(source,ctx);
const state=()=>JSON.parse(saved.get('anxin-health-mvp-v1'));
const evaluate=s=>vm.runInContext(s,ctx);
const click=(action,id)=>handlers.click({target:{closest:()=>({disabled:false,dataset:{action,id}})}});
const app=()=>element('app').innerHTML;
const has=text=>assert(app().includes(text),text);
const balance=()=>state().ledger.reduce((n,x)=>n+x.amount,0);
assert.equal(state().steps,450);assert.equal(state().tasks[0].goal,1000);has('今日任务完成率');has('过去7天中位');has('昨日完成 2 / 3 项');
click('nav','reports');has('虚构报告');click('simplify');has('12月19日到原机构复诊');
click('add-report');click('add-report');assert.equal(state().tasks.length,4);
click('select-report','r2');click('simplify');has('12月22日去复查');
click('select-report','r3');click('simplify');has('医生没有改变');
click('nav','tips');click('show-tip','t1');has('把报告、预约信息');click('add-tip','t1');click('add-tip','t1');
assert.equal(state().tasks.length,5);
click('nav','today');click('complete','feeling');click('complete','feeling');click('complete','r1-check');click('sync');click('sync');
assert.equal(state().steps,1050);assert.equal(state().tasks.filter(t=>t.done).length,3);assert.equal(balance(),80);
click('nav','group');click('invite');click('join');click('invite');click('join');
assert.equal(state().members.length,3);click('friend-complete','1');click('friend-complete','2');click('friend-complete','3');click('friend-complete','3');
assert.equal(state().groupRewarded,true);assert.equal(balance(),120);assert.equal(state().ledger.filter(x=>x.label==='四人同行奖励').length,1);
has('4 / 4 人已达成');
click('nav','family');click('role');has('3 / 5');has('60%');assert(!app().includes('报告释义</h2>'));
click('encourage','妈妈真棒，慢慢来！');click('role');has('妈妈真棒，慢慢来！');
click('share');click('role');has('妈妈暂未授权共享');assert(!app().includes('行动完成率'));
click('role');click('share');click('share-history');click('share-report');click('role');
has('已授权的活动记录');has('已授权的报告释义');
click('role');click('nav','wallet');click('redeem','c2');click('confirm-redeem','c2');click('confirm-redeem','c2');
assert.equal(state().coupons.length,1);assert.equal(balance(),40);
click('nav','today');click('pause');click('sync');assert.equal(state().steps,1050);has('休息状态已开启');
click('nav','group');has('4 / 4 人已达成');assert.equal(balance(),40);
click('nav','today');click('nextday');click('confirm-nextday');
assert.equal(state().date,'2026-12-13');assert.equal(state().steps,0);assert.equal(state().paused,true);
assert.equal(state().history.at(-1).steps,1050);assert.equal(state().history.at(-1).tasksDone,3);
assert.equal(state().history.length,7);assert.equal(state().tasks.length,4);assert.equal(state().groupRewarded,false);
click('pause');click('resume');click('device');click('sync');assert.equal(state().steps,0);
click('device');click('sync');assert.equal(state().steps,300);
assert.equal(balance(),40);
assert.equal(evaluate('calcGoal([{steps:200},{steps:100}],1000,false)'),100);
assert.equal(evaluate('calcGoal([{steps:1800},{steps:1900}],1000,false)'),1500);
assert.equal(evaluate('calcGoal([{steps:700},{steps:null}],800,false)'),800);
assert.equal(evaluate('calcGoal([{steps:null}],0,false)'),100);
ctx=vm.createContext({...globals});vm.runInContext(source,ctx);
assert.equal(state().steps,300);assert.equal(balance(),40);
click('font');assert(state().large);
click('reset');click('confirm-reset');assert.equal(state().steps,450);assert.equal(balance(),60);assert.equal(state().tasks.length,3);
console.log('全部断言通过：报告/妙招、任务去重、设备模拟、积分账本、四人倍数、子女共享、撤回、兑换、次日、暂停、设备离线、持久化、重置、视图文本。');
