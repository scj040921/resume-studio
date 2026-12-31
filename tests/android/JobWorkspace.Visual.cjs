'use strict'
// Exercise both production HTML shells, including the bundled font. No network or account data.
const {chromium}=require('playwright')
const {mkdirSync}=require('node:fs')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const out=process.argv[2]||'artifacts/jobflow/visual'
mkdirSync(out,{recursive:true})
const sample={
  resumes:[{id:'r',title:'校招 · 软件开发',profile:{name:'林同学',summary:'熟悉 Java 与 SQL，参与社团报名系统开发。'},sections:[{title:'项目经历',content:'使用 Redis 缓存课程列表，编写接口测试。'}]},{id:'r2',title:'运维方向',profile:{name:'林同学',summary:'熟悉 Docker'},sections:[]}],
  favorites:[
    {id:'j',title:'后端开发工程师',company:'示例科技',location:'杭州',salary:'12–18K',source:'校招',description:'熟悉 Java 和 SQL，了解 Redis、Docker。参与业务系统的设计与开发。'},
    {id:'k',title:'软件测试实习生',company:'示例软件',location:'上海',source:'官网',description:'掌握 Python 和自动化测试，能编写 SQL。'},
    {id:'l',title:'产品助理',company:'示例网络',location:'深圳',source:'校招',description:'负责用户访谈。'}],
  applications:[{id:'a',jobId:'k',title:'软件测试实习生',company:'示例软件',resumeTitle:'校招 · 软件开发',status:'面试中'}],
  schedule:[{id:'e',applicationId:'a',title:'技术面试',startAt:'2027-03-09T09:00:00+08:00',completed:false}]
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 const errors=[]
 try{
  for(const [platform,width,dark] of [['desktop',1024,false],['narrow',540,true],['android',390,true],['compact',320,false]]){
   const desktop=['desktop','narrow'].includes(platform)
   const p=await browser.newPage({viewport:{width,height:850},timezoneId:'Asia/Shanghai',reducedMotion:platform==='compact'?'reduce':'no-preference'})
   p.setDefaultTimeout(5000)
   p.on('pageerror',err=>{console.error(err.message);errors.push(err.message)})
   await p.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname
    if(path.endsWith('MiSans-Regular.ttf'))return route.fulfill({path:resolve('client-winui/Assets/Fonts/MiSans-Regular.ttf'),headers:{'Access-Control-Allow-Origin':'*'}})
    if(path.endsWith('/vendor.js'))return route.fulfill({path:resolve('artifacts/android-build/assets/vendor.js')})
    if(path==='/index.html'&&desktop)return route.fulfill({path:resolve('client-winui/Assets/Miuix/index.html')})
    if(['/index.html','/app.css','/app.js','/hallmark-workbench.css'].includes(path))return route.fulfill({path:resolve('client-android/assets'+path)})
    return route.abort()
   })
   await p.addInitScript(({desktop,dark,sample})=>{
    window.effects=[]
    const animate=Element.prototype.animate
    Element.prototype.animate=function(frames,options){
      const a=animate.call(this,frames,options)
      if(this.closest('job-workspace'))window.effects.push(a)
      return a
    }
    if(desktop){
     window.chrome??={}
     window.chrome.webview={addEventListener:(_,fn)=>window.publish=data=>fn({data}),
      postMessage:msg=>{if(msg.action==='ready')window.publish({...sample,desktop,dark});else window.message=msg}}
    }else{
     window.ResumeNative={post(id,method,json){
      const {kind}=JSON.parse(json)
      const value=method==='boot'?{settings:{theme:dark?'dark':'light',motionEnabled:true}}:method==='list'?sample[kind]||[]:true
      window.nativeReply(id,{ok:true,value})
     }}
    }
   },{desktop,dark,sample})
   await p.goto('https://offline.test/index.html')
   if(desktop&&dark)await p.evaluate(()=>document.body.style.backgroundColor='#1b1e21')
   const click=t=>p.getByText(t,{exact:true}).first().click()
   async function capture(screen){
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(400)
    const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
    assert.ok(overflow<=1,platform+' '+screen+' overflows by '+overflow)
    if(screen==='detail'){
     const checks=await p.evaluate(()=>{
      const rgb=v=>v.match(/[0-9.]+/g).map(Number).slice(0,3)
      const l=channels=>channels.map(c=>c/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)
      function ratio(el,bg=el){
       const a=l(rgb(getComputedStyle(el).color)),b=l(rgb(getComputedStyle(bg).backgroundColor))
       return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
      }
      const card=document.querySelector('.flow-overview')
      return [ratio(card.querySelector('.flow-note'),card),ratio(card.querySelector('.m-button--primary')),
       Math.min(...[...document.querySelectorAll('.flow .m-button')].map(el=>el.getBoundingClientRect().height))]
     })
     console.log(platform,'contrast note / primary, min button height',checks.map(v=>v.toFixed(2)))
     assert.ok(checks[0]>=4.5&&checks[1]>=4.5&&checks[2]>=(desktop?44:48))
    }
    await p.screenshot({path:resolve(out,platform+'-'+screen+'.png')})
   }
   async function checkBottom(screen){
    if(desktop)return
    await p.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}))
    await capture(screen+'-bottom')
    const gap=await p.evaluate(()=>{
     const nav=document.querySelector('#nav').getBoundingClientRect()
     const last=document.querySelector('.flow').lastElementChild.getBoundingClientRect()
     return nav.top-last.bottom
    })
    console.log(platform,screen,'last content above navigation (px)',gap)
    assert.ok(gap>=0)
   }
   if(!desktop){
    await p.locator('.home-grid').waitFor()
    await capture('home')
    await click('岗位优选与投递看板')
   }
   await p.locator('.flow').waitFor()
   await capture('list')
   await click('查看对照')
   await capture('detail')
   assert.equal(await p.locator('.flow-evidence').count(),1)
   assert.equal(await p.evaluate(()=>document.activeElement.localName),'h2')
   const count=await p.evaluate(()=>window.effects.filter(a=>a.effect.target.matches('.flow-overview')).length)
   assert.equal(count,platform==='compact'?0:1)
   const draft=p.locator('.flow textarea')
   await draft.fill('  ')
   assert.ok(await p.getByText('复制招呼语',{exact:true}).isDisabled())
   await draft.fill('原稿打招呼')
   assert.ok(await p.getByText('复制招呼语',{exact:true}).isEnabled())
   const switchTo=async name=>{
    await p.locator('.flow-overview .m-dropdown-preference__value').click()
    await p.locator('.m-dropdown-preference__item').filter({hasText:name}).first().click()
   }
   await switchTo('运维方向')
   await p.getByText('技能词覆盖率 · 25%').waitFor()
   assert.ok((await draft.inputValue()).includes('Docker'))
   if(desktop){
    await click('记录投递')
    assert.equal(await p.evaluate(()=>window.message.resumeId),'r2')
   }
   await draft.fill('运维方向草稿')
   await switchTo('校招 · 软件开发')
   assert.equal(await draft.inputValue(),'原稿打招呼')
   await click('‹ 返回列表')
   assert.equal(await p.evaluate(()=>document.activeElement.dataset.job),'j')
   await p.keyboard.press('Enter')
   assert.equal(await draft.inputValue(),'原稿打招呼')
   if(desktop)await click('‹ 返回列表')
   else{
    await checkBottom('detail')
    await p.evaluate(()=>window.appBack())
    await p.locator('[data-job="j"]').waitFor()
   }
   await click('投递看板')
   const search=p.locator('.flow input').first()
   await search.fill('不存在的公司')
   await p.getByText('显示全部投递').waitFor()
   await capture('empty')
   await click('显示全部投递')
   await search.fill('示例软件')
   await click('面试中 1')
   if(!desktop)await click('关联日程')
   await capture('board')
   await checkBottom('board')
   assert.equal(await p.locator('.flow-stages [aria-pressed=true]').count(),1)
   assert.equal(await p.evaluate(()=>window.effects.some(a=>a.playState==='running')),false)
   if(platform==='compact')assert.equal(await p.evaluate(()=>window.effects.length),0)
   if(desktop){
    // Interrupt the detail entrance in the same task, before 160 ms can expire.
    const interrupted=await p.evaluate(async data=>{
     window.publish(data)
     const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
     document.querySelector('[data-job="j"]').click()
     await tick()
     const entry=window.effects.at(-1)
     document.querySelector('job-workspace').closeDetail()
     await tick()
     return [entry.effect.target.classList.contains('flow-overview'),entry.effect.getTiming().duration,entry.playState]
    },{...sample,desktop,dark})
    assert.deepEqual(interrupted,[true,160,'idle'])
    await p.evaluate(data=>{window.publish(data);window.effects=[]},{...sample,desktop,dark,motionEnabled:false})
    await click('查看对照')
    await p.locator('.flow-overview').waitFor()
    assert.equal(await p.evaluate(()=>window.effects.length),0)
    console.log('PASS',platform,'interrupted entry, app motion off')
   }
   console.log('PASS',platform,'motion, grouped proof, resume switching, per-version drafts, keyboard return, board filters')
   await p.close()
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
