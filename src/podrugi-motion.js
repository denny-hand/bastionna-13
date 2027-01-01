import * as T from 'three';
const {sin,cos,PI,min,max,sqrt,acos,atan2,exp}=Math, tau=2*PI;
const {smoothstep:S,lerp:L,clamp}=T.MathUtils;
const styles=[
  {tuck:.22,cycle:1.394,bounce:.033,swing:1,frequency:14,damping:.62},
  {cycle:1.27,bounce:.024,swing:.84,clearance:.14,frequency:18,damping:.44},
  {cycle:1.48,bounce:.046,swing:1.08,frequency:11,damping:.76}
];
const pulse=(t,a,b,c)=>S(t,a,b)*(1-S(t,b,c));

// Таблица опоры по реальной подошве. Интеграл высоты даёт путь без проскальзывания.
export function sole(p,start,count,k,ankle,offset){
  const height=new Float64Array(1701),path=height.slice();
  for(let j=0;j<height.length;j++){
    const a=(j-500)*.001,c=cos(a),s=sin(a);
    let h=-1;
    for(let i=start;i<start+count;i++)
      h=max(h,(ankle.y-offset-p.getY(i)/k)*c+(p.getZ(i)/k-ankle.z)*s);
    height[j]=h;
    if(j)path[j]=path[j-1]+.0005*(h+height[j-1]);
  }
  return {height,path};
}

