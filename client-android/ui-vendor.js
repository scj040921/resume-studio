import {gsap} from 'gsap'
import {h,render} from 'vue'
import {MiuixButton,MiuixInput,MiuixSwitch,MiuixDropdownPreference,MiuixNavigationBar,setThemeMode} from 'miuix-vue'
import css from 'miuix-vue/style.css'
import './workspace.js'
import './page-controls.js'

const style=document.createElement('style')
style.textContent=css
document.head.prepend(style)
window.gsap=gsap
window.setMiuixTheme=setThemeMode

// Keep delegated actions, dynamic labels and focus on the existing Android hosts.
const buttonStyles=css.match(/\.m-button[^{}]*\{[^}]*\}/g).join('')
class StudioButton extends HTMLElement {
  static observedAttributes=['disabled','appearance','aria-label']
  get disabled(){return this.hasAttribute('disabled')}
  set disabled(value){this.toggleAttribute('disabled',value)}
  connectedCallback(){
    if(!this.shadowRoot){
      const root=this.attachShadow({mode:'open',delegatesFocus:true})
      const sheet=document.createElement('style')
      sheet.textContent=buttonStyles+
        '.m-button{width:100%;min-height:48px;height:100%;min-width:0;font:inherit;line-height:1.35;border-radius:28px;padding:8px 14px;white-space:inherit;transition:none}.m-button--primary{background:var(--studio-primary,#145cb7);color:var(--studio-on-primary,#fff)}.m-button:disabled{background:var(--studio-disabled,#e4e8ee);color:var(--studio-muted,#536274);opacity:1}.m-button:active{transform:none}.m-button:focus-visible{outline:2px solid var(--studio-primary,#145cb7);outline-offset:2px}@media(prefers-reduced-motion:reduce){.m-button{transition:none!important;transform:none!important}}'
      this.mount=document.createElement('div')
      this.mount.style.cssText='display:contents'
      root.append(sheet,this.mount)
    }
    this.attributeChangedCallback()
  }
  attributeChangedCallback(){
    if(this.mount)render(h(MiuixButton,{type:this.getAttribute('appearance')==='primary'?'primary':'default',disabled:this.disabled,'aria-label':this.getAttribute('aria-label')},()=>h('slot')),this.mount)
  }
  disconnectedCallback(){render(null,this.mount)}
}
customElements.define('miuix-button',StudioButton)


// Keep the data-field contract used by autosave, undo and the Markdown toolbar.
class StudioField extends HTMLElement {
  connectedCallback(){
    const {key,label,kind}=this.dataset
    let value=this.dataset.value||''
    const options=JSON.parse(this.dataset.options||'[]').map(v=>Array.isArray(v)?v:[v,v])
    const emit=next=>{
      this.dataset.value=String(next)
      this.value=next
      this.dispatchEvent(new Event('input',{bubbles:true}))
    }
    if(kind==='choice'||kind==='switch'){
      this.dataset.field=key
      const toggle=kind==='switch'
      let active=toggle?value==='true':Math.max(0,options.findIndex(o=>String(o[0])===value))
      const paint=()=>render(h(toggle?MiuixSwitch:MiuixDropdownPreference,{
        modelValue:active,'aria-label':label,...(toggle?{}:{title:label,items:options.map(o=>String(o[1]))}),
        'onUpdate:modelValue':next=>{active=next;paint();emit(toggle?next:options[next][0])}
      }),this)
      if(toggle)this.append(document.createTextNode(label))
      paint()
      return
    }
    const paint=()=>render(h(MiuixInput,{singleLine:kind!=='area',modelValue:value,
      'onUpdate:modelValue':next=>{value=next;paint()}}),this)
    paint()
    const el=this.querySelector('textarea,input')
    el.setAttribute('aria-label',label)
    el.dataset.field=key
    if(this.dataset.style)el.classList.add(this.dataset.style)
  }
  disconnectedCallback(){
    const el=this.querySelector('textarea,input')
    if(el)this.dataset.value=el.value
    render(null,this)
    this.replaceChildren()
  }
}
customElements.define('miuix-field',StudioField)
const oldNav=document.getElementById('nav')
if(oldNav){
  const items=[...oldNav.querySelectorAll('button')].map(b=>({
    page:b.dataset.page,label:b.textContent.trim(),icon:b.querySelector('svg').outerHTML
  }))
  const mount=document.createElement('div')
  const paint=page=>{
    render(h(MiuixNavigationBar,{id:'nav','aria-label':'常用功能',items,showDivider:false,
      modelValue:items.findIndex(i=>i.page===page)
    },{icon:({item})=>h('span',{class:'studio-nav-icon',innerHTML:item.icon})}),mount)
    mount.querySelectorAll('button').forEach((b,i)=>{
      b.dataset.action='navigate'
      b.dataset.page=items[i].page
      b.lastElementChild.classList.add('nav-label')
    })
  }
  paint('home')
  mount.firstElementChild.prepend(oldNav.querySelector('.nav-indicator'))
  oldNav.replaceWith(mount)
  window.paintNavigation=paint
}
