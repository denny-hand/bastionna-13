// Подключается через LOOKS.mod. Геометрия в координатах скелета, рост задаёт root.
import * as T from 'three';
import {indoor} from './materials.js';
import {inflate,unpack,join} from './natasha-mesh.js';
import {gait,sole} from './podrugi-motion.js';
import {rig,data} from './podrugi-model.js';

const {bones,bind,offset,HELP,T1,T2,L1,L2}=rig;
const skeleton={...rig,BN:bones.slice(0,-7)};
const {sin,cos,min,max,atan2,hypot}=Math;
const {smoothstep,lerp,clamp}=T.MathUtils;
const v=new T.Vector3(),front=v.clone(),q=new T.Quaternion(),inv=q.clone();

let streams;
async function parts(){
  const raw=await inflate(data);
  return Object.fromEntries(Object.keys(rig.parts).map((name,i)=>[name,raw.slice(5*i,5*i+5)]));
}
async function decoder(){
  const pending=streams??=parts();
  try{
    const raw=await pending;
    return name=>unpack(rig.parts[name],raw[name],rig.box);
  }finally{
    if(streams===pending)streams=undefined;
  }
}
// Одна и та же пара для всех трёх фигур.
export async function sneakers(){return join([(await decoder())('shoe')])}
function materials(inside){
  const face=new T.MeshStandardMaterial({vertexColors:true});
  const fabric=inside?new T.MeshStandardMaterial({vertexColors:true,roughness:1}):new T.MeshLambertMaterial({vertexColors:true});
  const cloth=fabric.clone();cloth.side=T.DoubleSide;
  if(inside){indoor(face);indoor(fabric);indoor(cloth)}
  const shader=face.onBeforeCompile,key=face.customProgramCacheKey;
  face.onBeforeCompile=(s,r)=>{
    shader.call(face,s,r);
    s.vertexShader='attribute vec2 aX; varying float vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=aX.y;');
    s.fragmentShader='varying float vR;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vR;');
  };
  face.customProgramCacheKey=()=>key.call(face)+':podrugi';
  return [face,fabric,cloth];
}
function outfit(head,body,shoe,cloth,boots=false){
  const sets=join([head,...body,shoe,cloth]);
  if(boots){
    const c=sets[0].attributes.color,start=c.count-cloth.n-shoe.n;
    const colors=[0x292a30,0x545459,0x46464b].map(x=>new T.Color(x));
    for(let i=0;i<shoe.n;i++){
      const a=colors[Math.round(shoe.aX[2*i+1]*10)-1];
      c.setXYZ(i+start,a.r,a.g,a.b);
    }
  }
  sets.forEach((g,i)=>{
    const a=head[i?'far':'near'].length,b=g.index.count-cloth[i?'far':'near'].length;
    g.addGroup(0,a,0);g.addGroup(a,b-a,1);g.addGroup(b,g.index.count-b,2);
  });
  return sets;
}
const prepared=[];
async function prepare(index,ctx){
  const part=await decoder();
  const shoe=part('shoe'),head=part(index===1?'nHead':'tHead');
  const hands=index===2?part('hands'):null;
  const sets=index===1?[outfit(head,[part('nBody')],shoe,part('bag'))]:[
    outfit(head,[hands,part('day')],shoe,part('shorts'),true),
    outfit(head,[hands],shoe,part('bib'))];
  const own={in:materials(true),out:materials(false)};
  const ankle=new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(bind[17]).invert());
  const table=sole(new T.BufferAttribute(shoe.pos,3),0,shoe.n,1,ankle,0);
  if(ctx.precompile){
    const group=new T.Group(),bone=new T.Bone(),sk=new T.Skeleton(bones.map(()=>bone));
    for(const mat of [own.in,own.out]){
      const mesh=new T.SkinnedMesh(sets[0][1],mat);mesh.bind(sk);group.add(mesh);
    }
    try{await ctx.precompile(group)}finally{sk.dispose()}
  }
  return {sets,own,table,ankle};
}

