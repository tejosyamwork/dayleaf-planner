'use strict'
const prefs=planner.tracking??={habits:[],challenges:[],theme:'Mono',mode:'Auto'}
const themes={Mono:'#41434b',Flame:'#ab412d',Grape:'#7735a3',Ocean:'#205ba2',Forest:'#28603a',Rose:'#a33263',Indigo:'#49459c',Teal:'#186761',Honey:'#805515'}
function fromKey(key){const [y,m,d]=key.split('-').map(Number);return new Date(y,m-1,d)}
function habitDue(name,date){
 const rule=prefs.schedules?.find(s=>s.name===name)
 if(!rule||localISO(date)<rule.start)return true
 if(rule.type==='Chosen weekdays')return rule.days.includes(date.getDay())
 if(rule.type==='Every N days'){
  const utc=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
  return ((utc(date)-utc(fromKey(rule.start)))/86400000)%rule.interval===0
 }
 return true
}
function habitHistory(name){
 const logged=Object.keys(state.done).filter(k=>state.done[k].includes(name)).map(fromKey).filter(d=>localISO(d)<=localISO()).sort((a,b)=>a-b)
 let current=0,best=0,tokens=0,earn=0
 if(logged.length){
  const days=new Set(logged.map(d=>localISO(d))),today=localISO()
  for(const d=new Date(logged[0]);localISO(d)<=today;d.setDate(d.getDate()+1)){
   if(days.has(localISO(d))){current++;if(++earn===7){tokens=Math.min(2,tokens+1);earn=0}}
   else if(localISO(d)!==today&&habitDue(name,d)){if(tokens){tokens--;earn=0}else{current=earn=0}}
   best=Math.max(best,current)
  }
 }
 return {current,best,tokens,total:logged.length}
}
function picker(parent,label,choices,value){
 const l=node('label',label+' '),s=node('select')
 for(const v of choices){const o=node('option',v);s.append(o)}
 s.value=value;l.append(s);parent.append(l);return s
}
function trackingPanel(day){
 checkInNotes(day)
 const c=card(panel,'Habit targets'),key=dateKey(day)
 for(const config of prefs.habits){
  if(!habitDue(config.name,day))continue
  const checked=(state.done[key]||[]).includes(config.name)
  const f=node('form');c.append(f)
  const n=field(f,'number',config.name+' · '+config.type,checked?config.target:Math.min(config.values[key]||0,config.target-1))
  n.min=0;n.max=config.target;n.step=1;n.value=checked?config.target:Math.min(config.values[key]||0,config.target-1)
  f.append(node('span','of '+config.target),node('button','Save progress'))
  f.onsubmit=e=>{e.preventDefault();const value=Number(n.value);config.values[key]=value;const names=new Set(state.done[key]||[]);if(value>=config.target)names.add(config.name);else names.delete(config.name);state.done[key]=[...names];refresh()}
 }
 const f=node('form');c.append(f)
 const name=field(f,'text','Habit'),type=picker(f,'Measure',['Count','Minutes'],'Count'),target=field(f,'number','Daily target','8');target.min=1;target.step=1
 f.append(node('button','Set target'));f.onsubmit=e=>{e.preventDefault();const raw=name.value.trim();if(!raw)return;const label=state.habits.find(h=>h.toLowerCase()===raw.toLowerCase())||raw;if(!state.habits.includes(label))state.habits.push(label);let cfg=prefs.habits.find(h=>h.name===label);if(!cfg){cfg={name:label,values:{}};prefs.habits.push(cfg)}cfg.type=type.value;cfg.target=Number(target.value);refresh()}
}
function insights(){
 goalPanel()
 const c=card(panel,'Insights'),days=node('div',null,'heat');c.append(node('h3','Last 28 days'),days)
 let total=0,perfect=0
 for(let back=27;back>=0;back--){const d=new Date();d.setDate(d.getDate()-back);const done=(state.done[dateKey(d)]||[]).length;total+=done;if(done===state.habits.length&&done)perfect++
 const b=act(d.getDate(),()=>{selected=d;jump('Today')});b.title=localISO(d)+' · '+done+' habits complete';b.setAttribute('aria-label',b.title);b.style.opacity=done?String(.55+.45*done/Math.max(1,state.habits.length)):'1';if(done)b.className='filled';days.append(b)}
 c.append(node('p',total+' habit check-ins · '+perfect+' days with every current habit complete'))
 const list=card(panel,'Habit streaks')
 for(const name of state.habits){const h=habitHistory(name);list.append(node('h3',name),node('p',h.current+' current · '+h.best+' best · '+h.tokens+' freezes · '+h.total+' check-ins'))}
}
function levels(){
 const logged=state.habits.reduce((n,h)=>n+habitHistory(h).total,0)+(state.tasks||[]).filter(t=>t.completed&&t.date<=localISO()).length
 const xp=logged*10, level=1+Math.floor(xp/100),c=card(panel,'Level '+level)
 c.append(node('h1',xp+' XP'),node('p',(100-xp%100)+' XP to level '+(level+1)))
 const progress=node('progress');progress.max=100;progress.value=xp%100;c.append(progress)
 const b=card(panel,'Check-in badges')
 for(const threshold of [1,3,7,10,14,21,30,50,75,100,150,200,300,365]){const item=node('span',(logged>=threshold?'✓ ':'')+threshold+' check-ins','badge');b.append(item)}
}
function challenges(){
 const c=card(panel,'Personal challenges'),f=node('form');c.append(f)
 const name=field(f,'text','Challenge'),habit=picker(f,'Habit',state.habits,state.habits[0]),start=field(f,'date','Start',localISO()),end=field(f,'date','End',localISO())
 start.onchange=()=>{end.min=start.value;if(end.value<start.value)end.value=start.value};end.min=start.value;f.append(node('button','Create challenge'))
 f.onsubmit=e=>{e.preventDefault();if(name.value.trim()){prefs.challenges.push({name:name.value.trim(),habit:habit.value,start:start.value,end:end.value});refresh()}}
 for(const ch of prefs.challenges){const box=card(panel,ch.name);const hits=Object.entries(state.done).filter(([k,v])=>{const d=localISO(fromKey(k));return d>=ch.start&&d<=ch.end&&d<=localISO()&&v.includes(ch.habit)}).length;box.append(node('p',ch.habit+' · '+ch.start+' – '+ch.end),node('strong',hits+' days checked in'));shareScore(box,ch,hits)}
}
function focusPage(){
 const c=card(panel,'Focus session')
 if(prefs.until>Date.now()){c.append(node('h1','', 'clock'),act('End session',()=>{prefs.until=0;refresh()}));tick()}
 else{const f=node('form');c.append(f);const n=field(f,'number','Minutes','25');n.min=1;n.max=1440;f.append(node('button','Start focus'));f.onsubmit=e=>{e.preventDefault();prefs.until=Date.now()+60000*Number(n.value);refresh()}}
}
function tick(){const left=Math.ceil(((prefs.until||0)-Date.now())/1000),out=panel.querySelector('.clock');if(left>0&&out)out.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');if(left<=0&&prefs.until){prefs.until=0;save();if(active==='Focus'){paint();panel.prepend(node('p','Focus session complete.','card'))}}}
setInterval(tick,1000)
function applyTheme(){const root=document.documentElement;root.style.setProperty('--accent',themes[prefs.theme]||themes.Mono);root.classList.toggle('night',prefs.mode==='Dark'||(prefs.mode==='Auto'&&matchMedia('(prefers-color-scheme: dark)').matches))}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme)
function reminderEditor(){
 const c=card(panel,'Habit reminders'),form=node('form');c.append(form)
 const h=picker(form,'Habit',state.habits,state.habits[0]),time=field(form,'time','Time','06:00')
 c.append(node('p','These reminders appear while Dayleaf is open. Your Windows morning reminder runs separately.','muted'))
 form.append(node('button','Add reminder'));form.onsubmit=e=>{e.preventDefault();prefs.alarms??=[];if(!prefs.alarms.some(a=>a.name===h.value&&a.time===time.value))prefs.alarms.push({name:h.value,time:time.value});refresh()}
 for(const alarm of prefs.alarms||[]){const row=node('p',alarm.name+' · '+alarm.time+' ');row.append(act('Remove',()=>{prefs.alarms=prefs.alarms.filter(a=>a!==alarm);refresh()}));c.append(row)}
}
setInterval(()=>{
 const d=new Date(),day=localISO(d),time=d.toTimeString().slice(0,5)
 for(const a of prefs.alarms||[]){
  if(a.time!==time||a.sent===day||!habitDue(a.name,d)||(state.done[dateKey(d)]||[]).includes(a.name))continue
  a.sent=day;save();const banner=node('aside',a.time+' · '+a.name+' ','card');banner.setAttribute('role','alert');banner.append(act('Dismiss',()=>banner.remove()));main.prepend(banner)
 }
},1000)
function settings(){
 reminderEditor()
 const c=card(panel,'Appearance'),theme=picker(c,'Theme',Object.keys(themes),prefs.theme),mode=picker(c,'Mode',['Light','Dark','Auto'],prefs.mode)
 theme.onchange=mode.onchange=()=>{prefs.theme=theme.value;prefs.mode=mode.value;applyTheme();save()}
 const schedule=card(panel,'Habit schedule'),f=node('form');schedule.append(f)
 const habit=picker(f,'Habit',state.habits,state.habits[0]),type=picker(f,'Repeat',['Daily','Chosen weekdays','Every N days'],'Daily')
 const start=field(f,'date','Effective from',localISO()),interval=field(f,'number','Interval in days','2');interval.min=1;interval.parentElement.hidden=true
 const week=node('div');f.append(week);week.hidden=true
 const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(label=>{const l=node('label',label),b=node('input');b.type='checkbox';b.checked=true;l.prepend(b);week.append(l);return b})
 type.onchange=()=>{week.hidden=type.value!=='Chosen weekdays';interval.parentElement.hidden=type.value!=='Every N days'}
 const status=node('p');schedule.append(status);f.append(node('button','Save schedule'))
 f.onsubmit=e=>{e.preventDefault();const chosen=days.flatMap((b,i)=>b.checked?[i]:[]);if(type.value==='Chosen weekdays'&&!chosen.length){status.textContent='Choose at least one weekday.';return}
 prefs.schedules=(prefs.schedules||[]).filter(s=>s.name!==habit.value);prefs.schedules.push({name:habit.value,type:type.value,start:start.value,interval:Number(interval.value),days:chosen});save();status.textContent='Schedule saved.'}
 for(const r of prefs.schedules||[])schedule.append(node('p',r.name+' · '+r.type+' · from '+r.start))
 const box=card(panel,'Planner data');box.append(act('Export JSON',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='dayleaf-planner.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}))
}
const skin=node('style')
skin.textContent=`
:root{--accent:#41434b;--base:#f4f4f6;--paper:white;--ink:#202128;--line:#e4e4e8}
html.night{color-scheme:dark;--base:#16171b;--paper:#23242a;--ink:#f4f4f6;--line:#414249}
body{padding-bottom:85px}header{font:700 22px system-ui}header nav{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);max-width:calc(100% - 16px);z-index:5;border:1px solid var(--line);box-shadow:0 3px 24px #0002}
button,header button[aria-current=true]{background:var(--accent);color:white}header button{background:transparent;color:var(--ink)}section{border:1px solid var(--line)}#grid input,.entry input{accent-color:var(--accent)}
.heat{display:grid;grid-template-columns:repeat(7,minmax(26px,1fr));gap:5px;max-width:530px}.heat button{background:var(--base);color:var(--ink)}.heat .filled{background:var(--accent);color:white}.badge{display:inline-block;padding:8px 12px;background:var(--base);border-radius:20px;margin:3px}.night #grid th,.night #grid td:empty{background:#303137}.night #grid .today,.night #grid td:has(input:checked){background:#364638}.night .muted,.night .entry small,.night #grid .streak{color:#c3c7c6}label select{margin-right:8px}
`
document.head.append(skin)

function checkInNotes(day){
 const c=card(panel,'Check-in journal'),f=node('form');c.append(f)
 const h=picker(f,'Habit',state.habits,state.habits[0])
 const mood=picker(f,'Mood',['Unspecified','Low','Okay','Good','Great'],'Unspecified')
 const note=node('textarea');note.placeholder='Note for this day';note.setAttribute('aria-label','Check-in note')
 const status=node('p');status.setAttribute('role','status')
 f.append(note,node('button','Save note'));c.append(status)
 const id=()=>JSON.stringify([localISO(day),h.value])
 function loadNote(){const saved=prefs.notes?.[id()];note.value=saved?.text||'';mood.value=saved?.mood||'Unspecified';status.textContent=''}
 h.onchange=loadNote;loadNote()
 f.onsubmit=e=>{e.preventDefault();prefs.notes??={};prefs.notes[id()]={text:note.value.trim(),mood:mood.value};save();status.textContent='Note saved for '+localISO(day)+'.'}
}
function goalPanel(){
 const c=card(panel,'Weekly and monthly goals'),f=node('form');c.append(f)
 const h=picker(f,'Habit',state.habits,state.habits[0]),period=picker(f,'Period',['Week','Month'],'Week')
 const target=field(f,'number','Check-ins','3');target.min=1;target.max=7;target.step=1
 period.onchange=()=>{target.max=period.value==='Week'?7:31}
 f.append(node('button','Set goal'))
 f.onsubmit=e=>{e.preventDefault();prefs.goals=(prefs.goals||[]).filter(g=>g.name!==h.value||g.period!==period.value);prefs.goals.push({name:h.value,period:period.value,target:Number(target.value)});refresh()}
 for(const g of prefs.goals||[]){
  const today=new Date(),start=new Date(today)
  if(g.period==='Week')start.setDate(start.getDate()-(start.getDay()+6)%7)
  else start.setDate(1)
  const hits=Object.entries(state.done).filter(([k,v])=>{const iso=localISO(fromKey(k));return iso>=localISO(start)&&iso<=localISO(today)&&v.includes(g.name)}).length
  c.append(node('p',g.name+' · '+hits+' / '+g.target+' this '+g.period.toLowerCase()))
  const bar=node('progress');bar.max=g.target;bar.value=hits;bar.setAttribute('aria-label',g.name+' goal progress');c.append(bar)
 }
}
function shareScore(box,ch,hits){
 const summary=[ch.name,ch.habit+' · '+ch.start+' to '+ch.end,hits+' days checked in'].join('\n')
 const output=node('textarea');output.readOnly=true;output.value=summary;output.hidden=true;output.setAttribute('aria-label','Shareable challenge progress')
 box.append(act('Copy progress',async()=>{try{await navigator.clipboard.writeText(summary);output.hidden=false}catch{output.hidden=false;output.focus();output.select()}}),output)
}

function monthOverview(){
 const c=card(panel),details=node('details'),title=node('summary','Month calendar and highlights')
 c.append(details);details.append(title)
 const draw=()=>{
  details.querySelector('.month-layout')?.remove()
  const layout=node('div',null,'month-layout'),grid=node('div',null,'month-days')
  details.append(layout);layout.append(node('h3',month.toLocaleDateString(undefined,{month:'long',year:'numeric'})),grid)
  for(const w of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])grid.append(node('strong',w))
  const first=new Date(month.getFullYear(),month.getMonth(),1)
  for(let i=0;i<(first.getDay()+6)%7;i++)grid.append(node('span'))
  for(const d=new Date(first);d.getMonth()===first.getMonth();d.setDate(d.getDate()+1)){
   const date=new Date(d),iso=localISO(date),tasks=(state.tasks||[]).filter(t=>t.date===iso)
   const day=act(String(date.getDate()),()=>{selected=date;jump('Today')});day.append(node('small',tasks.slice(0,2).map(t=>t.name).join(' · ')));grid.append(day)
  }
  const key=localISO(first).slice(0,7),label=node('label','This month’s highlights'),note=node('textarea')
  note.value=planner.highlights?.[key]||'';note.oninput=()=>{planner.highlights??={};planner.highlights[key]=note.value;save()};label.append(note);layout.append(label)
 }
 details.ontoggle=()=>{if(details.open)draw()}
 sheet.querySelector('nav').addEventListener('click',()=>{if(details.open)draw()},{signal:overviewSignal()})
}
let overviewController
function overviewSignal(){overviewController?.abort();overviewController=new AbortController();return overviewController.signal}
let mealsOffset=0
function mealWeek(){
 const c=card(panel,'Meals this week'),start=new Date();start.setDate(start.getDate()-(start.getDay()+6)%7+7*mealsOffset)
 c.append(act('Previous week',()=>{mealsOffset--;paint()}),act('Next week',()=>{mealsOffset++;paint()}))
 const grid=node('div',null,'meal-days');c.append(grid)
 for(let i=0;i<7;i++){const d=new Date(start);d.setDate(d.getDate()+i);const iso=localISO(d),col=node('div');grid.append(col);col.append(node('h3',d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'})))
 for(const meal of ['Breakfast','Lunch','Dinner']){const label=node('label',meal),input=node('input');input.value=planner.meals?.[iso]?.[meal]||'';input.oninput=()=>{planner.meals??={};planner.meals[iso]??={};planner.meals[iso][meal]=input.value;save()};label.append(input);col.append(label)}}
}
function groceryLists(){
 const lists=planner.groceryLists??=[{id:'original',name:'Shopping list'}]
 const current=lists.find(list=>list.id===planner.selectedList)||lists[0]
 const c=card(panel,'Grocery lists'),label=node('label','List '),select=node('select')
 for(const list of lists){const option=node('option',list.name);option.value=list.id;select.append(option)}
 select.value=current.id;label.append(select);c.append(label)
 select.onchange=()=>{planner.selectedList=select.value;save();paint()}
 addForm(c,[['text','New list name']],name=>{
  let list=lists.find(item=>item.name.toLowerCase()===name.toLowerCase())
  if(!list){list={id:crypto.randomUUID(),name};lists.push(list)}
  planner.selectedList=list.id
 },'Create list')
 const items=card(panel,current.name)
 addForm(items,[['text','Item'],['text','Quantity','1']],(name,quantity)=>planner.groceries.push({name,quantity,listId:current.id,done:false}),'Add item')
 const visible=planner.groceries.filter(item=>(item.listId||'original')===current.id)
 items.append(node('p',visible.filter(item=>item.done).length+' of '+visible.length+' items checked','muted'))
 for(const item of visible)line(items,item.name,!!item.done,v=>item.done=v,item.quantity)
 if(!visible.length)empty(items,'No items yet.')
}
function safeNoteHTML(html){
 const template=document.createElement('template')
 template.innerHTML=html
 for(const tag of template.content.querySelectorAll('*')){
  if(['SCRIPT','STYLE','IFRAME','OBJECT','TEMPLATE'].includes(tag.tagName)){tag.remove();continue}
  if(!['B','I','U','STRONG','EM','P','DIV','BR','UL','OL','LI','H2'].includes(tag.tagName)){tag.replaceWith(...tag.childNodes);continue}
  for(const attribute of [...tag.attributes])tag.removeAttribute(attribute.name)
 }
 return template.innerHTML
}
let openNote
function notebook(){
 const c=card(panel,'Notebook'),notes=planner.notebook??=[]
 c.append(act('New page',()=>{const n={id:crypto.randomUUID(),title:'Untitled',body:''};notes.push(n);openNote=n.id;save();paint()}))
 const nav=node('nav');c.append(nav)
 for(const n of notes)nav.append(act(n.title||'Untitled',()=>{openNote=n.id;paint()}))
 const n=notes.find(n=>n.id===openNote)||notes[0];if(!n)return
 const title=field(c,'text','Page title',n.title),tools=node('div'),body=node('div')
 tools.setAttribute('role','group');tools.setAttribute('aria-label','Text formatting')
 body.contentEditable='true';body.setAttribute('role','textbox');body.setAttribute('aria-multiline','true');body.setAttribute('aria-label','Page text')
 body.style.cssText='min-height:14em;white-space:pre-wrap;padding:12px;border:1px solid var(--line);border-radius:8px;margin-top:8px'
 if(typeof n.html==='string')body.innerHTML=safeNoteHTML(n.html)
 else body.textContent=n.body||''
 c.append(tools,body)
 let selection
 function remember(){const s=window.getSelection();if(s.rangeCount&&body.contains(s.anchorNode)&&body.contains(s.focusNode))selection=s.getRangeAt(0).cloneRange()}
 body.onkeyup=body.onmouseup=body.onblur=remember
 for(const [label,command,value] of [['Bold','bold'],['Italic','italic'],['Underline','underline'],['Heading','formatBlock','h2'],['Paragraph','formatBlock','p'],['Bullets','insertUnorderedList'],['Numbered list','insertOrderedList']]){
  const button=act(label,()=>{
   body.focus()
   if(selection&&body.contains(selection.commonAncestorContainer)){const s=window.getSelection();s.removeAllRanges();s.addRange(selection)}
   document.execCommand('styleWithCSS',false,false);document.execCommand(command,false,value);remember();body.oninput()
  })
  button.onmousedown=e=>e.preventDefault();tools.append(button)
 }
 body.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
 body.ondrop=e=>e.preventDefault()
 title.oninput=()=>{n.title=title.value;nav.children[notes.indexOf(n)].textContent=n.title||'Untitled';save()}
 body.oninput=()=>{n.body=body.innerText;n.html=safeNoteHTML(body.innerHTML);remember();save()}
}
let workWeekOffset=0
let workDay=localISO()
function workBoard(){
 const c=card(panel,'Work agenda'),f=node('form'),switcher=node('nav')
 const view=planner.workView||'Day'
 switcher.setAttribute('aria-label','Agenda view')
 for(const mode of ['Day','Week']){
  const button=act(mode,()=>{planner.workView=mode;save();paint()})
  button.setAttribute('aria-pressed',String(mode===view))
  switcher.append(button)
 }
 c.append(switcher,f)
 if(view==='Day'){const datePicker=field(c,'date','Agenda day',workDay);datePicker.onchange=()=>{if(datePicker.value){workDay=datePicker.value;paint()}}}
 const name=field(f,'text','Task'),date=field(f,'date','Due',view==='Day'?workDay:localISO()),priority=picker(f,'Priority',['High','Medium','Low'],'Medium'),area=picker(f,'Area',['Work','Home','Self-care'],'Work')
 f.append(node('button','Add to agenda'))
 f.onsubmit=e=>{e.preventDefault();if(!name.value.trim())return;state.tasks??=[];state.tasks.push({name:name.value.trim(),date:date.value,time:'',priority:priority.value,area:area.value,completed:null});refresh()}
 const today=workDay
 if(view==='Week'){
  const monday=new Date()
  monday.setDate(monday.getDate()-(monday.getDay()+6)%7+7*workWeekOffset)
  const sunday=new Date(monday);sunday.setDate(sunday.getDate()+6)
  ensureRoutineMonth(monday)
  if(monday.getMonth()!==sunday.getMonth())ensureRoutineMonth(sunday)
  const range=card(panel,monday.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' – '+sunday.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))
  range.append(act('Previous week',()=>{workWeekOffset--;paint()}),act('This week',()=>{workWeekOffset=0;paint()}),act('Next week',()=>{workWeekOffset++;paint()}))
  const grid=node('div',null,'work-week');panel.append(grid)
  for(let i=0;i<7;i++){
   const day=new Date(monday);day.setDate(day.getDate()+i)
   const box=card(grid,day.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))
   const items=(state.tasks||[]).filter(t=>t.date===localISO(day)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))
   for(const t of items)line(box,t.name,!!t.completed,v=>t.completed=v?localISO():null,[t.time,t.priority].filter(Boolean).join(' · '))
   if(!items.length)empty(box,'No tasks.')
  }
  return
 }
 for(const [label,match] of [['Overdue',d=>d<today],[today===localISO()?'Today':'Selected day',d=>d===today],['Coming up',d=>d>today]]){
 const box=card(panel,label),items=(state.tasks||[]).filter(t=>t.priority&&!t.completed&&match(t.date)).sort((a,b)=>a.date.localeCompare(b.date))
 for(const t of items){
   line(box,t.name,false,v=>t.completed=v?localISO():null,t.priority+' · '+t.date)
   if(t.date<today)box.append(act('Move to '+today,()=>{t.date=today;refresh()}))
  }
 if(!items.length)empty(box,'No tasks.')
 }
}
function dailyAreas(){
 const items=(state.tasks||[]).filter(t=>t.date===localISO(selected)&&t.area)
 const [work,home,selfCare]=columns()
 for(const [area,column] of [['Work',work],['Home',home],['Self-care',selfCare]]){
  const c=card(column,area),group=items.filter(t=>t.area===area)
  const count=group.filter(t=>t.completed).length
  c.classList.add('area-card');c.firstChild.append(node('span',(group.length?Math.round(100*count/group.length):0)+'%'))
  c.append(node('small',group.length?count+' of '+group.length+' complete':'No tasks scheduled.'))
  const bar=node('progress');bar.setAttribute('aria-label',area+' progress');bar.max=group.length||1;bar.value=count;c.append(bar)
  for(const task of group)taskLine(c,task)
 }
}
skin.textContent+=' .month-days,.meal-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin:14px 0}.month-days button{text-align:left;min-height:60px;background:var(--base);color:var(--ink)}.month-days small{display:block;overflow:hidden}.meal-days input{width:100%}.meal-days label{display:block}.month-layout textarea{display:block;width:100%}summary{cursor:pointer}@media(max-width:760px){.meal-days{grid-template-columns:repeat(2,1fr)}.month-days button{padding:4px}}'
skin.textContent+=' .work-week{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.work-week section{padding:12px}.work-week .entry{flex-wrap:wrap}nav[aria-label=\x22Agenda view\x22] button[aria-pressed=false]{background:var(--base);color:var(--ink)}'

