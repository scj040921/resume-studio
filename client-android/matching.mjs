const dictionary = 'Java JavaScript TypeScript Python Go Rust Kotlin Swift SQL MySQL Redis C C++ C# .NET React Vue Angular Spring SpringBoot Docker Kubernetes Linux Git Android iOS HTML CSS Node.js Figma CAD Excel Word PPT Photoshop AI 大模型 嵌入式 单片机 测试 自动化 电路设计 数据分析 项目管理 产品设计 交互设计 用户研究 用户运营 新媒体 电商运营 市场营销 客户开发 财务分析 英语 日语'.split(' ')
const words = text => (text || '').trim().split(/[\s，,；;、]+/).filter(Boolean)
const lower = x => (x || '').toLowerCase().trim()
// Keep the offset of the actual match. indexOf('java') could point to an earlier 'JavaScript'.
function matcher(token) {
  const escaped=token.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')
  const literal=/[^\x00-\x7f]/.test(token)
  return new RegExp(literal?'()'+escaped:'(^|[^a-z0-9])'+escaped+'(?![a-z0-9+#])','i')
}
const builtins=dictionary.map(label=>[lower(label),{label,rx:matcher(label)}])
function lines(text) {
  return (text||'').split(/[\r\n。]/).map(l=>l.trim()).filter(l=>l&&!/^!\[[^\]]*\]\(resume-image:[^)]+\)$/.test(l))
}
function excerpt(sources,rx) {
  for(const [title,rows] of sources) {
    for(const line of rows) {
      const match=rx.exec(line)
      if(!match) continue
      const start=Math.max(0,match.index+match[1].length-32)
      const end=Math.max(start+100,match.index+match[0].length)
      return {title,text:(start?'…':'')+line.slice(start,end)+(end<line.length?'…':'')}
    }
  }
}
function comparison(resume,extra) {
  const skills=new Map(builtins)
  for(const label of words(extra)) skills.set(lower(label),{label,rx:matcher(label)})
  const sources=[['个人简介',lines(resume?.profile?.summary)],...(resume?.sections||[])
    .filter(s=>s.visible!==false).map(s=>[s.title,lines(s.content)])]
  // Reuse each resume lookup across the current list only, including misses.
  const cache=new Map()
  return job=>{
    const jd=[['职位名称',lines(job.title)],['职位描述',lines(job.description)]]
    const hits=[],gaps=[]
    for(const {label,rx} of skills.values()) {
      const requirement=excerpt(jd,rx)
      if(!requirement) continue
      if(!cache.has(label)) cache.set(label,excerpt(sources,rx))
      const proof=cache.get(label)
      if(proof) hits.push({label,requirement,...proof})
      else gaps.push({label,requirement})
    }
    const total=hits.length+gaps.length
    return {hits,gaps,missing:gaps.map(g=>g.label),score:resume&&total?Math.round(100*hits.length/total):null}
  }
}
export function evidence(job,resume,extra='') {
  return comparison(resume,extra)(job)
}
export function linked(job, apps) {
  return apps.find(a=>job.id&&a.jobId===job.id) || apps.find(a=>a.url&&(a.url===job.canonicalUrl||a.url===job.url))
}
export function pool(data, resume, filters) {
  const rows=[], seen=new Set(), compare=comparison(resume,filters.skills)
  for(const job of data.favorites){
    const url=job.canonicalUrl||job.url
    if(url&&seen.has(url)) continue
    if(url) seen.add(url)
    const text=lower([job.title,job.company,job.description,job.tags].join(' '))
    if(!words(filters.query).every(w=>text.includes(lower(w))) ||
      words(filters.exclude).some(w=>text.includes(lower(w))) ||
      !lower(job.location).includes(lower(filters.city)) ||
      filters.source&&job.source!==filters.source) continue
    const application=linked(job,data.applications)
    if(filters.fresh&&application) continue
    const fit=compare(job)
    rows.push({...job,...fit,application,status:application?.status||'未记录'})
  }
  return rows.sort((a,b)=>(b.score??-1)-(a.score??-1))
}
export function greeting(job,resume){
  const name=resume?.profile?.name
  const skills=job.hits.map(h=>h.label).slice(0,3).join('、')
  return '您好！'+(name?'我是'+name+'，':'')+'我对'+(job.company||'贵公司')+'的「'+job.title+'」岗位很感兴趣。'+(skills?'我的简历中有关于'+skills+'的内容，希望能结合岗位要求和您进一步交流。':'想进一步了解团队的工作内容和岗位要求。')+'方便发一份简历给您吗？'
}
