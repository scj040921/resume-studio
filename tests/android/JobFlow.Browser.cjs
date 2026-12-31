'use strict'
// Production HTML and bundle, with system UI calls stubbed and data calls sent to MobileInterop.
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const {mkdtempSync,rmSync,mkdirSync,readFileSync}=require('node:fs')
// Apply the same print style defaults as scripts/build-android.ps1.
const style=readFileSync('client-winui/Services/ResumeRenderer.cs','utf8').match(/<style>([\s\S]*?)<\/style>/)[1]
  .replaceAll('{{color}}','var(--accent)').replaceAll('{{size}}pt','var(--size)').replaceAll('{{size}}','var(--size)')
  .replaceAll('{{line}}','var(--line)').replaceAll("'{{font}}'",'var(--family)').replaceAll('{{vertical}}','14')
  .replaceAll('{{horizontal}}','16').replaceAll('{{gap}}','4.8').replaceAll('{{alignment}}','')
assert.ok(!style.includes('{{'))
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const {chromium}=require('playwright')

async function run(){
  const root=mkdtempSync(join(tmpdir(),'jobflow-'))
  const java=spawn('java',['-cp',process.argv[2]||'artifacts/jobflow/classes','com.resumestudio.MobileInterop',
    Buffer.from(root).toString('base64'),'http://127.0.0.1:1/dav/'],{stdio:['pipe','pipe','inherit']})
  const replies=createInterface({input:java.stdout})[Symbol.asyncIterator]()
  async function call(method,input={}){
    java.stdin.write(JSON.stringify({method,...input})+'\n')
    const {value,done}=await replies.next()
    assert.ok(!done,'MobileInterop stopped')
    const reply=JSON.parse(value)
    if(!reply.ok)throw Error(reply.error)
    return reply.result
  }
  const list=kind=>call('list',{kind})
  const seed=(kind,doc)=>call('seed',{kind,doc})
  const errors=[]
  let browser
  try{
    const resume=await seed('resumes',{id:'r',title:'原稿',templateId:'campus',profile:{name:'小林'},
      sections:[{title:'专业技能',content:'JavaScript 开发\n'+'开发'.repeat(90)+'维护 JAVA 服务',visible:true},
        {title:'隐藏',content:'Docker',visible:false}]})
    const job=await seed('favorites',{id:'j',title:'后端开发',company:'示例',url:'https://example.org/jobs/1',description:'要求 Java 和 Docker'})
    const bounded=await call('fit',{id:'r',job:{description:'JavaScript、CANoe、GitHub、C#、FreeRTOS、STM32F4、ARMv7、C++'}})
    assert.deepEqual(bounded.requirements.map(r=>r.name),['C/C++','RTOS','STM32','ARM'])
    assert.equal(bounded.suggestions.length,0)
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
    async function openPage(width,desktop){
      const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'})
      page.setDefaultTimeout(5000)
      page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
      await page.route('**/*',route=>{
        const path=new URL(route.request().url()).pathname
        if(path==='/resume.css')return route.fulfill({body:style,contentType:'text/css'})
        if(path.endsWith('MiSans-Regular.ttf'))return route.fulfill({path:resolve('client-winui/Assets/Fonts/MiSans-Regular.ttf'),headers:{'Access-Control-Allow-Origin':'*'}})
        if(path.endsWith('/vendor.js'))return route.fulfill({path:resolve('artifacts/android-build/assets/vendor.js')})
        if(path==='/index.html'&&desktop)return route.fulfill({path:resolve('client-winui/Assets/Miuix/index.html')})
        if(['/index.html','/app.css','/app.js','/hallmark-workbench.css'].includes(path))
          return route.fulfill({path:resolve('client-android/assets'+path)})
        return route.abort()
      })
      return page
    }
    console.log('Chromium',browser.version())
    const desktop=await openPage(1024,true)
    await desktop.addInitScript(data=>{
      window.chrome??={}
      window.chrome.webview={
        addEventListener:(_,fn)=>window.publish=data=>fn({data}),
        postMessage:msg=>{if(msg.action==='ready')window.publish(data);else window.lastAction=msg}
      }
    },{desktop:true,resumes:[resume],favorites:[job],applications:[]})
    await desktop.goto('https://offline.test/index.html')
    const click=(p,text)=>p.getByText(text,{exact:true}).click()
    await desktop.locator('.flow .m-switch').click()
    await click(desktop,'查看对照')
    await desktop.locator('.flow textarea').fill('核对后再发')
    await click(desktop,'记录投递')
    assert.deepEqual(await desktop.evaluate(()=>window.lastAction),{action:'record',id:'j',resumeId:'r'})
    await desktop.evaluate(data=>window.publish(data),{refresh:true,desktop:true,resumes:[resume],favorites:[job],
      applications:[{id:'a',jobId:'j',status:'已投递'}]})
    assert.equal(await desktop.locator('.flow textarea').inputValue(),'核对后再发')
    await click(desktop,'跟进投递')
    assert.equal((await desktop.evaluate(()=>window.lastAction)).id,'a')
    await click(desktop,'‹ 返回列表')
    await desktop.getByText('候选职位 · 0').waitFor()
    console.log('PASS desktop WebView HTML: fresh filter, selected resume, refresh retains draft, new link')
    const page=await openPage(390,false)
    const shots='artifacts/jobflow/visual'
    mkdirSync(shots,{recursive:true})
    const capture=async name=>{
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:resolve(shots,'task-'+name+'.png')})
    }
    let theme='light',delay='',rejectSave=false,exported,printed,canceled=0
    await page.exposeFunction('bridge',async(method,input)=>{
      if(method==='boot')return {settings:{theme,motionEnabled:false}}
      if(method==='systemBars')return true
      if(method===delay)await new Promise(resolve=>setTimeout(resolve,950))
      if(method==='save'&&rejectSave)throw Error('存储空间不足')
      if(method==='print'){printed=input;return true}
      if(method==='exportDocx'){exported=input;return true}
      if(['pickDocument','pickResumePdf'].includes(method))return true
      if(method==='inspectSync'){
        const version={exists:true,dataBytes:2048,deltaBytes:20,counts:'1 份简历'}
        return {action:'conflict',requiresConfirmation:true,summary:'两端均有修改',baselineText:'上次同步',remoteExists:true,local:version,remote:version}
      }
      if(method==='reviewSync')return [{key:'resumes/r',title:'实习简历',kind:'简历',local:'已更新项目',remote:'已更新简介'}]
      if(method==='cancelSync'){canceled++;return true}
      return call(method,input)
    })
    await page.addInitScript(()=>{
      window.ResumeNative={post:async(id,method,input)=>{
        try{window.nativeReply(id,{ok:true,value:await window.bridge(method,JSON.parse(input))})}
        catch(e){window.nativeReply(id,{ok:false,error:e.message})}
      }}
    })
    await page.goto('https://offline.test/index.html')
    const action=name=>page.locator('[data-action="'+name+'"]').first().click()
    const text=t=>page.getByText(t,{exact:true}).waitFor()
    const notice=t=>page.locator('#notice').filter({hasText:t}).waitFor()
    await click(page,'岗位优选与投递看板')
    await click(page,'查看对照')
    await text('技能词覆盖率 · 50%')
    const proof=await page.locator('.flow-evidence').innerText()
    assert.ok(proof.includes('要求 Java 和 Docker')&&proof.includes('维护 JAVA')&&!proof.includes('JavaScript'))
    await page.locator('.flow summary').click()
    await page.locator('.flow details p').filter({hasText:'要求 Java 和 Docker'}).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await click(page,'制作岗位版简历')
    await action('analyzeFit')
    await page.locator('#fit-results .card').first().waitFor()
    const evidence=await page.locator('#fit-results .meta').innerText()
    assert.ok(evidence.includes('维护 JAVA')&&!evidence.includes('JavaScript'))
    await capture('tailor')
    await action('applySuggestions')
    await page.locator('[data-field="profile.name"]').waitFor()
    const copies=await list('resumes')
    assert.equal(copies.length,2)
    assert.equal(copies.find(d=>d.id==='r').sections[0].content,resume.sections[0].content)
    const tailored=copies.find(d=>d.id!=='r')
    assert.equal(tailored.title,'原稿 · 岗位版')
    assert.ok(tailored.sections[0].content.endsWith('JavaScript 开发'))
    await page.evaluate(()=>window.appBack())
    await text('技能词覆盖率 · 50%')
    console.log('PASS local tailoring: bounded Java evidence, separate copy, unchanged original, Back to comparison')
    await click(page,'记录投递')
    await action('scheduleApplication')
    await notice('请先保存投递记录')
    assert.equal((await list('applications')).length,0)
    await page.locator('[data-field="notes"]').fill('取消前的临时备注')
    await action('detachResume')
    await page.locator('[data-action="navigate"][data-page="applications"]').first().click()
    await page.locator('#modal-buttons').getByText('确认',{exact:true}).click()
    await text('记录投递')
    assert.equal((await list('applications')).length,0)
    await click(page,'记录投递')
    await text('待确认简历，请点保存')
    await call('save',{kind:'resumes',expectedAt:resume.updatedAt,doc:{id:'r',title:'修订版'}})
    await action('save')
    await notice('所选简历已更新')
    assert.equal((await list('applications')).length,0)
    const select=async()=>{
      await action('attachResume')
      await page.locator('#modal-buttons').getByText('选择',{exact:true}).waitFor()
      if(await page.locator('#resume-choice').inputValue()!=='r'){
        await page.locator('#modal-body .m-dropdown-preference__value').click()
        await page.locator('.m-dropdown-preference__item').filter({hasText:'修订版'}).click()
      }
      await page.locator('#modal-buttons').getByText('选择',{exact:true}).click()
      await text('待确认简历，请点保存')
    }
    await select()
    await action('save')
    await text('跟进投递')
    const [app]=await list('applications')
    assert.equal(app.resumeSnapshot.title,'修订版')
    assert.ok(!Object.keys(app).some(k=>k.startsWith('_resume')))
    await click(page,'跟进投递')
    await action('scheduleApplication')
    await action('save')
    await text('跟进投递')
    assert.equal((await list('schedule'))[0].applicationId,app.id)
    console.log('PASS Android HTML + MobileApi: evidence, stale selection, explicit snapshot and linked schedule')
    const opened=(await call('openApplication',{doc:{...job,id:'other',url:'https://example.org/jobs/2',title:'另一个职位'}})).record
    await page.locator('#nav [data-page="home"]').click()
    await page.locator('.home-grid [data-page="applications"]').click()
    await page.locator('.list-primary[data-id="'+opened.id+'"]').click()
    await select()
    await page.locator('[data-action="navigate"][data-page="applications"]').first().click()
    await page.locator('#modal-buttons').getByText('取消',{exact:true}).click()
    await text('待确认简历，请点保存')
    await page.waitForTimeout(1200) // Original debounce interval is 900 ms.
    await page.reload()
    await page.locator('#modal-buttons').getByText('恢复编辑',{exact:true}).click()
    await text('待确认简历，请点保存')
    const read=()=>call('get',{kind:'applications',id:opened.id})
    assert.equal((await read()).updatedAt,opened.updatedAt)
    await action('save')
    await notice('仅打开页面尚未投递')
    assert.ok(!(await read()).resumeSnapshot)
    await action('detachResume')
    await action('save')
    await text('已保存到本机')
    assert.ok(!(await read()).resumeSnapshot)
    await select()
    await page.locator('[data-action="navigate"][data-page="applications"]').first().click()
    await page.locator('#modal-buttons').getByText('确认',{exact:true}).click()
    await page.locator('.list-primary[data-id="'+opened.id+'"]').waitFor()
    assert.ok(!(await read()).resumeSnapshot)
    console.log('PASS Android existing record: debounce, draft recovery, opened-stage rejection, detach, Back cancel/discard')
    const alias={...job,id:'alias',url:job.url+'?utm_source=share'}
    assert.equal((await call('findApplication',{doc:alias})).record.id,app.id)
    await assert.rejects(call('save',{kind:'applications',doc:{jobId:job.id,title:job.title,url:job.url,status:'已投递'}}),/已有投递记录/)
    assert.equal((await list('applications')).length,2)
    const {snapshot}=await call('snapshot')
    snapshot.resumes=[]
    snapshot.history=[]
    snapshot.applications.find(a=>a.id===app.id).extension={keep:true}
    await call('import',{snapshot})
    const current=await call('get',{kind:'applications',id:app.id})
    const saved=await call('save',{kind:'applications',expectedAt:current.updatedAt,
      doc:{id:current.id,notes:'同步后跟进',_resumeId:'deleted'}})
    assert.deepEqual(saved.resumeSnapshot,app.resumeSnapshot)
    assert.deepEqual(saved.extension,{keep:true})
    assert.deepEqual(saved.timeline,app.timeline)
    assert.equal((await list('schedule'))[0].applicationId,app.id)
    await assert.rejects(call('save',{kind:'applications',expectedAt:current.updatedAt,
      doc:{id:current.id,notes:'旧版编辑'}}),/资料已更新/)
    console.log('PASS MobileApi: canonical lookup, duplicate rejection, sync import without source, immutable snapshot, extension and stale edit')
    // A new user's empty data, inside the temporary MobileInterop store only.
    await call('import',{snapshot:{...snapshot,applications:[],favorites:[],schedule:[],interviews:[]}})
    await page.locator('#nav [data-page="home"]').click()
    await page.locator('.home-grid').waitFor()
    await capture('first-use')
    await page.locator('.hero [data-page="templates"]').first().click()
    await action('useTemplate')
    const name=page.locator('[data-field="profile.name"]')
    await page.locator('[data-field="profile.role"]').fill('后端开发工程师')
    await page.locator('[data-field="sections.0.content"]').fill('示例大学 · 软件工程 本科，主修数据结构与数据库系统。')
    await name.fill('小林')
    rejectSave=true
    await action('save')
    await notice('存储空间不足')
    await capture('error')
    await page.locator('#notice button').click()
    rejectSave=false;delay='save'
    await action('save')
    await page.locator('#save-status[aria-busy="true"]').waitFor()
    await capture('saving')
    await text('已保存到本机')
    delay=''
    await name.fill('错误姓名')
    await action('save')
    await text('已保存到本机')
    await action('undo')
    await page.waitForFunction(()=>document.querySelector('[data-field="profile.name"]')?.value==='小林')
    await action('preview')
    await page.locator('#resume-frame').waitFor()
    assert.ok((await page.locator('#resume-frame').getAttribute('srcdoc')).includes('小林'))
    const frame=page.frameLocator('#resume-frame')
    await frame.locator('h1').filter({hasText:'小林'}).waitFor()
    await frame.locator('body').evaluate(el=>el.ownerDocument.fonts.ready.then(()=>true))
    await page.waitForTimeout(250)
    await capture('preview')
    await action('print')
    await action('exportWord')
    assert.ok(printed.html.includes('小林'))
    assert.equal(exported.id,(await list('resumes'))[0].id)
    await action('returnPreview')
    await action('fit')
    await page.locator('[data-action="analyzeFit"]').waitFor()
    await page.evaluate(()=>window.appBack())
    assert.equal(await name.inputValue(),'小林')
    console.log('PASS first use, template, save error/retry, undo, preview, PDF/Word bridge requests and Back from tailoring')
    const nav=target=>page.locator('#nav [data-page="'+target+'"]').click()
    delay='list'
    await nav('home')
    await page.locator('#route-progress').waitFor()
    await capture('loading')
    await page.locator('.home-grid').waitFor()
    delay=''
    await action('importResumePdf')
    const pdf={sourceName:'实习简历.pdf',pageCount:1,ocrPages:0,warnings:[],profile:{name:'小林'},sections:[{title:'技能',content:'Java'}]}
    await page.evaluate(d=>window.nativeEvent('resumeDocument',d),pdf)
    await capture('import')
    await action('cancelResumeImport')
    await page.locator('#list-items').waitFor()
    assert.equal((await list('resumes')).length,1)
    await action('importResumePdf')
    await page.evaluate(d=>window.nativeEvent('resumeDocument',d),pdf)
    await action('confirmResumeImport')
    await name.waitFor()
    assert.equal((await list('resumes')).length,2)
    await nav('interviews')
    await action('importDocument')
    await page.evaluate(()=>window.nativeEvent('document',{sourceName:'练习.md',blocks:[
      {text:'如何复盘面试？',level:1},{text:'记录问题和改进计划。',level:0}]}))
    await action('confirmImport')
    await action('answer')
    await text('记录问题和改进计划。')
    await capture('study')
    await page.locator('[data-action="review"][data-status="remembered"]').click()
    await page.evaluate(()=>window.appBack())
    assert.equal((await list('interviews'))[0].questions[0].status,'remembered')
    console.log('PASS PDF review cancel/create, interview import, reveal and persisted study progress')
    for(theme of ['light','dark']){
      await nav('more')
      await click(page,'设置与同步')
      for(const [label,target,key] of [['保留云端并下载','本机','local'],['保留本机并上传','云端','cloud']]){
        await action('sync')
        await text('比较同步版本')
        assert.equal(await page.locator('#modal-buttons [appearance="primary"]').innerText(),'逐条比较并合并')
        assert.equal(await page.locator('#modal-buttons [data-danger]').count(),0)
        if(theme==='light'&&key==='local')await capture('sync')
        await click(page,label)
        await text('替换'+target+'资料？')
        const danger=page.locator('#modal-buttons [data-danger]')
        assert.equal(await danger.innerText(),'确认替换'+target)
        assert.equal(await page.evaluate(()=>document.activeElement.textContent),'取消')
        const contrast=await danger.evaluate(el=>{
          const style=getComputedStyle(el.shadowRoot.querySelector('button'))
          const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number)
          const lum=s=>rgb(s).map(c=>c/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
            .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
          const [r,g,b]=rgb(style.backgroundColor)
          if(r<=g||r<=b)return 0
          const x=lum(style.color),y=lum(style.backgroundColor)
          return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
        })
        console.log('Replacement contrast',theme,key,contrast.toFixed(2))
        assert.ok(contrast>=4.5)
        await capture('replace-'+theme+'-'+key)
        if(key==='local')await page.keyboard.press('Escape')
        else await page.evaluate(()=>window.appBack())
        await text('已取消，本机和云端均未替换。')
      }
    }
    assert.equal(canceled,4)
    await action('sync')
    await click(page,'逐条比较并合并')
    await text('逐条比较')
    await capture('merge')
    assert.ok(await page.locator('#modal-buttons').getByText('合并并同步',{exact:true}).evaluate(el=>el.hasAttribute('disabled')))
    await page.evaluate(()=>window.appBack())
    await text('已取消合并，本机和云端均未替换。')
    assert.equal(canceled,5)
    assert.equal((await list('resumes')).length,2)
    console.log('PASS conflict review fixture, disabled incomplete merge and system Back cancellation')
    await nav('more')
    await click(page,'职位收藏')
    await click(page,'添加职位')
    for(const [key,value] of Object.entries({title:'校招后端研发',company:'示例科技',url:'https://example.org/campus',description:'Java 接口开发'})){
      await page.locator('[data-field="'+key+'"]').fill(value)
    }
    await action('save')
    await text('已保存到本机')
    await page.evaluate(()=>window.appBack())
    await text('校招后端研发')
    await nav('home')
    await click(page,'岗位优选与投递看板')
    await page.locator('.flow input').first().fill('示例科技')
    await text('候选职位 · 1')
    await click(page,'查看对照')
    await page.locator('.flow h2').filter({hasText:'校招后端研发'}).waitFor()
    await click(page,'记录投递')
    assert.equal(await page.locator('[data-field="company"]').inputValue(),'示例科技')
    await action('save')
    await text('跟进投递')
    const [record]=await list('applications')
    assert.equal(record.jobId,(await list('favorites'))[0].id)
    assert.ok(record.resumeSnapshot)
    console.log('PASS empty favorites, add and filter, comparison, application with prefilled company and snapshot')
    assert.deepEqual(errors,[])
  }finally{
    await browser?.close()
    java.stdin.end()
    if(java.exitCode===null)await new Promise(done=>java.once('exit',done))
    rmSync(root,{recursive:true,force:true})
  }
}
run().catch(err=>{console.error(err);process.exitCode=1})
