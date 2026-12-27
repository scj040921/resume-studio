import {h,render} from 'vue'
import {MiuixButton,MiuixSlider,MiuixInput,MiuixSwitch,MiuixCheckbox,MiuixDropdownPreference,setThemeMode} from 'miuix-vue'
import css from 'miuix-vue/style.css'

const style=document.createElement('style')
style.textContent=css
document.head.prepend(style)
const root=document.querySelector('#root')
const send=(id,op,value)=>window.chrome.webview.postMessage({id,op,value})
let mode,seq=0
const pending=new Map()
function menu(id,open){
  send(id,'menu',open)
  if(!open)return
  let count=0
  function measure(){
    const el=document.querySelector('.m-dropdown-preference__popup')
    if(el){
      const b=el.getBoundingClientRect()
      send(id,'popup',[b.left,b.top,b.width,b.height])
    }
    if(++count<24)requestAnimationFrame(measure)
  }
  requestAnimationFrame(measure)
}
function slot(c){
  const {id,kind:k,label,disabled}=c
  const update=value=>{
    pending.set(id,{value,seq:++seq})
    send(id,'edit',{value,seq})
  }
  const props={disabled,'aria-label':label||c.placeholder||k,modelValue:pending.get(id)?.value??c.value,'onUpdate:modelValue':update}
  const caption=()=>h('span',{class:'caption',onClick:()=>!disabled&&update(!props.modelValue)},label)
  let children
  if(k==='field'||k==='password'){
    children=[h(MiuixInput,{...props,singleLine:!c.multi,readonly:c.readOnly,placeholder:c.placeholder,
      onVnodeMounted:node=>{
        const input=node.el.querySelector('input,textarea')
        if(k==='password')input.type='password'
        if(c.maxLength>0)input.maxLength=c.maxLength
        input.setAttribute('aria-label',props['aria-label'])
      }})]
  }else if(k==='switch')children=[caption(),h(MiuixSwitch,props)]
  else if(k==='check')children=[h(MiuixCheckbox,props),caption()]
  else if(k==='slider')children=[h(MiuixSlider,{...props,min:c.min,max:c.max,step:c.step})]
  else if(k==='choice')children=[h(MiuixDropdownPreference,{...props,items:c.items,'onUpdate:expanded':open=>menu(id,open)})]
  else if(k==='metric')children=[h(MiuixButton,{disabled,'aria-label':label+' '+c.value,onClick:()=>send(id,'press')},()=>[h('small',label),h('strong',c.value)])]
  else if(k==='swatch')children=[h(MiuixButton,{disabled,'aria-label':label,onClick:()=>send(id,'press')},()=>h('i',{style:{backgroundColor:c.value}}))]
  else if(k==='nav')children=[h(MiuixButton,{disabled,'aria-label':label,class:{selected:c.selected,child:c.childRoute&&c.box[2]>75,group:c.group},onClick:()=>send(id,'press')},
    ()=>[h('i',c.glyph),c.box[2]>75?h('span',label):null])]
  else children=[h(MiuixButton,{disabled,type:c.primary?'primary':'default',class:{primary:c.primary},'aria-label':label,
    onClick:()=>send(id,'press')},()=>h('span',label))]
  if(c.header)children.unshift(h('label',c.header))
  const [x,y,w,height,top,right,bottom,left]=c.box
  return h('div',{key:id,'data-id':id,title:k==='password'?'':label,class:'slot '+k+(c.header?' headed':''),
    style:{left:x+'px',top:y+'px',width:w+'px',height:height+'px',fontSize:c.font+'px',
      clipPath:top||right||bottom||left?'inset('+[top,right,bottom,left].join('px ')+'px)':'none'}},children)
}
window.chrome.webview.addEventListener('message',({data})=>{
  if(data.dark!==mode){
    mode=data.dark
    document.body.classList.toggle('dark',mode)
    setThemeMode(mode?'dark':'light')
  }
  for(const [id,p] of pending)if(p.seq<=data.ack)pending.delete(id)
  render(h('div',data.controls.map(slot)),root)
  send(0,'drawn',data.frame)
})
document.addEventListener('wheel',e=>{
  if(e.target.closest('.m-dropdown-preference__layer'))return
  const field=e.target.closest('textarea')
  if(field&&(e.deltaY>0?field.scrollTop+field.clientHeight<field.scrollHeight:field.scrollTop>0))return
  send(0,'scroll',[e.clientX,e.clientY,e.deltaY])
},{passive:true})
document.addEventListener('pointerdown',()=>send(0,'drag',true),true)
for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,()=>send(0,'drag',false),true)
document.addEventListener('selectionchange',()=>{
  const el=document.activeElement,id=el.closest('.slot')?.dataset.id
  if(id&&el.matches('textarea,input:not([type=password])'))send(+id,'select',[el.selectionStart,el.selectionEnd-el.selectionStart])
})
window.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&['s','k'].includes(e.key.toLowerCase())){
    e.preventDefault()
    send(0,'shortcut',e.key.toLowerCase())
  }
})
send(0,'ready')
