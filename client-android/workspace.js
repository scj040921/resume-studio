import {createApp,h,ref,reactive,computed,nextTick} from 'vue'
import {MiuixButton,MiuixCard,MiuixInput,MiuixTabRow,MiuixSwitch,MiuixDropdownPreference,setThemeMode} from 'miuix-vue'
import {pool,greeting} from './matching.mjs'
import styles from './workspace.css'

const stages=['已打开','已投递','笔试中','面试中','已录用','已结束']
const button=(text,onClick,primary=false)=>h(MiuixButton,{type:primary?'primary':'default',onClick},()=>text)
const card=(key,children)=>h(MiuixCard,{key,class:'flow-card'},()=>children)
const row=(...items)=>h('div',{class:'flow-row'},items)
const title=text=>h('strong',text)
const note=text=>h('div',{class:'flow-note'},text)
const model=(modelValue,update)=>({modelValue,'onUpdate:modelValue':update})
const dropdown=(title,items,index,update)=>h(MiuixDropdownPreference,{title,items,...model(index,update)})
const defaults=()=>({query:'',city:'',skills:'',exclude:'',source:'',fresh:false})
const coverage=j=>j.score===null?'待对照':j.score+'%'
class JobWorkspace extends HTMLElement{
  show(data,action,dark){
    const prev=data.restore||(data.refresh?this.remember?.():null)
    this.app?.unmount()
    setThemeMode(dark?'dark':'light')
    const sources=['全部来源',...new Set(data.favorites.map(j=>j.source).filter(Boolean))]
    const filters=reactive(defaults()),expanded=ref(window.innerWidth>=720)
    const tab=ref(0),index=ref(0),stage=ref(''),limit=ref(12),draft=ref(''),feedback=ref('')
    const resume=computed(()=>data.resumes[index.value])
    const jobs=computed(()=>pool(data,resume.value,filters))
    const apps=data.applications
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
    let scroll=0
    function inspect(job){
      scroll=window.scrollY
      draft.value=greeting(job,resume.value)
      selected.value=job
      feedback.value=''
      nextTick(()=>window.scrollTo(0,0))
    }
    function close(){selected.value=null;nextTick(()=>window.scrollTo(0,scroll))}
    this.closeDetail=()=>{if(!selected.value||data.fromFavorite)return false;close();return true}
    this.remember=()=>({tab:tab.value,agendaId:agendaId.value,stage:stage.value,filters:{...filters},expanded:expanded.value,limit:limit.value,resumeId:resume.value?.id,job:selected.value?.id,draft:draft.value,scroll,position:window.scrollY})
    const focus=prev?prev.job:data.focusJob
    if(focus){
      const match=jobs.value.find(j=>j.id===focus)
      if(match){
        inspect(match)
        if(prev){draft.value=prev.draft;scroll=prev.scroll}
      }
    }
    const record=j=>j.application?action('application',j.application.id):action('record',j.id,resume.value?.id)
    const copy=async()=>{
      try{await navigator.clipboard.writeText(draft.value);feedback.value='已复制，请在发送前核对内容'}
      catch{const el=this.querySelector('textarea');el.focus();el.select();feedback.value=document.execCommand('copy')?'已复制':'请长按选中文字复制'}
    }
    const detail=j=>[
      row(button(data.fromFavorite?'‹ 返回收藏':'‹ 返回列表',data.fromFavorite?()=>action('returnFavorite'):close),button('编辑收藏',()=>action('favorite',j.id))),
      card('detail',[h('h2',j.title),note([j.company,j.location,j.salary,j.source,j.status].filter(Boolean).join(' · ')),
        row(title('技能词覆盖率 · '+coverage(j)),button(j.application?'跟进投递':'记录投递',()=>record(j),true)),
        (data.desktop||data.mobile)&&row(note(resume.value?'当前对照 · '+resume.value.title:'尚未选择简历'),resume.value?button('制作岗位版简历',()=>action('tailor',j.id,resume.value.id)):button('选择模板',()=>action('templates'))),
        ...j.hits.map(hit=>h('div',{class:'flow-evidence'},[title(hit.label+' · '+hit.title),h('div',hit.text)])),
        note(!resume.value?'请先创建简历':j.score===null?'未识别到技能，请在筛选中补充技能词。':j.missing.length?'简历未提及 · '+j.missing.join('、'):'已提及全部识别到的技能词')]),
      card('draft',[title('招呼语草稿'),h(MiuixInput,{singleLine:false,...model(draft.value,v=>{draft.value=v;feedback.value=''})}),row(button('复制招呼语',copy,true),note(feedback.value||'仅在本机生成，不会自动发送'))]),
      card('description',[title('职位描述'),h('div',{style:'white-space:pre-wrap'},j.description||'暂无描述')])]
    const candidates=()=>[
      card('filters',[
        row(title('筛选收藏'),button(expanded.value?'收起筛选':'更多筛选',()=>expanded.value=!expanded.value)),
        h('div',{class:'flow-fields'},[
          resume.value?dropdown('对照简历',data.resumes.map(r=>r.title),index.value,v=>index.value=v):button('创建简历',()=>action('templates')),
          expanded.value&&dropdown('职位来源',sources,Math.max(0,sources.indexOf(filters.source)),v=>filters.source=v?sources[v]:''),
          field('query','包含词（空格分隔）'),expanded.value&&field('city','城市'),expanded.value&&field('exclude','排除词 / 公司'),expanded.value&&field('skills','补充技能词（空格分隔）')]),
        Object.values(filters).some(Boolean)&&button('清空筛选',()=>Object.assign(filters,defaults())),
        row('仅显示未记录投递的职位',h(MiuixSwitch,{'aria-label':'仅未记录',...model(filters.fresh,v=>filters.fresh=v)}))]),
      row(title('候选职位 · '+jobs.value.length),button('管理收藏',()=>action('favorites'))),
      note('按链接去重，按简历中提及的岗位技能词占比排序。结果仅供核对。'),
      ...jobs.value.slice(0,limit.value).map(j=>card('job'+j.id,[
        row(title(j.title||'未命名职位'),h('b',coverage(j))),
        note([j.company,j.location,j.salary,j.source].filter(Boolean).join(' · ')),
        row(j.status,button('查看对照',()=>inspect(j),true))])),
      !jobs.value.length&&note(data.favorites.length?'暂无符合条件的职位，请调整筛选。':'先收藏感兴趣的职位，再来对照简历。'),
      jobs.value.length>limit.value&&button('显示更多',()=>limit.value+=12)]
    function agenda(a){
      const linked=data.schedule.filter(event=>event.applicationId===a.id)
        .sort((a,b)=>Number(a.completed)-Number(b.completed)||Date.parse(a.startAt)-Date.parse(b.startAt))
      return card('agenda'+a.id,[
        row(title('关联日程 · '+linked.length),button('新增日程',()=>action('newEvent',a.id))),
        ...linked.map(e=>row(note((e.completed?'已完成 · ':'')+new Date(e.startAt).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:e.allDay?undefined:'short'})+' · '+e.title),button('详情',()=>action('event',e.id)))),
        !linked.length&&note('还没有独立日程。可以在这里为这条投递安排面试或跟进。')
      ])
    }
    function board(){
      const rows=apps.filter(a=>!stage.value||a.status===stage.value)
      return [card('counts',[row(title('投递记录 · '+apps.length),button('管理投递',()=>action('applications'))),
        h('div',{class:'flow-stages'},stages.map(s=>button(s+' '+apps.filter(a=>a.status===s).length,()=>{stage.value=stage.value===s?'':s;limit.value=12},stage.value===s)))]),
        ...rows.slice(0,limit.value).map(a=>card('app'+a.id,[title([a.title,a.company].filter(Boolean).join(' · ')),note([a.resumeTitle,a.deadlineAt&&'截止 '+new Date(a.deadlineAt).toLocaleDateString()].filter(Boolean).join('　')),(data.desktop||data.mobile)&&a.dueAt&&!a.reminderDone&&!["已结束","已录用"].includes(a.status)&&note((new Date(a.dueAt)<new Date()?'已到期 · ':'下一步 · ')+(a.eventKind||'跟进')+' '+new Date(a.dueAt).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:'short'})),row(a.status,data.mobile?button(agendaId.value===a.id?'收起日程':'关联日程',()=>agendaId.value=agendaId.value===a.id?null:a.id):data.desktop&&button('关联日程',()=>action('agenda',a.id)),button('跟进记录',()=>action('application',a.id))),data.mobile&&agendaId.value===a.id&&agenda(a)])),
        !rows.length&&note(stage.value?'这个阶段暂无记录，再次点击阶段可查看全部。':'还没有投递记录，可从岗位优选中添加。'),
        rows.length>limit.value&&button('显示更多',()=>limit.value+=12)]
    }
    this.app=createApp({render:()=>h('div',{class:'flow'},selected.value?detail(selected.value):[
      h(MiuixTabRow,{tabs:['岗位优选','投递看板'],...model(tab.value,v=>{tab.value=v;limit.value=12})}),
      ...(tab.value?board():candidates()),button('查找职位',()=>action('jobs'))])})
    this.app.mount(this)
    if(prev)nextTick(()=>window.scrollTo(0,prev.position))
  }
  disconnectedCallback(){this.app?.unmount()}
}
customElements.define('job-workspace',JobWorkspace)
const css=document.createElement('style')
css.textContent=styles
document.head.append(css)
if(window.chrome?.webview&&document.querySelector('job-workspace')){
  window.chrome.webview.addEventListener('message',({data})=>document.querySelector('job-workspace').show(data,(action,id,resumeId)=>window.chrome.webview.postMessage({action,id,resumeId}),data.dark))
  window.chrome.webview.postMessage({action:'ready'})
}
