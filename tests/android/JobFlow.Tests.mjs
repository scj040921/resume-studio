import assert from 'node:assert/strict'
import {evidence, pool, greeting, linked} from '../../client-android/matching.mjs'

const resume = {profile:{name:'小林'},sections:[
  {title:'实习',content:'负责 JavaScript、C++ 及 Linux 开发。'},
  {title:'隐藏',content:'Java Docker',visible:false}
]}
const job = {id:'a',title:'应用开发',description:'JavaScript C++ Docker Linux',company:'示例',source:'平台',url:'https://example.org/a',location:'苏州'}
const fit = evidence(job,resume)
assert.equal(fit.score,75)
assert.deepEqual(fit.missing,['Docker'])
assert.deepEqual(fit.hits.map(h=>h.label).sort(),['C++','JavaScript','Linux'])
assert.equal(evidence(job,null).score,null)
assert.equal(evidence({title:'未知'},resume).score,null)
assert.equal(evidence({title:'实习岗位'},resume,'实习').score,0)
assert.equal(evidence({title:'应用开发'},resume,'开发').score,100)
assert.equal(evidence({title:'C#'},resume).score,0)
// The first substring is not the standalone skill. Both excerpts must show the real hit.
const prefix='JavaScript'+'开发'.repeat(80)
const proof=evidence({title:'Docker',description:prefix+'需要 Java 经验'},{
  profile:{summary:prefix+'维护 JAVA 服务'},
  sections:[{title:'附件',content:'![图片](resume-image:docker)'}]
})
const java=proof.hits.find(h=>h.label==='Java')
assert.ok(java.text.includes('JAVA 服务')&&!java.text.includes('JavaScript'))
assert.equal(java.title,'个人简介')
assert.ok(java.requirement.text.includes('需要 Java 经验'))
assert.deepEqual(proof.gaps,[{label:'Docker',requirement:{title:'职位名称',text:'Docker'}}])
assert.equal(proof.score,67)
assert.equal(evidence({title:'C++ C# .NET'},{sections:[{content:'C++ / C# / .NET'}]}).score,100)
assert.equal(evidence({title:'Java'},{sections:[{content:'JavaScript'}]}).score,0)
assert.equal(evidence({title:'C++'},{sections:[{content:'C++'}]},'c++ C++').hits.length,1)
const markerCase=evidence({title:'Java Git'},{sections:[
  {title:'项目',content:prefix+'维护 Java 服务\n![图片](resume-image:git)'}
]})
assert.equal(markerCase.score,50)
assert.deepEqual(markerCase.missing,['Git'])
assert.ok(markerCase.hits[0].text.includes('维护 Java 服务'))
const sameSkill={favorites:[{id:'first',title:'Java'},{id:'second',description:'Java'}],applications:[]}
assert.deepEqual(pool(sameSkill,{profile:{summary:'Java'}},{}).map(j=>j.score),[100,100])
assert.deepEqual(pool(sameSkill,resume,{}).map(j=>j.score),[0,0])
const draft=greeting({...job,...fit},resume)
assert.ok(draft.includes('小林')&&draft.includes('Linux')&&!draft.includes('Docker'))
const app={id:'b',status:'笔试中',jobId:'a'}
const data={favorites:[job,{...job,id:'dup'},{id:'c',title:'销售'}],applications:[app]}
assert.equal(pool(data,resume,{}).length,2)
assert.equal(pool(data,resume,{query:'示例 开发',city:'苏州',source:'平台'})[0].status,'笔试中')
assert.equal(pool(data,resume,{exclude:'示例'})[0].id,'c')
assert.equal(pool(data,resume,{fresh:true}).length,1)
assert.equal(linked(job,[{url:job.url,id:'b'}]).id,'b')
assert.equal(linked({id:'x'},[{id:'b'}]),undefined)
console.log('PASS JobFlow evidence, visibility, filters, deduplication, draft and application linking')