export async function load(ctx,Figure,id=new URL(import.meta.url).search.slice(1)){
  const index=id==='tamara'?2:1;
  const {sets,own,ankle,table}=await (prepared[index]??=prepare(index,ctx).catch(e=>{
    prepared[index]=undefined;throw e;
  }));
  return class Podruga extends Figure{
    constructor(look,foot){
      const k=rig.scale[index-1];
      super(ctx,{...look,height:k*1.75,alt:index===2?{}:null,rig:bones,sets},own,foot);
      this.look.height=look.height;
      this.own=own;this.lod=ctx.lean?3:1;
      const unscale=new T.Matrix4().makeScale(1/k,1/k,1/k);
      this.mesh.skeleton.boneInverses=bind.map(a=>new T.Matrix4().fromArray(a).multiply(unscale));
      this.motion=gait(this.b,index,k,ankle,offset,table,skeleton);
      this.last=this.b.map(b=>b.quaternion.clone());
      this.jump=-1;this.recovery=0;
      this.P[4].fromArray(bones[4],2).y-=offset;
      for(const f of this.f)f.point=[0,0];
    }
    spot(f){
      const r=this.root,i=f.s>0?0:1,a=this.S.feet?.[i],x=a?a[0]:f.s*ankle.x,z=a?a[1]:ankle.z;
      const c=cos(r.rotation.y),s=sin(r.rotation.y);
      f.point[0]=r.position.x+(x*c+z*s)*this.k;
      f.point[1]=r.position.z+(z*c-x*s)*this.k;
      return f.point;
    }
    makeGear(ctx){
      const g=super.makeGear(ctx),head=bones[4];
      g.cig.position.set(.014-head[2],1.655-head[3],.082-head[4]);
      return g;
    }
    wear(day){super.wear(day);this.motion.tee=index===2&&!day}
    dispose(){this.sets=[];super.dispose()}
    pose(dt,vx,vz){
      const {S,b,motion:m,k,w}=this,sp=hypot(vx,vz),sit=S.sit;
      const air=S.crouch===.22&&!S.bend&&this.f[0].th===.45;
      this.jump=air?(this.jump<0||this.jump>=1.34?.84:min(1.27,this.jump+dt)):
        this.jump<0||this.jump>1.97?-1:max(1.34,this.jump+dt);
      this.t+=dt;this.smoke(dt);
      const fade=min(1,dt*10);
      this.spd=lerp(this.spd,sp,fade);
      const run=smoothstep(this.spd,1.65,3),move=min(1,this.spd/1.15)*(1-sit);
      this.ph=(this.ph+dt*sp/(k*(m.style.cycle+.926*run)))%1;
      this.recovery+=dt*(run-.22*this.recovery);
      m.update(this.t,move,run,this.jump,this.ph,this.recovery);
      b[0].position.y-=offset;
      // Высоту полёта уже задал движок игрока.
      if(air){const u=(this.jump-.84)*2;b[0].position.y-=1.228*u*(1-u)}
      w.crouch=lerp(w.crouch,air?0:S.crouch,fade);
      w.bend=lerp(w.bend,S.bend,fade);
      b[0].position.y=lerp(b[0].position.y-.4*w.crouch,S.seat/k+.114,sit);
      b[0].position.z=lerp(b[0].position.z-.1*(w.crouch+w.bend),S.seatZ,sit);
      b[0].rotation.x+=.45*w.bend+.5*w.crouch-.1*sit;
      b[1].rotation.x+=.35*w.bend+.22*w.crouch-.1*S.stretch;
      b[2].rotation.x+=.3*w.bend+.1*w.crouch-.16*S.stretch;
      b[1].rotation.y+=.4*S.twist;b[2].rotation.y+=.6*S.twist;
      // На колени уходит только сумка, верх ремня остаётся на плече.
      if(index===1){
        const bag=b[b.length-3].position;
        bag.y+=.15*sit;
        bag.z+=.16*sit;
      }
      this.legs(air);
      this.face(dt);
      this.hands(dt);
    }
    legs(air){
      const {b,S,w,k,root:r,P,Q}=this,c=cos(r.rotation.y),s=sin(r.rotation.y);
      for(let i=0;i<2;i++){
        const f=this.f[i],l=this.motion.legs[i],j=15+9*i,a=S.feet?.[i];
        if(air)continue;
        const x=a?a[0]:l.target.x,z=a?a[1]:l.target.z;
        f.x=r.position.x+k*(x*c+z*s);f.z=r.position.z+k*(z*c-x*s);
        if(!a){
          f.y=this.foot(f.x,f.z,r.position.y,1).y;
          f.th=l.angle;
          if(f.sw&&l.contact)this.onStep?.(f);
          f.sw=!l.contact;
        }
        const dy=(f.y-r.position.y)/k;
        if(!a&&!S.sit&&w.crouch<.0001&&w.bend<.0001&&Math.abs(dy)<.0001)continue;
        v.set(x,dy+(a?ankle.y-offset:l.target.y-offset),z);
        P[j].copy(this.off[j]).applyQuaternion(b[0].quaternion).add(b[0].position);
        this.bendS=1;
        this.ik(P[j],v,front.set(f.s*(.06+.28*w.crouch),.12+S.sit,1),T1,T2,Q[j],Q[j+1],P[j+1]);
        b[j].quaternion.copy(inv.copy(b[0].quaternion).invert()).multiply(Q[j]);
        b[j+1].quaternion.copy(inv.copy(Q[j]).invert()).multiply(Q[j+1]);
        b[j+2].rotation.set(f.th,0,0);
        b[j+2].quaternion.premultiply(inv.copy(Q[j+1]).invert());
      }
      for(let i=0;i<HELP.length;i++){
        const pair=HELP[i];b[pair[0]].quaternion.identity().slerp(b[pair[1]].quaternion,.5);
      }
    }
    face(dt){
      const {b,S,t,lk,root:r}=this;
      if(S.look){
        v.subVectors(S.look,r.position).applyQuaternion(inv.copy(r.quaternion).invert()).divideScalar(this.k);
        v.y-=b[0].position.y+.59;
        const d=min(1,dt*6);
        lk.y=lerp(lk.y,clamp(atan2(v.x,v.z)-S.twist,-1.1,1.1),d);
        lk.p=lerp(lk.p,clamp(-atan2(v.y,hypot(v.x,v.z)),-.7,.7),d);
        b[3].rotation.y=.35*lk.y;b[4].rotation.y=.52*lk.y;
        b[8].rotation.y=b[9].rotation.y=.13*lk.y;
        b[3].rotation.x+=.4*lk.p;b[4].rotation.x+=.45*lk.p;
        b[8].rotation.x=b[9].rotation.x=.15*lk.p;
      }
      b[3].rotation.x-=.7*this.w.bend+.5*this.w.crouch;
      b[4].rotation.x+=S.nod+.03*S.talk*sin(t*5);
      b[4].rotation.z=.46*(S.nap||0);
      b[5].rotation.x=.075*S.talk*max(0,.6*sin(17*t)+.5*sin(11.3*t))-.03*S.smile;
      b[6].rotation.x=max(b[6].rotation.x,.92*(S.nap||0),.7*S.stretch);
      b[7].position.y=this.off[7].y+.0015*S.smile;
    }
    hands(dt){
      const {b,S,Q,P}=this;
      P[0].copy(b[0].position);Q[0].copy(b[0].quaternion);
      for(let j=1;j<=4;j++){
        P[j].copy(b[j].position).applyQuaternion(Q[j-1]).add(P[j-1]);
        Q[j].copy(Q[j-1]).multiply(b[j].quaternion);
      }
      for(let i=0;i<2;i++){
        const j=10+9*i,a=S.arms[i],s=i?-1:1,K=this.arm[i],key=a?.key??'swing';
        if(a){
          this.bendS=-1;
          P[j].copy(b[j].position).applyQuaternion(Q[2]).add(P[2]);
          this.ik(P[j],a.p,a.front??front.set(-s*.25,.55,.8),L1,L2,Q[j],Q[j+1],P[j+1]);
          b[j].quaternion.copy(inv.copy(Q[2]).invert()).multiply(Q[j]);
          b[j+1].quaternion.copy(inv.copy(Q[j]).invert()).multiply(Q[j+1]);
          b[j+2].quaternion.copy(inv.copy(Q[j+1]).invert()).multiply(a.q??Q[j+1]);
        }else{
          b[j].rotation.x-=.9*this.w.bend+.6*this.w.crouch;
          b[j+2].rotation.set(b[j+2].rotation.x,0,0);
        }
        const curl=a?.curl??0;
        b[j+3].rotation.z=-s*curl;b[j+4].rotation.z=-s*(a?.curl2??curl);
        if(key!==K.key){
          K.key=key;K.t=this.snap||!K.initialized?1:0;K.initialized=true;K.d=a?.fade??.4;
          for(let h=0;h<5;h++)K.from[h].copy(this.last[j+h]);
        }
        K.t=min(1,K.t+dt/K.d);
        for(let h=0;h<5;h++){
          const rot=b[j+h].quaternion;
          if(K.t<1)rot.copy(q.copy(K.from[h]).slerp(rot,smoothstep(K.t,0,1)));
          this.last[j+h].copy(rot);
        }
      }
    }
  };
}
