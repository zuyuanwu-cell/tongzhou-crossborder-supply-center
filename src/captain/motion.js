const {sin,cos,PI,exp,abs}=Math
const sat=x=>Math.min(1,Math.max(0,x)),ease=x=>sat(x)**2*(3-2*sat(x))
const durations={welcome:3.85,pet:1.91,play:4.92,work:6,idle:10,point:3}
class Motion{
 constructor(){
 this.s={};this.v={};this.clock=0;this.x=this.y=0;this.act('idle')
 }
 act(mode){
 if(this.s.ring>.08&&!this.release){this.release=.41;this.drop=this.s.height;this.ball=this.s.ring}
 this.m=mode;this.time=0
 }
 tick(dt){
 const steps=Math.ceil(dt*120)
 for(let i=0;i<steps;i++)this.update(dt/steps)
 }
 update(dt){
 const T=this.clock+=dt,t=this.time+=dt,m=this.m,s=this.s
 const pulse=(a,b,d=.18)=>ease((t-a)/d)*ease((b-t)/d)
 const spring=(name,target,w=13,z=.91)=>{
 let u=s[name]||0,v=this.v[name]||0
 v+=dt*(w*w*(target-u)-2*w*z*v)
 this.v[name]=v;return s[name]=u+dt*v
 }
 const free=this.release>0?ease(1-this.release/.153):1
 const hello=m==="welcome",wave=free*hello*pulse(.04,2.41,.31),aim=free*(hello*pulse(2.10,3.74,.31)+(m==="point")),job=free*(m==="work"),pet=m==="pet",play=m==="play"
 const holding=this.release>0; if(holding)this.release=Math.max(0,this.release-dt)
 const fall=holding?sat(1-this.release/.41):1
 const go=holding?1-ease((fall-.63)/.37):play*pulse(.02,4.85,.28)
 const launch=play?Math.min(3,Math.max(0,(t-.87)/1.13)):0
 let f=launch%1,arc=4*f*(1-f)
 const petting=pet*pulse(0,1.82,.24)
 const gesture=spring('gesture',wave+aim+go,13,.96)
 spring('wave',wave,15);spring('point',aim,15)

 spring('play',go,15)
 spring('turn',wave*sin((t-.41)*10.8)*pulse(.4,2.16,.25),26,.71)
 spring('work',+job,11,.94);spring('desk',job*ease((t-.05)/.25),11,.89)
 spring('pet',petting,14,.81)
 spring("ring",holding?this.ball*(1-ease((fall-.53)/.43)):play*pulse(.41,4.52,.3),23,.95)
 spring("height",holding?this.drop*(1-ease(fall/.51)):arc,52,.79)
 spring("catch",holding?exp(-(((fall-.56)/.16)**2)):play*(exp(-(((t-.74)/.126)**2))+exp(-(((t-2.02)/.118)**2))+exp(-(((t-3.15)/.118)**2))+exp(-(((t-4.28)/.118)**2))),26,.7)
 this.spin=(this.spin||0)+dt*s.ring*(3+2*s.height)
 const glance=sin(T*.89)>.8?.42:sin(T*.89)<-.85?-.42:0
 const tx=sat(1-go-job)*(this.x*.8+glance*.53+aim*.51)+go*.87+job*(.21+.39*sin(3.9*T))
 const ty=sat(1-go-job)*(this.y*.8-aim*.34)+job*.89+go*(.57-1.55*arc)
 spring('gx',tx,29,.9);spring('gy',ty,30,.9)
 spring('look',tx,9,.81);spring('nod',ty,10,.76)
 const blink=a=>ease((a+.088)/.072)*ease((.14-a)/.11)
 const close=Math.max(blink(T%4.77-3.52),blink(T%7.17-6.03),petting)
 spring('left',Math.max(close,hello*pulse(.72,1.34,.115)),60,.9)
 spring('right',close,60,.9)
 spring('joy',petting*(.57+.42*sin(t*11))+hello*(.96*exp(-(((t-.38)/.22)**2))+.65*exp(-(((t-2.42)/.18)**2))),20,.74)
 spring('tilt',.087*petting-.048*go*arc+.028*aim+.032*wave*sin(5*t)+.035*tx+.12*job,10,.69)
 spring('sway',.044*sin(T*3.57)+.13*s.joy+.054*gesture-.052*s.catch,8,.62)
 spring('breath',sin(2.58*T)+.22*sin(4.25*T),13,.7)
 spring("type",job*sin(14*T)*(1-.87*ease((sin(2.13*T)-.6)/.35)),30,.72)
 }
}
const headPath=new Path2D('M150 -30 H937 V444 L940 622 L819 690 L801 692 Q792 681 744 693 Q656 703 500 733 Q461 701 426 738 L380 739 L182 625 Z')
const tailPath=new Path2D('M-50 610 H244 V819 L208 861 H-50 Z')
const torso=new Path2D('M-40 604 L182 625 L380 739 L426 738 Q461 701 500 733 Q656 703 744 693 Q792 681 801 692 L821 752 L829 839 L836 929 L882 1290 H-40 Z')
const path=d=>new Path2D(d)
function draw(c,images,actor){
 const s=actor.s,T=actor.clock,n=c.canvas.width
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,n,n)
 c.save();c.scale(n/1254,n/1254)
 const img=(a='idle')=>c.drawImage(images[a],0,0,1254,1254)
 const rotate=(x,y,r)=>{c.translate(x,y);c.rotate(r);c.translate(-x,-y)}
 const area=(p,fn)=>{c.save();c.clip(typeof p==='string'?path(p):p);fn();c.restore()}
 const ellipse=(x,y,w,h,angle=0)=>{let p=new Path2D();p.ellipse(x,y,w,h,angle,0,2*PI);return p}
 const fill=(p,color)=>{c.fillStyle=color;c.fill(p)}
 const {breath:b,joy,work:k,point:q,play:p,wave:w,turn,gesture:g,look,nod,pet,ring}=s
 const lift=6*b+25*joy-14*s.catch-10*k
 c.translate(627,627-lift);c.scale(.907,.907);c.rotate(.008*sin(2.57*T)+.017*look-.015*g)
 c.translate(-627,-627)
 const elbowX=953-67*w-65*q+2*p-25*k,elbowY=947-120*w-162*q-6*p+30*k
 const bend=sin(sat(g)*PI)
 const wx=882+136*w+151*q+121*p-107*k-54*bend+27*turn
 const wy=1069-460*w-453*q-275*p+19*k-56*bend+22*s.catch-10*s.height-10*s.type
 function sleeve(ax,ay,bx,by,r1,r2,gold=false){
 let len=Math.hypot(bx-ax,by-ay)
 c.save();c.translate(ax,ay);c.rotate(Math.atan2(by-ay,bx-ax))
 const grad=c.createLinearGradient(0,-r1,0,r1)
 for(let [v,color] of [[0,'#141a32'],[.21,'#27365a'],[.48,'#1d294a'],[.83,'#0e1631'],[1,'#070b20']])grad.addColorStop(v,color)
 c.beginPath();c.moveTo(0,-r1);c.lineTo(len,-r2);c.arc(len,0,r2,-PI/2,PI/2);c.lineTo(0,r1);c.arc(0,0,r1,PI/2,PI*1.5);c.fillStyle=grad;c.fill()
 if(gold){
 let bands=c.createLinearGradient(0,-r2,0,r2)
 ;['#b76005','#ffe489','#ffa514','#ffcc52','#974100'].forEach((x,j)=>bands.addColorStop(j/4,x))
 for(let d of [len-59,len-32]){
 let r=r2+(r1-r2)*(1-d/len)
 c.beginPath();c.moveTo(d,-r);c.quadraticCurveTo(d-25,0,d,r)
 c.lineTo(d+15,r);c.quadraticCurveTo(d-10,0,d+15,-r);c.closePath();c.fillStyle=bands;c.fill()
 }
 }
 c.restore()
 }
 sleeve(759,855,elbowX,elbowY,104,88)
 // Keep a continuous band of feathers behind the scarf as the neck turns.
 area('M370 616 L814 620 L795 747 L420 777 Z',()=>{c.translate(0,23);img()})
 area('M355 634 L813 617 L795 750 L401 757Z',()=>img())
 c.save()
 c.translate(12*look+9*k,6*nod+13*k+3*sin(T*2.6-.72)-6*joy+3*s.type)
 rotate(582,717,.013*sin(T*2.52)+s.tilt+.018*s.type+.025*joy)
 area(headPath,()=>{
 img()
 // Eyelid travel and pupil motion are driven independently of body motion.
 for(const [cx,cy,rx,ry,lid,outline,ex,ey,ew,eh] of [
 [512,472,36,35,s.left,'M424 508Q433 425 496 433Q547 435 553 496Q509 505 424 508',489,472,94,57],
 [706,431,30,35,s.right,'M681 445Q686 376 726 380Q758 381 777 435Q711 478 681 445',725,419,70,59]]){
 area(outline,()=>{
 fill(ellipse(cx,cy,rx+2,ry+1),'#eedfd9')
 c.translate(14*s.gx,17*s.gy)
 area(ellipse(cx,cy,rx+2,ry+2),()=>img())
 })
 const v=sat(lid)
 if(v>.002)area(ellipse(ex,ey,ew,eh,-.23),()=>{
 c.globalAlpha=ease(v/.51); c.beginPath();c.rect(ex-ew,ey-eh,ew*2,eh*2*ease(v/.82));c.clip()
 img('pet')
 })
 }
 })
 c.restore()
 // The coat and scarf always use a single texture.
 area(torso,()=>{
 let rest=new Path2D();rest.rect(-100,-100,1500,1500);rest.addPath(tailPath)
 c.clip(rest,'evenodd');img('point')
 })
 area('M217 617 H289 V817 L207 844Z',()=>img())
 c.save();rotate(245,790,s.sway*.65);area(tailPath,()=>img());c.restore()
 sleeve(elbowX,elbowY,wx,wy,87,75,true)
 function glove(a,weight,px,py,angle,d){
 if(weight<.005)return
 c.save();c.translate(wx,wy);c.rotate(angle)
 // Extend a palm out of the cuff, then fold the fingers back into the fist.
 if(a!=='idle'){
 const openness=ease(weight)
 const axis=a==='point'?.68:a==='play'?1.24:.31
 c.rotate(axis);c.scale(.65+.35*openness,.22+.78*openness);c.rotate(-axis)
 }
 c.translate(-px,-py);c.globalAlpha=ease(weight/.35)
 area(d,()=>img(a));c.restore()
 }
 const ready=ease((g-.30)/.66)
 const handAngle=Math.atan2(wy-elbowY,wx-elbowX)+(wy<elbowY?2*PI:0)+.105*turn
 const total=Math.max(.0001,w+q+p)
 const open=ready*ease((w/total-.21)/.62),index=ready*ease((q/total-.21)/.62),up=ready*ease((p/total-.21)/.62)
 glove('welcome',open,1016,612,handAngle-5.23+.23*turn,'M935 300 H1254 V600 L1083 658 Q1002 655 975 570 L936 505Z')
 glove('point',index,1029,623,handAngle-5.52,'M949 280 H1260 V722 L1092 717 Q1010 696 963 572Z')
 glove('play',up,1001,796,handAngle-5.05+.095*s.catch,'M935 681 H1260 V867 L1030 846 L932 804Z')
 glove('idle',1-ease((Math.max(open,index,up)-.22)/.48),894,1067,handAngle-2.20,'M844 1025 Q817 1021 803 1048 Q787 1083 809 1094 Q802 1121 827 1131 Q822 1156 842 1161 Q845 1183 875 1178 L950 1119 Q950 1046 844 1025Z')
 if(ring>.002){
 let size=253*sat(ring)
 c.save();c.translate(wx+78,wy-52-size*.47-406*s.height);c.rotate(actor.spin)
 c.drawImage(images.props,641,629,596,592,-size/2,-size/2,size,size);c.restore()
 }
 if(k>.01){
 c.save();rotate(344,1046,-.29*k-.15*s.type)
 area('M292 1069 L431 1014 L540 1056 L464 1190 L357 1205 L316 1173Z',()=>img('point'))
 c.restore()
 }
 if(s.desk>.001){
 c.save();c.translate(663,1248+445*(1-s.desk)+lift);c.rotate(.09*(1-s.desk))
 c.drawImage(images.props,29,718,570,417,-249,-363,498,368)
 c.restore()
 }
 c.restore()
}

export { Motion, draw, durations }
