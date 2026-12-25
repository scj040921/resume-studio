const dictionary = 'Java JavaScript TypeScript Python Go Rust Kotlin Swift SQL MySQL Redis C C++ C# .NET React Vue Angular Spring SpringBoot Docker Kubernetes Linux Git Android iOS HTML CSS Node.js Figma CAD Excel Word PPT Photoshop AI 大模型 嵌入式 单片机 测试 自动化 电路设计 数据分析 项目管理 产品设计 交互设计 用户研究 用户运营 新媒体 电商运营 市场营销 客户开发 财务分析 英语 日语'.split(' ')
const words = text => (text || '').trim().split(/[\s，,；;、]+/).filter(Boolean)
const lower = x => (x || '').toLowerCase().trim()
function includes(text, token) {
  if (/[^\x00-\x7f]/.test(token)) return lower(text).includes(lower(token))
  const escaped = token.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')
  return new RegExp('(?:^|[^a-z0-9])'+escaped+'(?![a-z0-9+#])','i').test(text)
}
export function evidence(job, resume, extra='') {
  const jd = [job.title,job.description].join('\n')
  const skills = new Map([...dictionary,...words(extra)].map(s=>[lower(s),s]))
  const sources = [['个人简介',resume?.profile?.summary],...(resume?.sections||[]).filter(s=>s.visible!==false).map(s=>[s.title,s.content])]
  const hits=[], missing=[]
  for (const [skill,label] of skills) {
    if (!includes(jd,skill)) continue
    let found=false
    for(const [title,content] of sources) {
      const line=(content||'').split(/\n|。/).find(l=>includes(l,skill))
      if(!line) continue
      const start=Math.max(0,lower(line).indexOf(skill)-32)
      hits.push({label,title,text:line.trim().slice(start,start+100)})
      found=true
      break
    }
    if (!found) missing.push(label)
  }
  const total=hits.length+missing.length
  return {hits,missing,score:resume&&total?Math.round(100*hits.length/total):null}
}
export function linked(job, apps) {
  return apps.find(a=>job.id&&a.jobId===job.id) || apps.find(a=>a.url&&(a.url===job.canonicalUrl||a.url===job.url))
}
export function pool(data, resume, filters) {
  const rows=[], seen=new Set()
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
    const fit=evidence(job,resume,filters.skills)
    rows.push({...job,...fit,application,status:application?.status||'未记录'})
  }
  return rows.sort((a,b)=>(b.score??-1)-(a.score??-1))
}
export function greeting(job,resume){
  const name=resume?.profile?.name
  const skills=job.hits.map(h=>h.label).slice(0,3).join('、')
  return '您好！'+(name?'我是'+name+'，':'')+'我对'+(job.company||'贵公司')+'的「'+job.title+'」岗位很感兴趣。'+(skills?'我的简历中有关于'+skills+'的内容，希望能结合岗位要求和您进一步交流。':'想进一步了解团队的工作内容和岗位要求。')+'方便发一份简历给您吗？'
}
