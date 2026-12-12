'use strict';
const DATA = JSON.parse(document.getElementById('data').textContent);
const STORAGE_KEY = 'anxin-health-mvp-v1';
const NAV = [
  ['today','今日行动','今'],['reports','看懂报告','解'],['tips','生活妙招','妙'],
  ['group','好友同行','友'],['family','家人关怀','家'],['wallet','积分兑换','分']
];
const $ = id => document.getElementById(id);
const fmt = n => Number(n).toLocaleString('zh-CN');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const ratio = (n,d) => d ? Math.min(100,Math.max(0,Math.round(n/d*100))) : 0;
const todayText = d => d.slice(5).replace('-','月')+'日';
function median(values){
  const v=values.slice().sort((a,b)=>a-b);const m=Math.floor(v.length/2);
  return v.length?(v.length%2?v[m]:(v[m-1]+v[m])/2):0;
}
function calcGoal(history,lastGoal,paused){
  const available=history.filter(x=>Number.isFinite(x.steps));
  if(!available.length)return 100;
  const previous=history.at(-1)?.steps;
  const med=median(available.map(x=>x.steps));
  if (!Number.isFinite(previous)) return lastGoal||100;
  const base=Math.min(previous,med);
  const increment=(paused||(lastGoal&&previous<lastGoal))?0:100;
  return Math.min(DATA.person.doctorLimit,Math.max(100,Math.floor((base+increment)/100)*100));
}
function initialTasks(goal){
  return [
    {id:'walk',type:'walk',icon:'行',title:'走一小会儿',description:'分成几段，舒服就好。手环同步后自动记录。',goal,points:10,done:false},
    {id:'feeling',type:'manual',icon:'记',title:'记一下今天的感受',description:'写在纸上或告诉家人，方便下次和医生沟通。',points:5,done:false},
    {id:'reminder',type:'manual',icon:'钟',title:'看一眼复诊或日程提醒',description:'确认最近一个已有的安排，忘记也没关系。',points:5,done:false}
  ];
}
function initialState(){
  const history=clone(DATA.history);
  return {
    version:1,date:DATA.demoDate,history,steps:450,deviceOnline:true,lastSync:'09:20',paused:false,
    tasks:initialTasks(calcGoal(history,0,false)),reportId:'r1',simplified:{},tipShown:{},
    share:true,shareHistory:false,shareReport:false,messages:[],role:'elder',page:'today',large:false,
    ledger:[{key:'opening',date:'2026-12-11',label:'历史演示积分',amount:60}],
    coupons:[],members:[{index:1,steps:600}],groupRewarded:false
  };
}
let S;
try{
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
  S=saved?.version===1 && Array.isArray(saved.tasks) && Array.isArray(saved.ledger) ? saved : initialState();
}catch{S=initialState();}
let storageAvailable=true;
function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(S));storageAvailable=true;}catch{storageAvailable=false;}}
function liveTask(){return S.tasks.find(t=>t.id==='walk');}
function points(){return S.ledger.reduce((a,x)=>a+x.amount,0);}
function completed(){return S.tasks.filter(t=>t.done).length;}
function dayRate(){return ratio(completed(),S.tasks.length);}
function award(key,label,amount){
  if(S.ledger.some(l=>l.key===key))return false;
  S.ledger.push({key,date:S.date,label,amount});return true;
}
function completeTask(task){
  if(!task||task.done||task.type==='walk'&&(S.paused||S.steps<task.goal))return false;
  task.done=true;
  award(S.date+':'+task.id,task.title,task.points);
  return true;
}
function groupMembers(){
  return [{...DATA.group[0],goal:liveTask().goal,steps:S.steps,done:liveTask().done,paused:S.paused},
    ...S.members.map(m=>({...DATA.group[m.index],steps:m.steps,done:m.steps>=DATA.group[m.index].goal,idx:m.index}))];
}
function groupDone(){return groupMembers().filter(m=>m.done&&(!m.paused||S.groupRewarded)).length;}
function settleGroup(){
  if(!S.groupRewarded&&groupMembers().length===4&&groupDone()===4){
    S.groupRewarded=true;
    award(S.date+':group','四人同行奖励',40);return true;
  }
  return false;
}
function updateSteps(delta){
  if(!S.deviceOnline||S.paused)return '手环当前暂停记录，请先检查设备或身体状态。';
  S.steps+=delta;S.lastSync='刚刚';
  const got=completeTask(liveTask());
  const group=settleGroup();
  if(group)return '手环已同步！四人目标达成，额外获得40积分。';
  return got?'完成今天步行小目标，获得10积分！':'已同步模拟步数，继续按自己的节奏来。';
}
function addTask(task,icon){
  if(S.tasks.some(t=>t.id===task.id))return false;
  S.tasks.push({...task,icon,type:'manual',done:false});return true;
}
function nextDay(){
  const previous=liveTask().goal;
  const remaining=S.tasks.filter(t=>!['walk','feeling','reminder'].includes(t.id)&&!t.done);
  S.history=[...S.history,{date:S.date,steps:S.lastSync==='尚未同步'?null:S.steps,tasksDone:completed(),tasksTotal:S.tasks.length}].slice(-7);
  const d=new Date(S.date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);
  S.date=d.toISOString().slice(0,10);
  S.steps=0;S.lastSync='尚未同步';
  S.tasks=[...initialTasks(calcGoal(S.history,previous,S.paused)),...remaining];
  S.members=S.members.map(m=>({...m,steps:0}));S.groupRewarded=false;
  S.page='today';
}
function htmlButton(label,action,opts={}){
  const cls='btn '+(opts.cls||'');
  return '<button class="'+cls+'" data-action="'+esc(action)+'"'+(opts.id?' data-id="'+esc(opts.id)+'"':'')+(opts.disabled?' disabled':'')+'>'+esc(label)+'</button>';
}
const progress = (value,label) => '<div class="progress" role="progressbar" aria-label="'+esc(label)+'" aria-valuenow="'+value+'" aria-valuemin="0" aria-valuemax="100"><div style="width:'+value+'%"></div></div>';
const chip = (label,cls='') => '<span class="chip '+cls+'">'+esc(label)+'</span>';
function intro(title,desc,action=''){
  return '<div class="page-intro"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+action+'</div>';
}
function cardTitle(title,extra=''){return '<div class="section-title"><h2>'+title+'</h2>'+extra+'</div>';}
function taskHTML(t,readonly=false){
  const paused=t.type==='walk'&&S.paused&&!t.done;
  const status=t.done?'<span class="done">已完成 ✓</span>':paused?chip('已暂停','neutral'):readonly?chip('待完成','neutral'):t.type==='walk'?htmlButton('同步手环','sync',{cls:'secondary small',disabled:!S.deviceOnline}):htmlButton('我完成了','complete',{id:t.id,cls:'secondary small'});
  return '<div class="task '+(t.done?'completed':paused?'paused':'')+'"><div class="tile-icon">'+esc(t.icon)+'</div><div><h3>'+esc(t.title)+'</h3><p>'+esc(t.description)+'</p>'+(t.type==='walk'?progress(ratio(S.steps,t.goal),'今日步行目标')+'<div class="progress-label"><span>'+fmt(S.steps)+' / '+fmt(t.goal)+' 步</span><span>'+ratio(S.steps,t.goal)+'%</span></div>':'')+'</div><div class="task-actions"><span class="points">+'+t.points+' 积分</span>'+status+'</div></div>';
}
function chart(){
  const rows=[...S.history,{date:S.date,steps:S.steps,today:true}];
  const max=Math.max(1,...rows.map(r=>r.steps||0),liveTask().goal);
  return '<div class="chart" aria-label="过去七天及今天步数">'+rows.map(r=>'<div class="bar-cell"><strong>'+ (r.steps===null?'缺失':fmt(r.steps))+'</strong><div class="bar '+(r.today?'today':'')+'" style="height:'+Math.max(4,(r.steps||0)/max*95)+'px"></div><small>'+ (r.today?'今天':r.date.slice(8)+'日')+'</small></div>').join('')+'</div>';
}
function weekSummary(){
  const total=S.history.reduce((n,x)=>n+(x.tasksTotal||0),0);
  const done=S.history.reduce((n,x)=>n+(x.tasksDone||0),0);
  const prev=S.history.at(-1);
  return '<div class="note"><strong>行动记录</strong><br>昨日完成 '+(prev?.tasksTotal?prev.tasksDone+' / '+prev.tasksTotal+' 项':'暂无记录')+'，最近7天完成 '+(total?done+' / '+total+' 项（'+ratio(done,total)+'%）':'暂无记录')+'。</div>';
}
function deviceCard(){
  const prev=S.history.at(-1)?.steps, med=median(S.history.filter(x=>Number.isFinite(x.steps)).map(x=>x.steps));
  const ago=S.history.filter(x=>Number.isFinite(x.steps)).length;
  return '<section class="card">'+cardTitle('我的手环',chip(S.deviceOnline?'模拟已连接':'模拟离线',S.deviceOnline?'':'neutral'))+
  '<div class="row"><div class="subtle">'+esc(DATA.person.device)+'</div><div class="subtle">最近同步 '+esc(S.lastSync)+'</div></div>'+
  '<div class="metrics"><div class="metric"><span class="value">'+fmt(S.steps)+'</span><small>今日步数</small></div><div class="metric"><span class="value">'+fmt(liveTask().goal)+'</span><small>今日小目标（步）</small></div></div>'+
  progress(ratio(S.steps,liveTask().goal),'步数完成率')+'<div class="progress-label"><span>昨天 '+(prev===null||prev===undefined?'缺失':fmt(prev)+' 步')+'</span><strong>过去7天中位 '+(ago?fmt(med)+' 步':'暂无')+'</strong></div>'+chart()+weekSummary()+
  '<div class="note"><strong>为什么是这个目标？</strong><br>参考昨天和最近7天的步数，从小幅调整开始。完成困难时降低或保持目标；演示上限由虚构医生预先确认。<br>今天的目标一经生成，保持到次日。</div>'+
  '<div class="device-toolbar">'+htmlButton('模拟同步 +300 步','sync',{disabled:!S.deviceOnline||S.paused||liveTask().done})+htmlButton(S.deviceOnline?'模拟设备离线':'模拟重新连接','device',{cls:'secondary'})+'</div>'+
  '<div class="safe-actions">'+htmlButton(S.paused?'恢复已确认的活动安排':'今天身体不舒服，先休息','pause',{cls:S.paused?'secondary':'danger small'})+'</div>'+
  (S.paused?'<div class="note gold">休息状态已开启。暂停步行和本人同行奖励判定，可继续做其他轻松事务。</div>':'')+
  '</section>';
}
function today(){
  const greeting=S.messages.length?'<div class="message"><strong>女儿的留言</strong><p>'+esc(S.messages.at(-1).text)+'</p></div>':'';
  const pct=dayRate();
  return '<section class="card hero"><div><div class="eyebrow">'+todayText(S.date)+' · 今日健康行动</div><h1>陈阿姨，今天从一小步开始。</h1><p>按自己的节奏，做好眼前的小事。您已经走了 '+fmt(S.steps)+' 步。</p>'+htmlButton('看懂我的健康报告','nav',{id:'reports'})+'</div><div class="hero-stat"><strong>'+pct+'%</strong><span>今日任务完成率<br>'+completed()+' / '+S.tasks.length+' 项已完成</span></div></section>'+
  '<div class="grid-main"><div class="stack"><section class="card">'+cardTitle('今天可以做这些',chip('已完成 '+completed()+' 项'))+
  '<div class="task-list">'+S.tasks.map(t=>taskHTML(t)).join('')+'</div>'+greeting+
  '<div class="btnrow">'+htmlButton('找一个生活小妙招','nav',{id:'tips',cls:'soft'})+htmlButton('模拟下一天','nextday',{cls:'secondary'})+'</div></section>'+
  '<section class="card">'+cardTitle('家人看得见您的努力',chip(S.share?'进度已授权':'暂未授权',S.share?'':'neutral'))+'<div class="mini-link"><div class="avatar">女</div><div style="flex:1"><h3>女儿 · 陈小雨</h3><p>'+(S.share?'可看到今日完成情况和积分进度。':'您可以决定分享哪些信息。')+'</p></div>'+htmlButton('管理共享','nav',{id:'family',cls:'secondary small'})+'</div></section></div>'+
  '<div class="stack">'+deviceCard()+'<section class="card">'+cardTitle('今天也可以一起走',chip('四人奖励','gold'))+'<p>邀请熟悉的朋友，各自完成自己的小目标。大家达成后可额外解锁四倍积分。</p><div class="btnrow">'+htmlButton('去好友同行','nav',{id:'group',cls:'secondary'})+'</div></section></div></div>';
}
function reports(){
  const r=DATA.reports.find(x=>x.id===S.reportId)||DATA.reports[0], done=!!S.simplified[r.id];
  const added=S.tasks.some(t=>t.id===r.task.id);
  return intro('看懂我的报告','先读懂医生已经确认的话，再把要办的事情加到今日行动。')+
  '<div class="screen-only-demo">演示报告全部虚构。由预置释义模拟人工智能简化，原文与日期保留；仅展示流程，不提供新的诊断或用药方案。</div>'+
  '<div class="report-selector">'+DATA.reports.map(x=>'<button data-action="select-report" data-id="'+x.id+'" class="report-select '+(x.id===r.id?'active':'')+'"><span class="tile-icon">'+x.icon+'</span><div><h3>'+esc(x.title)+'</h3><small>'+esc(x.date)+'</small>'+chip(S.simplified[x.id]?'已简化':x.status,S.simplified[x.id]?'':'neutral')+'</div></button>').join('')+'</div>'+
  '<div class="two"><section class="card">'+cardTitle('报告原文',chip('示例记录','neutral'))+
  '<div class="report-page"><div class="fake-stamp">虚构报告 · 演示专用</div><h2>'+esc(r.title)+'</h2><p class="report-meta">'+esc(DATA.person.name)+' · '+DATA.person.age+'岁 · '+esc(r.date)+'<br>'+esc(r.department)+'</p>'+r.items.map(it=>'<div class="raw-row"><div class="row"><h3>'+esc(it.term)+'</h3><strong>'+esc(it.value)+'</strong></div><p>'+esc(it.raw)+'</p></div>').join('')+'</div></section>'+
  '<section class="card">'+cardTitle('简 · 一句话看明白',chip(done?'释义已生成':'等待简化'))+
  (done?r.items.map(it=>'<div class="plain-card"><div class="term">'+esc(it.term)+' · '+esc(it.value)+'</div><h3>'+esc(it.plain)+'</h3><p class="action-text">接下来：'+esc(it.action)+'</p><details><summary>查看对应原文</summary><p>'+esc(it.raw)+'</p></details></div>').join('')+
  '<div class="note"><strong>医生已确认的安排</strong><br>'+esc(r.note)+'</div><div class="report-actions">'+htmlButton(added?'已加入今日行动':'拆 · 加入今日行动','add-report',{disabled:added})+htmlButton('为我朗读','speak',{id:r.id,cls:'secondary'})+'</div>':
  '<div class="empty-state"><div class="tile-icon" style="margin:0 auto 10px">简</div><h3>专业术语太多？</h3><p>点一下生成大白话与对应原文，保留医生已经确认的行动。</p>'+htmlButton('一键简化报告','simplify')+'</div>')+
  '</section></div>';
}
function tips(){
  return intro('生活小妙招','每次选一件有把握的小事，完成后记录积分。')+'<div class="three">'+DATA.tips.map(t=>{
    const shown=!!S.tipShown[t.id],added=S.tasks.some(x=>x.id==='tip-'+t.id);
    return '<section class="card tip-card"><div class="tip-head"><span class="tile-icon">'+t.icon+'</span><div>'+chip(t.category,'neutral')+'<h2 style="font-size:1.05rem;margin-top:4px">'+esc(t.title)+'</h2></div></div>'+
      '<p>'+esc(t.raw)+'</p>'+(shown?'<div class="tip-body"><strong>大白话</strong><p>'+esc(t.plain)+'</p><details><summary>拆成一个小任务</summary><p>'+esc(t.description)+'</p></details>'+(t.source?'<small>参考：'+esc(t.source)+'</small>':'')+'</div>':'')+
      (shown?htmlButton(added?'已加入今日行动':'加入今日任务 · +'+t.points+'积分','add-tip',{id:t.id,disabled:added}):htmlButton('简化成小妙招','show-tip',{id:t.id,cls:'secondary'}))+'</section>';
  }).join('')+'</div>';
}
function group(){
  const members=groupMembers(),done=groupDone(),slots=4-members.length;
  return '<section class="card group-hero"><div><div class="eyebrow" style="color:#679270">好友同行 · '+todayText(S.date)+'</div><h1>四人散步小队</h1><p>每个人按自己已确认的活动范围完成目标。四人全部达成，本人可解锁40额外积分。</p></div><div class="multiplier">4倍<small>四人奖励</small></div></section>'+
  '<div class="grid-main"><section class="card">'+cardTitle('同行伙伴',chip(done+' / 4 人已达成',S.groupRewarded?'':'neutral'))+progress(ratio(done,4),'四人目标完成率')+'<div style="margin:16px 0 10px">'+members.map(m=>'<div class="member"><div class="avatar">'+esc(m.avatar)+'</div><div class="member-info"><h3>'+esc(m.name)+(m.self?'（我）':'')+'</h3><p>'+fmt(m.steps)+' / '+fmt(m.goal)+' 步'+(m.paused?' · 休息中':'')+'</p>'+progress(ratio(m.steps,m.goal),m.name+'步行进度')+'</div>'+ (m.done&&(!m.paused||S.groupRewarded)?chip('已达成'):m.paused?chip('休息中','neutral'):m.self?htmlButton('去同步','nav',{id:'today',cls:'secondary small'}):htmlButton('模拟完成','friend-complete',{id:String(m.idx),cls:'secondary small'}))+'</div>').join('')+
  Array.from({length:slots},()=>'<div class="member" style="border-style:dashed"><span class="avatar">＋</span><div><h3>等待好友加入</h3><p>可邀请熟悉的朋友</p></div>'+htmlButton('邀请好友','invite',{cls:'secondary small'})+'</div>').join('')+
  '</div>'+htmlButton(slots?'邀请好友加入':'已满4人','invite',{disabled:!slots})+'</section>'+
  '<div class="stack"><section class="card">'+cardTitle('同行奖励',chip(S.groupRewarded?'已到账':'待解锁','gold'))+'<div style="font-size:2.8rem;font-weight:800;color:#99671e;line-height:1.25">+40 <span style="font-size:1rem">积分</span></div><p>基础同行奖励10分 × 4人倍数；四人全部达成后，每位参与者可获40分额外奖励。本演示的钱包仅记录本人积分。</p><div class="note">邀请、好友加入及完成均为本地模拟。今天不舒服，休息就好；没有扣分，也不会催促您加量。</div></section><section class="card">'+cardTitle('小目标怎么定')+'<p>每个人的步数可以不同，模拟成员都使用预先安排的个人目标。您可在今日行动里暂停活动。</p>'+htmlButton('返回今日行动','nav',{id:'today',cls:'secondary full'})+'</section></div></div>';
}
function familyParent(){
  return intro('家人关怀','您可以决定谁看到进度，以及看到哪些信息。')+
  '<div class="two"><section class="card">'+cardTitle('我的共享设置',chip('本人控制'))+'<div class="family-card"><div class="avatar">雨</div><div style="flex:1"><h2>陈小雨 · 女儿</h2><p class="subtle">模拟家庭成员 · 可随时撤回</p></div>'+switchHTML(S.share,'share','共享今日进度')+'</div><div class="ledger-row"><div><strong>今日完成情况</strong><small>任务数量、完成率及积分</small></div>'+chip(S.share?'已共享':'未共享',S.share?'':'neutral')+'</div><div class="ledger-row"><div><strong>运动记录</strong><small>今日步数及最近7天趋势</small></div>'+switchHTML(S.share&&S.shareHistory,'share-history','共享运动记录',!S.share)+'</div><div class="ledger-row"><div><strong>报告大白话</strong><small>仅共享已简化的内容</small></div>'+switchHTML(S.share&&S.shareReport,'share-report','共享报告释义',!S.share)+'</div><div class="note">默认仅共享任务数量、完成率与积分。开启其他项目后家属才可查看对应内容。</div><div class="btnrow">'+htmlButton('切换到子女端','role')+'</div></section>'+
  '<section class="card">'+cardTitle('家人的鼓励')+(S.messages.length?S.messages.slice().reverse().map(m=>'<div class="message"><strong>陈小雨</strong><small style="display:block">'+esc(m.date)+'</small><p>'+esc(m.text)+'</p></div>').join(''):'<div class="empty-state"><h3>等家人来为您加油</h3><p>演示中可切换子女端发送一条鼓励。</p></div>')+'</section></div>';
}
function switchHTML(on,action,label,disabled=false){return '<button class="switch '+(on?'on':'')+'" role="switch" aria-label="'+esc(label)+'" aria-checked="'+on+'" data-action="'+action+'"'+(disabled?' disabled':'')+'></button>';}
function familyChild(){
  if(!S.share)return intro('家人关怀 · 子女端','尊重妈妈自己的选择。')+'<section class="card empty-state"><h2>妈妈暂未授权共享</h2><p>请由本人在老人端开启授权。当前无法获取她的健康进度或记录。</p>'+htmlButton('切换回老人端','role',{cls:'secondary'})+'</section>';
  const r=dayRate();
  return '<section class="card family-hero"><div class="row"><div><div class="eyebrow" style="color:#64886b">陈小雨 · 子女端</div><h1>妈妈今天的健康进度</h1><p>来自妈妈本人授权。任务状态同步于本演示。</p></div><div class="avatar">陈</div></div><div class="metrics" style="margin-top:19px"><div class="metric"><span class="value">'+r+'%</span><small>今日行动完成率</small></div><div class="metric"><span class="value">'+completed()+' / '+S.tasks.length+'</span><small>已完成任务</small></div></div>'+progress(r,'妈妈今日完成率')+'</section>'+
  '<div class="grid-main"><div class="stack"><section class="card">'+cardTitle('今天的行动进度',chip('已授权'))+'<p>今天已完成 '+completed()+' 项，还有 '+(S.tasks.length-completed())+' 项。当前积分 '+fmt(points())+'。</p><div class="note">默认展示汇总进度。妈妈可选择授权运动数据及已简化报告。</div>'+
  (S.shareHistory?'<div class="spaced">'+cardTitle('已授权的活动记录')+'<div class="task-list">'+taskHTML(liveTask(),true)+'</div>'+chart()+weekSummary()+'</div>':'')+
  (S.shareReport?'<div class="spaced">'+cardTitle('已授权的报告释义')+(DATA.reports.filter(rep=>S.simplified[rep.id]).length?DATA.reports.filter(rep=>S.simplified[rep.id]).map(rep=>'<div class="plain-card"><h3>'+esc(rep.title)+'</h3><p>'+esc(rep.note)+'</p>'+rep.items.map(it=>'<p>'+esc(it.plain)+'</p>').join('')+'</div>').join(''):'<p>暂无已简化报告。</p>')+'</div>':'')+
  '</section></div><div class="stack"><section class="card">'+cardTitle('给妈妈一点鼓励')+'<p>让努力被看见，按自己的节奏慢慢来。</p><div class="btnrow">'+htmlButton('妈妈真棒，慢慢来！','encourage',{id:'妈妈真棒，慢慢来！'})+htmlButton('今天也记得好好休息','encourage',{id:'今天也记得好好休息。',cls:'secondary'})+'</div>'+(S.messages.length?'<div class="message"><strong>最近发送</strong><p>'+esc(S.messages.at(-1).text)+'</p></div>':'')+'</section><section class="card">'+cardTitle('共享范围')+'<p>今日汇总：已授权<br>运动记录：'+(S.shareHistory?'已授权':'未授权')+'<br>报告释义：'+(S.shareReport?'已授权':'未授权')+'</p></section></div></div>';
}
function wallet(){
  const p=points();
  return '<section class="card wallet"><div><p>我的可用积分</p><div class="balance">'+fmt(p)+'</div><p>记录每一次完成的小任务</p></div><div class="tile-icon gold" style="height:62px;width:62px;font-size:1.7rem">分</div></section>'+
  '<section class="card">'+cardTitle('积分兑换',chip('合作方模拟券','gold'))+'<div class="three">'+DATA.coupons.map(c=>{
    const redeemed=S.coupons.some(x=>x.id===c.id);
    return '<div class="coupon"><h3>'+esc(c.name)+'</h3><p>'+esc(c.description)+'</p><strong>'+c.cost+' 积分</strong>'+htmlButton(redeemed?'已领取':p<c.cost?'积分不足':'兑换这张券','redeem',{id:c.id,cls:'gold full',disabled:redeemed||p<c.cost})+'</div>';
  }).join('')+'</div><div class="note gold">所有券均为演示券，不可实际购买或核销。健康建议独立于消费；可以自由选择是否兑换。</div></section>'+
  '<div class="two spaced"><section class="card">'+cardTitle('我的券')+(S.coupons.length?S.coupons.map(c=>'<div class="ledger-row"><div><strong>'+esc(c.name)+'</strong><small>模拟券码 '+esc(c.code)+'</small></div>'+chip('已领取','gold')+'</div>').join(''):'<p>还没有兑换券。</p>')+'</section>'+
  '<section class="card">'+cardTitle('积分明细')+S.ledger.slice().reverse().map(l=>'<div class="ledger-row"><div><strong>'+esc(l.label)+'</strong><small>'+esc(l.date)+'</small></div><span class="amount '+(l.amount<0?'minus':'')+'">'+(l.amount>0?'+':'')+l.amount+'</span></div>').join('')+'</section></div>';
}
function render(){
  document.documentElement.classList.toggle('large',S.large);
  const visible=S.role==='child'?NAV.filter(n=>n[0]==='family'):NAV;
  $('nav').innerHTML=visible.map(n=>'<button class="nav-btn '+(S.page===n[0]?'active':'')+'" data-action="nav" data-id="'+n[0]+'" '+(S.page===n[0]?'aria-current="page"':'')+'><span class="nav-icon">'+n[2]+'</span>'+n[1]+'</button>').join('');
  $('crumb').textContent=NAV.find(n=>n[0]===S.page)?.[1]||'今日行动';
  $('date').textContent='演示日期 '+S.date.replace(/-/g,'/');
  $('role').textContent=S.role==='child'?'子女端 · 切换老人端':'老人端 · 切换子女端';
  $('top-avatar').textContent=S.role==='child'?'雨':'陈';
  const pages={today,reports,tips,group,family:()=>S.role==='child'?familyChild():familyParent(),wallet};
  $('app').innerHTML=(pages[S.role==='child'?'family':S.page]||today)();
  save();
}
let toastTimer,previousFocus;
function toast(message){
  $('toast').textContent=message;$('toast').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800);
}
function modal(title,body,buttons){
  previousFocus=document.activeElement;
  $('modal-body').innerHTML='<div class="row"><h2 id="dialog-title">'+esc(title)+'</h2><button class="close-x" data-action="close-modal" aria-label="关闭">×</button></div>'+body+'<div class="btnrow">'+buttons+'</div>';
  $('modal').classList.add('open');$('modal').setAttribute('aria-hidden','false');
  $('modal-body').querySelector('button')?.focus();
}
function closeModal(){
  $('modal').classList.remove('open');$('modal').setAttribute('aria-hidden','true');
  if(previousFocus?.isConnected)previousFocus.focus();
}
function redeem(id){
  const c=DATA.coupons.find(x=>x.id===id);
  if(!c||S.coupons.some(x=>x.id===id)||points()<c.cost)return false;
  const code='演示-'+String(S.coupons.length+1).padStart(4,'0');
  S.coupons.push({id:c.id,name:c.name,code,date:S.date});
  award('coupon:'+id,'兑换 '+c.name,-c.cost);return true;
}
function speak(reportId){
  const r=DATA.reports.find(x=>x.id===reportId);
  if(!r||!S.simplified[reportId])return;
  if(!('speechSynthesis' in window)){toast('当前浏览器不支持朗读。大白话内容仍可阅读。');return;}
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(r.items.map(it=>it.plain).join('。')+'。'+r.note);
  u.lang='zh-CN';u.rate=.82;u.onerror=()=>toast('当前设备未能播放语音，请查看文字内容。');
  speechSynthesis.speak(u);toast('正在尝试朗读报告释义。');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b||b.disabled)return;
  const action=b.dataset.action,id=b.dataset.id;
  const childAllowed=['nav','role','font','encourage','reset','confirm-reset','close-modal'];
  if(S.role==='child'&&!childAllowed.includes(action))return;
  let msg='',change=true,scroll=false;
  switch(action){
    case 'nav':S.page=S.role==='child'?'family':id;scroll=true;break;
    case 'role':S.role=S.role==='elder'?'child':'elder';S.page='family';scroll=true;break;
    case 'font':S.large=!S.large;break;
    case 'select-report':S.reportId=id;break;
    case 'simplify':S.simplified[S.reportId]=true;msg='已生成大白话释义，请核对对应的报告原文。';break;
    case 'add-report':{const r=DATA.reports.find(x=>x.id===S.reportId);if(S.simplified[r.id]&&addTask(r.task,'解'))msg='已加入今日行动。完成后获得'+r.task.points+'积分。';break;}
    case 'speak':speak(id);change=false;break;
    case 'show-tip':S.tipShown[id]=true;break;
    case 'add-tip':{const t=DATA.tips.find(x=>x.id===id);if(t&&S.tipShown[id]&&addTask({id:'tip-'+t.id,title:t.task,description:t.description,points:t.points},t.icon))msg='已加入今日行动。';break;}
    case 'complete':{const t=S.tasks.find(x=>x.id===id);if(t?.type==='manual'&&completeTask(t))msg='小事完成！获得'+t.points+'积分。';break;}
    case 'sync':msg=updateSteps(300);break;
    case 'device':S.deviceOnline=!S.deviceOnline;msg=S.deviceOnline?'模拟手环重新连接，点击同步可获取新步数。':'模拟手环离线。已记录进度保留。';break;
    case 'pause':
      if(!S.paused){S.paused=true;msg='今天可以先休息。个人同行达成判定已暂停。';}
      else{modal('恢复活动安排','<p>仅在身体舒适、且已有医生确认的活动范围仍适合您时恢复。真实出现不适应按专业人员建议处理。</p>',htmlButton('暂不恢复','close-modal',{cls:'secondary'})+htmlButton('模拟确认恢复','resume'));change=false;}
      break;
    case 'resume':S.paused=false;closeModal();settleGroup();msg='已恢复演示活动安排。';break;
    case 'nextday':modal('模拟进入下一天','<p>今天的步数和任务完成情况进入最近7天记录，积分保留。未完成的自选任务会保留到次日；步行小目标根据近期记录重新生成。</p>',htmlButton('取消','close-modal',{cls:'secondary'})+htmlButton('进入下一天','confirm-nextday'));change=false;break;
    case 'confirm-nextday':nextDay();closeModal();msg='进入模拟新一天，已生成新的今日任务。';scroll=true;break;
    case 'invite':{
      const slots=4-groupMembers().length;
      if(!slots){msg='小队已经满4人。';break;}
      modal('邀请好友同行','<p>邀请内容：</p><pre>我发起了今天的散步小队。按自己的舒适节奏完成小目标，就来一起打卡吧！</pre><p class="subtle">点击下面的模拟按钮，演示好友加入后的实时进度。真实邀请链接和好友账户暂未接通。</p>',htmlButton('复制邀请文字','copy-invite',{cls:'secondary'})+htmlButton('模拟好友加入','join'));change=false;break;}
    case 'copy-invite':{
      const content='我发起了今天的散步小队。按自己的舒适节奏完成小目标，就来一起打卡吧！';
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(content).then(()=>toast('邀请文字已复制。'),()=>toast('请在对话框中选择文字并复制。'));
      else toast('请在对话框中选择邀请文字并复制。');change=false;break;}
    case 'join':{
      const idx=[1,2,3].find(i=>!S.members.some(m=>m.index===i));
      if(idx){S.members.push({index:idx,steps:0});msg=DATA.group[idx].name+'已模拟加入。';}
      closeModal();break;}
    case 'friend-complete':{const m=S.members.find(x=>x.index===Number(id));if(m){m.steps=DATA.group[m.index].goal;msg=settleGroup()?'四人目标全部达成！本人额外获得40积分。':DATA.group[m.index].name+'已模拟达成自己的目标。';}break;}
    case 'share':S.share=!S.share;if(!S.share){S.shareHistory=false;S.shareReport=false;}msg=S.share?'已授权家属查看进度。':'已撤回家属授权。';break;
    case 'share-history':if(S.share)S.shareHistory=!S.shareHistory;break;
    case 'share-report':if(S.share)S.shareReport=!S.shareReport;break;
    case 'encourage':if(S.role==='child'&&S.share){S.messages.push({date:S.date,text:id});msg='鼓励已同步到妈妈的演示端。';}break;
    case 'redeem':{const c=DATA.coupons.find(x=>x.id===id);if(!c)break;modal('确认兑换','<p>使用 '+c.cost+' 积分兑换 '+esc(c.name)+'。</p><p class="subtle">当前余额 '+fmt(points())+'，仅演示券，不可实际核销。</p>',htmlButton('取消','close-modal',{cls:'secondary'})+htmlButton('确认兑换','confirm-redeem',{id}));change=false;break;}
    case 'confirm-redeem':if(redeem(id))msg='兑换成功，模拟券已放入我的券。';else msg='积分不足或该券已经领取。';closeModal();break;
    case 'reset':modal('重置演示','<p>将恢复初始报告、任务、设备记录、好友小队及积分。</p>',htmlButton('取消','close-modal',{cls:'secondary'})+htmlButton('确认重置','confirm-reset'));change=false;break;
    case 'confirm-reset':S=initialState();closeModal();msg='已恢复到初始演示状态。';scroll=true;break;
    case 'close-modal':closeModal();change=false;break;
    default:change=false;
  }
  if(change){render();if(scroll)window.scrollTo({top:0,behavior:'instant'});}
  if(msg)toast(msg);
});
document.addEventListener('keydown',e=>{
  if(!$('modal').classList.contains('open'))return;
  if(e.key==='Escape'){e.preventDefault();closeModal();}
  if(e.key==='Tab'){
    const nodes=[...$('modal-body').querySelectorAll('button:not([disabled]),a,[tabindex="0"]')];
    if(!nodes.length)return;
    if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}
    else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}
  }
});
render();
if(!storageAvailable)toast('当前环境暂不支持保存演示进度。刷新会重置。');
