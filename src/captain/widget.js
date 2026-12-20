import { Motion, draw, durations } from './motion.js'
import idle from './poses/idle.webp'
import point from './poses/point.webp'
import welcome from './poses/welcome.webp'
import play from './poses/play.webp'
import pet from './poses/pet.webp'
import props from './poses/props.webp'
const sources = { idle, point, welcome, play, pet, props }
const assets=Object.create(null)
export const ready=Promise.all(Object.entries(sources).map(async ([k,data])=>{
 const im=new Image();im.src=data;await im.decode();assets[k]=im
}))
class Captain extends HTMLElement{
 static get observedAttributes(){return ['state']}
 get state(){return this.getAttribute('state')||'auto'}
 set state(v){this.setAttribute('state',v)}
 constructor(){
 super()
 this.attachShadow({mode:'open'}).innerHTML='<style>:host{display:inline-block;width:96px;aspect-ratio:1}button,canvas{display:block;width:100%;aspect-ratio:1}button{padding:0;border:none;background:none;cursor:pointer;border-radius:36%;touch-action:manipulation}</style><button type="button" aria-label="摸摸小船长的头，或者陪它玩"><canvas></canvas></button>'
 this.btn=this.shadowRoot.querySelector('button');this.c=this.btn.firstChild.getContext('2d')
 this.reduce=matchMedia('(prefers-reduced-motion: reduce)')
 this.actor=new Motion()
 this.btn.onpointermove=e=>{let r=this.getBoundingClientRect();this.actor.x=2*(e.clientX-r.left)/r.width-1;this.actor.y=2*(e.clientY-r.top)/r.height-1}
 this.btn.onpointerleave=()=>this.actor.x=this.actor.y=0
 this.btn.onclick=e=>{if(this.state!=='work')this.begin(!e.detail||e.clientY<this.getBoundingClientRect().top+this.clientHeight*.57?'pet':'play')}
 this.ob=new IntersectionObserver(([e])=>{this.visible=e.isIntersecting;this.last=0;this.frame(performance.now())})
 this.onreduce=()=>{this.begin(this.state);this.frame(performance.now())}
 }
 connectedCallback(){ready.then(()=>{if(this.isConnected){this.reduce.addEventListener('change',this.onreduce);this.ob.observe(this);this.begin(this.state)}})}
 disconnectedCallback(){this.ob.disconnect();this.visible=false;cancelAnimationFrame(this.raf);this.reduce.removeEventListener('change',this.onreduce)}
 attributeChangedCallback(){if(this.isConnected&&this.visible!==undefined)this.begin(this.state)}
 begin(m){
 m=m==='auto'?'welcome':m
 this.actor.act(m);this.dataset.action=m;this.limit=m==='idle'?6+Math.random()*5:durations[m]
 if(this.reduce.matches){this.actor.tick(.89);this.repaint=true;if(this.visible)this.frame(performance.now())}
 }
 frame(now){
 cancelAnimationFrame(this.raf)
 if(!this.visible||!this.isConnected)return
 if(!this.reduce.matches)this.raf=requestAnimationFrame(t=>this.frame(t))
 const size=Math.max(96,Math.min(1254,Math.round(this.clientWidth*Math.max(1.7,devicePixelRatio))))
 const changed=this.c.canvas.width!==size
 if(changed)this.c.canvas.width=this.c.canvas.height=size
 const a=this.actor
 if(!this.reduce.matches){
 let dt=this.last?Math.min(.065,(now-this.last)/1000):1/60
 if(dt<.012&&!changed)return
 this.last=now
 a.tick(dt)
 if(a.time>=this.limit){
 if(['welcome','pet','play'].includes(a.m))this.begin('idle')
 else if(this.state==='auto')this.begin(a.m==='idle'?(Math.random()<.54?'play':'work'):'idle')
 }
 }else if(!changed&&!this.repaint)return
 draw(this.c,assets,a);this.repaint=false
 }
}
if(!customElements.get('captain-logo'))customElements.define('captain-logo',Captain)
