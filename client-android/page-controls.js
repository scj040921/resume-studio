import {h,render} from 'vue'
import {MiuixButton,MiuixDialog,MiuixInput,MiuixDropdownPreference,MiuixSwitch,MiuixCheckbox} from 'miuix-vue'

// The editor and native bridge read real input values, including IME composition,
// autofill, selection ranges and native date/color pickers. Keep that contract.
const mounted=new WeakMap()
function mount(host,node){
  render(node,host)
  mounted.set(host,true)
  host.classList.add('studio-control')
}
function input(source){
  const host=document.createElement('div')
  const multiline=source.localName==='textarea'
  let value=source.value
  const paint=()=>mount(host,h(MiuixInput,{
    singleLine:!multiline,modelValue:value,placeholder:source.placeholder,
    disabled:source.disabled,readonly:source.readOnly,
    'onUpdate:modelValue':v=>{value=v;paint()}
  }))
  paint()
  const field=host.querySelector('input,textarea')
  for(const attr of source.attributes){
    if(attr.name==='class')field.classList.add(...source.classList)
    else if(attr.name!=='value')field.setAttribute(attr.name,attr.value)
  }
  if(!field.hasAttribute('aria-label'))field.setAttribute('aria-label',source.previousElementSibling?.matches('label')?source.previousElementSibling.textContent:source.placeholder||'输入内容')
  if(multiline&&source.rows>1)field.rows=source.rows
  host.classList.add('studio-input')
  source.replaceWith(host)
}
function choice(source){
  const toggle=source.type==='checkbox'
  const label=toggle?source.closest('label'):source.previousElementSibling?.matches('label')?source.previousElementSibling:null
  if(toggle&&!label)return
  const title=label?.textContent.trim()||source.getAttribute('aria-label')||({
    'list-filter':'筛选','deck-filter':'练习范围','backup-choice':'选择备份','backup-record':'选择记录',
    'history-choice':'选择版本','batch-status':'投递状态','resume-choice':'选择简历','fit-job':'目标职位'
  })[source.id]||'请选择'
  const host=document.createElement('div')
  const checkbox=toggle&&source.matches('[data-workspace-index],[data-suggestion]')
  const commit=v=>{
    if(toggle)source.checked=v
    else source.selectedIndex=v
    source.dispatchEvent(new Event('input',{bubbles:true}))
    source.dispatchEvent(new Event('change',{bubbles:true}))
    if(host.isConnected)paint()
  }
  const paint=()=>mount(host,h(toggle?(checkbox?MiuixCheckbox:MiuixSwitch):MiuixDropdownPreference,{
    modelValue:toggle?source.checked:source.selectedIndex,
    disabled:source.disabled,'aria-label':title,
    ...toggle?{}:{title,items:Array.from(source.options,o=>o.textContent||'保持原值')},
    'onUpdate:modelValue':commit
  }))
  host.classList.add(toggle?'studio-toggle':'studio-select')
  if(toggle){
    const text=document.createElement('span')
    text.textContent=title
    text.onclick=()=>{if(!source.disabled)commit(!source.checked)}
    host.append(text)
  }
  if(label)label.hidden=true
  source.hidden=true
  const anchor=toggle?label:source
  anchor.after(host)
  paint()
  if(!toggle){
    const options=new MutationObserver(paint)
    options.observe(source,{childList:true,subtree:true})
    host.release=()=>options.disconnect()
  }
}
function action(source){
  // Only app-owned markup is used. Keep the action on the actual button so
  // focus, shared-element transitions and delegated clicks still target it.
  const mountPoint=document.createElement('div')
  const children=Array.from(source.childNodes)
  render(h(MiuixButton,{class:source.className}),mountPoint)
  const control=mountPoint.firstElementChild
  for(const attr of source.attributes)if(attr.name!=='class')control.setAttribute(attr.name,attr.value)
  control.append(...children)
  source.replaceWith(control)
}
export function upgrade(root){
  if(!root||!root.isConnected)return
  for(const source of root.querySelectorAll('input:not([hidden]),textarea,select:not([hidden]),button[data-action]:not(.m-button),section.clickable[data-action],div.list-primary[data-action]')){
    if(source.closest('job-workspace,miuix-field,.studio-control,.m-input,#nav')||source.type==='hidden')continue
    if(source.hasAttribute('data-action'))action(source)
    else if(source.localName==='select'||source.type==='checkbox')choice(source)
    else input(source)
  }
}
function observe(root){
  if(!root)return
  const observer=new MutationObserver(records=>{
    const pending=new Set()
    for(const record of records){
      for(const node of record.removedNodes){
        if(node.nodeType!==1||node.isConnected)continue
        for(const el of [node,...node.querySelectorAll('.studio-control')]){
          if(!mounted.has(el))continue
          el.release?.()
          render(null,el)
          mounted.delete(el)
        }
      }
      if(!record.target.closest('.studio-control,job-workspace,miuix-field')&&
         Array.from(record.addedNodes).some(n=>n.nodeType===1&&!n.matches('.studio-control,.m-button,miuix-field,job-workspace')))pending.add(record.target)
    }
    pending.forEach(upgrade)
  })
  observer.observe(root,{childList:true,subtree:true})
}
if(document.getElementById('content')){
  window.upgradeStudioControls=upgrade
  observe(document.getElementById('content'))
  upgrade(document.querySelector('.appbar'))
  // Keep the existing dialog IDs and focus management across native Back,
  // validation and multi-step sync while Miuix handles adaptive presentation.
  const original=document.getElementById('overlay')
  const mountPoint=document.createElement('div')
  render(h(MiuixDialog,{modelValue:true,closeOnClickModal:false},()=>[
    h('div',{id:'modal-body'}),h('div',{id:'modal-buttons',class:'actions'})
  ]),mountPoint)
  const backdrop=document.querySelector('.m-dialog__backdrop')
  if(backdrop){
    original.remove()
    backdrop.id='overlay'
    backdrop.classList.add('overlay')
    backdrop.hidden=true
    backdrop.querySelector('.m-dialog__content').classList.add('modal')
    observe(backdrop)
  }else render(null,mountPoint)
}
