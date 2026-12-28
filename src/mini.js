// MINI Cooper R50 (рестайлинг 2004–2006), машина Дениса. Снимки: photos/car.
// Кузов: неявная функция. Швы и соты рисует шейдер.
// Оси: x влево, y вверх, z вперёд
import*as THREE from 'three';
import {BLD} from './plan.js';

const PLACE={x:0,z:-7.5,ry:.07}; // против двери подъезда
const {abs,max,min,sin,cos,PI,hypot,sqrt,exp,pow}=Math,TAU=PI*2;
const cl=(x,a=0,b=1)=>min(b,max(a,x)),sst=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x);};
const smax=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return max(a,b)+h*h*k*.25;};
const smin=(a,b,k)=>-smax(-a,-b,k);
// гладкая кривая через точки [z, y] (кубика Эрмита)
const curve=P=>{const m=P.map((p,i)=>{const a=P[max(0,i-1)],b=P[min(P.length-1,i+1)];return (b[1]-a[1])/(b[0]-a[0]);});
  return z=>{if (z<=P[0][0]) return P[0][1]+(z-P[0][0])*m[0];let i=0;while (i<P.length-2&&z>P[i+1][0]) i++;
    const [a,b]=[P[i],P[i+1]],h=b[0]-a[0],t=min(1.6,(z-a[0])/h),t2=t*t,t3=t2*t;
    return (2*t3-3*t2+1)*a[1]+(t3-2*t2+t)*h*m[i]+(3*t2-2*t3)*b[1]+(t3-t2)*h*m[i+1];};};

// форма
const ZF=1.235,ZR=-1.235,RW=.305;     // оси колёс и радиус шины
const TOP=curve([[-1.75,.955],[-1.2,.985],[-.4,.975],[.4,.955],[.8,.935],[1.1,.90],[1.4,.84],[1.6,.775],[1.78,.68]]);
const ROOF=curve([[-1.6,1.325],[-1.2,1.372],[-.7,1.402],[-.2,1.408],[.2,1.372],[.5,1.30]]);
const halfW=(z,y)=>.822-.05*pow(max(0,y-.56)/.33,2)-.03*pow(max(0,.5-y)/.33,2)
  +.024*(exp(-pow((z-ZF)/.40,2))+exp(-pow((z-ZR)/.40,2)))*(1-.6*sst(.6,.9,y))-.09*pow(max(0,z-1.25)/.55,2)-.05*pow(max(0,-1.25-z)/.5,2);
