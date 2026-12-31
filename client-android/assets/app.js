'use strict';
const $=s=>document.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pending=new Map();let serial=0;
function api(method,input={}){return new Promise((resolve,reject)=>{const id=String(++serial);pending.set(id,{resolve,reject});ResumeNative.post(id,method,JSON.stringify(input));});}
window.nativeReply=(id,r)=>{const p=pending.get(id);if(!p)return;pending.delete(id);r.ok?p.resolve(r.value):p.reject(new Error(r.error));};
const state={page:'home',rows:[],templates:[],current:null,kind:'',pageIndex:0,query:'',filter:'all',favoriteSort:'recent',dirty:false,saving:null,saveTimer:null,boot:null,deckIndex:0,answer:false,deckFilter:'all',imported:null,importType:'interview',job:null,suggestions:[],returnOrigin:null};
let noticeTimer,pageTransitionActive=false,motionQueue=Promise.resolve(),motionRequest=0,pendingNavigationPage='',navigationRequest=0,navFrame=0,navRevealOrigin=null,dismissDialog=null,backPreviewTimer;
let searchRows=null,searchCache=new WeakMap(),searchCacheBytes=0;
function clearSearchCache(){searchRows=null;searchCache=new WeakMap();searchCacheBytes=0;}
function searchableRecord(record){if(searchRows!==state.rows){clearSearchCache();searchRows=state.rows;}const cached=searchCache.get(record);if(cached!==undefined)return cached;const text=JSON.stringify(record,(key,value)=>key==='photo'||key==='resumeSnapshot'?undefined:value).toLowerCase(),bytes=text.length*2;if(bytes<=32768&&searchCacheBytes+bytes<=2097152){searchCache.set(record,text);searchCacheBytes+=bytes;}return text;}
function dismissTransientNotice(){
 const notice=$('#notice')
 if(!notice.hidden&&!notice.querySelector('button'))notice.hidden=true
}
function toast(message,persist=false){
 const notice=$('#notice')
 clearTimeout(noticeTimer)
 notice.textContent=String(message)
 notice.hidden=false
 if(!persist){noticeTimer=setTimeout(()=>notice.hidden=true,5000);return}
 const close=document.createElement('button')
 close.textContent='×';close.setAttribute('aria-label','关闭提示')
 close.onclick=()=>{notice.hidden=true}
 notice.append(close)
}
function options(values,current){return values.map(v=>{const a=Array.isArray(v)?v:[v,v];return `<option value="${E(a[0])}" ${String(a[0])===String(current)?'selected':''}>${E(a[1])}</option>`;}).join('');}
function button(text,action,data='',primary=false){return `<miuix-button size="large" appearance="${primary?'primary':'outline'}" data-action="${action}" ${data} class="${primary?'primary':''}">${E(text)}</miuix-button>`;}
function title(text,sub=''){return `<h1 class="page-title">${E(text)}</h1>${sub?`<p class="page-intro muted">${E(sub)}</p>`:''}`;}
function miField(label,key,kind,value,values=[],cls=''){
 return `<miuix-field data-kind="${kind}" data-key="${E(key)}" data-label="${E(label)}" data-value="${E(value)}" data-options="${E(JSON.stringify(values))}" data-style="${E(cls)}"></miuix-field>`
}
function field(label,key,value='',type='text'){return `<div><label>${E(label)}</label>${type==='text'?miField(label,key,'text',value):`<input data-field="${E(key)}" type="${type}" value="${E(value)}">`}</div>`;}
function area(label,key,value='',cls=''){return `<label>${E(label)}</label>${miField(label,key,'area',value,[],cls)}`;}
function select(label,key,values,value){return miField(label,key,'choice',value,values)}
function check(label,key,value){return miField(label,key,'switch',Boolean(value))}
async function dialog(html,choices=[['确定','ok']],primaryChoice){
 const overlay=$('#overlay');if(!overlay.hidden)throw new Error('请先完成当前对话框');
 const previous=document.activeElement,modal=overlay.querySelector('.modal');
 $('#modal-body').innerHTML=html;$('#modal-buttons').innerHTML='';window.upgradeStudioControls?.($('#modal-body'));
 const heading=$('#modal-body').querySelector('h1,h2,h3');if(heading){heading.id='dialog-heading';modal.removeAttribute('aria-label');modal.setAttribute('aria-labelledby',heading.id);}else{modal.removeAttribute('aria-labelledby');modal.setAttribute('aria-label','确认操作');}
 const background=[...document.querySelectorAll('main,nav,.appbar')].map(el=>[el,el.inert]);background.forEach(([el])=>el.inert=true);
 overlay.hidden=false;
 return new Promise(resolve=>{
  let closing=false;
  const finish=async(value,instant=false)=>{if(closing)return;closing=true;document.removeEventListener('keydown',keys,true);overlay.style.pointerEvents='none';
   let exit,panelExit,timer;
   try{
    if(!instant&&!document.hidden&&document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&overlay.animate&&modal.animate){
     const current=getComputedStyle(modal),sheet=!document.body.classList.contains('classic')&&matchMedia('(max-width: 600px)').matches;
     panelExit=modal.animate([{opacity:current.opacity,transform:current.transform},{opacity:0,transform:sheet?'translateY(18px)':'translateY(6px) scale(.99)'}],{duration:160,easing:'ease-out',fill:'forwards'});
     exit=overlay.animate([{opacity:1},{opacity:0}],{duration:160,easing:'ease-out'});
     await Promise.race([Promise.allSettled([exit.finished,panelExit.finished]),new Promise(done=>{timer=setTimeout(done,300);})]);
    }
   }catch(error){console.warn('对话框关闭动画不可用',error);}finally{
    clearTimeout(timer);overlay.hidden=true;dismissDialog=null;exit?.cancel();panelExit?.cancel();overlay.style.removeProperty('pointer-events');background.forEach(([el,inert])=>el.inert=inert);requestAnimationFrame(()=>{if(previous?.isConnected&&!previous.disabled)previous.focus();});resolve(value);
   }};
 dismissDialog=()=>finish('cancel',true);
 const focusable=()=>[...modal.querySelectorAll('button:not(:disabled),miuix-button:not([disabled]),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
  function keys(e){if(e.key==='Escape'&&choices.some(choice=>choice[1]==='cancel')){e.preventDefault();e.stopImmediatePropagation();finish('cancel',true);}else if(e.key==='Tab'){const items=focusable(),first=items[0],last=items.at(-1);if(!items.length){e.preventDefault();return;}if(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus();}}}
  for(const [label,value,semantic]of choices){
   const b=document.createElement('miuix-button')
   const primary=primaryChoice===undefined?value!=='cancel':value===primaryChoice
   b.setAttribute('size','large')
   b.setAttribute('appearance',primary?'primary':'outline')
   if(semantic==='danger')b.setAttribute('data-danger','true')
   b.textContent=label
   if(primary)b.className='primary'
   b.onclick=event=>{if(!b.disabled)finish(value,event.detail===0)}
   $('#modal-buttons').append(b)
  }
  document.addEventListener('keydown',keys,true);(focusable()[0]||modal).focus();
 });
}
async function confirm(text){return await dialog(`<h2>请确认</h2><p>${E(text)}</p>`,[['取消','cancel'],['确认','yes']])==='yes';}
function setTheme(p){window.setMiuixTheme?.(p.theme||'system');document.body.classList.toggle('dark',p.theme==='dark'||p.theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);document.body.classList.toggle('classic',p.interfaceStyle==='classic');document.body.classList.toggle('motion',p.motionEnabled!==false);if(p.motionEnabled===false)cancelWheelInertia();document.querySelectorAll('#nav button').forEach(button=>{button.style.backgroundColor='transparent';button.style.borderColor='transparent';button.style.boxShadow='none';});if(window.ResumeNative)api('systemBars',{dark:document.body.classList.contains('dark')}).catch(()=>{});}
let workspaceTimer;
window.rememberWorkspace=()=>{try{localStorage.setItem('resume-studio-session',JSON.stringify({page:state.page,kind:state.kind,id:state.current?.id||'',scroll:window.scrollY,draft:state.dirty||state.saving?state.current:null}));}catch(e){console.warn('本机临时草稿未写入',e.message);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.rememberWorkspace();});
async function restoreWorkspace(session){if(!session)return;try{if(session.draft){const draft=session.draft;let current=null;try{if(draft.id)current=await api('get',{kind:session.kind,id:draft.id});}catch(e){}if(draft.id&&(!current||current.updatedAt!==draft.updatedAt)){localStorage.setItem('resume-studio-draft-recovery',JSON.stringify(session));toast('检测到未保存草稿与当前版本不同，已保留到设置中的临时草稿',true);return;}if(await dialog('<h2>恢复未保存的编辑？</h2><p>'+E(draft.title||'未命名资料')+'。恢复时会再次检查版本。</p>',[['放弃草稿','cancel'],['恢复编辑','restore']])==='restore'){state.kind=session.kind;state.page=session.kind;state.current=draft;state.dirty=true;if(!needsApplicationSave())await saveCurrent();await runPageTransition(()=>renderEditor(),'forward');return;}}else if(session.id&&session.kind){if(session.kind==='interviews')await study(session.id);else await edit(session.kind,session.id);window.scrollTo(0,session.scroll||0);}else if(session.page)await navigate(session.page);}catch(e){if(session.draft)localStorage.setItem('resume-studio-draft-recovery',JSON.stringify(session));toast('恢复未完成，临时草稿仍在设置中保留：'+e.message,true);}}
function pendingResume(){
 return state.kind==='applications'&&state.current?._resumeId&&!state.current.resumeSnapshot
}
function needsApplicationSave(){
 return state.kind==='applications'&&(pendingResume()||(!state.current?.id&&state.current?.jobId))
}
function selectSnapshot(resume){
 const app=state.current
 if(app.resumeSnapshot||state.saving)throw new Error('请等待保存完成后核对投递快照')
 if(resume){
  app._resumeId=resume.id
  app._resumeLabel=resume.title
  app._resumeUpdatedAt=resume.updatedAt||''
 }else{
  delete app._resumeId
  delete app._resumeLabel
  delete app._resumeUpdatedAt
 }
}
function linkedEvent(app){
 const kind=app.eventKind==='截止日期'?'投递截止':app.eventKind||'面试'
 return {applicationId:app.id,title:[app.company,app.title].filter(Boolean).join(' · '),kind,
  startAt:app.dueAt||new Date(Date.now()+86400000).toISOString()}
}
async function flush(){clearTimeout(state.saveTimer);if(state.saving||state.dirty&&state.current&&state.kind)await saveCurrent();}
function selectNavigation(page){const tab=['home','interviews','templates','jobs'].includes(page)?page:'more';window.paintNavigation?.(tab);document.querySelectorAll('#nav button').forEach(button=>button.classList.toggle('active',button.dataset.page===tab));moveNavIndicator();}
function moveNavIndicator(){cancelAnimationFrame(navFrame);navFrame=requestAnimationFrame(()=>{if(navDrag)return;const selected=$('#nav button.active'),indicator=$('.nav-indicator');if(!selected||!indicator)return;const width=selected.offsetWidth+'px',position=`translate3d(${selected.offsetLeft}px,0,0)`;if(!indicator.dataset.ready)indicator.style.transition='none';if(indicator.style.width!==width)indicator.style.width=width;if(indicator.style.transform!==position)indicator.style.transform=position;indicator.dataset.ready='true';requestAnimationFrame(()=>indicator.style.removeProperty('transition'));});}
window.addEventListener('resize',moveNavIndicator);
// Entry animation belongs to navigation, never to arbitrary DOM edits or autosaves.
let navDrag=null,suppressNavClickUntil=0;
function magnifyNavigation(x,metrics){
 if(!document.body.classList.contains('motion')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 for(const {icon,center,width} of metrics){if(!icon)continue;const proximity=Math.max(0,1-Math.abs(center-x)/(width*1.5));icon.style.setProperty('--nav-scale',String(1+.3*proximity));icon.style.setProperty('--nav-shift',`${Math.sign(center-x)*2*proximity}px`);}
}
function resetNavigationMagnification(){navElement.querySelectorAll('.nav-symbol').forEach(icon=>{icon.style.removeProperty('--nav-scale');icon.style.removeProperty('--nav-shift');});}
const navElement=$('#nav'),navIndicator=$('.nav-indicator');
navElement.addEventListener('pointerdown',event=>{const button=event.target.closest('button');if(!button?.classList.contains('active')||event.pointerType==='mouse'&&event.button!==0)return;const lens=navIndicator.getBoundingClientRect(),bar=navElement.getBoundingClientRect(),metrics=[...navElement.querySelectorAll('button')].map(item=>{const bounds=item.getBoundingClientRect();return {icon:item.querySelector('.nav-symbol'),center:bounds.left+bounds.width/2,width:bounds.width};});navDrag={pointerId:event.pointerId,startX:event.clientX,startLeft:lens.left-bar.left-navElement.clientLeft,width:lens.width,moved:false,metrics};});
document.addEventListener('pointermove',event=>{if(!navDrag||event.pointerId!==navDrag.pointerId)return;const delta=event.clientX-navDrag.startX;if(!navDrag.moved&&Math.abs(delta)<8)return;navDrag.moved=true;navElement.classList.add('dragging');event.preventDefault();const max=Math.max(0,navElement.clientWidth-navDrag.width),left=Math.max(0,Math.min(max,navDrag.startLeft+delta));navIndicator.style.transform=`translate3d(${left}px,0,0)`;magnifyNavigation(event.clientX,navDrag.metrics);},{passive:false});
document.addEventListener('pointerup',event=>{if(!navDrag||event.pointerId!==navDrag.pointerId)return;const drag=navDrag;navDrag=null;navElement.classList.remove('dragging');resetNavigationMagnification();if(!drag.moved)return;suppressNavClickUntil=Date.now()+450;const center=event.clientX,button=[...navElement.querySelectorAll('button')].reduce((nearest,candidate)=>Math.abs(candidate.getBoundingClientRect().left+candidate.offsetWidth/2-center)<Math.abs(nearest.getBoundingClientRect().left+nearest.offsetWidth/2-center)?candidate:nearest);if(button.dataset.page&&button.dataset.page!==$('#nav button.active')?.dataset.page)navigate(button.dataset.page).catch(error=>toast(error.message,true));else moveNavIndicator();});
document.addEventListener('pointercancel',event=>{if(!navDrag||event.pointerId!==navDrag.pointerId)return;navDrag=null;navElement.classList.remove('dragging');resetNavigationMagnification();moveNavIndicator();});
window.setSystemInsets=(left,top,right,bottom)=>{const scale=window.devicePixelRatio||1,style=document.documentElement.style;style.setProperty('--inset-left',(left/scale)+'px');style.setProperty('--inset-top',(top/scale)+'px');style.setProperty('--inset-right',(right/scale)+'px');style.setProperty('--inset-bottom',(bottom/scale)+'px');moveNavIndicator();};
window.setBackProgress=value=>{clearTimeout(backPreviewTimer);const content=$('#content');if(!$('#overlay').hidden||!document.body.classList.contains('motion')||matchMedia('(prefers-reduced-motion: reduce)').matches){content.classList.remove('back-preview');content.style.removeProperty('--back-offset');return;}const progress=Math.max(0,Math.min(1,value));content.classList.add('back-preview');content.style.setProperty('--back-offset',(progress*14)+'px');};
window.cancelBackProgress=()=>{clearTimeout(backPreviewTimer);const content=$('#content');content.style.setProperty('--back-offset','0px');backPreviewTimer=setTimeout(()=>{content.classList.remove('back-preview');content.style.removeProperty('--back-offset');},240);};
function sharedCard(element){return element?.closest('.card')||element;}
function isolateCardText(card){
 if(!card||card.querySelector(':scope > .card-transition-content'))return card?.querySelector(':scope > .card-transition-content')||null;
 const content=document.createElement('div');content.className='card-transition-content';
 while(card.firstChild)content.append(card.firstChild);
 card.append(content);return content;
}
function releaseCardText(card){
 const content=card?.querySelector(':scope > .card-transition-content');if(!content)return;
 while(content.firstChild)card.insertBefore(content.firstChild,content);
 content.remove();card.style.viewTransitionName='';
}
function pagePosition(page){const tab=['home','interviews','templates','jobs','more'];return tab.indexOf(['home','interviews','templates','jobs'].includes(page)?page:'more');}
// One owner changes the page at a time. Rapid taps replace pending navigation,
// while an in-flight save/render finishes before the latest destination opens.
function queueMotion(run){
 const request=++motionRequest;
 const task=motionQueue.then(async()=>{
  if(request!==motionRequest)return;
  clearSearchCache();pageTransitionActive=true;$('#content').classList.remove('page-enter');
  try{return await run();}finally{pageTransitionActive=false;}
 });
 motionQueue=task.catch(()=>{});return task;
}
function runPageTransition(update,direction='forward'){return queueMotion(()=>animatePage(update,direction));}
async function animatePage(update,direction='forward',origin=null){
 const content=$('#content'),enabled=document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!enabled)return update();
 let exit,enter;
 try{
  content.dataset.motionPhase='leaving';
  const gsap=window.gsap;
  if(gsap){
   const sign=direction==='back'?-1:1;
   await gsap.to(content,{opacity:0,x:-sign*7,duration:.1,ease:'power2.out',overwrite:'auto'}).then();
   content.dataset.motionPhase='updating';await update();content.dataset.motionPhase='entering';
   await gsap.fromTo(content,{opacity:0,x:sign*8},{opacity:1,x:0,duration:.22,ease:'power3.out',overwrite:'auto',clearProps:'opacity,transform'}).then();
   return;
  }
  if(typeof content.animate!=='function'){
   content.classList.add('page-leave');await new Promise(resolve=>setTimeout(resolve,90));
   content.dataset.motionPhase='updating';await update();content.classList.remove('page-leave');
   content.dataset.motionPhase='entering';content.classList.add('page-enter');await new Promise(resolve=>setTimeout(resolve,220));return;
  }
  const sign=direction==='back'?-1:1;
  exit=content.animate([{opacity:1,transform:'translate3d(0,0,0)'},{opacity:0,transform:`translate3d(${-sign*6}px,0,0)`}],{duration:90,easing:'ease-out',fill:'forwards'});
  await exit.finished;
  // Keep the only DOM content layer invisible throughout asynchronous rendering.
  content.dataset.motionPhase='updating';await update();content.dataset.motionPhase='entering';
  // A short directional transition preserves place without masking the new task.
  enter=content.animate([{opacity:0,transform:`translate3d(${sign*6}px,0,0)`},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:180,easing:'cubic-bezier(.23,1,.32,1)',fill:'both'});
  exit.cancel();exit=null;await enter.finished;
 }finally{
  exit?.cancel();enter?.cancel();window.gsap?.killTweensOf(content);window.gsap?.set(content,{clearProps:'opacity,transform'});content.classList.remove('page-leave','page-enter');delete content.dataset.motionPhase;
 }
}
function sharedMotion(source,update,destination){
 return queueMotion(async()=>{
  const enabled=document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  source=sharedCard(source);if(!enabled||typeof document.startViewTransition!=='function'||!source?.isConnected)return animatePage(update);
  const sourceContent=isolateCardText(source);source.style.viewTransitionName='rs-shared-card';
  if(sourceContent)sourceContent.style.viewTransitionName='rs-card-text-out';
  let target=null,targetContent=null,reveal=null;
  $('#content').classList.add('shared-transition');
  try{
   const transition=document.startViewTransition(async()=>{
    await update();target=sharedCard(destination?.());
    if(target){targetContent=target===source?sourceContent:isolateCardText(target);target.style.viewTransitionName='rs-shared-card';if(targetContent)targetContent.style.viewTransitionName='rs-card-text-in';}
   });
   await transition.updateCallbackDone;
   await transition.ready.then(()=>{if(typeof $('#content').animate==='function')reveal=$('#content').animate([{opacity:.35},{opacity:1}],{duration:180,easing:'ease-out',fill:'both'});},()=>{});
   await transition.finished.catch(()=>{});if(reveal)await reveal.finished;
  }finally{reveal?.cancel();$('#content').classList.remove('shared-transition');releaseCardText(source);if(target&&target!==source)releaseCardText(target);}
 });
}
function originTarget(origin){
 const root=origin.fromResumeStack?$('.resume-stack'):$('#content');
 return [...(root?.querySelectorAll(`[data-action="${origin.action}"][data-kind="${origin.kind}"][data-id]`)??[])].find(element=>element.dataset.id===origin.id)||null;
}
async function openRecord(source,kind,id){
 const origin={
  kind,page:state.page,id:String(id),action:kind==='interviews'?'study':'edit',
  scrollY:window.scrollY,query:state.query,filter:state.filter,pageIndex:state.pageIndex,
  resumeStackOpen:!!$('.resume-stack')?.open,fromResumeStack:!!source?.closest('.resume-stack')
 };
 return sharedMotion(sharedCard(source),()=>kind==='interviews'?loadStudy(id,origin):loadEditor(kind,id,origin),()=>kind==='interviews'?$('#content .question')?.closest('.card'):$('#content .card'));
}
async function returnToOrigin(){
 if(state.kind==='applications'&&state.dirty&&(needsApplicationSave()||state.saveError)){
  if(!await confirm('放弃本次未保存的投递修改并返回？已保存的记录和快照不会改变。'))return
  clearTimeout(state.saveTimer)
  state.dirty=false;state.saveError=''
  window.rememberWorkspace()
 }
 const origin=state.returnOrigin;if(!origin||!state.current)return navigate(state.kind);
 const source=state.kind==='interviews'?$('#content .question')?.closest('.card'):$('#content .card');
 await sharedMotion(source,async()=>{
  await renderPage(origin.page||origin.kind,undefined,origin);
  const stack=$('.resume-stack');
  if(origin.resumeStackOpen&&stack){stack.open=true;stack.querySelector('summary').setAttribute('aria-expanded','true');}
  window.scrollTo(0,origin.scrollY);
 },()=>originTarget(origin));
 if(!state.current&&state.page===origin.page)originTarget(origin)?.focus({preventScroll:true});
}
function navigate(page,{reselect=false}={}){
 dismissTransientNotice()
 cancelWheelInertia();
 if(reselect&&(pendingNavigationPage===page||!pendingNavigationPage&&$('#content').dataset.route===page&&!state.current&&!$('#resume-frame'))){navRevealOrigin=null;selectNavigation(page);return Promise.resolve();}
 const request=++navigationRequest,origin=navRevealOrigin;navRevealOrigin=null;pendingNavigationPage=page;selectNavigation(page);
 return queueMotion(async()=>{
  const direction=pagePosition(page)<pagePosition(state.page)?'back':'forward'
  const progress=$('#route-progress')
  const timer=setTimeout(()=>{if(request===navigationRequest)progress.hidden=false},240)
  let prepared
  try{prepared=await preparePage(page)}
  finally{clearTimeout(timer);progress.hidden=true}
  if(request===navigationRequest)return animatePage(()=>renderPage(page,prepared),direction,origin)
 }).finally(()=>{if(request===navigationRequest){pendingNavigationPage='';selectNavigation(state.page)}})
}
async function preparePage(page){
 await flush();
 if(page==='flow'){
  const [resumes,favorites,applications,schedule]=await Promise.all(['resumes','favorites','applications','schedule'].map(kind=>api('list',{kind})))
  return {resumes,favorites,applications,schedule,mobile:true,motionEnabled:document.body.classList.contains('motion')}
 }
 if(page==='home'){const lists=await Promise.all(['resumes','favorites','applications','schedule'].map(kind=>api('list',{kind})));return {lists,decks:await api('list',{kind:'interviews'})};}
 if(['resumes','favorites','applications','schedule','interviews','exams'].includes(page)){const kind=page==='exams'||page==='interviews'?'interviews':page,rows=await api('list',{kind});return {rows:page==='exams'?rows.filter(r=>r.studyType==='exam'):page==='interviews'?rows.filter(r=>r.studyType!=='exam'):rows};}
 if(page==='settings')return {boot:await api('boot')};
 if(page==='jobs'||page==='sources')return {sources:await api('sources')};
 return {};
}
function homeAgenda(items,applications,now=Date.now()){
 const rows=[...items.map(r=>({...r,sourceKind:'schedule'})),...applications.filter(r=>r.dueAt).map(r=>({...r,startAt:r.dueAt,kind:r.eventKind||'面试',completed:r.reminderDone||['已录用','已结束'].includes(r.status),sourceKind:'applications'}))].filter(r=>!r.completed&&Number.isFinite(Date.parse(r.startAt)));
 const overdue=r=>r.allDay?new Date(new Date(r.startAt).getFullYear(),new Date(r.startAt).getMonth(),new Date(r.startAt).getDate()+1).getTime()<now:Date.parse(r.startAt)<now;
 return [...rows.filter(overdue).sort((a,b)=>Date.parse(b.startAt)-Date.parse(a.startAt)).slice(0,2),...rows.filter(r=>!overdue(r)).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt))].slice(0,5);
}
function morePage(){
 const sections=[
  ['发现职位',[['职位搜索','jobs'],['公司来源','sources']]],
  ['筛选与匹配',[['职位收藏','favorites'],['求职助手','flow']]],
  ['投递与跟进',[['投递记录','applications'],['日程安排','schedule']]],
  ['面试与笔试',[['面试题背诵','interviews'],['笔试题复盘','exams']]],
  ['软件与数据',[['设置与同步','settings']]]
 ]
 return title('更多工作台')+sections.map(([name,entries])=>'<section class="card task-group"><h2>'+name+'</h2><div>'+entries.map(([label,page])=>button(label,'navigate','data-page="'+page+'"')).join('')+'</div></section>').join('')
}
function suggestedStep(lists,upcoming,now){
 const [resumes,jobs,apps]=lists
 const first=upcoming.find(r=>Date.parse(r.startAt)<=now||new Date(r.startAt).toDateString()===new Date(now).toDateString())
 const open=apps.filter(a=>!['已录用','已结束'].includes(a.status))
 let hint,label,page
 if(first){hint='今天或已到期 · '+first.title;label='处理安排'}
 else if(!resumes.length)return '' // The overview already offers template creation and PDF import.
 else if(!jobs.length&&!open.length){hint='基础简历已就绪，收藏感兴趣的岗位';label='发现职位';page='jobs'}
 else if(open.length){hint=open.length+' 条投递进行中，查看进度和关联日程';label='跟进投递';page='board'}
 else{hint=jobs.length+' 个收藏职位，看看简历与要求的差距';label='对照简历';page='flow'}
 const link=first?button(label,'edit','data-kind="'+first.sourceKind+'" data-id="'+E(first.id)+'"',true):button(label,page==='board'?'board':'navigate','data-page="'+page+'"',true)
 return '<section class="next-step"><div><h2>下一步</h2><p class="meta">'+E(hint)+'</p></div>'+link+'</section>'
}
function openFlow(context={}){
 return runPageTransition(()=>renderPage('flow',undefined,context))
}
function backToFavorites(){
 const parent=state.flowParent
 return runPageTransition(async()=>{await renderPage('favorites',undefined,parent);window.scrollTo(0,parent?.scrollY||0)},'back')
}
async function renderPage(page,prepared,origin){state.flowParent=page==='flow'?origin?.parent:null;const data=prepared||await preparePage(page);clearSearchCache();state.page=page;state.current=null;state.kind='';state.returnOrigin=null;state.preview=null;state.pageIndex=origin?.pageIndex??0;state.query=origin?.query??'';state.filter=origin?.filter??'all';$('#content').dataset.route=page;delete $('#content').dataset.study;selectNavigation(pendingNavigationPage||page);window.scrollTo(0,0);
 if(page==='flow'){
  $('#content').innerHTML=title('求职助手')+'<job-workspace></job-workspace>'
  const workspace=$('job-workspace')
  workspace.show({...data,restore:origin?.flowState,board:origin?.board,focusJob:origin?.focusJob,fromFavorite:!!origin?.parent},async(action,id,resumeId)=>{
   try{
    if(action==='returnFavorite')return await backToFavorites()
    if(!id)return await navigate(action)
    const back={page:'flow',scrollY:window.scrollY,flowState:workspace.remember(),parent:state.flowParent}
    await runPageTransition(async()=>{
     if(action==='favorite'||action==='application'||action==='event'){
      return loadEditor(({favorite:'favorites',application:'applications',event:'schedule'})[action],id,back)
     }
     if(action==='newEvent'){
      const app=data.applications.find(a=>a.id===id)
      await loadEditor('schedule',null,back)
      Object.assign(state.current,linkedEvent(app))
      return renderEditor()
     }
     const job=data.favorites.find(j=>j.id===id)
     if(!job)throw new Error('职位已移除，请刷新收藏')
     if(action==='tailor'){
      await loadEditor('resumes',resumeId,back)
      return fitPage(job)
     }
     if(action!=='record')return
     // A tracking URL or a sync since opening the list may identify an existing record.
     const existing=await api('findApplication',{doc:job})
     if(existing.record)return loadEditor('applications',existing.record.id,back)
     await loadEditor('applications',null,back)
     Object.assign(state.current,{jobId:job.id,title:job.title,company:job.company,url:job.url,status:'已投递'})
     const resume=data.resumes.find(r=>r.id===resumeId)
     if(resume)selectSnapshot(resume)
     renderEditor()
    })
   }catch(e){toast(e.message,true)}
  },document.body.classList.contains('dark'))
 }else if(page==='home'){const lists=data.lists,decks=data.decks||[],apps=lists[2],now=Date.now(),upcoming=homeAgenda(lists[3],apps,now),follow=apps.filter(a=>!['已录用','已结束'].includes(a.status)&&((Date.parse(a.deadlineAt)<now+3*86400000)||(Date.parse(a.lastFollowedAt||a.createdAt)<now-7*86400000))),examCount=decks.filter(d=>d.studyType==='exam').reduce((n,d)=>n+d.questions.filter(q=>q.status!=='remembered').length,0),interviewCount=decks.filter(d=>d.studyType!=='exam').reduce((n,d)=>n+d.questions.filter(q=>q.status==='learning'||q.status==='unseen'||!q.nextReviewAt||Date.parse(q.nextReviewAt)<=now).length,0);
 const recent=[...lists[0]].sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')).slice(0,3),latest=recent[0];
 $('#content').innerHTML=`<section class="hero overview-hero"><div class="overview-heading"><h1>${latest?E(latest.title||'未命名简历'):'从一份简历开始'}</h1><p>${latest?E(latest.profile?.role||'填写目标岗位，让每次投递更有方向'):'选一个模板，或从 PDF 导入已有内容。'}</p></div><div class="actions">${latest?button('继续编辑','edit',`data-kind="resumes" data-id="${E(latest.id)}"`,true):button('选择模板','navigate','data-page="templates"',true)}${button('同步资料','navigate','data-page="settings"')}</div>${recent.length?`<details class="resume-stack"><summary><span class="resume-overlap" aria-hidden="true">${recent.map(r=>`<span>${E([...(r.title||'简')][0])}</span>`).join('')}</span><span>最近的简历 <small>共 ${lists[0].length} 份</small></span></summary><div class="resume-options">${recent.map(r=>`<button class="resume-option" data-action="edit" data-kind="resumes" data-id="${E(r.id)}"><span class="resume-option-avatar" aria-hidden="true">${E([...(r.title||'简')][0])}</span><span class="resume-option-name">${E(r.title||'未命名简历')}<small>${E(r.profile?.role||'继续编辑这份简历')}</small></span><span class="resume-option-arrow" aria-hidden="true">↗</span></button>`).join('')}<button type="button" class="resume-option resume-create" data-action="navigate" data-page="templates" aria-label="新建简历"><span class="resume-option-avatar" aria-hidden="true">＋</span><span class="resume-option-name">新建简历<small>从模板开始一份新的简历</small></span><span class="resume-option-arrow" aria-hidden="true">＋</span></button><button type="button" class="resume-option resume-all" data-action="navigate" data-page="resumes" aria-label="查看全部简历"><span class="resume-option-name">查看全部简历<small>共 ${lists[0].length} 份，支持搜索与管理</small></span><span class="resume-option-arrow" aria-hidden="true">›</span></button></div></details>`:''}</section><div class="flow-entry">${button('岗位优选与投递看板','navigate','data-page="flow"')}</div><div class="home-quick-actions">${button('导入 PDF','importResumePdf','aria-label="导入 PDF 简历"')}${button('收藏职位','new','data-kind="favorites"')}${button('面试复习','navigate','data-page="interviews"')}</div>${suggestedStep(lists,upcoming,now)}<section class="overview-section"><div class="overview-section-heading"><h2>工作进度</h2><span>选择一个项目继续</span></div><div class="grid home-grid">${[...lists.map((list,i)=>({page:['resumes','favorites','applications','schedule'][i],label:['我的简历','职位收藏','投递记录','日程安排'][i],count:list.length,action:'查看'})),{page:'interviews',label:'面试题待复习',count:interviewCount,action:'开始'},{page:'exams',label:'笔试题待复盘',count:examCount,action:'继续'}].map(item=>`<button type="button" class="card clickable stat-card" data-action="navigate" data-page="${item.page}"><span class="stat-label">${item.label} </span><span class="stat">${item.count}</span></button>`).join('')}</div></section><section class="overview-list"><div class="section-head"><h2>接下来的安排</h2>${button('新增日程','new','data-kind="schedule"')}</div>${upcoming.map(s=>`<button class="overview-row agenda-row" aria-label="${E(s.title+'，'+s.kind+'，'+formatDate(s.startAt))}" data-action="edit" data-kind="${s.sourceKind}" data-id="${E(s.id)}"><span class="agenda-date" aria-hidden="true">${E(new Date(s.startAt).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'}))}<small>${s.allDay?'全天':E(new Date(s.startAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}))}</small></span><span class="agenda-label">${E(s.title)}<small>${E(s.kind)}${s.sourceKind==='applications'?'，来自投递记录':''}</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="muted">安排都处理好了，添加下一次笔试、面试或跟进时间。</p>'}</section><section class="overview-list"><h2>需要跟进</h2>${follow.slice(0,4).map(a=>`<button class="overview-row" data-action="edit" data-kind="applications" data-id="${E(a.id)}"><span>${E(a.company)}<br>${E(a.title)}<small>${E(a.status)}</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="muted">当前没有临近截止或需要跟进的投递。</p>'}</section>`;
 }else if(['resumes','favorites','applications','schedule','interviews','exams'].includes(page)){state.rows=data.rows;renderList();}
 else if(page==='templates')renderTemplates();
 else if(page==='more')$('#content').innerHTML=morePage()
 else if(page==='settings'){state.boot=data.boot;renderSettings();}
 else if(page==='jobs'){state.sources=data.sources;renderJobs();}
 else if(page==='sources'){state.rows=data.sources;renderSources();}
}
function formatDate(value){if(!value)return '';const d=new Date(value);return Number.isNaN(d.getTime())?value:d.toLocaleString('zh-CN',{hour12:false});}
function renderList(){const names={resumes:['我的简历','为每个机会，准备一份合适的表达。'],favorites:['职位收藏','记录值得关注的机会，保留自己的备注。'],applications:['投递记录','从投递到复盘，每一步都有迹可循。'],schedule:['日程安排','安排笔试、面试、跟进与截止时间。'],interviews:['面试题背诵','把读过的知识，变成能够说清的答案。'],exams:['笔试题复盘','针对每一道题记录错因、知识缺口和下一步改进。']},[name,sub]=names[state.page];
 $('#content').innerHTML=title(name,sub)+`<div class="toolbar"><input id="search" aria-label="搜索当前列表" type="search" placeholder="搜索名称、公司或内容" value="${E(state.query)}">${state.page==='resumes'?button('新建','navigate','data-page="templates"',true)+button('从 PDF 导入','importResumePdf'):state.page==='interviews'?button('导入文档','importDocument','',true):state.page==='exams'?button('导入笔试题文件','importExamDocument','',true):button('新增','new',`data-kind="${state.page}"`,true)}</div>`+(state.page==='applications'?`<select id="list-filter">${options([['all','全部状态'],...['已打开','已投递','笔试中','面试中','已录用','已结束']],state.filter)}</select>`:state.page==='schedule'?`<select id="list-filter">${options([['all','全部日程'],['pending','待完成'],['completed','已完成']],state.filter)}</select>`:'')+(['favorites','applications'].includes(state.page)?button('标签／批量管理','workspace',`data-kind="${state.page}"`):'')+(state.page==='favorites'?`<label class="favorite-order-label" for="favorite-order">排序</label><select id="favorite-order">${options([['recent','最近更新'],['company','按公司名称'],['title','按职位名称'],['deadline','截止时间优先']],state.favoriteSort)}</select>`:'')+'<div id="list-items"></div><div id="pagination" class="actions"></div>';
 window.upgradeStudioControls($('#content'));renderListItems();
}
function workspaceAlert(r){let labels=[];const now=Date.now(),deadline=Date.parse(r.deadlineAt);if(Number.isFinite(deadline)&&deadline<now+3*86400000)labels.push(deadline<now?'已过截止时间':'三天内截止');const last=Date.parse(r.lastFollowedAt||r.createdAt);if(state.page==='applications'&&!['已录用','已结束'].includes(r.status)&&Number.isFinite(last)&&last<now-7*86400000)labels.push('超过七天未跟进');return labels.join(' · ');}
function listEmptyState(){
 const filtered=state.query.trim()||state.filter!=='all';
 if(filtered)return `<section class="card empty-state"><h2>没有找到匹配的内容</h2><p class="muted">试试更短的关键词，或清空筛选查看全部资料。</p>${button('清空筛选','resetListFilters')}</section>`;
 const copy={resumes:['准备你的第一份简历','选择模板开始填写，也可以导入现有 PDF。','选择模板','navigate','data-page="templates"'],favorites:['保留值得投递的机会','添加职位链接，保存岗位要求和自己的备注。','添加职位','new','data-kind="favorites"'],applications:['记录第一次投递','保留投递时间、进度与后续安排。','记录投递','new','data-kind="applications"'],schedule:['安排下一步','添加笔试、面试或求职截止时间。','添加日程','new','data-kind="schedule"'],interviews:['建立你的面试题库','导入 Markdown、TXT、DOCX 或文字型 PDF，按题练习。','导入题目','importDocument',''],exams:['开始一次笔试复盘','导入试卷，逐题记录作答、错因和改进。','导入试卷','importExamDocument','']}[state.page];
 return `<section class="card empty-state"><h2>${copy[0]}</h2><p class="muted">${copy[1]}</p>${button(copy[2],copy[3],copy[4],true)}</section>`;
}
const favoriteCollator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
function sortedFavorites(rows,order){if(order==='recent')return rows;if(order==='deadline'){const time=r=>Number.isFinite(Date.parse(r.deadlineAt))?Date.parse(r.deadlineAt):Infinity;return [...rows].sort((a,b)=>time(a)-time(b));}const key=order==='company'?'company':'title',other=key==='company'?'title':'company';return [...rows].sort((a,b)=>favoriteCollator.compare(a[key]||'',b[key]||'')||favoriteCollator.compare(a[other]||'',b[other]||''));}
function renderListItems(){const query=state.query.toLowerCase();let rows=state.rows;if(state.filter!=='all')rows=rows.filter(r=>state.page==='applications'?r.status===state.filter:state.filter==='completed'?r.completed:!r.completed);if(query)rows=rows.filter(r=>searchableRecord(r).includes(query));
 if(state.page==='favorites')rows=sortedFavorites(rows,state.favoriteSort);
 state.pageIndex=Math.min(state.pageIndex,Math.max(0,Math.ceil(rows.length/15)-1));
 const isDeck=['interviews','exams'].includes(state.page),start=state.pageIndex*15;$('#list-items').innerHTML=rows.slice(start,start+15).map(r=>{const detail=isDeck?`${r.questions.length} 题 · ${r.questions.filter(q=>q.status==='remembered').length} 已完成 · ${r.questions.filter(q=>q.status!=='remembered').length} 待处理`:state.page==='resumes'?`${(state.templates.find(t=>t.id===r.templateId)||{}).name||r.templateId} · ${r.profile?.role||'待填写目标岗位'}`:state.page==='schedule'?`${r.kind} · ${formatDate(r.startAt)}${r.completed?' · 已完成':''}`:`${r.company||'未填写公司'} · ${r.status||r.location||''}`;
 return `<section class="card"><div class="clickable list-primary" role="button" tabindex="0" data-action="${isDeck?'study':'edit'}" data-kind="${isDeck?'interviews':state.page}" data-id="${E(r.id)}"><h2>${E(r.title)}</h2><p class="meta">${E(detail)}</p>${r.tags?`<p class="meta">标签：${E(r.tags)}</p>`:''}${workspaceAlert(r)?`<p class="badge">${E(workspaceAlert(r))}</p>`:''}${r.notes?`<p class="meta">${E(r.notes.slice(0,120))}</p>`:''}</div><div class="actions">${button(isDeck?state.page==='exams'?'开始复盘':'开始背诵':'打开',isDeck?'study':'edit',`data-kind="${isDeck?'interviews':state.page}" data-id="${E(r.id)}"`)}${state.page==='resumes'?button('预览 / PDF','preview',`data-id="${E(r.id)}"`):r.url?button('浏览官网','browse',`data-url="${E(r.url)}"`):''}${state.page==='favorites'?button('匹配与差距','matchFavorite',`data-id="${E(r.id)}"`,true)+button('记录投递','application',`data-id="${E(r.id)}"`):''}${button('删除','delete',`data-kind="${isDeck?'interviews':state.page}" data-id="${E(r.id)}"`)}</div></section>`;}).join('')||listEmptyState();
 $('#pagination').innerHTML=button('上一页','page','data-delta="-1"')+`<small>第 ${state.pageIndex+1} / ${Math.max(1,Math.ceil(rows.length/15))} 页 · ${rows.length} 条</small>`+button('下一页','page',`data-delta="1" data-count="${rows.length}"`);
}
function sampleContent(title,category){if(title.includes('教育'))return '## 示例大学 · 计算机相关专业 | 2023.09 - 2027.06\n本科\n- 相关课程：数据结构、操作系统、计算机网络。';if(title.includes('技能'))return category==='嵌入式开发'?'- 语言与系统：[填写 C / C++、RTOS / Linux 的实际掌握情况]\n- 平台与调试：[填写 MCU / SoC、接口协议、调试工具]':'- 编程语言：[填写实际掌握的技术]\n- 工具与实践：[填写目标岗位相关能力]';if(title.includes('作品'))return '- 个人主页：[填写作品链接]\n- 开源贡献：[填写仓库与实际贡献]';return `## ${title}示例 | 时间范围\n角色 / 技术栈 / 平台\n- 说明你负责的设计、开发或调试工作。\n- 描述可核实的成果与 **验证方式**，不编造指标。`;}
function blankResume(t){return {title:t.name+'简历',templateId:t.id,color:t.color,fontFamily:'MiSans',fontSize:t.origin==='github'?11:12,lineHeight:t.origin==='github'?1.45:1.6,profile:{name:'',role:'',phone:'',email:'',city:'',link:'',summary:''},sections:t.sections.map(title=>({title,content:'',visible:true,_sourceIndex:-1}))};}
function renderTemplates(){$('#content').innerHTML=title('模板中心','所有模板均支持照片与无照片预览。示例不会保存到你的简历。')+`<div class="grid templates-grid">${state.templates.map(t=>`<section class="card"><div class="template-art" style="--accent:${/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#167d78'}"><i></i><i></i><i></i><i></i></div><span class="badge">${E(t.category)}</span><h3>${E(t.name)}</h3><p class="meta">${E(t.description)}</p><small>${E(t.license||'MIT')} ${E(t.sourceRepo||'内置模板')}</small><div class="actions">${button('使用模板','useTemplate',`data-id="${t.id}"`,true)}${button('双预览','templatePreview',`data-id="${t.id}"`)}</div></section>`).join('')}</div>`;}
function edit(kind,id){return runPageTransition(()=>loadEditor(kind,id),'forward');}
async function loadEditor(kind,id,origin=null){
 await flush();
 const document=id?await api('get',{kind,id}):newDoc(kind);
 state.kind=kind;state.page=kind;state.current=document;state.returnOrigin=origin;state.undo=[];
 if(kind==='resumes')document.sections.forEach((section,index)=>section._sourceIndex=index);
 state.dirty=false;state.saveError='';renderEditor();window.scrollTo(0,0);
}
function newDoc(kind){return kind==='favorites'?{title:'',url:'',company:'',location:'',salary:'',description:'',notes:''}:kind==='applications'?{title:'',url:'',company:'',status:'已打开',notes:'',dueAt:'',eventKind:'面试',review:'',timeline:[]}:kind==='schedule'?{title:'',kind:'面试',startAt:new Date().toISOString(),notes:'',applicationId:'',allDay:false,completed:false,reminderEnabled:true,reminderMinutes:15}:kind==='sources'?{name:'',adapter:'jsonld',url:'',slug:'',enabled:true,region:'国内'}:{title:'',questions:[]};}
function renderEditor(){clearSearchCache();const d=state.current,k=state.kind;let html=title(k==='resumes'?'简历工作台':k==='schedule'?'日程详情':k==='sources'?'公司招聘源':k==='applications'?'投递详情':'职位详情')+`<div class="toolbar editor-toolbar">${button(state.returnOrigin?.page==='home'?'返回概览':state.returnOrigin?.page==='flow'?'返回求职助手':'返回列表','navigate',`data-page="${k}"`)}${button('保存','save','',true)}<span class="save-status" id="save-status" role="status"></span></div>`;
 if(k==='resumes'){html+=`<section class="card">${field('简历名称','title',d.title)}<div class="form-grid">${select('模板','templateId',state.templates.map(t=>[t.id,t.name]),d.templateId)}${field('强调色','color',d.color,'color')}${select('字体','fontFamily',['MiSans','Microsoft YaHei','SimSun','Arial','Times New Roman'],d.fontFamily||'MiSans')}${field('字号（10–16 pt）','fontSize',d.fontSize||12,'number')}${field('行距（1.2–2）','lineHeight',d.lineHeight||1.6,'number')}</div><div class="actions">${button('预览 / PDF','preview')}${button('撤销','undo')}${button('保存版本','checkpoint')}${button('历史版本','history')}${button('复制简历','clone')}${button('内容检查','check')}${button('岗位优化','fit')}</div></section><section class="card"><h2>基本资料</h2><div class="form-grid">${[['姓名','name'],['目标岗位','role'],['电话','phone'],['邮箱','email'],['城市','city'],['个人主页','link']].map(([l,key])=>field(l,'profile.'+key,d.profile?.[key])).join('')}</div>${area('个人简介','profile.summary',d.profile?.summary)}<div class="actions">${d.photo?`<img src="${E(d.photo)}" class="photo-thumb" alt="照片">`:''}${button('选择照片','photo')}${button('移除照片','removePhoto')}</div></section><div id="sections">${d.sections.map((s,i)=>`<section class="card" data-section="${i}" draggable="true"><div class="section-head"><span class="badge">模块 ${i+1}</span><div class="section-tools">${button('↑','moveSection',`data-index="${i}" data-delta="-1"`)}${button('↓','moveSection',`data-index="${i}" data-delta="1"`)}${button('移除','removeSection',`data-index="${i}"`)}</div></div>${field('模块名称',`sections.${i}.title`,s.title)}${check('显示模块',`sections.${i}.visible`,s.visible!==false)}<div class="formatting">${[['加粗','bold'],['小标题','heading'],['列表','list'],['表格','table']].map(([l,f])=>button(l,'format',`data-index="${i}" data-format="${f}"`)).join('')}</div>${area('正文（支持 Markdown）',`sections.${i}.content`,s.content,'section-content')}</section>`).join('')}</div>${button('添加模块','addSection')}`;
 }else if(k==='favorites'||k==='applications'){html+=`<section class="card">${field('职位名称','title',d.title)}${field('公司','company',d.company)}${field('HTTPS 原始职位链接','url',d.url)}${k==='favorites'?field('地点','location',d.location)+field('薪资','salary',d.salary)+area('职位描述与任职要求','description',d.description):select('投递状态','status',['已打开','已投递','笔试中','面试中','已录用','已结束'],d.status)}${field('标签（逗号分隔）','tags',d.tags||'')}${field('截止时间（含时区，例如 2026-10-20T18:00:00+08:00）','deadlineAt',d.deadlineAt||'')}${area('个人备注','notes',d.notes)}<div class="actions">${button('浏览官网','browse',`data-url="${E(d.url)}"`)}${k==='favorites'?button('记录投递','application'):''}</div></section>`;
 if(k==='favorites')html+=`<section class="card"><h3>从分享文本读取</h3><textarea id="capture-text" placeholder="粘贴职位链接或含链接的分享文本"></textarea><label class="check"><input type="checkbox" id="capture-resolve">同时读取公开详情页</label>${button('解析后核对','parseCapture')}</section>`;
 else html+=`<section class="card"><h2>安排与复盘</h2>${check('安排下一次事项','_planned',!!d.dueAt)}<div id="next-event" ${d.dueAt?'':'hidden'}>${field('下一次安排时间','dueAt',d.dueAt?toLocalInput(d.dueAt):'','datetime-local')}${select('安排类型','eventKind',['面试','笔试','跟进','投递截止','自定义'],d.eventKind||'面试')}${check('已处理，不再提醒','reminderDone',!!d.reminderDone)}</div>${area('复盘','review',d.review)}<p class="meta">${E(d.resumeSnapshot?'固定简历快照：'+d.resumeTitle:d._resumeId?'已选「'+d._resumeLabel+'」，保存前请核对实际投递的简历。':'可选择一份简历，在保存时建立独立快照。')}</p><div class="actions">${d.resumeSnapshot?button('查看快照','snapshotPreview'):button(d._resumeId?'更换简历':'关联简历','attachResume')+(d._resumeId?button('取消关联','detachResume'):'')}${button('加入日程','scheduleApplication')}</div><h3>时间线</h3><div class="timeline">${(d.timeline||[]).map(t=>`<p>${E(t.status)} · ${E(formatDate(t.at))}${t.note?'<br>'+E(t.note):''}</p>`).join('')||'<p class="muted">保存状态后记录时间线。</p>'}</div></section>`;
 }else if(k==='schedule'){html+=`<section class="card">${field('日程标题','title',d.title)}${select('日程类型','kind',['笔试','面试','投递截止','跟进','自定义'],d.kind)}${field('开始时间','startAt',toLocalInput(d.startAt),'datetime-local')}${check('全天','allDay',d.allDay)}${check('已完成','completed',d.completed)}${check('系统通知提醒','reminderEnabled',d.reminderEnabled)}${select('提前提醒','reminderMinutes',[[0,'准时'],[15,'15 分钟'],[60,'1 小时'],[1440,'1 天']],d.reminderMinutes)}${area('备注','notes',d.notes)}<p class="meta">请在设置中允许系统通知；后台提醒可能受省电策略延迟。</p>${d.applicationId?button('查看关联投递','edit',`data-kind="applications" data-id="${E(d.applicationId)}"`):''}</section>`;
 }else if(k==='sources'){html+=`<section class="card">${field('公司名称','name',d.name)}${select('接入类型','adapter',['jsonld','tencent','arbeitnow','greenhouse','lever','ashby','smartrecruiters','workday'],d.adapter)}${field('公共 HTTPS 招聘官网','url',d.url)}${field('公司 / Board 标识（部分 ATS 需要）','slug',d.slug)}${field('地区','region',d.region)}${check('启用','enabled',d.enabled)}</section>`;}
 $('#content').innerHTML=html;window.upgradeStudioControls($('#content'));updateSaveStatus();
}
function readField(el){let value=el.type==='checkbox'?el.checked:el.value;if(['fontSize','lineHeight','reminderMinutes'].includes(el.dataset.field))value=Number(value);if(['dueAt','startAt'].includes(el.dataset.field))value=value?localToOffset(value):'';return value;}
function updateField(path,value){const keys=path.split('.');let target=state.current;for(const key of keys.slice(0,-1))target=target[key]??(target[key]={});target[keys.at(-1)]=value;}
function updateSaveStatus(){
 const status=$('#save-status');
 if(!status)return;
 status.textContent=state.saveError||(state.saving?'正在保存…':pendingResume()?'待确认简历，请点保存':needsApplicationSave()?'待确认投递，请点保存':state.dirty?'待保存…':state.current?.id?'已保存到本机':'填写后保存');
 status.setAttribute('aria-busy',String(!!state.saving));
 status.classList.toggle('save-error',!!state.saveError);
}
function markDirty(){
 state.dirty=true;state.saveError='';updateSaveStatus();
 clearTimeout(workspaceTimer);workspaceTimer=setTimeout(window.rememberWorkspace,150);
 clearTimeout(state.saveTimer);
 if(state.current.id&&!pendingResume())state.saveTimer=setTimeout(()=>{
  if(state.kind==='resumes'&&!state.current?.title?.trim()){state.saveError='请填写简历名称后保存';updateSaveStatus();return;}
  saveCurrent().catch(e=>{
   const status=$('#save-status')?.getBoundingClientRect()
   if(!status||status.bottom<64||status.top>innerHeight-88)toast(e.message,true)
  });
 },900);
}
async function saveCurrent({confirmApplication=false}={}){
 if(state.saving)return state.saving;
 const original=state.current,kind=state.kind;
 if(!original||!state.dirty&&original.id&&!pendingResume())return original;
 // Only the Save button can freeze a resume. Navigation, autosave and draft restoration cannot.
 if(needsApplicationSave()&&!confirmApplication)throw new Error('请先点“保存”确认投递，或返回放弃本次修改');
 state.saveError='';
 state.saving=(async()=>{
  do{
   if(kind==='resumes'&&!original.title?.trim())throw new Error('请填写简历名称后保存');
   const patch=JSON.parse(JSON.stringify(original));
   state.dirty=false;
   const saved=await api('save',{kind,doc:patch,expectedAt:original.updatedAt||''});
   if(state.current!==original)return saved;
   original.id=saved.id;original.updatedAt=saved.updatedAt;
   if(kind==='applications'){
    original.timeline=saved.timeline;original.resumeSnapshot=saved.resumeSnapshot;original.resumeTitle=saved.resumeTitle;
    if(saved.resumeSnapshot){delete original._resumeId;delete original._resumeLabel;delete original._resumeUpdatedAt;}
   }
   if(kind==='resumes')original.sections.forEach((s,i)=>s._sourceIndex=i);
  }while(state.dirty);
  return original;
 })().catch(error=>{
  if(state.current===original){state.dirty=true;state.saveError=error.message+'，请修改或重试';}
  throw error;
 }).finally(()=>{
  state.saving=null;updateSaveStatus();window.rememberWorkspace();
 });
 updateSaveStatus();
 return state.saving;
}
function toLocalInput(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function localToOffset(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toISOString();}
function preview(id,doc,templateOnly=false){
 const trigger=window.__activeActionElement?.dataset;
 const origin={page:state.page,query:state.query,filter:state.filter,pageIndex:state.pageIndex,scrollY:window.scrollY,action:trigger?.action,id:trigger?.id};
 return runPageTransition(async()=>{
  await flush();
  const editor=state.current&&['resumes','applications'].includes(state.kind);
  const activeResume=state.kind==='resumes'&&(!id||state.current?.id===id)?state.current:null;
  const resume=doc||activeResume||await api('get',{kind:'resumes',id});
  state.preview={resume,origin,editor,templateOnly,sample:templateOnly,photo:!!resume.photo,applicationId:editor&&state.kind==='applications'&&!templateOnly?state.current.id:''};
  await renderPreview();window.scrollTo(0,0);
 },'forward');
}
async function renderPreview(focusAction){
 dismissTransientNotice()
 const {resume,templateOnly,sample,photo,applicationId}=state.preview;
 const html=await resumeHtml(resume,sample,photo);
 const heading=templateOnly?'模板预览':applicationId?'投递简历快照':'简历预览';
 const note=templateOnly?'示例用于查看版式。':sample?'正在查看示例。导出文件只包含实际内容。':'PDF 只包含实际内容，并沿用当前照片设置。';
 $('#content').innerHTML=title(heading,note)+`<div class="preview-controls"><div class="actions">${button('返回','returnPreview')}${templateOnly||resume.photo?button(photo?'无照片预览':'有照片预览','togglePreviewPhoto'):''}${!templateOnly&&!applicationId?button(sample?'查看实际内容':'查看示例','examplePreview'):''}</div>${!templateOnly?`<div class="actions preview-export">${button('导出 PDF','print','',true)}${button('导出 Word','exportWord')}</div>`:''}</div><div class="preview-reading">${button(state.preview.fullSize?'适合宽度':'实际大小','previewZoom','aria-controls="preview-viewport"')}</div><div class="preview-viewport" id="preview-viewport" tabindex="0" aria-label="简历预览滚动区域"><div class="preview-sheet"><iframe id="resume-frame" class="preview-frame" sandbox="" title="简历预览"></iframe></div></div>`;
 $('#resume-frame').srcdoc=html;
 fitPreviewFrame();
 if(focusAction)$(`[data-action="${focusAction}"]`)?.focus({preventScroll:true});
}
function fitPreviewFrame(){
 const frame=$('#resume-frame'),sheet=frame?.parentElement,viewport=sheet?.parentElement;
 if(!viewport?.clientWidth)return;
 // Keep the document in its A4 layout and scale the whole page into the viewport.
 const sheetWidth=794;
 const scale=state.preview?.fullSize?1:Math.min(1,viewport.clientWidth/sheetWidth);
 sheet.style.width=Math.round(sheetWidth*scale)+'px';
 frame.style.width=sheetWidth+'px';
 frame.style.height=Math.ceil(viewport.clientHeight/scale)+'px';
 frame.style.transform=`scale(${scale})`;
}
window.addEventListener('resize',fitPreviewFrame);
function togglePreviewZoom(){
 const viewport=$('#preview-viewport'),control=$('[data-action="previewZoom"]');
 state.preview.fullSize=!state.preview.fullSize;
 fitPreviewFrame();
 viewport.scrollLeft=state.preview.fullSize?(viewport.scrollWidth-viewport.clientWidth)/2:0;
 control.textContent=state.preview.fullSize?'适合宽度':'实际大小';
}
function returnFromPreview(){
 dismissTransientNotice()
 if(!state.preview)return;
 const {origin,editor}=state.preview;
 return runPageTransition(async()=>{
  if(editor)renderEditor();
  else await renderPage(origin.page,undefined,origin);
  window.scrollTo(0,origin.scrollY);
  if(origin.action){
   const buttons=$('#content').querySelectorAll(`[data-action="${origin.action}"]`);
   [...buttons].find(button=>button.dataset.id===origin.id)?.focus({preventScroll:true});
  }
  state.preview=null;
 },'back');
}
function content(text){let result='',list=false,table=false;const inline=s=>E(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');for(const line of String(text||'').replace(/\r\n?/g,'\n').split('\n')){if(line.trim().startsWith('|')&&line.trim().endsWith('|')){if(list){result+='</ul>';list=false;}if(!table){result+='<table>';table=true;}const cells=line.trim().slice(1,-1).split('|');if(cells.every(c=>/^:?-{3,}:?$/.test(c.trim())))continue;result+='<tr>'+cells.map(c=>`<td>${inline(c.trim())}</td>`).join('')+'</tr>';continue;}if(table){result+='</table>';table=false;}const bullet=/^[-•] /.test(line);if(bullet&&!list){result+='<ul>';list=true;}if(!bullet&&list){result+='</ul>';list=false;}if(bullet)result+='<li>'+inline(line.slice(2))+'</li>';else if(line.startsWith('## ')){const [a,b]=line.slice(3).split(' | ');result+='<h3><span>'+inline(a)+'</span>'+(b?'<small>'+inline(b)+'</small>':'')+'</h3>';}else if(line.trim())result+='<p>'+inline(line)+'</p>';}return result+(list?'</ul>':'')+(table?'</table>':'');}
let resumeStyle;
async function resumeHtml(original,examples=false,photo=true){if(!resumeStyle)resumeStyle=await(await fetch('resume.css')).text();const r=JSON.parse(JSON.stringify(original)),t=state.templates.find(t=>t.id===r.templateId)||state.templates[0];r.profile=r.profile||{};if(examples){const defaults={name:'示例姓名',role:t.category==='通用型'?'软件工程师':t.category+'工程师',phone:'138 0000 0000',email:'example@email.com',city:'期望城市',summary:'内容仅用于展示版式，请按真实经历填写。'};for(const [k,v]of Object.entries(defaults))r.profile[k]||=v;for(const s of r.sections)if(!s.content?.trim())s.content=sampleContent(s.title,t.category);}
 const p=r.profile,color=/^#[a-f0-9]{6}$/i.test(r.color)?r.color:t.color,size=Math.min(16,Math.max(10,+r.fontSize||12)),line=Math.min(2,Math.max(1.2,+r.lineHeight||1.6)),font=['MiSans','Microsoft YaHei','SimSun','Arial','Times New Roman'].includes(r.fontFamily)?r.fontFamily:'MiSans';
 const sections=r.sections.filter(s=>s.visible!==false&&s.content?.trim()),section=s=>`<section><h2>${E(s.title)}</h2>${content(s.content)}</section>`,body=t.layout==='deedy'?`<div class="columns"><aside>${sections.filter(s=>t.sideTitles.includes(s.title)).map(section).join('')}</aside><main>${sections.filter(s=>!t.sideTitles.includes(s.title)).map(section).join('')}</main></div>`:sections.map(section).join('');
 const pic=photo?(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(r.photo||'')?`<img class="photo" alt="照片" src="${r.photo}">`:examples?'<div class="photo photo-placeholder">证件照</div>':''):'';
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=794"><style>${resumeStyle}\n:root{--accent:${color};--size:${size}pt;--line:${line};--family:'${font}'}html{background:#e9edf4}body{font-size:${size}pt}article{min-width:760px;max-width:794px;margin:0 auto}@media print{html,body{background:white!important}article{min-width:0;max-width:none;padding:14mm 16mm!important;margin:0!important}.sidebar header{margin:-14mm -16mm 22px}}</style><title>${E(r.title)}</title></head><body><article class="${E(t.layout)}"><header>${pic}<h1>${E(p.name)}</h1><div class="role">${E(p.role)}</div><div class="contact">${[p.phone,p.email,p.city,p.link].filter(Boolean).map(E).join(' · ')}</div><div class="summary">${content(p.summary)}</div></header>${body}</article></body></html>`;
}
function renderSettings(){const b=state.boot,p=b.settings;setTheme(p);const autoStatus=b.autoSyncStatus?`最近自动同步：${E(b.autoSyncStatus)}${b.autoSyncAt?' · '+E(formatDate(new Date(b.autoSyncAt).toISOString())):''}`:'尚未自动同步';$('#content').innerHTML=title('设置','管理界面、同步、更新与本机数据。')+`<section class="card"><h2>WebDAV 数据同步</h2><p class="meta">同步简历、照片、历史、收藏、投递、日程、公司来源、面试题库与掌握进度和非敏感设置。远端文件以明文存储；密码和 AI Key 仅留本机。面试题库与背诵标记也会参与双向同步。</p><label>实际 HTTPS 同步目录（与电脑设置中保存的目录相同）</label><input id="dav-url" type="url" placeholder="https://dav.example.com/resume/" value="${E(b.davUrl)}"><label>用户名</label><input id="dav-user" autocomplete="username" value="${E(b.davUser)}"><label>密码 / 应用专用密码</label><input id="dav-password" type="password" autocomplete="new-password" placeholder="${b.davPasswordSaved?'已加密保存，留空保留原密码':'填写 WebDAV 密码'}"><div class="actions">${button('保存配置','saveDav')}${button('检查并同步','sync','',true)}${button('清除凭据','clearDav')}</div><label class="check auto-sync"><input id="pref-auto-sync" type="checkbox" ${b.autoSyncEnabled?'checked':''}>每 30 分钟自动同步（网络可用且应用在后台时）</label><div class="actions">${button("保存自动同步设置","saveAutoSync")}</div><p class="meta">${autoStatus}</p><p class="meta">每 30 分钟在后台联网检查：仅一端变化时按共同基线自动同步；双方变化时始终暂停，等待确认或逐条合并。下载前自动备份；条件写入会拦截检查后的并发变更。</p><div id="sync-result"></div></section><section class="card"><h2>界面</h2><label>界面风格</label><select id="pref-style">${options([['haru','Haru'],['classic','经典']],p.interfaceStyle||'haru')}</select><label>主题</label><select id="pref-theme">${options([['system','跟随系统'],['light','浅色'],['dark','深色']],p.theme||'system')}</select><label class="check"><input id="pref-motion" type="checkbox" ${p.motionEnabled!==false?'checked':''}>界面动效</label><div class="actions">${button('保存界面设置','savePrefs')}</div></section><section class="card"><h2>软件更新</h2><p class="meta">当前 ${E(b.version)}。安卓独立更新通道，使用 RSA-PSS 签名和 APK 摘要校验。</p><label>更新通道</label><select id="pref-update-channel">${options([['stable','Stable · 正式版'],['nightly','Nightly · 测试版']],p.updateChannel||'stable')}</select><label>更新线路</label><select id="pref-update-route">${options([['auto','自动'],['direct','GitHub 直连'],['proxy','GH-Proxy 公益代理']],p.updateRoute||'auto')}</select><label class="check"><input id="pref-check-updates" type="checkbox" ${p.checkUpdatesOnStartup!==false?'checked':''}>启动时检查更新</label><div class="actions">${button('检查安卓更新','checkUpdate')}${button('下载并安装','installUpdate')}${button('取消下载','cancelUpdate')}</div><div id="update-result" role="status" aria-live="polite"></div></section><section class="card"><h2>AI 岗位优化</h2><p class="meta">主动点击生成时发送当前简历可见模块及职位描述。建议逐项确认，生成独立岗位简历。</p><label>兼容 Chat Completions 的完整 HTTPS 接口</label><input id="ai-endpoint" type="url" value="${E(p.aiEndpoint||'')}"><label>模型名称</label><input id="ai-model" value="${E(p.aiModel||'')}"><label>API Key</label><input id="ai-key" type="password" placeholder="${b.aiKeySaved?'已加密保存，留空保留':'填写 Key'}"><div class="actions">${button('保存 AI 配置','saveAi')}${button('清除 Key','clearAi')}</div></section><section class="card"><h2>全局搜索与批量管理</h2>${button('搜索全部资料','workspace')}${button('批量管理收藏','workspace','data-kind="favorites"')}${button('批量管理投递','workspace','data-kind="applications"')}</section><section class="card"><h2>日程通知</h2><p>允许系统通知后可在后台接收提醒；重启后自动恢复。系统省电策略可能延迟提醒，也可导出到系统日历。</p>${button('允许日程通知','enableNotifications')}${button('导出日历 ICS','exportCalendar')}</section><section class="card"><h2>本机备份</h2><p class="meta">下载云端资料前自动备份，可恢复替换前的数据。</p>${button('查看同步备份','backups')}${button('导入备份 JSON','importBackup')}${button('查看临时草稿','recoverDraft')}</section><section class="card"><h2>拾简 · Android</h2><p class="meta">${E(b.version)} · Android 8.0 或更新版本<br>离线资料保存在应用私有目录；卸载应用会删除本机资料，请先完成 WebDAV 同步。</p>${button('开源与许可','license')}</section>`;window.upgradeStudioControls($('#content'));}
function renderJobs(){$('#content').innerHTML=title('岗位查询','读取企业公开招聘信息；访问状态以官网为准。')+`<section class="card"><label>企业来源</label><select id="job-provider">${options([['all','全部启用来源'],...state.sources.filter(s=>s.enabled).map(s=>[s.id,s.name])],'tencent')}</select><label>关键词</label><input id="job-keyword" placeholder="嵌入式 / Java / 前端"><label>城市</label><input id="job-city" placeholder="期望城市"><div class="actions">${button('查询','searchJobs','data-page="1"',true)}${button('BOSS 浏览收藏','browse','data-url="https://www.zhipin.com/web/geek/jobs"')}${button('牛客浏览收藏','browse','data-url="https://www.nowcoder.com/jobs/intern/center"')}</div></section><div id="job-results"></div>`;window.upgradeStudioControls($('#content'));}
function renderSources(){$('#content').innerHTML=title('公司来源','预设来源不代表已验证覆盖，动态官网可能需要登录或专用适配。')+button('新增公司来源','new','data-kind="sources"',true)+state.rows.map(s=>`<section class="card"><h3>${E(s.name)} <span class="badge">${s.enabled?'启用':'停用'}</span></h3><p class="meta">${E(s.adapter)} · ${E(s.status||'未查询')}<br>${E(s.message||'')}</p><div class="actions">${button('编辑','editSource',`data-id="${E(s.id)}"`)}${button('打开官网','browse',`data-url="${E(s.url)}"`)}</div></section>`).join('');}
function study(id){return runPageTransition(()=>loadStudy(id),'forward');}
async function loadStudy(id,origin=null){
 await flush();
 const deck=await api('get',{kind:'interviews',id});
 state.kind='interviews';state.current=deck;state.returnOrigin=origin;
 state.page=deck.studyType==='exam'?'exams':'interviews';
 state.deckIndex=Math.max(0,deck.questions.findIndex(q=>q.id===deck.lastQuestionId));
 state.answer=false;state.deckFilter='all';state.dirty=false;renderStudy();window.scrollTo(0,0);
}
function deckQuestions(){return state.current.questions.filter(q=>state.deckFilter==='all'||state.deckFilter==='due'&&(!q.nextReviewAt||Date.parse(q.nextReviewAt)<=Date.now())||q.status===state.deckFilter);}
const cardResizes=new WeakMap();
function resizeCardRegion(region,change){
 const before=region.getBoundingClientRect().height,previous=cardResizes.get(region);
 previous?.animations.forEach(animation=>animation.cancel());
 const enabled=document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof region.animate==='function';
 if(!enabled){cardResizes.delete(region);region.style.removeProperty('height');region.style.removeProperty('overflow');change();return;}
 region.style.height=before+'px';region.style.overflow='hidden';change();
 const style=getComputedStyle(region),number=name=>parseFloat(style[name])||0;
 const after=(region.firstElementChild?.getBoundingClientRect().height||0)+number('paddingTop')+number('paddingBottom')+number('borderTopWidth')+number('borderBottomWidth');
 const record={animations:[]};cardResizes.set(region,record);
 if(Math.abs(after-before)>1)record.animations.push(region.animate([{height:before+'px'},{height:after+'px'}],{duration:240,easing:'cubic-bezier(.22,.7,.25,1)',fill:'forwards'}));
 record.animations.push(region.animate([{opacity:.6},{opacity:1}],{duration:150,easing:'ease-out'}));
 Promise.all(record.animations.map(animation=>animation.finished.catch(()=>{}))).then(()=>{if(cardResizes.get(region)!==record)return;record.animations.forEach(animation=>animation.cancel());region.style.removeProperty('height');region.style.removeProperty('overflow');cardResizes.delete(region);});
}
function toggleStudyAnswer(){
 state.answer=!state.answer;const q=deckQuestions()[state.deckIndex],slot=$('#study-answer-slot');
 if(!slot||!q){renderStudy();return;}
 $('[data-action="answer"]').textContent=state.answer?'隐藏答案':'显示答案';slot.closest('.study-card')?.classList.toggle('expanded',state.answer);
 resizeCardRegion(slot,()=>{slot.innerHTML=studyAnswer(q);});
}
function studyAnswer(q){return '<div class="study-answer-content">'+(state.answer?`<div class="answer" id="answer">${E(q.answer)}</div>`:'<p class="muted">先试着说出答案，再展开核对。</p>')+'</div>';}
function examPresentation(q){const text=(q.answer||'').replace(/\r\n?/g,'\n').replace(/^\n+/,'');const split=text.indexOf('\n'),first=(split<0?text:text.slice(0,split)).trim();const section=/^\s*(?:(?:[一二三四五六七八九十百\d]+[、.．:：]|第[一二三四五六七八九十百\d]+部分)\s*)?(?:单项选择题|多项选择题|不定项选择题|选择题|单选题|多选题|填空题|判断题|是非题|简答题|问答题|计算题|解答题|应用题|案例分析题|分析题|编程题|程序设计题|程序阅读题|代码阅读题|综合题)\s*(?:[（(:：]|$)/;return first.length<=120&&first!==q.title.trim()&&section.test(first)?{section:first,content:split<0?'':text.slice(split+1).replace(/^\n+/,'')}:{section:'',content:q.answer||''};}
function renderExamReview(){const d=state.current,questions=deckQuestions();state.deckIndex=Math.min(state.deckIndex,Math.max(0,questions.length-1));const q=questions[state.deckIndex],presentation=q?examPresentation(q):null;$('#content').innerHTML=title(d.title,'每道题单独记录复盘内容，编辑后自动保存。')+`<div class="toolbar">${button('返回笔试题库','navigate','data-page="exams"')}${button('随机抽题','randomQuestion')}<span id="save-status" class="save-status">${state.dirty?'正在保存…':'已保存'}</span></div><section class="card"><p class="meta">共 ${d.questions.length} 题 · 已复盘 ${d.questions.filter(q=>q.status==='remembered').length} · 需要再练 ${d.questions.filter(q=>q.status==='learning').length} · 待复盘 ${d.questions.filter(q=>q.status==='unseen').length}</p><select id="deck-filter">${options([['all','全部题目'],['learning','需要再练'],['remembered','已复盘'],['unseen','待复盘']],state.deckFilter)}</select></section>${q?`<section class="card exam-review-card"><p class="meta">第 ${state.deckIndex+1} / ${questions.length} 题 · ${E({unseen:'待复盘',learning:'需要再练',remembered:'已复盘'}[q.status])}</p>${presentation.section?`<h2 class="exam-section">${E(presentation.section)}</h2>`:''}<div class="exam-question">${E(q.title)}</div>${presentation.content?`<details><summary>展开题目内容／参考资料</summary><div class="answer">${E(presentation.content)}</div></details>`:''}<label>本题复盘内容</label><textarea data-exam-review placeholder="记录你的作答、错因、遗漏知识、正确思路和下一步改进……">${E(q.reviewNote||'')}</textarea><div class="actions">${button('保存并标记已复盘','examReview','data-status="remembered"',true)}${button('需要再练','examReview','data-status="learning"')}${button('暂不标记','examReview','data-status="unseen"')}</div><div class="actions">${button('上一题','question','data-delta="-1"')}${button('下一题','question','data-delta="1"')}</div></section>`:'<p class="empty">这个练习范围暂时没有题目。</p>'}`;delete $('#content').dataset.study;}
function renderStudy(){if(state.current.studyType==='exam'){const previous=$('#content .exam-question')?.textContent;renderExamReview();const question=$('#content .exam-question');if(previous&&question&&previous!==question.textContent&&!window.__keyboardAction&&document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&question.animate){question.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:150,easing:'ease-out'});}return;}const d=state.current,questions=deckQuestions();state.deckIndex=Math.min(state.deckIndex,Math.max(0,questions.length-1));const q=questions[state.deckIndex];const html=title(d.title)+`<div class="toolbar">${button('返回题库','navigate','data-page="interviews"')}${button('随机抽题','randomQuestion')}<span id="save-status" class="save-status">已保存</span></div><div class="card study-summary ${d.questions.length&&d.questions.every(q=>q.status==='remembered')?'is-complete':''}"><div class="study-fill" aria-hidden="true" style="transform:scaleX(${d.questions.length?d.questions.filter(q=>q.status==='remembered').length/d.questions.length:0})"></div><div class="study-summary-inner"><details class="study-drawer" open><summary><span class="meta">共 ${d.questions.length} 题 · 已记住 ${d.questions.filter(q=>q.status==='remembered').length} · 未掌握 ${d.questions.filter(q=>q.status==='learning').length} · 未标记 ${d.questions.filter(q=>q.status==='unseen').length}</span><span class="study-drawer-arrow" aria-hidden="true">⌄</span></summary><div class="study-filter"><label for="deck-filter">练习范围</label><select id="deck-filter">${options([['all','全部题目'],['learning','未掌握'],['remembered','已记住'],['unseen','未标记'],['due','今日待复习']],state.deckFilter)}</select></div></details></div></div>${q?`<section class="card study-card ${state.answer?'expanded':''}"><div class="study-question-body"><p class="meta">${state.deckIndex+1} / ${questions.length} · ${E({unseen:'未标记',learning:'未掌握',remembered:'已记住'}[q.status])}</p><div class="progress"><div style="width:${(state.deckIndex+1)/questions.length*100}%"></div></div><div class="question">${E(q.title)}</div><div class="actions">${button(state.answer?'隐藏答案':'显示答案','answer','',true)}</div><div id="study-answer-slot">${studyAnswer(q)}</div><div class="actions">${button('未掌握','review','data-status="learning"')}${button('已记住','review','data-status="remembered"')}${button('重置标记','review','data-status="unseen"')}</div><div class="actions">${button('上一题','question','data-delta="-1"')}${button('下一题','question','data-delta="1"')}</div></div></section>`:'<p class="empty">这个分类暂时没有题目。</p>'}`;const content=$('#content'),existing=content.querySelector('.question')?.closest('.card');
 if(content.dataset.study===d.id&&existing&&q){existing.classList.toggle('expanded',state.answer);const template=document.createElement('template');template.innerHTML=html;const next=template.content.querySelector('.question').closest('.card');const summary=content.querySelector('.study-summary'),updated=template.content.querySelector('.study-summary');if(summary&&updated){const wasOpen=summary.querySelector('.study-drawer')?.open;summary.querySelector('.study-summary-inner').replaceChildren(...updated.querySelector('.study-summary-inner').childNodes);summary.querySelector('.study-drawer').open=wasOpen!==false;summary.querySelector('.study-fill').style.transform=updated.querySelector('.study-fill').style.transform;summary.classList.toggle('is-complete',updated.classList.contains('is-complete'));}resizeCardRegion(existing,()=>existing.replaceChildren(...next.childNodes));}
 else{content.innerHTML=html;content.dataset.study=d.id;delete content.dataset.route;}
}
function splitImport(level){const blocks=state.imported.blocks,answerHeading=t=>/^(答案|解答|解析|答题要点|注意事项|示例|代码示例|补充|参考答案|answer|explanation)[:：]?$/i.test(t.trim());let questions=[],q=null;for(const b of blocks){if(b.level===level&&level>0&&b.text.trim()&&!answerHeading(b.text)){if(q)questions.push(q);q={id:crypto.randomUUID(),title:b.text.trim(),answer:'',status:'unseen'};}else if(b.text.trim()&&b.level>0&&b.level<level&&!answerHeading(b.text)){if(q)questions.push(q);q=null;}else if(q)q.answer+=(b.level?'#'.repeat(b.level)+' ':'')+b.text+'\n';}if(q)questions.push(q);if(level===0)questions=[{id:crypto.randomUUID(),title:state.imported.sourceName.replace(/\.[^.]+$/,''),answer:blocks.map(b=>b.text).join('\n'),status:'unseen'}];questions.forEach(q=>q.answer=q.answer.trim());return questions;}
function renderImport(){clearSearchCache();delete $('#content').dataset.route;const isExam=state.importType==='exam',levels=[...new Set(state.imported.blocks.map(b=>b.level).filter(Boolean))].sort(),best=levels.sort((a,b)=>state.imported.blocks.filter(x=>x.level===b).length-state.imported.blocks.filter(x=>x.level===a).length)[0]||0;state.importLevel=best;$('#content').innerHTML=title(isExam?'导入笔试题预览':'导入面试题预览',state.imported.sourceName)+`<section class="card"><label>${isExam?'复盘名称':'题库名称'}</label><input id="import-title" value="${E(state.imported.sourceName.replace(/\.[^.]+$/,''))}"><label>按标题层级拆题</label><select id="import-level">${options([[0,'整篇作为一题'],...[...new Set(state.imported.blocks.map(b=>b.level).filter(Boolean))].sort().map(n=>[n,`${n} 级标题`])],best)}</select><p class="meta">按标题和题号拆分；导入前可调整标题层级并核对每道题的内容。原文档不会复制进应用。</p><div class="actions">${button('取消','navigate',`data-page="${isExam?'exams':'interviews'}"`)}${button(isExam?'创建复盘':'确认导入','confirmImport','',true)}</div></section><div id="import-preview"></div>`;renderImportPreview();}
function renderImportPreview(){state.importQuestions=splitImport(state.importLevel);$('#import-preview').innerHTML=`<p class="meta">识别到 ${state.importQuestions.length} 题（最多预览前 8 题）</p>`+state.importQuestions.slice(0,8).map(q=>`<section class="card"><h3>${E(q.title)}</h3><p class="answer">${E(q.answer.slice(0,400))}</p></section>`).join('');}
function renderResumeImport(){
 clearSearchCache();const draft=state.resumeImportDraft;if(!draft)return;
 $('#content').innerHTML=title('核对 PDF 简历',`${draft.sourceName} · ${draft.pageCount} 页 · OCR ${draft.ocrPages} 页`)+`<section class="card"><p>识别在本机完成。请核对后生成新的简历，原有简历会保留。</p>${draft.warnings.map(w=>`<p class="meta">${E(w)}</p>`).join('')}<label>填入模板</label><select id="resume-import-template">${state.templates.map(t=>`<option value="${E(t.id)}">${E(t.name)}</option>`).join('')}</select><label>新简历名称</label><input id="resume-import-title" maxlength="200" value="${E(draft.sourceName.replace(/\.pdf$/i,''))}"></section><section class="card"><h2>基本资料</h2>${[['姓名','name'],['目标岗位','role'],['电话','phone'],['邮箱','email'],['城市','city'],['个人主页','link'],['个人简介','summary']].map(([label,key])=>`<label>${label}</label><textarea data-import-profile="${key}" rows="${key==='summary'?4:1}">${E(draft.profile[key]||'')}</textarea>`).join('')}</section>${draft.sections.map((s,i)=>`<section class="card"><label>模块名称</label><input data-import-section-title="${i}" value="${E(s.title)}"><label>识别正文</label><textarea data-import-section-content="${i}" rows="7">${E(s.content)}</textarea></section>`).join('')}<div class="actions">${button('取消','cancelResumeImport')}${button('生成新简历','confirmResumeImport','',true)}</div>`;
}
async function chooseResume(){const list=await api('list',{kind:'resumes'});if(!list.length){toast('请先创建一份简历');return null;}const choice=await dialog('<h2>选择简历</h2><select id="resume-choice">'+options(list.map(r=>[r.id,r.title]),list[0].id)+'</select>',[['取消','cancel'],['选择','yes']]);return choice==='yes'?list.find(r=>r.id===$('#resume-choice').value):null;}
async function fitPage(job){await flush();const favorites=await api('list',{kind:'favorites'});state.fitResumeId=state.current.id;state.fitJob=job||favorites[0]||{title:'目标岗位',company:'',description:''};state.suggestions=[];window.scrollTo(0,0);$('#content').innerHTML=title('岗位优化','本地对照已有经历；确认建议后创建独立岗位简历。')+`<section class="card"><label>已收藏职位</label><select id="fit-job">${options([['','手动填写'],...favorites.map(j=>[j.id,j.company+' · '+j.title])],state.fitJob.id||'')}</select><label>职位描述与任职要求</label><textarea id="fit-description">${E(state.fitJob.description)}</textarea><div class="actions">${state.returnOrigin?.page==='flow'?button('返回对照','returnFlow'):button('返回简历','returnEditor')}${button('本地对照','analyzeFit','',true)}${button('AI 生成建议','aiFit')}</div></section><div id="fit-results"></div>`;state.fitFavorites=favorites;}
function showSuggestions(requirements=[]){$('#fit-results').innerHTML=requirements.map(r=>`<section class="card"><h3>${E(r.name)}</h3><p>${E(r.requirement)}</p><p class="meta">简历：${E(r.evidence)}</p></section>`).join('')+state.suggestions.map((s,i)=>`<section class="card"><label class="check"><input type="checkbox" data-suggestion="${i}" checked>采用此条建议</label><h3>${E(s.reason)}</h3><small>原文</small><p class="answer">${E(s.before)}</p><small>建议</small><p class="answer">${E(s.after)}</p></section>`).join('')+(state.suggestions.length?button('用选中建议创建岗位简历','applySuggestions','',true):'<section class="card"><p class="muted">没有可直接应用的调整建议。对照职位核实经历，避免添加未经证实的能力。</p></section>');}
async function mergeChoice(rows){const pending=dialog('<h2>逐条比较</h2><p>每项必须选择，包括删除；合并前备份两端原资料。</p>'+rows.map((r,i)=>`<section><h3>${E(r.kind+' · '+r.title)}</h3><details><summary>查看差异</summary><p>本机</p><pre>${E(r.local)}</pre><p>云端</p><pre>${E(r.remote)}</pre></details><select data-merge-key="${E(r.key)}"><option value="">请选择</option><option value="local">保留本机（含删除）</option><option value="remote">保留云端（含删除）</option></select></section>`).join(''),[['取消','cancel'],['合并并同步','merge']]);const submit=$('#modal-buttons').lastElementChild;const update=()=>submit.disabled=[...document.querySelectorAll('[data-merge-key]')].some(el=>!el.value);document.querySelectorAll('[data-merge-key]').forEach(el=>el.addEventListener('change',update));update();return pending;}
const actions={
 board:()=>openFlow({board:true}),
 matchFavorite:d=>openFlow({focusJob:d.id,parent:{page:'favorites',scrollY:window.scrollY,query:state.query,filter:state.filter,pageIndex:state.pageIndex}}),
 navigate:async d=>state.current&&d.page===state.kind?returnToOrigin():navigate(d.page,{reselect:!!window.__activeActionElement?.matches('#nav button')}),new:async d=>edit(d.kind),edit:async d=>openRecord(window.__activeActionElement,d.kind,d.id),save:async()=>{await saveCurrent({confirmApplication:true});if(state.returnOrigin?.page==='flow'&&state.kind!=='resumes')await returnToOrigin();else if(state.kind==='applications'&&state.current?.resumeSnapshot)renderEditor();toast('已保存');},
 delete:async d=>{if(await confirm('删除这条资料？简历的本机历史也会删除，已保存的投递快照保留。')){await api('delete',{kind:d.kind,id:d.id});await navigate(d.kind);}},
 resetListFilters:()=>{state.query='';state.filter='all';state.pageIndex=0;renderList();$('#search')?.focus();},
 page:d=>{const previous=state.pageIndex;state.pageIndex=Math.max(0,state.pageIndex+Number(d.delta));if(d.count)state.pageIndex=Math.min(state.pageIndex,Math.max(0,Math.ceil(Number(d.count)/15)-1));renderListItems();const list=$('#list-items');if(previous!==state.pageIndex)list?.getAnimations().forEach(animation=>animation.cancel());if(previous!==state.pageIndex&&!window.__keyboardAction&&document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&list?.animate){list.animate([{opacity:.65,transform:`translateY(${Number(d.delta)>0?6:-6}px)`},{opacity:1,transform:'translateY(0)'}],{duration:200,easing:'cubic-bezier(.23,1,.32,1)'});}},
  useTemplate:async d=>runPageTransition(async()=>{await flush();state.kind='resumes';state.page='resumes';state.current=blankResume(state.templates.find(t=>t.id===d.id));state.undo=[];state.dirty=true;await saveCurrent();state.current.sections.forEach((s,i)=>s._sourceIndex=i);renderEditor();window.scrollTo(0,0);},'forward'),
 templatePreview:async d=>preview(null,blankResume(state.templates.find(t=>t.id===d.id)),true),
 exportWord:async()=>{const {resume,applicationId}=state.preview;await api('exportDocx',{id:resume.id,applicationId});},
 preview:async d=>preview(d.id),togglePreviewPhoto:async()=>{state.preview.photo=!state.preview.photo;await renderPreview('togglePreviewPhoto');},previewZoom:togglePreviewZoom,
 returnPreview:returnFromPreview,
 examplePreview:async()=>{state.preview.sample=!state.preview.sample;await renderPreview('examplePreview');},
 print:async()=>{const {resume,photo}=state.preview;toast('正在准备 PDF，随后可在系统打印面板选择“另存为 PDF”');await api('print',{title:resume.title,html:await resumeHtml(resume,false,photo)});},
  returnFlow:()=>returnToOrigin(),returnEditor:()=>runPageTransition(()=>renderEditor(),'back'),photo:()=>api('pickPhoto'),removePhoto:()=>{state.current.photo='';markDirty();renderEditor();},
 addSection:async()=>{await flush();state.current.sections.push({title:'自定义模块',content:'',visible:true,_sourceIndex:-1});markDirty();renderEditor();},
 moveSection:async d=>{await flush();const i=+d.index,j=i+(+d.delta);if(j<0||j>=state.current.sections.length)return;[state.current.sections[i],state.current.sections[j]]=[state.current.sections[j],state.current.sections[i]];markDirty();renderEditor();},
 removeSection:async d=>{if(await confirm('移除这个简历模块？')){await flush();state.current.sections.splice(+d.index,1);markDirty();renderEditor();}},
 undo:async()=>{await flush();state.current=await api('undoResume',{id:state.current.id,expectedAt:state.current.updatedAt});state.current.sections.forEach((s,i)=>s._sourceIndex=i);state.dirty=false;renderEditor();},
 format:d=>{const el=$(`[data-field="sections.${d.index}.content"]`),start=el.selectionStart,end=el.selectionEnd;let text=el.value,from=start,to=end,replacement;if(d.format==='bold'){replacement='**'+(text.slice(start,end)||'重点内容')+'**';}else if(d.format==='table')replacement='\n| 项目 | 内容 |\n| --- | --- |\n| 名称 | 请填写 |\n';else{from=text.lastIndexOf('\n',start-1)+1;to=text.indexOf('\n',end);if(to<0)to=text.length;const prefix=d.format==='heading'?'## ':'- ';replacement=text.slice(from,to).split('\n').map(l=>prefix+l.replace(/^(## |[-•] )/,'')).join('\n');}el.value=text.slice(0,from)+replacement+text.slice(to);el.dispatchEvent(new Event('input',{bubbles:true}));el.focus();el.setSelectionRange(from,from+replacement.length);},
 checkpoint:async()=>{await flush();await api('checkpoint',{id:state.current.id});toast('已保存历史版本');},
 history:async()=>{await flush();const rows=await api('history',{id:state.current.id});if(!rows.length){toast('还没有历史版本');return;}const choice=await dialog('<h2>历史版本</h2><p class="meta">恢复前会保存当前版本。</p><select id="history-choice">'+options(rows.map(r=>[r.id,r.label+' · '+formatDate(r.createdAt)]),rows[0].id)+'</select>',[['取消','cancel'],['恢复此版本','yes']]);if(choice==='yes'){const saved=await api('restore',{id:state.current.id,version:$('#history-choice').value});await edit('resumes',saved.id);}},
 clone:async()=>{await flush();const r=await api('clone',{id:state.current.id});await edit('resumes',r.id);},
 check:async()=>{await flush();const result=await api('check',{id:state.current.id});await dialog('<h2>简历内容检查</h2><pre>'+E(JSON.stringify(result,null,2))+'</pre>');},
 browse:async d=>{await flush();await api('browser',{url:d.url||state.current?.url});},
 parseCapture:async()=>{const result=await api('capture',{text:$('#capture-text').value,resolve:$('#capture-resolve').checked});const old=state.current;state.current={...old,...result.job,id:old.id,updatedAt:old.updatedAt};markDirty();renderEditor();toast(result.message);},
 application:async d=>{await flush();const job=d.id?state.rows.find(r=>r.id===d.id):state.current;const r=await api('openApplication',{doc:job});await edit('applications',r.record.id);},
 attachResume:async()=>{
  const app=state.current,resume=await chooseResume()
  if(!resume||state.current!==app)return
  selectSnapshot(resume)
  markDirty();renderEditor()
 },
 detachResume:()=>{selectSnapshot(null);state.saveError='';renderEditor();window.rememberWorkspace()},
 snapshotPreview:async()=>preview(null,state.current.resumeSnapshot),
 scheduleApplication:async()=>{
  const app=state.current,origin=state.returnOrigin
  if(!app.id||pendingResume())throw new Error('请先保存投递记录，再添加关联日程')
  await runPageTransition(async()=>{
   await loadEditor('schedule',null,origin?.page==='flow'?origin:null)
   Object.assign(state.current,linkedEvent(app))
   renderEditor()
  },'forward')
 },
  editSource:async d=>{const saved=await api('list',{kind:'sources'}),s=saved.find(s=>s.id===d.id);if(s)return edit('sources',s.id);return runPageTransition(async()=>{await flush();state.kind='sources';state.current={...state.rows.find(s=>s.id===d.id)};state.current._builtinId=state.current.id;delete state.current.id;state.dirty=false;renderEditor();},'forward');},
 saveDav:async()=>{await api('saveCredentials',{url:$('#dav-url').value,user:$('#dav-user').value,password:$('#dav-password').value});$('#dav-password').value='';toast('WebDAV 配置已加密保存');},
 clearDav:async()=>{if(await confirm('清除本机 WebDAV 凭据？')){await api('clearCredentials');await navigate('settings');}},
 sync:async()=>{if(state.dirty)await flush();$('#sync-result').innerHTML='<p class="meta">正在检查本机与云端…</p>';const p=await api('inspectSync');let direction='unchanged';if(p.requiresConfirmation){
 const choices=[['取消','cancel'],['保留本机并上传','push']];if(p.remoteExists)choices.push(['保留云端并下载','pull']);if(p.remoteExists&&p.action==='conflict')choices.push(['逐条比较并合并','merge']);
 const version=(name,v)=>'<section class="card"><h3>'+name+'</h3>'+(v.exists?'<p>资料大小：'+E(v.dataBytes.toLocaleString())+' 字节</p><p>相对上次同步：'+E(v.deltaBytes==null?p.baselineText:(v.deltaBytes>0?'+':'')+v.deltaBytes.toLocaleString()+' 字节')+'</p><p>文件修改时间：'+E(v.modifiedAt?formatDate(v.modifiedAt):'未提供 / 未知')+'</p><p class="meta">'+E(v.counts)+'</p>':'<p>云端同步包不存在，无法选择下载。</p>')+'</section>';
 direction=await dialog('<h2>比较同步版本</h2><p>'+E(p.summary)+'</p><p class="meta">'+E(p.baselineText)+'</p>'+version('本机版本',p.local)+version('云端版本',p.remote)+(p.note?'<p>'+E(p.note)+'</p>':'')+'<p class="meta">资料大小按统一规范化 JSON 的 UTF-8 字节数计算，包含题库，不包含传输包头。大小和时间仅供核对，内容不同即需选择。选择会替换目标端整套资料并传播删除；下载前保存本机恢复备份。</p>'+(p.contentCheck?'<p class="meta">云端缺少强 ETag，使用内容校验；请同一时间只在一台设备同步。</p>':''),choices,'merge');
 if(p.action==='conflict'&&(direction==='push'||direction==='pull')){
  const target=direction==='push'?'云端':'本机'
  direction=await dialog('<h2>替换'+target+'资料？</h2><p>两端均有修改。继续将覆盖'+target+'整套资料，包括删除记录。要分别保留两端的改动，请取消并重新选择逐条比较。</p>',
   [['取消','cancel'],['确认替换'+target,direction,'danger']])
 }
 if(direction==='cancel'){await api('cancelSync');$('#sync-result').textContent='已取消，本机和云端均未替换。';return;}}
 if(direction==='merge'){const rows=await api('reviewSync');const choice=await mergeChoice(rows);if(choice!=='merge'){await api('cancelSync');$('#sync-result').textContent='已取消合并，本机和云端均未替换。';return;}const selections={};document.querySelectorAll('[data-merge-key]').forEach(el=>selections[el.dataset.mergeKey]=el.value);await api('mergeSync',{choices:selections});$('#sync-result').textContent='合并完成，两端原资料已备份。';toast('合并完成，两端原资料已备份');return;}
 const r=await api('executeSync',{direction});$('#sync-result').innerHTML='<p class="badge">'+E({push:'已上传本机资料',pull:'已下载云端资料，并备份替换前本机数据',unchanged:'两端资料一致，无需同步'}[r])+'</p>';toast('同步完成');},
 workspace:async d=>{let query='';let kind=d.kind||'';for(;;){const data=await api('workspace',{query,kind});const result=await dialog('<h2>全局搜索／批量管理</h2><input id="workspace-query" value="'+E(query)+'" placeholder="职位、公司、备注、标签或题目"><p>共 '+data.total+' 项，显示前 200 项；可缩小搜索范围。</p>'+data.rows.map((r,i)=>`<label class="check"><input type="checkbox" data-workspace-index="${i}">${E(r.kind+' · '+r.title+' · '+r.tags+' '+r.alert)}</label>`).join('')+(kind?'<input id="batch-tags" placeholder="设置标签（逗号分隔，留空保留）">'+(kind==='applications'?'<select id="batch-status">'+options(['','已打开','已投递','笔试中','面试中','已录用','已结束'],'')+'</select>':'')+'<input type="datetime-local" id="batch-deadline"><label class="check"><input id="batch-follow" type="checkbox">标记今天已跟进</label>':''),[['关闭','cancel'],['搜索','search'],...(kind?[['应用到选中记录','batch']]:[['打开选中记录','open']])]);if(result==='cancel')return;if(result==='search'){query=$('#workspace-query').value;continue;}const selected=[...document.querySelectorAll('[data-workspace-index]:checked')].map(el=>data.rows[+el.dataset.workspaceIndex]);if(!selected.length)throw Error('请先选择记录');if(result==='open'){const row=selected[0];await edit(row.kind,row.id);return;}await api('workspace',{operation:'batch',kind,ids:selected.map(r=>r.id),expectedHash:data.hash,tags:$('#batch-tags').value,status:$('#batch-status')?.value||'',deadlineAt:$('#batch-deadline').value?new Date($('#batch-deadline').value).toISOString():'',followUp:$('#batch-follow').checked});toast('批量修改已保存，原资料已备份');}},
 recoverDraft:async()=>{const raw=localStorage.getItem('resume-studio-draft-recovery');if(!raw){toast('没有待处理的临时草稿');return;}const session=JSON.parse(raw);const choice=await dialog('<h2>保留的临时草稿</h2><p>此草稿与当前版本不同，不会自动覆盖。</p><pre>'+E(JSON.stringify(session.draft,null,2))+'</pre>',[['关闭','cancel'],['导出草稿','export'],['删除草稿','delete']]);if(choice==='export')await api('exportDraft',{doc:session});if(choice==='delete'&&await dialog('<h2>删除这份临时草稿？</h2><p>不会删除正式资料。</p>',[['取消','cancel'],['确认删除','delete']])==='delete')localStorage.removeItem('resume-studio-draft-recovery');},
 importBackup:()=>api('importBackup'),
 enableNotifications:()=>api('enableNotifications'),exportCalendar:()=>api('exportCalendar'),
 savePrefs:async()=>{const doc={interfaceStyle:$('#pref-style').value,theme:$('#pref-theme').value,motionEnabled:$('#pref-motion').checked,updateChannel:$('#pref-update-channel')?.value||'stable',updateRoute:$('#pref-update-route')?.value||'auto',checkUpdatesOnStartup:$('#pref-check-updates')?.checked!==false};await api('saveSettings',{doc});if($('#pref-auto-sync'))await api('setAutoSync',{enabled:$('#pref-auto-sync').checked});setTheme(doc);toast('设置已保存');},
 saveAutoSync:async()=>{state.boot.autoSyncEnabled=await api('setAutoSync',{enabled:$('#pref-auto-sync').checked});toast(state.boot.autoSyncEnabled?'已启用每 30 分钟自动同步':'已关闭自动同步');},
 checkUpdate:async()=>{const el=$('#update-result');state.androidUpdate=null;el.textContent='正在验证 GitHub 签名发行通道…';el.className='meta';try{await api('saveSettings',{doc:{updateChannel:$('#pref-update-channel').value,updateRoute:$('#pref-update-route').value,checkUpdatesOnStartup:$('#pref-check-updates').checked}});const found=await api('checkAndroidUpdate');el.textContent=found.message;state.androidUpdate=found.available?found.release:null;if(found.available)toast(found.message);}catch(error){el.textContent='检查失败：'+error.message+(error.message.includes('公钥')?'':'。可切换更新线路后重试。');el.className='meta update-error';throw error;}},
 cancelUpdate:async()=>{state.cancelRequested=true;await api('cancelAndroidUpdate');$('#update-result').textContent='正在取消下载…';},
 installUpdate:async()=>{if(state.updateBusy)return;state.updateBusy=true;state.cancelRequested=false;try{await actions.checkUpdate();if(state.cancelRequested)throw Error('更新已取消');if(!state.androidUpdate)throw new Error($('#update-result')?.textContent||'当前没有可安装的新版本');$('#update-result').textContent='正在下载并校验 APK…';const result=await api('downloadAndroidUpdate');$('#update-result').textContent=result.message;}catch(e){$('#update-result').textContent=e.message+'。可点击下载并安装重试。';throw e;}finally{state.updateBusy=false;}}, saveAi:async()=>{await api('saveSettings',{doc:{aiEndpoint:$('#ai-endpoint').value,aiModel:$('#ai-model').value}});if($('#ai-key').value){await api('saveAiKey',{key:$('#ai-key').value});$('#ai-key').value='';}toast('AI 配置已保存');},clearAi:async()=>{await api('saveAiKey',{key:''});toast('本机 AI Key 已清除');},
 backups:async()=>{const rows=await api('backupCatalog',{operation:'list'});if(!rows.length){toast('尚无备份');return;}const choice=await dialog('<h2>备份与恢复</h2><select id="backup-choice">'+options(rows.map(r=>[r.name,formatDate(r.at)+' · '+r.source+' · '+r.device+' · '+Object.entries(r.counts).map(([k,n])=>k+':'+n).join(' / ')]),rows[0].name)+'</select>',[['取消','cancel'],['预览与恢复','preview'],['导出备份','export']]);if(choice==='cancel')return;const name=$('#backup-choice').value;if(choice==='export'){await api('exportBackup',{name});return;}state.backupName=name;const preview=await api('backupCatalog',{operation:'preview',name});if(!preview.records.length){if(await dialog('<h2>恢复空记录备份？</h2><p>此备份没有资料记录。整套恢复会清空本机资料并恢复备份设置；执行前自动备份。</p>',[['取消','cancel'],['恢复整套','all']])==='all'){await api('backupCatalog',{operation:'restore',name,expectedHash:preview.expectedHash});toast('恢复完成，请重新检查同步');}return;}const selected=await dialog('<h2>恢复前预览</h2><select id="backup-record">'+options(preview.records.map((r,i)=>[String(i),r.kind+' · '+r.title]),'0')+'</select><pre id="backup-content">'+E(preview.records[0].content)+'</pre>',[['取消','cancel'],['恢复选中记录','one'],['恢复整套','all']]);if(selected==='cancel')return;const record=preview.records[+$('#backup-record').value];const confirmed=await dialog('<h2>确认恢复？</h2><p>'+E(selected==='one'?'仅替换选中的记录，其他资料保留。':'将替换本机整套资料。')+'恢复前会自动备份。</p>',[['取消','cancel'],['确认恢复','yes']]);if(confirmed==='yes'){await api('backupCatalog',{operation:selected==='one'?'restoreOne':'restore',name,kind:record.kind,id:record.id,expectedHash:preview.expectedHash});toast('恢复完成，请重新检查同步');}},

 license:async()=>dialog('<h2>开源许可</h2><pre>'+E(await api('license'))+'</pre>'),
 searchJobs:async d=>{state.jobPage=Number(d.page||1);$('#job-results').innerHTML='<p class="empty">正在查询企业公开职位…</p>';const r=await api('jobs',{provider:$('#job-provider').value,keyword:$('#job-keyword').value,city:$('#job-city').value,page:state.jobPage});state.jobs=r.items;$('#job-results').innerHTML=`<section class="card"><p class="meta">${E(r.message)}</p>${(r.sources||[]).map(s=>`<p class="meta">${E(s.name)} · ${E(s.status)} · ${E(s.message)}</p>`).join('')}</section>`+r.items.map((j,i)=>`<section class="card"><h3>${E(j.title)}</h3><p class="meta">${E(j.company)} · ${E(j.location)} · ${E(j.salary)}</p><details><summary>查看职位描述</summary><p class="answer">${E(j.description)}</p></details><div class="actions">${button('收藏','collectJob',`data-index="${i}"`)}${button('浏览 / 读取','browse',`data-url="${E(j.url)}"`)}</div></section>`).join('')+`<div class="actions">${state.jobPage>1?button('上一页','searchJobs',`data-page="${state.jobPage-1}"`):''}<small>第 ${state.jobPage} 页</small>${state.jobPage<100?button('下一页','searchJobs',`data-page="${state.jobPage+1}"`):''}</div>`;},
 collectJob:async d=>{const r=await api('collect',{doc:state.jobs[+d.index]});toast(r.created?'已收藏':'这个职位已经收藏，保留原备注');},
 importResumePdf:async()=>{await flush();await api('pickResumePdf');},
 cancelResumeImport:async()=>{state.resumeImportDraft=null;await navigate('resumes');},
 confirmResumeImport:async()=>{const draft=structuredClone(state.resumeImportDraft);document.querySelectorAll('[data-import-profile]').forEach(el=>draft.profile[el.dataset.importProfile]=el.value);document.querySelectorAll('[data-import-section-title]').forEach(el=>draft.sections[+el.dataset.importSectionTitle].title=el.value);document.querySelectorAll('[data-import-section-content]').forEach(el=>draft.sections[+el.dataset.importSectionContent].content=el.value);const saved=await api('resumeImportCreate',{templateId:$('#resume-import-template').value,title:$('#resume-import-title').value,draft});state.resumeImportDraft=null;await edit('resumes',saved.id);toast('已生成独立简历，可继续编辑');},
 importDocument:async()=>{await flush();state.importType='interview';await api('pickDocument');},importExamDocument:async()=>{await flush();state.importType='exam';await api('pickDocument');},
 confirmImport:async()=>{const title=$('#import-title').value,questions=state.importQuestions;if(!questions.length)throw new Error('没有识别到题目，请调整标题层级');const r=await api('save',{kind:'interviews',expectedAt:'',doc:{title,studyType:state.importType,sourceName:state.imported.sourceName,questions}});state.imported=null;await study(r.id);},
 study:async d=>openRecord(window.__activeActionElement,'interviews',d.id),answer:toggleStudyAnswer,
 question:async d=>{await flush();const questions=deckQuestions();state.deckIndex=Math.max(0,Math.min(questions.length-1,state.deckIndex+Number(d.delta)));state.answer=false;state.current.lastQuestionId=deckQuestions()[state.deckIndex]?.id||'';state.dirty=true;await saveCurrent();renderStudy();window.scrollTo(0,0);},
 randomQuestion:async()=>{await flush();const questions=deckQuestions();if(!questions.length)return;state.deckIndex=Math.floor(Math.random()*questions.length);state.current.lastQuestionId=questions[state.deckIndex].id;state.dirty=true;await saveCurrent();state.answer=false;renderStudy();},
 review:async d=>{const q=deckQuestions()[state.deckIndex];if(!q)return;q.status=d.status;q.reviewedAt=new Date().toISOString();q.reviewCount=Math.min(100000,(q.reviewCount||0)+1);q.intervalDays=d.status==='remembered'?Math.min(90,(q.intervalDays||0)*2+1):0;q.nextReviewAt=new Date(Date.now()+(d.status==='remembered'?q.intervalDays*86400000:600000)).toISOString();state.current.lastQuestionId=q.id;state.dirty=true;await saveCurrent();renderStudy();},
 examReview:async d=>{const q=deckQuestions()[state.deckIndex];if(!q)return;q.status=d.status;q.reviewedAt=new Date().toISOString();q.reviewCount=Math.min(100000,(q.reviewCount||0)+1);const questions=deckQuestions();if(d.status==='remembered'&&state.deckFilter==='all')state.deckIndex++;state.deckIndex=Math.min(state.deckIndex,Math.max(0,questions.length-1));state.current.lastQuestionId=questions[state.deckIndex]?.id||q.id;state.dirty=true;await saveCurrent();renderStudy();},
  fit:async()=>runPageTransition(()=>fitPage(),'forward'),analyzeFit:async()=>{state.fitJob={...state.fitJob,description:$('#fit-description').value};const r=await api('fit',{id:state.fitResumeId,job:state.fitJob});state.suggestions=r.suggestions;showSuggestions(r.requirements);},
 aiFit:async()=>{state.fitJob={...state.fitJob,description:$('#fit-description').value};if(!await confirm('将当前简历可见模块和这份职位描述发送到你配置的 AI 接口，生成修改建议？'))return;state.suggestions=await api('ai',{id:state.fitResumeId,job:state.fitJob});showSuggestions();},
 applySuggestions:async()=>{const chosen=[...document.querySelectorAll('[data-suggestion]:checked')].map(el=>state.suggestions[+el.dataset.suggestion]);if(!chosen.length)throw new Error('请至少选择一条建议');const r=await api('applySuggestions',{id:state.fitResumeId,suggestions:chosen});const origin=state.returnOrigin;await runPageTransition(()=>loadEditor('resumes',r.id,origin?.page==='flow'?origin:null));toast('已创建独立岗位简历');}
};
// Success feedback is opt-in: cancelled dialogs and failed operations never show a check.
function completionFeedback(button){
 if(!button.isConnected)return;const token=Symbol();button._completionToken=token;button.classList.add('completed');button.setAttribute('aria-label',button.textContent.trim()+'，已完成');
 setTimeout(()=>{if(button._completionToken!==token)return;button.classList.remove('completed');button.removeAttribute('aria-label');},1400);
}
// Wheel inertia applies only to coarse mouse wheels. Native touchpads, touch scrolling,
// nested text/answer scrollers and reduced-motion preferences retain their own behavior.
let wheelVelocity=0,wheelFrame=0,wheelTime=0;
function cancelWheelInertia(){if(wheelFrame)cancelAnimationFrame(wheelFrame);wheelFrame=0;wheelVelocity=0;wheelTime=0;}
document.addEventListener('wheel',event=>{
 if(!document.body.classList.contains('motion')||matchMedia('(prefers-reduced-motion: reduce)').matches||event.ctrlKey||event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY)||event.deltaY===0)return;
 if(event.deltaMode===0&&(Math.abs(event.deltaY)<80||!Number.isInteger(event.deltaY)))return;
 for(let node=event.target instanceof Element?event.target:null;node&&node!==document.body;node=node.parentElement){const style=getComputedStyle(node);if(/auto|scroll/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)return;}
 const max=document.documentElement.scrollHeight-innerHeight;if(max<=0||(event.deltaY<0&&scrollY<=0)||(event.deltaY>0&&scrollY>=max-1))return;
 event.preventDefault();const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);if(Math.sign(wheelVelocity)!==Math.sign(delta))wheelVelocity=0;wheelVelocity=Math.max(-140,Math.min(140,wheelVelocity+delta*.23));
 if(wheelFrame)return;const tick=time=>{const dt=wheelTime?Math.min(32,time-wheelTime):16;wheelTime=time;const before=scrollY;window.scrollBy(0,wheelVelocity*dt/16);wheelVelocity*=Math.pow(.84,dt/16);if(Math.abs(wheelVelocity)<.4||Math.abs(scrollY-before)<.01){cancelWheelInertia();return;}wheelFrame=requestAnimationFrame(tick);};wheelFrame=requestAnimationFrame(tick);
},{passive:false});
window.addEventListener('touchstart',cancelWheelInertia,{passive:true});window.addEventListener('keydown',cancelWheelInertia);
document.addEventListener('click',async event=>{if(Date.now()<suppressNavClickUntil&&event.target.closest('#nav button')){event.preventDefault();event.stopImmediatePropagation();return;}const el=event.target.closest('[data-action]');if(!el||el.disabled)return;const f=actions[el.dataset.action];if(!f)return;const navigationButton=el.matches('#nav button');if(navigationButton&&event.detail!==0){const rect=el.getBoundingClientRect();navRevealOrigin={x:event.clientX||rect.left+rect.width/2,y:event.clientY||rect.top+rect.height/2};}if(!navigationButton)el.disabled=true;window.__activeActionElement=el;window.__keyboardAction=event.detail===0;try{if(el.dataset.action==='navigate'&&!navigationButton&&el.closest('.card')){const targetPage=el.dataset.page;await sharedMotion(sharedCard(el),()=>renderPage(targetPage),()=>$('#content .card')||$('#content .hero')||$('#content h1'));}else await f(el.dataset);if(['savePrefs','saveDav','saveAutoSync','saveAi'].includes(el.dataset.action)&&el.isConnected)completionFeedback(el);}catch(e){toast(e.message,true);if($('#sync-result')&&el.dataset.action==='sync')$('#sync-result').textContent='同步未完成：'+e.message;}finally{window.__activeActionElement=null;window.__keyboardAction=false;if(!navigationButton)el.disabled=false;}});
function updateListSearch(input){if(input!==$('#search')||input.value===state.query)return;state.query=input.value;state.pageIndex=0;renderListItems();}
document.addEventListener('input',event=>{const el=event.target;if(el.hasAttribute('data-exam-review')&&state.current){const q=deckQuestions()[state.deckIndex];if(q)q.reviewNote=el.value;markDirty();}else if(el.dataset.field&&state.current){const key=el.dataset.field
 if(key==='_planned'){
   const planned=el.value===true
   $('#next-event').hidden=!planned
   if(!planned){state.current.dueAt='';state.current.reminderDone=false;renderEditor()}
   else return
 }else{
   updateField(key,readField(el))
   if((key==='dueAt'||key==='eventKind')&&state.current.reminderDone){state.current.reminderDone=false;renderEditor()}
 }
 markDirty();}else if(el.id==='search'&&!event.isComposing)updateListSearch(el);});
document.addEventListener('compositionend',event=>{if(event.target.id==='search')updateListSearch(event.target);});
document.addEventListener('change',async event=>{const el=event.target;try{if(el.id==='favorite-order'){state.favoriteSort=el.value;state.pageIndex=0;renderListItems();}else if(el.id==='list-filter'){state.filter=el.value;state.pageIndex=0;renderListItems();}else if(el.id==='backup-record'){const name=$('#backup-choice')?.value;const preview=await api('backupCatalog',{operation:'preview',name:state.backupName});$('#backup-content').textContent=preview.records[+el.value]?.content||'';}else if(el.id==='deck-filter'){await flush();state.deckFilter=el.value;state.deckIndex=0;state.answer=false;renderStudy();}else if(el.id==='import-level'){state.importLevel=+el.value;renderImportPreview();}else if(el.id==='fit-job'){state.fitJob=state.fitFavorites.find(j=>j.id===el.value)||{title:'目标岗位',company:'',description:''};$('#fit-description').value=state.fitJob.description;}}catch(e){toast(e.message,true);}});
let dragIndex=-1;document.addEventListener('dragstart',e=>{const s=e.target.closest('[data-section]');if(s)dragIndex=+s.dataset.section;});document.addEventListener('dragover',e=>{if(e.target.closest('[data-section]'))e.preventDefault();});document.addEventListener('drop',async e=>{const s=e.target.closest('[data-section]');if(!s||dragIndex<0)return;e.preventDefault();try{await flush();const [moved]=state.current.sections.splice(dragIndex,1);state.current.sections.splice(+s.dataset.section,0,moved);markDirty();renderEditor();}catch(err){toast(err.message,true);}dragIndex=-1;});
document.addEventListener('keydown',e=>{if(state.kind==='interviews'&&state.current&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();actions.question({delta:e.key==='ArrowRight'?1:-1}).catch(err=>toast(err.message,true));}});
let touchY=0;document.addEventListener('touchstart',e=>{touchY=e.touches[0]?.clientY||0;},{passive:true});document.addEventListener('touchend',e=>{if(state.kind!=='interviews'||!state.current||e.target.closest('button,select,textarea,input'))return;const delta=touchY-(e.changedTouches[0]?.clientY||touchY);if(Math.abs(delta)>110&&((delta>0&&innerHeight+scrollY>=document.body.scrollHeight-20)||(delta<0&&scrollY<10)))actions.question({delta:delta>0?1:-1}).catch(err=>toast(err.message,true));},{passive:true});
window.nativeEvent=async(name,value)=>{try{if(name==='error')toast(value,true);else if(name==='exportComplete')toast(value);else if(name==='backupImported'){toast('备份已导入，可在备份管理预览后恢复');}else if(name==='openReminder')await edit(value.kind||'schedule',value.id);else if(name==='autoSync'){state.boot.autoSyncStatus=value;state.boot.autoSyncAt=Date.now();if(state.page==='settings')renderSettings();toast(value);}else if(name==='updateAvailable'){state.androidUpdate=value.release;toast(value.message,true);if($('#update-result'))$('#update-result').textContent=value.message;}else if(name==='updateStatus'){if($('#update-result'))$('#update-result').textContent=value;}else if(name==='photo'&&state.kind==='resumes'&&state.current){state.current.photo=value;markDirty();renderEditor();}else if(name==='resumeImportStatus')toast(value);else if(name==='resumeDocument'){state.resumeImportDraft=value;await runPageTransition(()=>renderResumeImport(),'forward');}else if(name==='document'){state.imported=value;await runPageTransition(()=>renderImport(),'forward');}else if(name==='collected')toast('当前职位已保存到收藏');else if(name==='share'&&value){await edit('favorites');$('#capture-text').value=value;toast('已接收分享文本，点击解析后核对');}else if(name==='reminder')toast('日程提醒：'+value.title,true);}catch(e){toast(e.message,true);}};
window.appBack=async()=>{try{if($('#overlay').hidden&&$('job-workspace')?.closeDetail())return;clearTimeout(backPreviewTimer);$('#content').classList.remove('back-preview');$('#content').style.setProperty('--back-offset','0px');$('#content').style.setProperty('--back-scale','1');if(!$('#overlay').hidden){await dismissDialog?.();return;}if($('#resume-frame')&&state.preview)await returnFromPreview();else if($('#fit-results')&&state.current&&state.returnOrigin?.page!=='flow')await actions.returnEditor();else if(state.current)await returnToOrigin();else if(state.page==='flow'&&state.flowParent)await backToFavorites();else await navigate(state.page==='home'?'more':'home');}catch(e){toast(e.message,true);}};
addEventListener('error',e=>toast('页面错误：'+e.message,true));addEventListener('unhandledrejection',e=>toast(e.reason?.message||String(e.reason),true));
(async()=>{let session=null;try{session=JSON.parse(localStorage.getItem('resume-studio-session')||'null');}catch(e){}try{state.boot=await api('boot');setTheme(state.boot.settings);state.templates=await api('templates');await navigate('home');await restoreWorkspace(session);if(state.boot.reminderId)await edit(state.boot.reminderKind||'schedule',state.boot.reminderId);if(state.boot.share)await window.nativeEvent('share',state.boot.share);}catch(e){$('#content').innerHTML=title('打开未完成')+'<p>'+E(e.message)+'</p>';}})();

document.addEventListener('keydown',event=>{const target=event.target.closest?.('.list-primary[role=button]');if(!target||(event.key!=='Enter'&&event.key!==' '))return;event.preventDefault();target.click();});

// Keep field labels associated after any screen or dialog is replaced.
let fieldIdentity=0;
function associateFieldLabels(){document.querySelectorAll('label:not([for])').forEach(label=>{const field=label.nextElementSibling;if(field?.matches('input,select,textarea')){if(!field.id)field.id='field-'+(++fieldIdentity);label.htmlFor=field.id;}});}
new MutationObserver(associateFieldLabels).observe(document.body,{childList:true,subtree:true});associateFieldLabels();

// Keep details open during the closing animation; a second activation reverses from
// the current geometry instead of snapping or queueing a stale completion.
const resumeStackMotion=new WeakMap();
document.addEventListener('click',event=>{
 const summary=event.target.closest('.resume-stack > summary');if(!summary)return;
 event.preventDefault();const stack=summary.parentElement,options=stack.querySelector('.resume-options');
 const prior=resumeStackMotion.get(stack),opening=!(prior?prior.opening:stack.open),before=stack.getBoundingClientRect().height;
 const gsap=window.gsap,cards=[...options.children];
 const enabled=!!gsap&&document.body.classList.contains('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&event.detail!==0;
 if(!enabled){prior?.timeline.kill();gsap?.killTweensOf([stack,...cards]);stack.open=opening;stack.style.removeProperty('overflow');stack.style.removeProperty('height');cards.forEach(card=>gsap?.set(card,{clearProps:'opacity,transform'}));resumeStackMotion.delete(stack);summary.setAttribute('aria-expanded',String(opening));return;}
 prior?.timeline.kill();gsap.killTweensOf([stack,...cards]);
 stack.open=true;summary.setAttribute('aria-expanded',String(opening));
 const record={opening,timeline:null};resumeStackMotion.set(stack,record);stack.style.overflow='hidden';
 const timeline=gsap.timeline({defaults:{overwrite:'auto'}});record.timeline=timeline;
  timeline.fromTo(stack,{height:before},{height:opening?'auto':summary.getBoundingClientRect().height,duration:opening ? 0.28 : 0.19,ease:'power3.out',clearProps:'height'});
 if(opening){
  const distance=card=>Math.min(30,Math.max(10,card.offsetTop-options.offsetTop+12));
  timeline.fromTo(cards,{y:card=>-distance(card),opacity:0,scale:.985},{y:0,opacity:1,scale:1,duration:.2,ease:'power3.out',stagger:.028,clearProps:'transform,opacity'},0);
 }else{
  timeline.to(cards,{y:-7,opacity:0,duration:.12,ease:'power2.in',stagger:.012},0);
 }
 timeline.eventCallback('onComplete',()=>{if(resumeStackMotion.get(stack)!==record)return;if(!opening)stack.open=false;stack.style.removeProperty('overflow');gsap.set(cards,{clearProps:'transform,opacity'});resumeStackMotion.delete(stack);});
});