export function gait(b,index,k,ankle,offset,table,{BN,HELP,T1,T2,RIB}){
  const style=styles[index],hair=BN.length,bag=hair+4,edge=bag+1,strap=edge+1;
  function helpers(){
    for(let i=0;i<HELP.length;i++){
      const pair=HELP[i];b[pair[0]].quaternion.identity().slerp(b[pair[1]].quaternion,.5);
    }
  }
  const hipY=BN[0][3]-ankle.y+offset+table.height[500];
  const legs=[0,1].map(i=>({hip:b[15+9*i].position.clone(),target:new T.Vector3(),angle:0,contact:false}));
  const q=new T.Quaternion(),e=new T.Euler(),inv=q.clone();
  const state={tee:false,legs,update,scale:k,style,distance:0};
  // Аналитический отклик пружины на гармонику и затухание после удара.
  function spring(phase,omega){
    const r=omega/style.frequency,a=1-r*r,d=2*style.damping*r;
    return (a*sin(phase)-d*cos(phase))/(a*a+d*d);
  }
  function update(t,move,run,jumpTime,phase,recovery=0){
    const jt=jumpTime,prep=pulse(jt,.25,.63,.84),land=pulse(jt,1.34,1.51,1.97);
    const u=clamp((jt-.84)/.5,0,1),flight=4*u*(1-u),bend=prep+.8*land;
    const cycle=L(style.cycle,2.32+style.cycle-1.394,run),speed=L(1.3,3,run);
    const omega=tau*speed/cycle,ph=phase*tau,stance=L(.59,.38,run);
    const swing=cos(ph-PI*stance+PI/2)*move,shift=sin(ph+.05)*move;
    const breath=sin(1.57*t+index*1.7+2.3*recovery);
    const idle=1-move,yaw=-.128*swing,lean=.03*move+.1*run+.43*bend+.09*flight;
    const pelvis=b[0],side=.031*shift+.019*idle*sin(t*1.24+index);
    const tuck=(style.tuck||0)*(1-.35*run);
    pelvis.rotation.set(-tuck,yaw,.035*shift+.016*idle*sin(t*1.24+index),'YXZ');
    const back=tuck*.08-.115*bend-.034*flight;
    let y=hipY-.005-.15*bend+flight*.307+move*(L(style.bounce,.086,run)*(.5-.5*cos(2*ph-1.2))-.032);
    for(let i=0;i<2;i++){
      const leg=legs[i],s=1-2*i,f=(phase+i*.5)%1,r=clamp((f-stance)/(1-stance),0,1);
      const heel=L(.2,.07,run),toe=L(.37,.55,run);
      const angle=move*(f<stance?toe*S(f,stance*.65,stance)-heel*(1-S(f,0,.12)):
        toe+.34*sin(PI*r)- (toe+heel)*S(r,.22,.91))+.24*flight;
      const j=500+1000*angle,m=Math.floor(j),h=L(table.height[m],table.height[m+1],j-m);
      const roll=L(table.path[m],table.path[m+1],j-m)-table.path[500];
      const z=move*cycle*(stance*.5-f+S(r,0,1)-.017);
      const lift=move*L(.085,.24,run)*sin(PI*r)**2*(1+.42*cos(PI*r));
      leg.target.set(s*(ankle.x-move*.018),offset+h+lift+.395*flight,ankle.z+roll+z-.064*flight);
      leg.angle=angle;leg.contact=f<=stance||!move; if(flight)leg.contact=false;
      leg.hip.copy(b[15+i*9].position).applyQuaternion(pelvis.quaternion);
      const dx=leg.target.x-side-leg.hip.x,dz=leg.target.z-back-leg.hip.z;
      y=min(y,leg.target.y-leg.hip.y+sqrt((T1+T2-.001)**2-dx*dx-dz*dz));
    }
    pelvis.position.set(side,y,back);
    inv.copy(pelvis.quaternion).invert();
    for(let i=0;i<2;i++){
      const j=15+i*9,l=legs[i],v=l.hip.add(pelvis.position).sub(l.target);
      const d=v.length(),knee=acos(clamp((d*d-T1*T1-T2*T2)/(2*T1*T2),-1,1));
      const pitch=atan2(v.z,sqrt(v.x*v.x+v.y*v.y))-atan2(T2*sin(knee),T1+T2*cos(knee));
      q.setFromEuler(e.set(pitch,0,atan2(-v.x,v.y),'ZXY'));
      b[j].quaternion.copy(inv).multiply(q);
      b[j+1].rotation.set(knee,0,0);
      b[j+2].quaternion.copy(q.multiply(b[j+1].quaternion).invert()).multiply(q.setFromEuler(e.set(l.angle,0,0)));
    }
    helpers();
    b[1].rotation.set(lean*.55+tuck*.72,-yaw*.7,-pelvis.rotation.z*.6);
    b[2].rotation.set(lean*.45+tuck*.28-.011*breath,-yaw,-pelvis.rotation.z*.5);
    b[RIB].scale.set(1+.004*breath,1,1+.009*breath);
    const look=idle*.14*sin(1.31*t+index);
    b[3].rotation.set(-lean*.38,look*.35,0);
    b[4].rotation.set(-lean*.61+.012*breath,look*.65+yaw*.7,0);
    b[6].rotation.x=.92*pulse((t+index*.77)%3.43,1.12,1.19,1.29);
    b[8].rotation.y=b[9].rotation.y=.07*idle*sin(1.31*t+index+.6);
    for(let i=0;i<2;i++){
      const j=10+9*i,s=1-i*2;
      b[j].position.y=BN[j][3]-BN[2][3]+.0025*breath;
      b[j].rotation.set(s*swing*style.swing*(.35+.31*run)+.07+.16*run+.56*prep-.97*flight-.36*land,0,s*(.225+(i?0:(style.clearance||0)*(1+.55*move))+.16*flight+.095*bend+.055*run));
      b[j+1].rotation.set(-.14-.9*run-.15*move-.26*flight+.09*s*move*cos(ph-.6),0,-s*.1);
      b[j+2].rotation.set(.115*s*move*cos(ph-.95),0,0);
    }
    const since=max(0,jt-1.34),shock=sin(style.frequency*since)*exp(-style.frequency*style.damping*since);
    for(let i=0;i<4;i++){
      const a=spring(ph-.15*i,omega)*move;
      b[hair+i].position.set(.009*a+.002*sin(t+i),.004*shock,(i<2?-1:1)*((state.tee?(i<2?.065:.036):.012)+.005*a+.012*flight+.005*shock));
    }
    b[bag].position.set(.006*move,.009*shock,.032*move*sin(ph-1.2)-.025*flight);
    b[edge].position.y=.0015*move*sin(ph-.4)+.002*shock;
    b[strap].position.y=.0007*move*sin(ph-.7)+.0007*shock;
    state.distance=phase*cycle*k;
  }
  return state;
}