const noseZ=(x,y)=>1.832-.30*pow(x/.8,2.6)-.05*sst(.475,.56,y)-.27*max(0,y-.53)-.3*max(0,.27-y);
const tailZ=(x,y)=>-1.795+.13*pow(x/.8,2.4)+.035*sst(.57,.67,y)+.24*max(0,y-.635)+.35*max(0,.34-y);
function body(x,y,z) {x=abs(x);
  const top=y-TOP(z)+(.07+.07*sst(.7,1.5,z))*x*x/.64;
  let f=smax(smax(z-noseZ(x,y),tailZ(x,y)-z,.02),x-halfW(z,y),.17);
  f=smax(smax(f,top,.10),.165-y,.05);
  const q=hypot((x-.578)/.165,(y-.655)/.185,(z-1.27)/.45); // гнездо фары тянется в крыло
  return smin(f,(q-1)*.165,.07);
}
const screenZ=(x,y)=>.815-(y-.93)*1.36-.26*x*x/.49,rearZ=(x,y)=>-1.665+(y-.95)*.46+.13*x*x/.49;
const cabW=(y,z)=>.762-.36*(y-.95)-.10*(y-.95)*abs(y-.95)-.035*pow((z+.3)/1.1,2);
function cab(x,y,z) {x=abs(x);
  return smax(smax(smax((z-screenZ(x,y))*.6,(rearZ(x,y)-z)*.9,.02),(x-cabW(y,z))*.94,.11),y-ROOF(z)+.055*x*x/.36,.085);
}
const grad=(F,[x,y,z],e=.004)=>{const n=[F(x+e,y,z)-F(x-e,y,z),F(x,y+e,z)-F(x,y-e,z),F(x,y,z+e)-F(x,y,z-e)],l=hypot(...n)||1;return n.map(v=>v/l);};
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i)),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],unit=a=>{const l=hypot(...a)||1;return a.map(v=>v/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function hit(F,o,d) {let a=0,b=.06;while (b<3&&F(...add(o,d,b))<0) {a=b;b+=.06;} for (let i=0;i<14;i++) {const m=(a+b)/2;F(...add(o,d,m))<0?a=m:b=m;} return add(o,d,a);}
const onNose=(x,y)=>hit(body,[x,y,.9],[0,0,1]),onTail=(x,y)=>hit(body,[x,y,-.9],[0,0,-1]),onSide=(s,y,z)=>hit(body,[0,y,z],[s,0,0]);

// сборщик: одна сетка, материал в вершинах
// часть машины pt едет в виде: вид + 10 * часть; 0 кузов, 1 и 2 передние колёса, 3 задние, 4 руль, 5 мотор под капотом
// m: [металл, шероховатость, лак, вид]; вид: 0 простой, 1 кузов, 2 кабина, 3 фара, 4 фонарь, 5 поворотник, 6 номер, 7 диск со спицами вдали, 8 прибор
const vec=(...a)=>new THREE.Vector3(...a),tmp=new THREE.Color(),mat4=()=>new THREE.Matrix4();
const PLASTIC=['#1b1c1d',[0,.72,0,0]],BLACK=['#08090a',[0,.25,1,0]],CHROME=['#c9cccf',[1,.10,.4,0]],RUBBER=['#141414',[0,.92,0,0]],ALU=['#8c8d8d',[.75,.34,.5,0]],DARK=['#0c0c0d',[0,.95,0,0]],SEAT=['#3f4043',[0,.9,0,0]];
class Kit {
  constructor() {this.p=[];this.n=[];this.c=[];this.m=[];this.t=[];this.i=[];this.M=null;this.pt=0;}
  v(p,n,[c,m],u=0,w=0) {if (this.M) {p=vec(...p).applyMatrix4(this.M).toArray();n=vec(...n).transformDirection(this.M).toArray();}
    this.p.push(...p);this.n.push(...n);tmp.set(c);this.c.push(tmp.r,tmp.g,tmp.b);this.m.push(m[0],m[1],m[2],m[3]+this.pt*10);this.t.push(u,w);return this.p.length/3-1;}
  // сетка nu × nv; f(u, v) -> [точка, нормаль]; обход по нормали
  grid(nu,nv,f,mat) {const k=this.p.length/3;for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {const [p,n,u=i/nu,w=j/nv]=f(i/nu,j/nv);this.v(p,n,mat,u,w);}
    for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) {const a=k+j*(nu+1)+i;this.tri(a,a+1,a+nu+2);this.tri(a,a+nu+2,a+nu+1);}}
  tri(a,b,c) {const P=i=>this.p.slice(i*3,i*3+3),A=P(a),n=cross(add(P(b),A,-1),add(P(c),A,-1));if (hypot(...n)<1e-9) return;
    let s=0;for (const q of [a,b,c]) for (let k=0;k<3;k++) s+=this.n[q*3+k]*n[k];s<0?this.i.push(a,c,b):this.i.push(a,b,c);}
  tube(pts,r,mat,seg=6,closed=false) {const N=pts.length-1,S=[];let s=null;
    for (let i=0;i<=N;i++) {const a=pts[closed&&!i?N-1:max(0,i-1)],b=pts[closed&&i===N?1:min(N,i+1)],t=unit(add(b,a,-1));s??=cross(t,abs(t[1])>.7?[1,0,0]:[0,1,0]);s=unit(add(s,t,-(s[0]*t[0]+s[1]*t[1]+s[2]*t[2])));S.push([s,cross(s,t)]);}
    this.grid(seg,N,(u,v)=>{const i=Math.round(v*N),n=add(S[i][0].map(q=>q*cos(u*TAU)),S[i][1],sin(u*TAU));return [add(pts[i],n,r),n];},mat);}
  ball(c,r,mat,a=12,b=8,e=1) {const g=(x,k)=>Math.sign(x)*pow(abs(x),k);this.grid(a,b,(u,v)=>{const s=sin(v*PI),d=[g(s,e)*g(cos(u*TAU),e),g(cos(v*PI),e),g(s,e)*g(sin(u*TAU),e)];return [[c[0]+d[0]*r[0],c[1]+d[1]*r[1],c[2]+d[2]*r[2]],unit([d[0]/r[0],d[1]/r[1],d[2]/r[2]])];},mat);}
  lathe(P,n,mat,s=1) {for (let j=0;j+1<P.length;j++) {const [a,b]=[P[j],P[j+1]],d=unit([(a[1]-b[1])*s,(b[0]-a[0])*s,0]);
    this.grid(n,1,(u,v)=>{const q=v?b:a,w=u*TAU;return [[q[0],q[1]*cos(w),q[1]*sin(w)],[d[0],d[1]*cos(w),d[1]*sin(w)]];},mat);}}
  box(a,b,mat) {for (let k=0;k<3;k++) for (const s of [0,1]) this.grid(1,1,(u,v)=>{const p=[0,0,0],n=[0,0,0];p[k]=s?b[k]:a[k];n[k]=s?1:-1;const i=(k+1)%3,j=(k+2)%3;p[i]=u?b[i]:a[i];p[j]=v?b[j]:a[j];return [p,n];},mat);}
  mesh(mat,name) {const g=new THREE.BufferGeometry(),f=(n,a,s)=>g.setAttribute(n,new THREE.Float32BufferAttribute(a,s));f('position',this.p,3);f('normal',this.n,3);f('color',this.c,3);f('aM',this.m,4);f('uv',this.t,2);g.setIndex(this.i);
    const o=new THREE.Mesh(g,mat);o.name=name;o.castShadow=o.receiveShadow=true;return o;}
}
function shell(K,F,nu,nv,y0,za,zb,cap,arc,wx,wy,mat) {
  K.grid(nu,nv,(u,v)=>{const a=(u-.5)*arc,r=[sin(a)*wx,cos(a)*wy];let z,s=1,c=0;
    if (v<cap) {const t=v/cap*PI/2;z=za;s=sin(t);c=-cos(t);} else if (v>1-cap) {const t=(1-v)/cap*PI/2;z=zb;s=sin(t);c=cos(t);} else z=za+(zb-za)*(v-cap)/(1-2*cap);
    const p=hit(F,[0,y0,z],unit([r[0]*s,r[1]*s,c*.75]));return [p,grad(F,p)];},mat);
}
const ring=(n,f)=>arr(n+1,i=>f(i/n*TAU));
const lift=(p,h,F=body)=>add(p,grad(F,p),h);

function build(q) { // q: 1 вблизи, меньше вдали
  const K=new Kit(),G=new Kit(),N=(n,lo=3)=>max(lo,Math.round(n*q)),near=q===1,sides=[1,-1];
  shell(K,body,N(50,24),N(64,28),.56,-1.2,1.2,.24,TAU,.83,.42,['#a0a5aa',[.80,.36,1,1]]);
  shell(near?G:K,cab,N(30,14),N(32,15),.90,-1.1,.15,.26,PI*1.02,.75,.48,['#07090a',[0,.08,1,2]]);
  {const rim=a=>{let y=.9,p;for (let i=0;i<26;i++) {y+=.006;p=hit(cab,[0,y,-.4],unit([sin(a)*.7,0,cos(a)*1.15]));if (body(...p)>0) break;} return lift(add(p,[0,.004,0]),.004,cab);};
    const L=[],R=[];for (let i=0;i<=N(44);i++) L.push(rim(.88+(TAU-1.76)*i/N(44)));for (let i=0;i<=N(12);i++) R.push(rim(-.89+1.78*i/N(12)));K.tube(L,.008,CHROME,5);K.tube(R,.010,PLASTIC,5);}
  K.grid(N(20),N(8,6),(u,v)=>{const x=(u-.5)*1.16,w=v*TAU,k=sqrt(max(0,1-pow(abs(x)/.6,6))),z=-1.50+.16*x*x/.36,y=ROOF(-1.42)-.055*x*x/.36;return [[x,y-.008+.024*sin(w)*k,z+.115*cos(w)*k],unit([0,sin(w),.2*cos(w)])];},BLACK);
  K.box([-.13,1.300,-1.606],[.13,1.316,-1.592],['#5c0a0c',[0,.2,1,0]]);

  const gr=a=>{const c=cos(a),s=sin(a);return [.455*Math.sign(c)*pow(abs(c),.62),s>0?.548+.148*pow(s,.8):.548];};
  K.tube(ring(N(40),a=>{const [x,y]=gr(a);return lift(onNose(x,y),.004);}),.010,CHROME,5,true);
  const bar=(y,w,r,m=CHROME,h=.004,n=12)=>K.tube(arr(N(n)+1,i=>lift(onNose((i/N(n)*2-1)*w,y),h)),r,m,near?6:4);
  if (near) for (const y of [.571,.602,.633,.664]) bar(y,.455*pow(max(0,1-pow((y-.548)/.148,2)),.31)-.012,.0085);
  bar(.488,.44,.0085);if (near) bar(.460,.41,.006);bar(.262,.43,.011,ALU,.014);
  for (const s of near?sides:[1]) {const a=s*.5,w=near?.22:.42;K.tube(arr(7,i=>lift(onTail(near?a*.60+(i/6-.5)*2*w:(i/6-.5)*2*.56,.425),.003)),.010,CHROME,near?6:4);}
  if (near) for (const [y,z,f] of [[.722,1,1],[.885,-1,-1]]) {const c=lift(f>0?hit(body,[0,.5,1.2],unit([0,.27,.53])):onTail(0,y),.004),n=grad(body,c),t=[1,0,0],up=cross(n,t).map(v=>v*Math.sign(cross(n,t)[1]));
    const P=(a,b,h)=>add(add(add(c,t,a),up,b),n,h);K.grid(14,2,(u,v)=>[P(cos(u*TAU)*.024*v,sin(u*TAU)*.024*v,.005*(1-v*v)),n],BLACK);K.tube(ring(14,a=>P(cos(a)*.025,sin(a)*.025,.002)),.003,CHROME,4,true);
    for (const s of sides) K.grid(3,1,(u,v)=>[P(s*(.028+u*.045),(.012-.010*u)*(v*2-1)+.006*u,.003),n],CHROME);}

  for (const s of sides) {
    {const c=hit(body,[s*.578,.60,1.2],unit([s*.02,.085,.42])),n=unit([s*.26,.40,.88]),r=unit(cross([0,1,0],n)),up=cross(n,r),at=(a,k)=>add(add(c,r,cos(a)*.115*k),up,sin(a)*.150*k),dep=(a,k)=>{const o=add(at(a,k),n,-.12),q=hit(body,o,n);return hypot(...add(q,o,-1))-.12;};
      const S=arr(24,i=>dep(i/24*TAU,1)),H=[0,1,2].map(m=>[cos,sin].map(f=>S.reduce((q,d,i)=>q+d*f(m*i/24*TAU),0)/(m?12:24))),t0=dep(0,0);
      const P=(a,k,h)=>add(at(a,k),n,h+t0*(1-min(1,k*k))+min(1,k*k)*H.reduce((q,[A,B],m)=>q+A*cos(m*a)+B*sin(m*a),0));
      K.grid(N(26,12),N(5,2),(u,v)=>{const a=u*TAU,d=.021*(1-v*v);return [P(a,v,d+.015),unit(add(add(n,r,cos(a)*v*.34),up,sin(a)*v*.30)),.5+cos(a)*v*.5*s,.5+sin(a)*v*.5];},['#ffffff',[0,.12,1,3]]);
      K.tube(ring(N(28,12),a=>P(a,1.04,.016)),.0095,['#a9adb0',CHROME[1]],near?6:4,true);}
    const disc=(x,y,R,m,h,rm)=>{const P=(a,k,e)=>lift(onNose(x+cos(a)*R*k,y+sin(a)*R*k),e);K.grid(N(16,8),2,(u,v)=>{const p=P(u*TAU,v,h*(1-v*v)+.002);return [p,grad(body,p)];},m);if (rm) K.tube(ring(N(18,8),a=>P(a,1.06,.003)),rm,CHROME,5,true);};
    disc(s*.615,.425,.040,['#cfcabd',[.2,.12,1,5]],.010,near?.003:0);disc(s*.60,.262,.046,DARK,0,.010);
    {const P=(u,v,h)=>{const y=.655+.255*v,w=.072-.020*v,a=(u*2-1),x=s*(.665-.012*v+a*w);return lift(hit(body,[x*.6,y,-1.1],unit([x*.4,0,-.62])),h);},sq=a=>{const g=t=>Math.sign(t)*pow(abs(t),.45);return [.5+.5*g(cos(a)),.5+.5*g(sin(a))];};
      K.grid(N(16,12),3,(u,v)=>{const [a,b]=sq(u*TAU),U=.5+(a-.5)*v,V=.5+(b-.5)*v,p=P(U,V,.008+.006*(1-v));return [p,grad(body,p),U,V];},['#8d1216',[0,.1,1,4]]);
      K.tube(ring(N(26,12),a=>P(...sq(a),.005)),.007,CHROME,5,true);}
    for (const z0 of [ZF,ZR]) K.grid(N(26,10),N(4,2),(u,v)=>{const a=z0>0?-.24+u*(PI+.34):-.10+u*(PI+.34),r=.335+.066*v,y=RW+sin(a)*r,z=z0+cos(a)*r,p=onSide(s,max(.18,y),z),h=.012*sqrt(max(0,1-pow(v*2-1,4)))+.001,n=grad(body,p);return [add([p[0],y,p[2]],n,h),unit(add(n,[0,sin(a),cos(a)],(v-.5)*1.1))];},PLASTIC);
    for (const z0 of [ZF,ZR]) {K.M=mat4().makeTranslation(0,RW,z0).multiply(mat4().makeScale(s,1,1));
      K.grid(N(18,8),1,(u,v)=>{const a=-.3+u*(PI+.6);return [[.45+(.395-.1*sst(0,.25,max(-a,a-PI)))*v,sin(a)*.345,cos(a)*.345],[0,-sin(a),-cos(a)]];},DARK);K.grid(N(18,8),1,(u,v)=>{const a=-.3+u*(PI+.6);return [[.45,sin(a)*.345*v,cos(a)*.345*v],[1,0,0]];},DARK);const m=K.M;K.pt=z0===ZF?(s>0?1:2):3;wheel(K,near,z0===ZF?.4:1.1,m);K.pt=0;K.M=null;}
    {const c=[s*.905,.988,.47];K.ball(c,[.098,.066,.062],BLACK,N(14,8),N(9,5),.86);K.tube([[s*.75,.955,.50],[s*.83,.955,.49],[s*.89,.975,.48]],.018,PLASTIC,5);
      if (near) K.grid(14,1,(u,v)=>[[c[0]+cos(u*TAU)*.078*v,c[1]+sin(u*TAU)*.050*v,c[2]-.0635],[0,0,-1]],['#cfd6da',[1,.03,1,0]]);}
    if (near) { // ручка, повторитель, форсунки, дворники
      const h=onSide(s,.845,-.32);K.ball(add(h,[s*.022,0,0]),[.012,.012,.068],CHROME,10,6);K.ball(h,[.006,.024,.042],['#8f9396',[.6,.3,1,0]],10,5);
      const r=onSide(s,.800,.765),g=onSide(s,.806,.845);K.ball(add(r,[s*.002,0,0]),[.007,.015,.017],['#d8d4c8',[.1,.15,1,5]],10,6);for (let i=0;i<3;i++) K.box(add(g,[-.004,-.016+i*.010,-.045]),add(g,[.004,-.010+i*.010,.045]),BLACK);
      K.ball(hit(body,[s*.27,.5,1.02],[0,1,0]),[.012,.007,.016],CHROME,7,4);
    }
  }
  const W=(x,y,h)=>lift(hit(cab,[x,y,-.3],[0,0,1]),h,cab);
  if (near) for (const [x0,x1,y1] of [[.36,-.12,.985],[-.10,-.56,.995]]) {K.tube([W(x0,.945,.02),W(x0*.6+x1*.4,.972,.035),W(x0*.35+x1*.65,.982,.025)],.008,PLASTIC,5);K.tube([0,.25,.5,.75,1].map(t=>W(x0+(x1-x0)*(t*1.05),.955+(y1-.955)*t,.014)),.006,PLASTIC,4);}
  {const R=(x,y)=>lift(hit(cab,[x,y,-1],[0,0,-1]),.016,cab);if (near) K.tube([R(.0,.985),R(.12,1.0),R(.30,1.0)],.009,PLASTIC,5);}
  // номер настоящий: решение Дениса
  for (const [z,y,d] of [[1.838,.395,1],[-1.732,.755,-1]]) {K.M=mat4().makeRotationY(d>0?0:PI).setPosition(0,y,z);if (d<0) K.M.multiply(mat4().makeRotationX(-.2));K.box([-.272,-.07,-.012],[.272,.066,.004],PLASTIC);K.grid(1,1,(u,v)=>[[-.272+.544*u,-.070+.136*v,.006],[0,0,1]],['#fff',[0,.4,.3,6]]);K.M=null;}
  if (near) {K.tube(arr(9,i=>lift(onTail((i/8-.5)*.62,.842-.012*pow(i/4-1,4)),.016)),.012,CHROME,6);K.ball(onTail(0,.425),[.045,.020,.010],['#7d0d10',[0,.15,1,0]],12,6,.6);}
  K.M=mat4().makeRotationY(PI/2).setPosition(-.33,.222,-1.70);K.lathe([[.10,.031],[-.10,.031]],N(14,8),DARK,1);K.lathe([[-.10,.036],[.10,.036]],N(14,8),CHROME,1);K.M=null;
  K.ball([-.12,.215,-1.45],[.42,.075,.16],['#4a4744',[.4,.7,0,0]],N(12,6),N(6,4),.7);
  {const y=ROOF(-1.22);K.ball([0,y,-1.22],[.022,.022,.036],PLASTIC,N(8,5),N(5,3));K.tube([[0,y+.01,-1.22],[0,y+.19,-1.29],[0,y+.37,-1.36]],near?.0032:.006,PLASTIC,3);}
  if (near) cabin(K);
  return [K,G];
}

function wheel(K,near,turn,base) {const n=near?28:10,T=.825; // T: наружная плоскость шины
  if (!near) {K.lathe([[T-.19,.28],[T-.16,RW],[T-.03,RW],[T,.27],[T,.222]],n,RUBBER);K.lathe([[T-.008,.222],[T-.012,0]],n,['#9a9c9d',[.6,.4,.3,7]]);return;}
  K.lathe([[T-.195,.26],[T-.18,.298],[T-.165,RW],[T-.035,RW],[T-.012,.294],[T,.268],[T-.004,.224]],n,RUBBER);
  K.lathe([[T-.004,.226],[T+.001,.221],[T-.006,.208],[T-.05,.203],[T-.15,.198]],n,ALU,1);K.lathe([[T-.15,.2],[T-.15,0]],16,DARK);
  K.lathe([[T-.10,.145],[T-.095,.05]],20,['#5b5a58',[.8,.45,0,0]]);
  for (let i=0;i<8;i++) {K.M=base.clone().multiply(mat4().makeRotationX(turn+i*TAU/8));
    const S=[[-1,-.028],[-.94,-.004],[-.55,.003],[-.2,-.005],[.2,-.005],[.55,.003],[.94,-.004],[1,-.028]];
    K.grid(7,3,(u,v)=>{const [a,h]=S[Math.round(u*7)],r=.045+v*.165,w=.0225+.004*v,x=T-.012-.016*(1-v)+.006*sin(v*PI),a0=S[max(0,Math.round(u*7)-1)],a1=S[min(7,Math.round(u*7)+1)];return [[x+h*(v>.9?.8:1),r,a*w],unit([(a1[0]-a0[0])*w,0,-(a1[1]-a0[1])])];},ALU);}
  K.M=base;K.lathe([[T-.045,.062],[T-.022,.060],[T-.018,.052]],16,ALU);K.lathe([[T-.018,.052],[T-.020,.030]],16,['#77797a',[.7,.4,.3,0]]);K.lathe([[T-.020,.030],[T-.012,.027],[T-.010,0]],14,BLACK);
  for (let i=0;i<4;i++) {const a=turn+.39+i*TAU/4;K.ball([T-.018,cos(a)*.042,sin(a)*.042],[.006,.008,.008],['#3a3b3c',[.8,.4,0,0]],6,4);}
}
// капот: всё выше линии решётки и перед стойкой, вместе с фарами; та же граница в шейдере (hz)
const hoodZone=(x,y,z)=>{x=abs(x);if (z>1.2&&hypot((x-.578)/.19,(y-.655)/.20)<1) return .1;
  return min(z-.945+(y-.68)*.5,y-.512,x>.5?hypot(y-RW,z-ZF)-.401:9,z-.86+.26*x*x/.49);};
const HY=.925,HZ=.80,WC=[.36,.91,.25],WN=unit([0,.62,-.78]); // петля капота, центр и ось руля
function engine(E) {E.pt=5;
  const TUB=['#74787b',[.2,.55,.2,0]],GREY=['#9a9da0',[.4,.5,0,0]],BLK=['#3a3c3f',[0,.55,.1,0]],HOSE=['#232527',[0,.6,.1,0]];
  E.grid(28,16,(u,v)=>{const z=.83+.93*v,a=u*2-1,y1=max(.52,RW+sqrt(max(0,.126-(z-ZF)**2))),X=max(.3,abs(onSide(1,y1,min(z,1.60))[0])-.012)*(z>1.6?1-(z-1.6)*2.6:1);let x=a*X,y=abs(x)>.46?y1:.40;if (z>1.66) y=max(y,.515);const zz=min(z,noseZ(abs(x),y)-.02);
    return [[x,y,zz],unit([-Math.sign(x)*(abs(abs(x)-.46)<.05?1:0),1,z>1.6?-.6:0])];},TUB);
  E.box([-.70,.40,.80],[.70,.885,.835],BLK);
  E.box([-.27,.42,1.03],[.31,.70,1.36],GREY);E.box([-.25,.70,1.07],[.29,.775,1.31],BLK);for (const x of [-.17,-.04,.09,.22]) E.ball([x,.778,1.19],[.030,.018,.055],HOSE,8,5,.7);E.ball([.0,.785,1.10],[.13,.012,.018],['#a9adb0',[.8,.3,0,0]],8,4,.5);
  E.lathe([[-.02,.036],[.02,.036],[.021,0]].map(q=>q),12,HOSE);
  E.box([-.62,.655,.92],[-.36,.80,1.10],BLK);E.box([-.62,.80,.92],[-.36,.815,1.10],['#8e2420',[0,.5,.1,0]]);E.ball([-.42,.825,.97],[.018,.018,.018],['#b9b9b4',[.8,.4,0,0]],7,5);
  E.ball([.47,.735,1.02],[.115,.085,.13],BLK,12,7,.55);E.tube([[.40,.76,1.10],[.30,.79,1.20],[.16,.76,1.36],[.02,.70,1.42]],.030,HOSE,8);E.tube([[-.24,.70,1.34],[-.34,.72,1.42],[-.38,.66,1.52]],.020,HOSE,7);E.tube([[.30,.62,1.30],[.42,.60,1.45],[.36,.58,1.58]],.020,HOSE,7);
  for (const s of [1,-1]) {E.M=mat4().makeRotationZ(PI/2).setPosition(s*.585,.70,1.20);E.lathe([[-.03,.085],[.015,.080],[.035,.05],[.036,0]],16,GREY);E.M=null;}
  E.box([-.40,.50,1.565],[.40,.668,1.60],['#33363a',[.6,.6,0,0]]);E.box([-.46,.668,1.55],[.46,.69,1.61],TUB);
  E.ball([.60,.70,1.42],[.05,.045,.06],['#c9ccc6',[0,.5,.1,0]],9,6,.7);E.ball([.60,.748,1.42],[.026,.014,.026],['#2f62a8',[0,.5,.1,0]],8,5);
  E.pt=0;}
// салон изнутри: потолок, стойки и рамки окон по той же форме кабины; рисуется только с места водителя
function inner(K) {shell(K,cab,30,16,.90,-1.1,.15,.26,PI*1.02,.75,.48,['#8f908b',[0,.95,0,2]]);
  const SIL=['#9fa3a5',[.6,.35,.2,0]],TR=['#2b2d30',[0,.8,0,0]],face=(c,R,x)=>{K.grid(24,1,(u,v)=>[[c[0]+cos(u*TAU)*R*v,c[1]+sin(u*TAU)*R*v*.94,c[2]+sin(u*TAU)*R*v*.34],WN,.5-cos(u*TAU)*v*.5,.5+sin(u*TAU)*v*.5],['#0b0c0d',[0,.4,.2,8]]);K.tube(ring(24,a=>[c[0]+cos(a)*R,c[1]+sin(a)*R*.94,c[2]+sin(a)*R*.34-.003]),.007,SIL,5,true);};
  face([0,.965,.375],.098);face([.36,1.035,.40],.052);K.ball([.36,1.03,.43],[.064,.064,.035],TR,12,7);K.ball([0,.96,.41],[.112,.108,.03],TR,14,7);
  K.box([-.115,.50,.27],[.115,.86,.40],TR);for (const s of [1,-1]) K.tube([[s*.125,.44,.24],[s*.125,.70,.27],[s*.125,.87,.32]],.016,SIL,7);
  for (let i=0;i<5;i++) K.ball([-.07+i*.035,.655,.262],[.006,.020,.010],SIL,6,5);for (const x of [-.06,0,.06]) K.ball([x,.755,.266],[.021,.021,.012],TR,10,6);
  for (const s of [1,-1]) {K.tube(ring(16,a=>[s*(.36+.0)+cos(a)*(s>0?.0:.055),.90+sin(a)*(s>0?0:.05),.352+.012]),s>0?.0004:.008,SIL,5,true);K.tube(ring(16,a=>[s*.60+cos(a)*.045,.90+sin(a)*.045,.350]),.008,SIL,5,true);K.grid(12,1,(u,v)=>[[s*.60+cos(u*TAU)*.042*v,.90+sin(u*TAU)*.042*v,.349],[0,0,-1]],BLACK);
    K.box([s*.655-.02,.62,-.42],[s*.655+.02,.70,.28],TR);K.tube(ring(20,a=>[s*.685,.775+sin(a)*.085,-.10+cos(a)*.27]),.010,SIL,6,true);K.box([s*.64-.03,.925,-1.4],[s*.64+.07,.955,.56],TR);
    K.box([s*.36-.17,1.292,.10],[s*.36+.17,1.306,.23],['#a5a69f',[0,.9,0,0]]);}
  K.box([-.68,.86,.36],[.68,.905,.66],PLASTIC);
  K.tube([[0,1.335,.14],[0,1.29,.17]],.010,TR,6);K.ball([0,1.262,.165],[.125,.036,.018],TR,14,7,.7);K.grid(14,1,(u,v)=>[[cos(u*TAU)*.112*v,1.262+sin(u*TAU)*.027*v,.1455],[0,.1,-1]],['#7d868b',[1,.05,.5,0]]);
  K.tube([[0,.47,.05],[0,.60,.03],[0,.665,.02]],.013,SIL,7);K.ball([0,.69,.018],[.026,.028,.026],BLACK,10,7);K.box([-.09,.46,-.30],[.09,.54,.22],TR);K.tube([[-.04,.55,-.28],[-.04,.60,-.10]],.017,TR,7);
}
function cabin(K) {
  K.box([-.70,.42,-1.45],[.70,.46,.75],DARK);for (const s of [1,-1]) K.box([s*.70-.01,.42,-1.45],[s*.70+.01,.93,.62],SEAT);
  K.grid(10,5,(u,v)=>{const x=(u-.5)*1.36,a=v*PI*.55;return [[x,.80+.115*sin(a),.50+(.22-.15*x*x)*cos(a)],unit([0,sin(a)+.2,-.4])];},PLASTIC);K.box([-.68,.55,.34],[.68,.82,.52],PLASTIC);
  for (const s of [.36,-.36]) {K.ball([s,.56,-.12],[.25,.085,.27],SEAT,12,6,.6);K.ball([s,.86,-.40],[.235,.33,.075],SEAT,12,8,.65);K.ball([s,1.19,-.45],[.125,.075,.045],SEAT,10,6,.7);}
  K.ball([0,.62,-1.0],[.58,.08,.22],SEAT,10,5,.6);K.ball([0,.88,-1.26],[.58,.20,.06],SEAT,10,6,.6);
  const c=WC,n=WN,up=unit([0,.78,.62]),P=(a,r,h=0)=>add(add(add(c,[1,0,0],cos(a)*r),up,sin(a)*r),n,h);K.pt=4;
  K.tube(ring(24,a=>P(a,.180)),.014,PLASTIC,6,true);K.ball(c,[.06,.055,.03],SEAT,10,6);for (const a of [.15,PI-.15,-PI/2]) K.tube([P(a,.05),P(a,.175)],.015,['#b9bbbd',[.1,.4,0,0]],5);K.pt=0;
  K.ball([0,.955,.43],[.075,.075,.02],['#33353a',[0,.5,.3,0]],12,6);
}

// табличка вместе с рамкой, 1024 × 256
function plate(){const e=document.createElement('canvas');e.width=1024;e.height=256;const g=e.getContext('2d'),R=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const T=(t,f,c,x,y,w)=>{g.font=f;g.fillStyle=c;g.save();g.translate(x,y);g.scale(w/g.measureText(t).width,1);g.fillText(t,0,0);g.restore();},F="500 196px 'DIN Alternate',Bahnschrift,'Arial Narrow',Arial";
  R('#141516',0,0,1024,256);R('#e8e9e4',22,12,980,200);R('#1f57a8',22,12,74,200);R('#4f9fd8',36,32,46,22);R('#e9b93a',36,54,46,22);T('UA','700 44px Arial','#dfe6ee',32,184,54);
  T('KA',F,'#17171a',106,182,200);T('0485',F,'#17171a',352,182,344);R('#17171a',772,42,20,140);T('B',F,'#17171a',842,182,100);
  T('Обережно, Дід!','700 34px Arial','#e6e6e2',342,244,270);for(const x of [232,728]){g.fillStyle='#c9cbca';g.beginPath();g.arc(x,233,15,0,7);g.fill();}
  const t=new THREE.CanvasTexture(e);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
// шейдер
const num=v=>`(${v.toFixed(4)})`;
const GL=`
#define ss smoothstep
#define C diffuseColor.rgb
uniform vec3 uZen,uHor,uAir;uniform vec4 uLamp[4];uniform float uOn;uniform float uBlink,uH,uHk,uIn;uniform vec2 uLi,uV;uniform sampler2D uPl;uniform mat4 uInv;
varying vec3 vL,vLN,vW;varying vec4 vM;varying vec2 vU;varying float vP;
float hz(vec3 p){float x=abs(p.x);if(p.z>1.2&&length(vec2((x-.578)/.19,(p.y-.655)/.20))<1.)return .1;return min(min(p.z-.945+(p.y-.68)*.5,p.y-.512),min(x>.5?length(p.yz-vec2(${num(RW)},${num(ZF)}))-.401:9.,p.z-.86+.26*x*x/.49));}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n21(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float f21(vec2 p){return n21(p)*.6+n21(p*2.3+7.)*.3+n21(p*5.1+3.)*.1;}
// окружение: небо, деревья склона (z<0), фасад дома (z>0), асфальт; b размытие
vec3 env(vec3 P,vec3 R,float b){
  float y=R.y;vec3 c=mix(uHor,uZen,pow(clamp(y,0.,1.),.55));c+=(uHor-c)*.55*ss(.42,.75,f21(R.xz/(abs(y)+.25)*1.6+3.))*(1.-b*.6);c=mix(c,vec3(dot(c,vec3(.3,.55,.15))),.30+.35*b);
  float az=atan(R.x,-R.z),w=.03+b*.5;
  float tl=(P.z>6.?.28:R.z<0.?.46:.12)+.30*(f21(vec2(az*3.2,1.))-.5)+.10*(n21(vec2(az*22.,y*20.))-.5)*(1.-b);
  float leaf=ss(tl+w,tl-w,y);leaf*=1.-.5*ss(.52,.62,n21(vec2(az*30.,y*34.)))*(1.-b)*ss(tl-.35,tl,y);
  c=mix(c,uAir*mix(vec3(.075,.085,.045),vec3(.20,.225,.12),n21(vec2(az*9.,y*12.))),leaf);
  float ft=((P.z>6.?${num(BLD.z1)}:0.)-P.z)/(abs(R.z)<.02?.02:R.z);if(ft>0.&&abs(R.z)>.02){vec3 q=P+R*ft;float k=ss(16.4+b*6.,16.2-b*6.,q.y)*ss(${num(BLD.x0)},${num(BLD.x0+1)},q.x)*ss(${num(BLD.x1)},${num(BLD.x1-1)},q.x);
    vec2 g=abs(fract(vec2(q.x/3.1,q.y/2.8-.05))-.5);float s=.03+b*.3,wn=ss(.27+s,.27-s,g.x)*ss(.28+s,.28-s,g.y);
    c=mix(c,uAir*mix(vec3(.44,.36,.25),vec3(.16,.19,.22),wn*.45),k);}
  vec3 gr=(uAir*vec3(.30,.29,.27)+vec3(.16,.08,.02)*uOn)*mix(.45,1.,ss(-.9,-.12,y));return mix(c,gr,ss(.02+b*.3,-.02-b*.3,y));
}
float ln(float d,float w){float f=fwidth(d)+1e-5;return (1.-ss(w,w+f,abs(d)))*min(1.,w*2.2/f);}
float st(float d){float f=fwidth(d)+1e-5;return clamp(.5-d/f,0.,1.);}
float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float comb(vec2 p){p.x*=1.1547;float o=mod(floor(p.x),2.)*.5;vec2 f=fract(vec2(p.x,p.y+o))-.5;return length(f);}`;
// подвижные части в вершинах: колёса и руль, капот на петле, качание кузова; лишних сеток нет
const MOVE=`attribute vec4 aM;varying vec3 vL,vLN,vW;varying vec4 vM;varying vec2 vU;varying float vP;uniform vec2 uW,uLe;uniform float uHk,uH;
vec3 mv(vec3 p,float w){float k=floor(aM.w*.1+.01);
  if(k>.5&&k<3.5){vec3 h=vec3(k<1.5?.73:k<2.5?-.73:0.,${num(RW)},k<2.5?${num(ZF)}:${num(ZR)})*w;p-=h;float c=cos(uW.y),s=sin(uW.y);p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);
    if(k<2.5){c=cos(uW.x);s=sin(uW.x);p.xz=vec2(p.x*c+p.z*s,p.z*c-p.x*s);}return p+h;}
  if(k>3.5&&k<4.5){vec3 o=vec3(${WC})*w,n=vec3(${WN});float a=uW.x*7.,c=cos(a),s=sin(a);p-=o;p=p*c+cross(n,p)*s+n*dot(n,p)*(1.-c)+o;}
  if(uH>.5&&uH<1.5){vec2 o=vec2(${num(HY)},${num(HZ)})*w;p.yz-=o;float a=uHk*.98,c=cos(a),s=sin(a);p.yz=vec2(p.y*c+p.z*s,p.z*c-p.y*s)+o;}
  float y=p.y-.45*w;return p+vec3(-uLe.y*y,uLe.y*p.x-uLe.x*p.z,uLe.x*y);}`;
const PAINT=`
vec3 p=vL,n=normalize(vLN);float ax=abs(p.x),kind=floor(vM.w+.5);vec4 mt=vec4(vM.xyz,1.);vec3 emi=vec3(0.);float glassA=1.;
if(uH>.5&&uH<1.5){if(hz(p)<0.)discard;}else if(uHk>0.&&uFar<.5&&vP<.5&&hz(p)>0.)discard; // капот поднят: его кусок рисует отдельная сетка
vec3 blk=vec3(.011,.0115,.012);float far=length(fwidth(p));
if(kind==1.){
  float rf=length(p.yz-vec2(${num(RW)},${num(ZF)})),rr=length(p.yz-vec2(${num(RW)},${num(ZR)}));
  if(ax>.46&&min(rf,rr)<.337) discard;
  if(p.y>.88&&p.z<.765-(p.y-.93)*1.36-.26*ax*ax/.49&&p.z>-1.60+(p.y-.95)*.46+.13*ax*ax/.49&&ax<.728-.36*(p.y-.95)-.035*pow((p.z+.3)/1.1,2.)) discard;
  float seam=0.,side=step(.62,abs(n.x)),wz=.815-.26*ax*ax/.49,d=p.z-wz;
  float belt=step(.31,p.y);
  seam=max(seam,ln(p.z-.71+.02*ss(.6,.95,p.y),.0022)*step(.86,abs(n.x))*belt);
  seam=max(seam,ln(p.z+.445+.03*ss(.75,1.,p.y)-.02*ss(.5,.3,p.y),.0022)*side*belt);
  if(p.z>.74&&p.z<1.2&&abs(n.x)>.86) seam=max(seam,ln((p.z-.945)+(p.y-.68)*.50,.0022));
  float gx=ax/.455,gy=(p.y-.548)/.148;float nose=step(1.2,p.z)*step(.05,n.z);
  float grl=gy>0.?pow(gx,3.2)+gy*gy-1.:1.;
  if(p.z>1.3) seam=max(seam,ln(p.y-.512,.0028)*step(0.,grl));
  if(p.z<-.9){float tx=.505+.10*ss(.62,.98,p.y),tg=rb(vec2(p.x/(tx/.55),p.y-.92),vec2(.55,.298),.05);
    if(n.z<-.2) seam=max(seam,ln(tg,.0025));seam=max(seam,ln(p.y-.618,.0025)*step(0.,tg)*step(p.z,-1.3));}
  if(p.x>0.) seam=max(seam,ln(length(p.yz-vec2(.80,-1.03))-.078,.002)*side);
  vec3 dirt=vec3(.15,.14,.125);
  float sp=n21(p.zy*vec2(38.,46.)+p.x*20.),mud=ss(.62,.20,p.y)*.30+.32*ss(.62,.36,rr)*ss(-1.3,-.9,p.z)+.30*ss(.62,.36,rf)*ss(1.2,.9,p.z);
  mud*=.55+.75*f21(p.zy*7.+p.x*5.);mud+=.05*ss(.55,.9,n.y)*f21(p.xz*9.);mud+=mud*.8*ss(.72,.80,sp);
  float fl=h21(floor(p.xz*900.)+floor(p.y*900.)*17.);C*=1.+(fl-.5)*.30*ss(.004,.0006,far);
  float chip=step(.988,h21(floor(p.xy*vec2(70.,90.))))*ss(.24,.12,length(fract(p.xy*vec2(70.,90.))-.5))*step(1.35,p.z)*step(.56,p.y);
  C*=1.-.55*chip;
  float pl=st(p.y-.325)*step(.5,ax)*side;pl=max(pl,st(p.y-.205));pl=max(pl,st(min(rf,rr)-.400)*step(.5,ax)*step(.0,abs(n.x)-.12));
  pl=max(pl,step(.5,ax)*st(p.y-.50)*step(.2,p.z)*st(p.z-${num(ZF)}-.36-(.52-p.y)*.22)*step(${num(ZF)},p.z));pl=max(pl,step(.5,ax)*st(p.y-.50)*step(p.z,${num(ZR)})*st(${num(ZR)}-.35-(.52-p.y)*.16-p.z));pl=max(pl,st(p.y-.300)*step(p.z,-1.2));
  float cowl=st(d-.045)*step(.5,n.y)*step(0.,p.z)*step(ax,.72);pl=max(pl,cowl);
  float vent=st(rb(vec2(ax-.355,d-.098+.03*(ax-.35)),vec2(.165,.034),.02))*step(.5,n.y),ho=ss(.42,.34,comb(vec2(ax,d)/.0125));ho=mix(ho,.45,ss(.002,.006,far));
  pl=max(pl,vent);C=mix(C,vec3(.026,.027,.028),pl);mt.x*=1.-pl;mt.y=mix(mt.y,.62,pl);mt.z*=1.-pl*.92;C*=1.-vent*ho*.85;
  {float in1=st(p.y>.50?grl*.10:1.),bars=ss(.25,.42,abs(fract((p.y-.5865)/.031)-.5));
    float slot=st(rb(p.xy-vec2(0.,.474),vec2(.435,.021),.018)),low=st(rb(p.xy-vec2(0.,.268),vec2(.43,.047),.04)),msh=ss(.36,.46,comb(p.xy/.016));msh=mix(msh,.4,ss(.003,.008,far));
    float k=max(in1,max(slot,low))*nose;C=mix(C,blk*(.4+1.6*msh*low),k);mt=mix(mt,vec4(0.,.8,0.,1.),k);
    float b2=in1*bars*uFar*nose;C=mix(C,vec3(.75),b2);mt=mix(mt,vec4(1.,.15,.3,1.),b2);}
  float dk=clamp(mud,0.,.6)*(1.-.75*pl);C=mix(C,dirt,dk);mt.x*=1.-dk;mt.y=mix(mt.y,.85,dk);mt.z*=1.-dk*.9;
  C=mix(C,blk*.6,seam);mt.xz*=1.-seam;
} else if(kind==2.){
  float yy=p.y-.93,dF=(p.z-(.815-yy*1.36-.26*ax*ax/.49))*.6,dR=(-1.665+(p.y-.95)*.46+.13*ax*ax/.49-p.z)*.9;
  float dS=(ax-(.762-.36*(p.y-.95)-.10*(p.y-.95)*abs(p.y-.95)-.035*pow((p.z+.3)/1.1,2.)))*.94;
  float rl=1.312-.055*ax*ax/.36+.035*ss(-1.3,-.3,p.z);
  float g;vec3 t;float e=.030;
  if(dF>max(dS,dR)){g=max(dS-dF+e,p.y-(1.315-.05*ax*ax/.36));glassA=.24;mt.z=.45;t=vec3(.012,.020,.018);g=max(g,.962-p.y);}
  else if(dR>dS){g=max(max(dS-dR+e,p.y-1.262),.985-p.y);glassA=.78;t=vec3(.008,.010,.012);}
  else {float bp=abs(p.z+.455+(p.y-.98)*.28)-.022;g=max(max(max(dF-dS+e*.9,dR-dS+e*.7),p.y-(rl-.045)),-bp);glassA=p.z>-.46?.66:.82;t=vec3(.008,.011,.012);}
  float o=1.-st(g);C=mix(t,vec3(.0085,.009,.010),o);glassA=mix(glassA,1.,o);mt=vec4(0.,.07,1.,1.);
  C=mix(C,vec3(.03),.5*ln(g,.004));
  float jt=ln(p.y-rl,.003)*step(n.y,.8)*step(dF,dS);C*=1.-.6*jt;mt.z*=1.-.7*jt;
  float du=ss(.5,.95,n.y)*(.35+.65*f21(p.xz*6.));C+=vec3(.030,.028,.024)*du;mt.z*=1.-.18*du;
  if(dF>dS){float s=st(rb(vec2(p.x+.53,p.y-1.005),vec2(.045,.028),.004));C=mix(C,mix(vec3(.10,.42,.36),vec3(.55,.75,.70),step(.55,n21(p.xy*vec2(90.,160.)))),s);glassA=mix(glassA,1.,s);}
  if(uH>1.5){if(o<.5)discard;C=mix(vec3(.36,.36,.335),vec3(.05),ss(1.0,.95,p.y))*(.93+.07*n21(p.xz*180.));mt=vec4(0.,.95,0.,1.);glassA=1.;}
} else if(kind==3.){
  vec2 u=vU*2.-1.;float r=length(u*vec2(.86,1.));vec3 V=normalize((uInv*vec4(cameraPosition-vW,0.)).xyz);vec2 q=u-V.xy*.10*(1.-r);
  vec3 c=mix(vec3(.86,.86,.80),vec3(.40,.41,.39),ss(-.4,1.1,q.y+.5*q.x));c*=.94+.07*sin(q.x*46.)*step(0.,q.y+.1);
  vec3 c0=mix(vec3(1.7,1.58,1.2),vec3(.2),ss(.62,.86,r));float up=ss(.4,.75,V.y),a=length(q-vec2(-.20,-.34)),b=length(q-vec2(.22,-.30));
  c=mix(c,vec3(.16,.17,.16),ss(.29,.24,b));c=mix(c,vec3(.36,.37,.34),ss(.15,.06,b));c=mix(c,vec3(.10,.11,.11),ss(.31,.26,a));c=mix(c,vec3(.33,.37,.37),ss(.20,.08,length(q-vec2(-.21,-.30))));
  c=mix(c,vec3(.95),max(max(ln(a-.31,.022),ln(b-.28,.018)),ss(.07,.03,length(q-vec2(-.27,-.24)))));c=mix(c,vec3(.72,.70,.58),.22);c*=1.-.55*ss(.80,1.,length(u));C=mix(c*.95,c0*(.93+.07*sin(q.x*46.)),up);mt=vec4(.05,.35,1.-.6*up,1.);emi=vec3(1.,.93,.78)*uLi.y*(.05+.75*ss(.34,.05,a)+.22*ss(.30,.10,b));
} else if(kind==4.){
  vec2 q=vU*vec2(60.,110.);float dots=.82+.18*ss(.5,.2,length(fract(q)-.5));vec3 c=mix(vec3(.17,.008,.012),vec3(.30,.02,.022),vU.y);c=mix(c,vec3(.32,.07,.065),ss(.40,.46,vU.y)*ss(.72,.66,vU.y));c=mix(c,vec3(.24,.10,.095),ss(.16,.10,length((vU-vec2(.5,.17))*vec2(.6,1.))));
  C=c*dots;mt=vec4(0.,.25,1.,1.);emi=vec3(1.6,.42,.03)*uBlink*ss(.36,.46,vU.y)*ss(.76,.66,vU.y)+vec3(1.1,.03,.02)*(uLi.x+.18*uLi.y)*(ss(.60,.74,vU.y)+ss(.36,.24,vU.y)*.6);
} else if(kind==5.){float w=.75+.25*sin(p.x*900.);C*=w*.8;emi=vec3(2.6,.85,.05)*uBlink;}
else if(kind==6.) C=texture2D(uPl,vU).rgb;
else if(kind==7.){vec2 q=p.yz-vec2(${num(RW)},p.z>0.?${num(ZF)}:${num(ZR)});float r=length(q),a=abs(fract(atan(q.y,q.x)/6.2832*8.)-.5)*r*.785;C*=mix(.10,1.,max(ss(.030,.022,a),max(step(r,.055),step(.205,r))));}
else if(kind==8.){vec2 q=vU*2.-1.;float r=length(q),a=atan(q.x,q.y),v=p.x>.2?uV.y:uV.x,aa=clamp(a,-2.3,2.3),t=abs(fract((aa+2.3)/4.6*12.)-.5);float k=ss(.40,.46,t)*step(.74,r)*step(r,.92)*step(abs(a),2.42);float na=-2.3+4.6*clamp(v,0.,1.);vec2 d=vec2(sin(na),cos(na));float nd=abs(q.x*d.y-q.y*d.x),nl=ss(.045,.02,nd)*step(0.,dot(q,d))*step(r,.80);
  C=mix(vec3(.018),vec3(.75,.74,.68),k);C=mix(C,vec3(.85,.16,.05),max(nl,step(r,.11)*.6));emi=C*uLi.y*.40;}
if(uH>.5&&uH<1.5&&!gl_FrontFacing){C=vec3(.030,.031,.032);mt=vec4(0.,.85,0.,1.);emi=vec3(0.);}`;
const SPEC=`
{vec3 Nw=inverseTransformDirection(normal,viewMatrix),Vw=normalize(cameraPosition-vWP0),R=reflect(-Vw,Nw);float nv=clamp(dot(Nw,Vw),0.,1.),fr=pow(1.-nv,5.);
  float occ=mix(1.,.38,ss(.55,.05,vL.y)*(.55-.45*Nw.y));if(kind<.5&&min(abs(vL.z-${num(ZF)}),abs(vL.z-${num(ZR)}))<.33&&vL.y<.62&&abs(vL.x)<.80) occ*=.5;
  #if NUM_DIR_LIGHTS>0
    reflectedLight.directDiffuse*=ss(.0,.30,dot(normal,directLight.direction));
  #endif
  if(kind==1.) reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,vec3(dot(reflectedLight.indirectDiffuse,vec3(.3,.55,.15))),.45);
  if(uH>1.5||(uIn>.5&&abs(vL.x)<.715&&vL.y>.41&&vL.y<1.27&&vL.z<.75&&vP<4.5)){reflectedLight.directDiffuse*=.22;reflectedLight.directSpecular*=0.;reflectedLight.indirectDiffuse*=kind<.5?2.1:.95;} // под крышей солнца мало
  reflectedLight.indirectDiffuse*=occ;vec3 f0=mix(vec3(.04),C,mt.x);
  vec3 s=(mt.y>.6?uHor*.4:env(vW,R,clamp(mt.y*1.5,0.,1.)))*(f0+(1.-f0)*fr*(1.-mt.y)*.6)*(mt.x+(1.-mt.y)*.5);
  for(int i=0;i<4;i++){vec3 d=uLamp[i].xyz-vW;float q=dot(d,d);d*=inversesqrt(q);vec3 e=vec3(1.,.56,.17)*uLamp[i].w*uOn/(1.+q*(i==3?.55:.03));reflectedLight.directDiffuse+=C*e*max(0.,dot(Nw,d)*.8+.2)*occ;float a=max(dot(R,d),0.);s+=e*(mt.z*pow(a,700.)*4.+(1.-mt.y)*f0*pow(a,14.)*.9);}
  float cf=mt.z*(.045+.80*fr);if(mt.z>.02){s=s*(1.-cf)+env(vW,R,.0)*cf;
    #if NUM_DIR_LIGHTS>0
      float a=max(dot(reflect(-geometryViewDir,normal),directLight.direction),0.);s+=directLight.color*cf*(pow(a,900.)*30.+pow(a,60.)*.25);
    #endif
  }
  reflectedLight.indirectSpecular=s*occ;totalEmissiveRadiance+=emi*3.;}`;

export default function (ctx) {
  const {scene,camera}=ctx,root=new THREE.Group();root.name='mini';
  const uni={uZen:{value:new THREE.Color('#3a7cc6')},uHor:{value:new THREE.Color('#d9d8c8')},uAir:{value:new THREE.Color(1,1,1)},uBlink:{value:0},uHk:{value:0},uIn:{value:0},uLi:{value:new THREE.Vector2()},uV:{value:new THREE.Vector2()},uW:{value:new THREE.Vector2()},uLe:{value:new THREE.Vector2()},uPl:{value:plate()},uInv:{value:mat4()},uOn:{value:0},uLamp:{value:arr(4,()=>new THREE.Vector4(0,-99,0,0))}};
  {const q={uniforms:{},vertexShader:'',fragmentShader:''};ctx.mats.facade.onBeforeCompile(q);const {uOn,uLamp}=q.uniforms;if (uOn&&uLamp?.value.length===4) Object.assign(uni,{uOn,uLamp});} // те же фонари, что у двора
  // part: 0 кузов, 1 поднятый капот, 2 салон изнутри
  const make=(far,glass,part=0)=>{const m=new THREE.MeshStandardMaterial({vertexColors:true,transparent:glass,side:part?THREE.DoubleSide:THREE.FrontSide});
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,uni,{uFar:{value:far},uH:{value:part}});
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+MOVE).replace('#include <beginnormal_vertex>','vec3 objectNormal=mv(normal,0.);')
        .replace('#include <begin_vertex>','vec3 transformed=mv(position,1.);').replace('#include <project_vertex>','#include <project_vertex>\nvL=position; vLN=normal; vP=floor(aM.w*.1+.01); vM=vec4(aM.xyz,aM.w-10.*vP); vU=uv; vW=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uFar;'+GL).replace('#include <color_fragment>','#include <color_fragment>\n'+PAINT)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=mt.y;').replace('#include <metalnessmap_fragment>','float metalnessFactor=mt.x*.6;')
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+SPEC.replaceAll('vWP0','vW'));
      if (glass) s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`{vec3 sp=reflectedLight.directSpecular+reflectedLight.indirectSpecular;float A=clamp(max(glassA,dot(sp,vec3(.3,.6,.1))),0.,1.);
        gl_FragColor=vec4(((outgoingLight-sp)*glassA+sp)/A,A);}`);};
    m.customProgramCacheKey=()=>'mini'+far+glass;return m;};

  // место: четыре колеса на земле
  const gy=(x,z)=>ctx.groundY?.(x,z)??0,mid=vec(),M={root,x:PLACE.x,y:0,z:PLACE.z,yaw:PLACE.ry,box:{},colliders:[],hoodAt:vec(),door:[1.35,.1],seat:{driver:[.36,1.17,-.12],pass:[-.36,.50,-.12]}};ctx.mini=M;
  const set=M.set=(x,y,z,yaw,pitch=0,roll=0)=>{M.x=x;M.y=y;M.z=z;M.yaw=yaw;root.position.set(x,y,z);root.rotation.set(pitch,yaw,roll,'YXZ');root.updateMatrix();uni.uInv.value.copy(root.matrix).invert();mid.set(x,y+.7,z);M.hoodAt.set(0,.74,1.30).applyMatrix4(root.matrix);};
  root.matrixAutoUpdate=false;scene.add(root);
  {const s=sin(PLACE.ry),c=cos(PLACE.ry),W=[[.73,ZF],[-.73,ZF],[.73,ZR],[-.73,ZR]].map(([x,z])=>gy(PLACE.x+c*x+s*z,PLACE.z-s*x+c*z));
    set(PLACE.x,(W[0]+W[1]+W[2]+W[3])/4,PLACE.z,PLACE.ry,Math.atan2(W[2]+W[3]-W[0]-W[1],2*(ZF-ZR)),Math.atan2(W[0]+W[2]-W[1]-W[3],2*1.46));}

  const near=new THREE.Group(),[K,G]=build(1),[F]=build(.30),body3=K.mesh(make(0,false),'mini:body'),glass=G.mesh(make(0,true),'mini:glass'),far=F.mesh(make(1,false),'mini:far');
  near.add(body3,glass);root.add(near,far);far.visible=false;glass.renderOrder=2;
  // капот: те же вершины, свой список треугольников; мотор и салон рисуются, только когда их видно
  const lid=new THREE.Group(),cabinIn=new THREE.Group();lid.visible=cabinIn.visible=false;near.add(lid,cabinIn);
  {const g=new THREE.BufferGeometry(),I=K.i,ok=i=>K.m[i*4+3]<10&&hoodZone(K.p[i*3],K.p[i*3+1],K.p[i*3+2])>-.09,ix=[];Object.assign(g.attributes,body3.geometry.attributes);
    for (let i=0;i<I.length;i+=3) if (ok(I[i])||ok(I[i+1])||ok(I[i+2])) ix.push(I[i],I[i+1],I[i+2]);g.setIndex(ix);
    const h=new THREE.Mesh(g,make(0,false,1)),E=new Kit(),N=new Kit();h.name='mini:hood';h.receiveShadow=true;engine(E);inner(N);const e=E.mesh(body3.material,'mini:engine'),n=N.mesh(make(0,false,2),'mini:inside');e.castShadow=n.castShadow=false;lid.add(h,e);cabinIn.add(n);}
  { // мягкая тень под днищем
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,vertexShader:'varying vec2 u; void main(){ u=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:'varying vec2 u; void main(){ vec2 q=abs(u)-vec2(.62,1.55); float d=length(max(q,0.))+min(max(q.x,q.y),0.); gl_FragColor=vec4(0.,0.,0.,.62*smoothstep(.36,-.30,d)); }'});
    const g=new THREE.PlaneGeometry(2.4,4.4);g.rotateX(-PI/2);const s=new THREE.Mesh(g,m);s.position.y=.012;s.name='mini:shade';s.renderOrder=1;root.add(s);}

  // столкновения: 6 × 2 коротких коробок, под любым углом почти повторяют кузов; объекты всегда одни и те же
  for (let i=0;i<12;i++) {const c={x0:0,x1:0,y0:0,y1:0,z0:0,z1:0};M.colliders.push(c);ctx.colliders.push(c);}
  body3.geometry.computeBoundingBox();const bb=new THREE.Box3(),tip={pos:vec(),r:3.4,label:()=>open?'Lock the Mini':'Unlock the Mini',act:()=>{open=!open;blinks=open?2:1;blinkT=0;chirp(blinks);},get off() {return !!ctx.drive?.on;}};
  function settle() {const s=sin(M.yaw),c=cos(M.yaw);
    M.colliders.forEach((q,i)=>{const j=i>>1,a=-1.80+j*.607,b=a+.607,l=i&1?0:-.84,X=[],Z=[];for (const x of [l,l+.84]) for (const z of [a,b]) {X.push(M.x+c*x+s*z);Z.push(M.z-s*x+c*z);}
      q.x0=min(...X);q.x1=max(...X);q.z0=min(...Z);q.z1=max(...Z);q.y0=M.y-.3;q.y1=M.y+(j<4?1.42:.95);});
    bb.copy(body3.geometry.boundingBox).applyMatrix4(root.matrix);Object.assign(M.box,{x0:bb.min.x,x1:bb.max.x,y0:bb.min.y,y1:bb.max.y,z0:bb.min.z,z1:bb.max.z});tip.pos.set(M.x,M.y+.95,M.z);}
  settle();M.near=near;M.far=far;let sitIn=false,moved=false;
  M.park=()=>{settle();moved=true;ctx.shadowsDirty();}; // голуби пересядут, когда улетят все
  M.wheels=(steer,spin)=>{uni.uW.value.set(steer,spin%TAU);const d=ctx.drive;if (d) uni.uV.value.set(abs(d.speed||0)*3.6/200,(d.rpm||0)/(d.rpm>20?8000:1));};
  M.lean=(p,q)=>uni.uLe.value.set(p,q);
  M.lights=({brake=false,head=false}={})=>uni.uLi.value.set(+brake,+head);
  M.inside=on=>{sitIn=!!on;cabinIn.visible=sitIn;glass.visible=!sitIn;uni.uIn.value=+sitIn;};
  M.hood=k=>{k=cl(k);uni.uHk.value=k;lid.visible=k>0;};

  // голуби
  const B=new Kit(),GREY=['#8d929a',[0,.8,0,0]],NECK=['#6a6e78',[.3,.4,0,0]],WING=['#a3a8ae',[0,.85,0,0]];
  B.ball([0,.105,0],[.052,.055,.115],GREY,8,6);B.ball([0,.150,.082],[.034,.050,.038],NECK,7,5);B.ball([0,.196,.098],[.024,.025,.029],GREY,6,5);B.tube([[0,.194,.122],[0,.187,.142]],.0055,['#2b2a2a',[0,.6,0,0]],4);
  for (const s of [1,-1]) B.ball([s*.019,.200,.108],[.006,.006,.006],['#c4501c',[0,.3,0,0]],5,4);
  B.grid(3,2,(u,v)=>[[(u-.5)*(.05+.05*v),.095-.025*v,-.09-.10*v],[0,1,0]],['#4b4e55',[0,.85,0,0]]);
  for (const s of [1,-1]) {B.tube([[s*.02,.065,.005],[s*.022,.004,.012],[s*.022,.003,.038]],.0045,['#b0503c',[0,.7,0,0]],4); // uv.x>1: крыло
    B.grid(4,4,(u,v)=>{const w=sin(PI*(.12+.80*v));return [[s*((.030+.028*u)*(1-.75*v*v)),.158-.028*v-.070*u*w,.070-.21*v],unit([s,.35,0]),2+u,s];},WING);}
  const bm=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,side:THREE.DoubleSide});
  bm.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aF;').replace('#include <begin_vertex>',`vec3 transformed=position;
    if(uv.x>1.5&&aF>0.){float k=uv.x-2.,a=sin(aF)*.95+.15;vec3 o=vec3(uv.y*(.035+k*.30*cos(a)),.140+k*.30*sin(a),position.z*(1.-.25*k));transformed=o;}`);};
  const SEATS=[[.05,.10,2.6,'#c9b3a8'],[-.34,-.62,.7,'#6d7076'],[.16,-.78,-1.9,'#5a5c63'],[-.42,-1.02,2.2,'#85888f'],[.36,-1.24,-2.7,'#64676d']];
  const birds=new THREE.InstancedMesh(B.mesh(bm,'').geometry,bm,SEATS.length);birds.name='birds';birds.frustumCulled=false;birds.matrixAutoUpdate=false;birds.matrix.copy(root.matrix);scene.add(birds); // не дети машины: при отъезде взлетают с места
  const aF=new THREE.InstancedBufferAttribute(new Float32Array(SEATS.length),1);birds.geometry.setAttribute('aF',aF);
  const roofAt=(x,z)=>hit(cab,[x,1,z],[0,1,0])[1],flock=SEATS.map(([x,z,r,c],i)=>{birds.setColorAt(i,tmp.set(c));return {x,z,r,y:roofAt(x,z),hx:x,hz:z,hr:r,fly:-1,wait:0,next:1+i*1.3,step:null,ph:i*2.1};});
  const O=new THREE.Object3D(),eye=vec(),PATH=4.2;let away=0,T=0;
  const put=(b,i)=>{let {x,y,z,r}=b,f=0,tilt=0;
    if (b.fly>=0) {const t=b.back?PATH-b.fly:b.fly,k=sst(0,PATH,t)*PATH,s=b.hx<0?-1:1;x+=s*(k*.9+k*k*.25)+sin(t*2+b.ph)*.15;z -=k*1.7+k*k*.55;y+=k*1.35+k*k*.55;r=Math.atan2(s*.7,-1.7)+(b.back?PI:0);f=t>.02?T*34+b.ph+20:0;tilt=-.25;}
    else if (!b.step) tilt=.5*pow(max(0,sin(T*.7+b.ph)),24);
    O.position.set(x,y,z);O.rotation.set(tilt,r,0,'YXZ');O.scale.setScalar(b.fly>=PATH?0:1);O.updateMatrix();birds.setMatrixAt(i,O.matrix);aF.array[i]=f;};
  flock.forEach(put);birds.instanceColor.needsUpdate=true;
  function flyTick(dt,dist) {
    const go=!!(ctx.drive?.on||ctx.drive?.busy);if (moved&&flock.every(b=>b.fly>=PATH)) {moved=false;birds.matrix.copy(root.matrix);birds.matrixWorldNeedsUpdate=true;}
    if (dist>42&&!go&&!moved) return;T+=dt;const scared=go||moved||dist<3.6;away=dist>11&&!go?away+dt:0;
    if (scared) for (const b of flock) if (b.back) {b.back=false;b.fly=max(0,PATH-b.fly);}
    flock.forEach((b,i)=>{
      if (b.fly<0&&scared) {b.wait+=dt;if (b.wait>i*.09) {b.fly=0;b.back=false;b.step=null;}}
      if (b.fly>=0&&!b.back) b.fly=min(PATH,b.fly+dt);
      if (b.fly>=PATH&&!b.back&&away>22+i*2.5) {b.back=true;b.fly=0;}
      if (b.back) {b.fly+=dt;if (b.fly>=PATH) {b.fly=-1;b.back=false;b.wait=0;b.x=b.hx;b.z=b.hz;b.r=b.hr;b.y=roofAt(b.x,b.z);}}
      if (b.fly<0) {b.next -=dt;
        if (b.next<0&&!b.step) {b.step={t:0,x:b.x,z:b.z,r:b.r,X:b.hx+(Math.random()-.5)*.16,Z:b.hz+(Math.random()-.5)*.16,R:b.hr+(Math.random()-.5)*1.8};b.next=3+Math.random()*7;}
        if (b.step) {const s=b.step;s.t=min(1,s.t+dt*1.6);const k=sst(0,1,s.t);b.x=s.x+(s.X-s.x)*k;b.z=s.z+(s.Z-s.z)*k;b.r=s.r+(s.R-s.r)*k;b.y=roofAt(b.x,b.z)+abs(sin(s.t*PI*3))*.008;if (s.t>=1) b.step=null;}}
      put(b,i);});
    birds.instanceMatrix.needsUpdate=aF.needsUpdate=true;
  }

  // брелок: поворотники и короткий писк
  let open=false,blinkT=9,blinks=0;
  function chirp(n) {try {const a=ctx.audioCtx??=new (window.AudioContext||window.webkitAudioContext)();if (a.state==='suspended') a.resume();
    for (let i=0;i<n;i++) {const t=a.currentTime+.02+i*.16,o=a.createOscillator(),g=a.createGain(),f=a.createBiquadFilter();o.type='square';o.frequency.setValueAtTime(2350,t);o.frequency.linearRampToValueAtTime(2150,t+.07);f.type='bandpass';f.frequency.value=2300;f.Q.value=2;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.09,t+.006);g.gain.setValueAtTime(.09,t+.055);g.gain.exponentialRampToValueAtTime(.0008,t+.11);o.connect(f).connect(g).connect(ctx.sound?.at([M.x,M.y+.9,M.z])??a.destination);o.start(t);o.stop(t+.13);}} catch {}}
  ctx.interactables.push(tip);

  // кадр
  let hemi,sky;
  const light=()=>{hemi??=scene.children.find(o=>o.isHemisphereLight);sky??=scene.children.find(o=>o.material?.uniforms?.uZen&&o.material.uniforms.uHor)?.material.uniforms;
    if (sky) {uni.uZen.value.copy(sky.uZen.value);uni.uHor.value.copy(sky.uHor.value);} if (hemi) uni.uAir.value.copy(hemi.color).multiplyScalar(hemi.intensity*.75);};
  ctx.updaters.push(dt=>{
    camera.getWorldPosition(eye);const d=eye.distanceTo(mid),away2=!sitIn&&(ctx.eyeIn||(far.visible?d>15:d>17));far.visible=away2;near.visible=!away2;birds.visible=d<40;light();
    flyTick(dt,Math.hypot(eye.x-mid.x,eye.z-mid.z)+max(0,abs(eye.y-mid.y)-2.5));
    if (blinks) {blinkT+=dt;const k=blinkT%.62;uni.uBlink.value=blinkT>blinks*.62?(blinks=0):sst(0,.05,k)*(1-sst(.32,.42,k));}
  });
  ctx.shadowsDirty();
}