function plannerWeek(iso){
 const date=fromKey(iso)
 date.setDate(date.getDate()-(date.getDay()+6)%7)
 return Array.from({length:7},()=>{const result=localISO(date);date.setDate(date.getDate()+1);return result})
}
let fitnessDay=localISO()
function fitness(){
 const model=planner.fitness??={workouts:[],measurements:[]}
 const week=plannerWeek(fitnessDay),head=card(panel,'Workouts this week')
 head.classList.add('workout-summary')
 const summary=node('div',null,'workout-overview'),controls=node('div',null,'workout-controls')
 head.append(summary,controls)
 const date=field(controls,'date','Week containing',fitnessDay)
 date.onchange=()=>{if(date.value){fitnessDay=date.value;paint()}}
 const entries=model.workouts.filter(w=>week.includes(w.date))
 const trained=new Set(entries.map(w=>w.date))
 summary.append(node('p',week[0]+' – '+week[6]),node('strong',trained.size+' training days · '+entries.reduce((sum,w)=>sum+w.minutes,0)+' minutes'))
 const target=model.weeklyGoal||5
 const goal=field(controls,'number','Weekly workout goal',target)
 goal.min=1;goal.step=1
 goal.onchange=()=>{if(goal.reportValidity()){model.weeklyGoal=Number(goal.value);refresh()}}
 const progress=node('progress');progress.max=target;progress.value=entries.length;progress.setAttribute('aria-label','Weekly workout goal')
 const score=node('strong',entries.length+'/'+target,'workout-score')
 summary.prepend(score,progress)
 const layout=node('div',null,'fitness-layout'),left=node('div'),right=node('div')
 layout.append(left,right);panel.append(layout)
 const history=card(left,'Workout log')
 const log=card(right,fitnessDay===localISO()?'Today’s workout':'Workout for '+fitnessDay)
 const inputs=addForm(history,[['date','Date',fitnessDay],['text','Workout'],['number','Minutes']],(date,name,minutes)=>{model.workouts.push({date,name,minutes:Number(minutes)});fitnessDay=date},'Log workout')
 inputs[2].min=1;inputs[2].step=1
 const daily=entries.filter(w=>w.date===fitnessDay)
 if(!daily.length)empty(log,'No workouts logged for this day.')
 for(const w of daily)log.append(node('p',w.name+' · '+w.minutes+' min'))
 for(const d of week){
  const row=node('div',null,'workout-row'),items=entries.filter(w=>w.date===d)
  row.append(node('strong',fromKey(d).toLocaleDateString(undefined,{weekday:'short',day:'numeric'})),node('span',items.map(w=>w.name).join(', ')||'—'),node('small',items.length?items.reduce((n,w)=>n+w.minutes,0)+' min':''))
  history.append(row)
 }
 const numbers=card(left,'Body numbers')
 const measures=addForm(numbers,[['date','Date',fitnessDay],['text','Measurement'],['number','Value'],['text','Unit']],(date,name,value,unit)=>{model.measurements.push({date,name,value,unit});fitnessDay=date},'Save measurement')
 measures[2].step='any'
 for(const m of model.measurements.filter(m=>week.includes(m.date)))numbers.append(node('p',m.date+' · '+m.name+' · '+m.value+' '+m.unit))
 const calendar=card(right,'Training days'),grid=node('div',null,'month-days')
 calendar.className='training-days'
 calendar.append(node('h3',fromKey(fitnessDay).toLocaleDateString(undefined,{month:'long',year:'numeric'})),grid)
 const days=new Set(model.workouts.map(w=>w.date)),cursor=fromKey(fitnessDay);cursor.setDate(1)
 for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])grid.append(node('strong',day))
 for(let i=0;i<(cursor.getDay()+6)%7;i++)grid.append(node('span'))
 const month=cursor.getMonth()
 while(cursor.getMonth()===month){const iso=localISO(cursor);const b=act(cursor.getDate()+(days.has(iso)?' ✓':''),()=>{fitnessDay=iso;paint()});b.title=iso;b.setAttribute('aria-pressed',String(iso===fitnessDay));grid.append(b);cursor.setDate(cursor.getDate()+1)}
}
