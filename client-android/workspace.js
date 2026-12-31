import {createApp,h,ref,reactive,computed,nextTick} from 'vue'
import {MiuixButton,MiuixCard,MiuixInput,MiuixTabRow,MiuixSwitch,MiuixDropdownPreference,setThemeMode} from 'miuix-vue'
import {pool,greeting} from './matching.mjs'
import styles from './workspace.css'

const stages=['已打开','已投递','笔试中','面试中','已录用','已结束']
const button=(text,onClick,primary=false,attrs={})=>h(MiuixButton,{type:primary?'primary':'default',onClick,...attrs},()=>text)
const card=(key,children,style='')=>h(MiuixCard,{key,class:['flow-card',style]},()=>children)
const row=(...items)=>h('div',{class:'flow-row'},items)
const title=text=>h('strong',text)
const note=text=>h('div',{class:'flow-note'},text)
const model=(modelValue,update)=>({modelValue,'onUpdate:modelValue':update})
const dropdown=(title,items,index,update)=>h(MiuixDropdownPreference,{title,items,...model(index,update)})
const defaults=()=>({query:'',city:'',skills:'',exclude:'',source:'',fresh:false})
const coverage=j=>j.score===null?'待对照':j.score+'%'
// Identical requirement excerpts share one row. Keep every distinct resume citation.
function evidenceRows(hits){
  const groups=new Map()
  for(const {label,requirement,title,text} of hits){
    const key=JSON.stringify([requirement.title,requirement.text])
    if(!groups.has(key))groups.set(key,{requirement,proofs:new Map()})
    const {proofs}=groups.get(key),source=JSON.stringify([title,text])
    if(!proofs.has(source))proofs.set(source,{title,text,labels:[]})
    proofs.get(source).labels.push(label)
  }
  return [...groups.values()].map(({requirement,proofs})=>h('div',{class:'flow-evidence'},[
    h('div',[note(requirement.title),h('div',requirement.text)]),
    h('div',{class:'flow-proofs'},[...proofs.values()].map(proof=>h('div',[
      h('div',{class:'flow-source'},[h('b',proof.labels.join('、')),note(proof.title)]),h('div',proof.text)])))
  ]))
}
class JobWorkspace extends HTMLElement{
  reveal(selector){
    this.transition?.cancel()
    const el=this.querySelector(selector)
    if(!el?.animate||this.classList.contains('no-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    this.transition=el.animate([{opacity:.72,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
      {duration:160,easing:'cubic-bezier(.2,.7,.3,1)'})
  }
  show(data,action,dark){
    const prev=data.restore||(data.refresh?this.remember?.():null)
    this.transition?.cancel()
    this.app?.unmount()
    this.classList.toggle('no-motion',data.motionEnabled===false)
    this.classList.toggle('flow-dark',!!dark)
    setThemeMode(dark?'dark':'light')
    const sources=['全部来源',...new Set(data.favorites.map(j=>j.source).filter(Boolean))]
    const filters=reactive(defaults()),expanded=ref(window.innerWidth>=720)
    const tab=ref(0),index=ref(0),stage=ref(''),limit=ref(12),draft=ref(''),feedback=ref('')
    const resume=computed(()=>data.resumes[index.value])
    const jobs=computed(()=>pool(data,resume.value,filters))
    const apps=data.applications
    const boardQuery=ref(prev?.boardQuery||'')
    const selected=ref(null),agendaId=ref(prev?.agendaId||null)
    tab.value=prev?.tab??(data.board?1:0)
    if(prev){
      index.value=Math.max(0,data.resumes.findIndex(r=>r.id===prev.resumeId))
      Object.assign(filters,prev.filters)
      stage.value=prev.stage
      expanded.value=prev.expanded
      limit.value=prev.limit
    }
    const field=(key,label)=>h(MiuixInput,{label,...model(filters[key],v=>{filters[key]=v;limit.value=12})})
    // Keep edited drafts scoped to a job and resume for the life of this workspace.
    const drafts=new Map(prev?.drafts||[])
    const draftKey=()=>JSON.stringify([selected.value?.id,resume.value?.id])
    const changeDraft=value=>{draft.value=value;drafts.set(draftKey(),value);feedback.value=''}
    const changeResume=value=>{
      index.value=value
      const job=selected.value
      if(!job)return
      selected.value=pool({...data,favorites:[job]},resume.value,{skills:filters.skills})[0]
      draft.value=drafts.get(draftKey())??greeting(selected.value,resume.value)
      feedback.value=''
      nextTick(()=>this.reveal('.flow-analysis'))
    }
    let scroll=0
    const inspect=job=>{
      scroll=window.scrollY
      selected.value=job
      draft.value=drafts.get(draftKey())??greeting(job,resume.value)
      feedback.value=''
      nextTick(()=>{
        window.scrollTo(0,0)
        if(!this.isConnected)return
        this.querySelector('.flow h2')?.focus({preventScroll:true})
        this.reveal('.flow-overview')
      })
    }
    const close=()=>{
      const id=selected.value.id
      selected.value=null
      nextTick(()=>{
        window.scrollTo(0,scroll)
        const target=[...this.querySelectorAll('[data-job]')].find(el=>el.dataset.job===id)
        const control=target||this.querySelector('[role="tab"]')
        control?.focus({preventScroll:true})
        if(target)this.reveal('[data-job]:focus')
      })
    }
    this.closeDetail=()=>{if(!selected.value||data.fromFavorite)return false;close();return true}
    this.remember=()=>({tab:tab.value,agendaId:agendaId.value,stage:stage.value,boardQuery:boardQuery.value,filters:{...filters},expanded:expanded.value,limit:limit.value,resumeId:resume.value?.id,job:selected.value?.id,drafts:[...drafts],scroll,position:window.scrollY})
    const focus=prev?prev.job:data.focusJob
    if(focus){
      // A saved application can remove its job from “未记录”. Restore its detail
      // independently of the filtered/deduplicated list, without changing that list.
      const favorite=data.favorites.find(j=>j.id===focus)
      const match=favorite&&pool({...data,favorites:[favorite]},resume.value,{skills:filters.skills})[0]
      if(match){
        inspect(match)
        if(prev)scroll=prev.scroll
      }
    }
    const record=j=>j.application?action('application',j.application.id):action('record',j.id,resume.value?.id)
    const copy=async()=>{
      if(!draft.value.trim())return
      const source=draftKey()
      try{await navigator.clipboard.writeText(draft.value);if(draftKey()===source)feedback.value='已复制，请在发送前核对内容'}
      catch{
        const el=this.querySelector('textarea')
        if(!el||source!==draftKey())return
        el.focus();el.select()
        let copied=false
        try{copied=document.execCommand('copy')}catch{}
        feedback.value=copied?'已复制':'已选中文字，请手动复制'
      }
    }
    const detail=j=>[
      row(button(data.fromFavorite?'‹ 返回收藏':'‹ 返回列表',data.fromFavorite?()=>action('returnFavorite'):close),button('编辑收藏',()=>action('favorite',j.id))),
      card('detail',[
        h('h2',{tabindex:-1},j.title||'未命名职位'),
        note([j.company,j.location,j.salary,j.source].filter(Boolean).join(' · ')),
        row(h('strong',{class:'flow-score'},'技能词覆盖率 · '+coverage(j)),h('span',{class:'flow-status'},j.status)),
        j.score!==null&&h('div',{class:'flow-track','aria-hidden':true},h('span',{style:{width:j.score+'%'}})),
        data.resumes.length>1?dropdown('对照简历',data.resumes.map(r=>r.title),index.value,changeResume):
          note(resume.value?'当前对照 · '+resume.value.title:'尚未选择简历'),
        h('div',{class:'flow-actions'},[
          resume.value?button('制作岗位版简历',()=>action('tailor',j.id,resume.value.id)):button('选择模板',()=>action('templates')),
          button(j.application?'跟进投递':'记录投递',()=>record(j),true)])
      ],'flow-overview'),
      card('proof',[
        h('div',{'aria-live':'polite'},title(!resume.value?'请先创建简历':j.score===null?'未识别到技能词':
          '已提及 '+j.hits.length+' / '+(j.hits.length+j.gaps.length)+' 个技能词')),
        note(!resume.value?'选择模板填写简历后，可以在此核对岗位要求。':j.score===null?'可在岗位优选的筛选中补充技能词。':'仅核对文字，不判断熟练度或否定语义。'),
        ...evidenceRows(j.hits),
        j.score!==null&&(j.gaps.length?h('details',{key:resume.value.id},[
          h('summary','简历未提及 · '+j.missing.join('、')),
          ...j.gaps.map(g=>h('p',[title(g.label+' · '+g.requirement.title),h('br'),g.requirement.text]))]):
          note('已提及全部识别到的技能词'))
      ],'flow-analysis'),
      card('draft',[title('招呼语草稿'),h(MiuixInput,{singleLine:false,'aria-label':'招呼语草稿',...model(draft.value,changeDraft)}),
        row(button('复制招呼语',copy,true,{disabled:!draft.value.trim()}),
          h('span',{class:'flow-note',role:'status'},feedback.value||'仅在本机生成，不会自动发送'))]),
      card('description',[title('职位描述'),h('div',{style:'white-space:pre-wrap'},j.description||'暂无描述')])]
    const candidates=()=>[
      card('filters',[
        row(title('筛选收藏'),button(expanded.value?'收起筛选':'更多筛选',()=>expanded.value=!expanded.value)),
        h('div',{class:'flow-fields'},[
          resume.value?dropdown('对照简历',data.resumes.map(r=>r.title),index.value,changeResume):button('创建简历',()=>action('templates')),
          expanded.value&&dropdown('职位来源',sources,Math.max(0,sources.indexOf(filters.source)),v=>filters.source=v?sources[v]:''),
          field('query','包含词（空格分隔）'),expanded.value&&field('city','城市'),expanded.value&&field('exclude','排除词 / 公司'),expanded.value&&field('skills','补充技能词（空格分隔）')]),
        Object.values(filters).some(Boolean)&&button('清空筛选',()=>Object.assign(filters,defaults())),
        row('仅显示未记录投递的职位',h(MiuixSwitch,{'aria-label':'仅未记录',...model(filters.fresh,v=>filters.fresh=v)}))]),
      row(title('候选职位 · '+jobs.value.length),button('管理收藏',()=>action('favorites'))),
      note('按链接去重，按简历中提及的岗位技能词占比排序。结果仅供核对。'),
      h('div',{class:'flow-results'},jobs.value.slice(0,limit.value).map(j=>card('job'+j.id,[
        row(title(j.title||'未命名职位'),h('b',coverage(j))),
        note([j.company,j.location,j.salary,j.source].filter(Boolean).join(' · ')),
        row(h('span',{class:'flow-status'},j.status),button('查看对照',()=>inspect(j),true,{'data-job':j.id}))]))),
      !jobs.value.length&&card('empty',[title(data.favorites.length?'没有符合筛选条件的职位':'还没有收藏职位'),
        note(data.favorites.length?'试试移除城市、关键词或投递状态限制。':'收藏感兴趣的职位后，在这里对照简历。'),
        !!data.favorites.length&&button('重置全部条件',()=>Object.assign(filters,defaults()))],'flow-empty'),
      jobs.value.length>limit.value&&button('显示更多',()=>limit.value+=12)]
    function agenda(a){
      const linked=data.schedule.filter(event=>event.applicationId===a.id)
        .sort((a,b)=>Number(a.completed)-Number(b.completed)||Date.parse(a.startAt)-Date.parse(b.startAt))
      return h('div',{class:'flow-agenda'},[
        row(title('关联日程 · '+linked.length),button('新增日程',()=>action('newEvent',a.id))),
        ...linked.map(e=>row(note((e.completed?'已完成 · ':'')+new Date(e.startAt).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:e.allDay?undefined:'short'})+' · '+e.title),button('详情',()=>action('event',e.id)))),
        !linked.length&&note('还没有独立日程。可以在这里为这条投递安排面试或跟进。')
      ])
    }
    function board(){
      const query=boardQuery.value.trim().toLowerCase()
      const rows=apps.filter(a=>(!stage.value||a.status===stage.value)&&
        [a.title,a.company,a.resumeTitle].some(text=>(text||'').toLowerCase().includes(query)))
      return [card('counts',[row(title('投递记录 · '+(query||stage.value?rows.length+' / ':'')+apps.length),button('管理投递',()=>action('applications'))),
        h(MiuixInput,{label:'搜索公司、岗位或投递简历',...model(boardQuery.value,v=>{boardQuery.value=v;limit.value=12})}),
        h('div',{class:'flow-stages'},stages.map(s=>button(s+' '+apps.filter(a=>a.status===s).length,()=>{stage.value=stage.value===s?'':s;limit.value=12},stage.value===s,{'aria-pressed':stage.value===s})))]),
        ...rows.slice(0,limit.value).map(a=>card('app'+a.id,[title([a.title,a.company].filter(Boolean).join(' · ')),note([a.resumeTitle,a.deadlineAt&&'截止 '+new Date(a.deadlineAt).toLocaleDateString()].filter(Boolean).join('　')),(data.desktop||data.mobile)&&a.dueAt&&!a.reminderDone&&!["已结束","已录用"].includes(a.status)&&note((new Date(a.dueAt)<new Date()?'已到期 · ':'下一步 · ')+(a.eventKind||'跟进')+' '+new Date(a.dueAt).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:'short'})),row(a.status,data.mobile?button(agendaId.value===a.id?'收起日程':'关联日程',()=>agendaId.value=agendaId.value===a.id?null:a.id):data.desktop&&button('关联日程',()=>action('agenda',a.id)),button('跟进记录',()=>action('application',a.id))),data.mobile&&agendaId.value===a.id&&agenda(a)])),
        !rows.length&&h('div',{role:'status',class:'flow-empty'},[
          note(stage.value||query?'未找到符合条件的投递。':'还没有投递记录，可从岗位优选中添加。'),
          (stage.value||query)?button('显示全部投递',()=>{stage.value='';boardQuery.value=''}):button('查看岗位优选',()=>tab.value=0)]),
        rows.length>limit.value&&button('显示更多',()=>limit.value+=12)]
    }
    this.app=createApp({render:()=>h('div',{class:'flow'},selected.value?detail(selected.value):[
      h(MiuixTabRow,{tabs:['岗位优选','投递看板'],...model(tab.value,v=>{tab.value=v;limit.value=12;nextTick(()=>this.reveal('.flow-card'))})}),
      ...(tab.value?board():candidates()),button('查找职位',()=>action('jobs'))])})
    this.app.mount(this)
    if(prev)nextTick(()=>window.scrollTo(0,prev.position))
  }
  disconnectedCallback(){this.transition?.cancel();this.app?.unmount()}
}
customElements.define('job-workspace',JobWorkspace)
const css=document.createElement('style')
css.textContent=styles
document.head.append(css)
if(window.chrome?.webview&&document.querySelector('job-workspace')){
  window.chrome.webview.addEventListener('message',({data})=>document.querySelector('job-workspace').show(data,(action,id,resumeId)=>window.chrome.webview.postMessage({action,id,resumeId}),data.dark))
  window.chrome.webview.postMessage({action:'ready'})
}
