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
