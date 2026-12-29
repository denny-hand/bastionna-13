// Р-1.2.3.4. Местные оси: x вдоль стены, z внутрь от двери, y от пола первого этажа.
export function layout(entry) {
  const {position:[X,Y,Z],normal:[nx,,nz],step:H}=entry;
  const world=(x,y,z)=>({x:X-nz*x-nx*z,y:Y+y,z:Z+nx*x-nz*z});
  const local=({x,y,z})=>({x:nx*(z-Z)-nz*(x-X),y:y-Y,z:-nx*(x-X)-nz*(z-Z)});
  const lift={y:0,to:0,open:0,phase:'idle',rider:false};
  const state={world,local,lift,door:0};
  const stairs=(x,z)=> {
    if (z<=1.8 || z>=5.6 || Math.abs(x)>1.7) return 0;
    if (z>=4.04) return H/2;
    const n=Math.min(8,Math.floor((z-1.8)/.28)+1);
    return (x<0?n:16-n)*H/16;
  };
  const cabin=(x,z)=>x>3.5 && z<5.6;
  function surface(x,z,y) {
    if (z<0) return Math.min(0,Math.floor(z/.34)*state.riser+state.riser);
    if (cabin(x,z)) return lift.y;
    const s=stairs(x,z);
    return s+H*Math.floor((y-s+.48)/H);
  }
  function allowed(x,z,y) {
    if (z< -1.36) return true;
    if (z<-.23) return y<1.25 || Math.abs(x)>1;
    if(z<.23 && (Math.abs(x)>.68 || y>1 || state.door<.99)) return false;
    if(z<0) return true;
    if(x< -1.46 || x>5.24 || z>7.36) return false;
    if(y<1 && x< -1.06 && z<1.58)return false; // почтовые ящики
    if(x< -1.31 && Math.abs(z-6.6)<.54)return false;
    if(z<5.83 && x>3.26) {
      if(z<3.92 || (x<3.76 && z<5.83)) return false;
      if(z>5.35 && (x<3.98 || x>5.02 || lift.open<.99 || Math.abs(lift.y-y)>.75)) return false;
    }
    if(z>5.35 && z<5.85 && x<1.96) return false;
    if(z>1.57 && z<5.6 && Math.abs(x-1.7)<.26) return false;
    if(z>1.59 && z<4.25 && Math.abs(x)<.25) return false;
    const h=surface(x,z,y);
    return h>=-.001 && h<=8*H+.001 && y-h<1.1 && h-y<.49;
  }
  state.riser=.18;
  const inFlat=({x,y,z})=>state.flat && y>=6*H-.15 && y<6*H+1 &&
    ((x>5.5 && x<13.3 && z>=-1.2 && z<13.3) || (x>3.8 && x<=5.5 && z>7.36 && z<9.5));
  state.ceiling=q=>inFlat(q) ? state.flat.ceiling(q.x,q.z) : cabin(q.x,q.z) ? 2.26 : 2.57;
  state.inside=p=>{
    const a=local(p);
    if(inFlat(a))return true;
    const {x,z}=a;
    return z>=0 && z<=7.85 && x>=-1.7 && x<=5.52;
  };
  state.allow=(p,X1,Z1)=>{
    const a=local(p),b=local({x:X1,y:p.y,z:Z1});
    if(lift.rider)return false;
    if(inFlat(a)||inFlat(b)){
      if(inFlat(b) || (b.z<=7.36 && b.z>7 && b.x>3.8 && b.x<5.24))
        return state.flat.allow(b.x,b.z);
      return false;
    }
    if(!state.inside(p) && (a.z>0 || Math.abs(a.x)>1.3))return true;
    return allowed(b.x,b.z,b.y);
  };
  state.height=(X1,Z1,y)=>{
    const a=local({x:X1,z:Z1,y});
    if(inFlat(a))return Y+6*H;
    if(!state.inside({x:X1,z:Z1,y}) && !(a.z<0 && a.z>=-1.36 && Math.abs(a.x)<1.2))return;
    return Y+surface(a.x,a.z,a.y);
  };
  // Ограничиваем камеру от третьего лица теми же стенами и перекрытиями.
  state.cameraLimit=(p,o,d,limit)=>{
    if(!state.inside(p))return limit;
    for(let k=.08;k<limit;k+=.08){
      const x=o.x+d.x*k,z=o.z+d.z*k,y=o.y+d.y*k;
      const floor=state.height(x,z,p.y);
      if(!state.allow(p,x,z)||floor==null||y<floor+.12||y>floor+2.46)return k-.08;
    }
    return limit;
  };
  state.ride=(p,to,inside)=>{
    if(lift.phase!=='idle'||to<0||to>8)return false;
    const q=local(p);
    if(inside && (!cabin(q.x,q.z)||q.z>5.32||lift.open<.99))return false;
    if(!inside && q.z<5.87)return false;
    lift.to=to*H; lift.start=lift.y; lift.time=0;
    lift.phase=lift.to===lift.y?'opening':'closing';
    lift.rider=inside && lift.to!==lift.y;
    return true;
  };
  state.tick=(p,dt)=>{
    const l=lift;
    if(l.phase==='closing'){
      l.open=Math.max(0,l.open-dt*1.7);
      if(!l.open)l.phase=l.start===l.to?'idle':'moving';
    } else if(l.phase==='moving'){
      l.time+=dt;
      const duration=Math.abs(l.to-l.start)*2.4/H,t=Math.min(1,l.time/duration);
      // Площадь под трапецией скорости равна .9.
      const u=t<.1 ? 5*t*t : t>.9 ? .9-5*(1-t)**2 : t-.05;
      l.y=t===1?l.to:l.start+(l.to-l.start)*u/.9;
      if(t===1)l.phase='opening';
    } else if(l.phase==='opening'){
      l.open=Math.min(1,l.open+dt*1.7);
      if(l.open===1){l.phase='idle';l.rider=false;}
    }
    if(l.rider){p.y=Y+l.y;p.vy=0;p.grounded=true;}
  };
  // Центры четырёх дверей, номера слева направо.
  state.apartments7=[-.86,.84,2.68,4.62].map(x=>world(x,6*H,7.8));
  return state;
}

export default function install(ctx) {
  const {THREE:T,artistsEntry:entry,player:p}=ctx;
  const m=layout(entry),{local,world,lift}=m,H=entry.step;
  const outside=world(0,0,-1.38);
  m.riser=(entry.floor-ctx.groundAt(outside.x,outside.z))/4;
  const root=new T.Group(),cab=new T.Group(),items=[],moving=[],fixed=[];
  root.name='artists:stairwell';
  root.position.set(...entry.position);root.rotation.y=Math.atan2(-entry.normal[0],-entry.normal[2]);
  root.add(cab);
  const cream='#e1d8bb',green='#487e70',iron='#343d3a',tile='#948877',gold='#c79e5b';
  const cube=new T.BoxGeometry();
  const material=new T.MeshStandardMaterial({roughness:.84,emissive:0x281c0e});
  const warm=new T.MeshBasicMaterial({color:0xffdb93});
  const lamps=[];
  function block(x,y,z,w,h,d,c,list=fixed,tilt=0){
    const a=new T.Matrix4().makeRotationX(tilt);
    a.scale(new T.Vector3(w,h,d));a.setPosition(x,y,z);list.push([a,c]);
  }
  function batch(list,parent,mat){
    const mesh=new T.InstancedMesh(cube,mat,list.length);
    list.forEach(([a,c],i)=>{mesh.setMatrixAt(i,a);mesh.setColorAt(i,new T.Color(c));});
    parent.add(mesh);return mesh;
  }
  const play=(name,pos)=>ctx.sound?.play(name,{pos,gain:.55});
  function action(pos,label,act,enabled,r=1.9){
    items.push({pos,label:()=>label,act:()=>{if(enabled())act();},aim:.12,r,get off(){return !root.visible||!enabled();}});
  }
  const digits=['','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  function number(n,x,y,z,s,list=fixed){
    for(const k of digits[n]){
      const i='abcdefg'.indexOf(k),horizontal=i===0||i===3||i===6;
      block(x+[0,1,1,0,-1,-1,0][i]*s,y+[2,1,-1,-2,-1,1,0][i]*s,z,
        (horizontal?1.85:.32)*s,(horizontal?.32:1.8)*s,.012,cream,list);
    }
  }
  const door=new T.Mesh(cube,new T.MeshStandardMaterial({color:0x393a32}));
  door.scale.set(1.87,2.36,.09);
  const hinge=new T.Group();
  hinge.position.set(-.935,0,-.065);
  door.position.set(.935,1.18,0);
  hinge.add(door);root.add(hinge);
  const paper=new T.Mesh(cube,new T.MeshBasicMaterial({color:0xf4efe5}));
  paper.scale.set(.21,.3,.016);paper.position.set(.73,1.49,-.05);hinge.add(paper);
  block(1.14,1.39,-.05,.17,.31,.11,'#77746d');
  block(1.14,1.43,-.11,.1,.09,.02,iron);
  let opening=false,hum;
  const threshold=world(0,1.25,0);
  function toggle(){
    if(opening && Math.abs(local(p).z)<.4)return;
    opening=!opening;play('latch',threshold);
  }
  action(threshold,'Open entrance',toggle,()=>!opening,2.3);
  action(world(.96,1.26,.12),'Close entrance',toggle,()=>opening&&Math.abs(local(p).z)>.4);
  function paint(x,y,z,w,d){
    block(x,y+.68,z,w,1.36,d,green);
    block(x,y+2.08,z,w,1.44,d,cream);
    block(x,y+1.36,z,w+.015,.046,d+.015,iron);
    block(x,y+.06,z,w+.02,.12,d+.02,iron);
  }
  const doors=[];
  function* construct(){
    for(let j=0;j<4;j++)block(0,(j-3)*m.riser-.12,-1.19+j*.34,2.36,.24,.34,tile);
    block(0,-.075,3.7,3.4,.15,3.8,tile);
    block(0,-.08,-.03,2,.16,.25,iron);
    block(-1.54,1.15,.84,.1,2.3,1.55,green);
    for(let j=0;j<12;j++){
      const z=.36+j%4*.3,y=1+Math.floor(j/4)*.32;
      block(-1.39,y,z,.19,.3,.29,'#83908b');block(-1.285,y+.06,z,.022,.03,.19,iron);
    }
    const chute=new T.Mesh(new T.CylinderGeometry(.2,.2,9*H,10),new T.MeshStandardMaterial({color:0x777b73}));
    chute.position.set(-1.46,4.5*H,5.31);root.add(chute);
    for(let f=0;f<9;f++){
      const y=f*H;
      // Площадки, проход справа и поперечный коридор.
      for(const [x,z,w,d] of [[0,.9,3.4,1.8],[2.6,2.8,1.8,5.6],[4.5,1.8,2,3.6],[1.9,6.7,7.2,2.2]]){
        block(x,y-.075,z,w,.15,d,tile);
        if(f===8)block(x,y+H-.1,z,w,.18,d,cream);
      }
      paint(-1.74,y,3.94,.1,7.72);paint(5.54,y,3.94,.1,7.72);
      if(f===6){
        paint(1.18,y,7.85,5.76,.1);
        paint(5.34,y,7.85,.32,.1);
        block(4.62,y+2.48,7.85,1.12,.64,.1,cream);
        for(const x of [4.06,5.18])block(x,y+1.08,7.78,.09,2.16,.24,iron);
      } else paint(1.9,y,7.85,7.2,.1);
      paint(1.7,y,3.7,.1,3.8);paint(0,y,5.6,3.4,.1);
      paint(3.5,y,2.84,.1,5.52);paint(4.5,y,3.6,2,.1);
      paint(3.9,y,.09,3.2,.12);
      if(f){
        block(.3,y+.49,.12,4,.98,.15,green);
        block(.3,y+2.39,.12,4,.82,.15,cream);
        for(const x of [-1.6,-.8,0,.8,1.6,2.3])block(x,y+1.49,.09,.055,1.02,.12,cream);
      } else {
        for(const x of [-1.32,1.32])paint(x,y,.08,.72,.11);
        block(0,2.72,.08,2,.16,.12,cream);
        block(0,2.37,.08,2,.08,.12,iron);
        block(0,2.5,.08,.06,.26,.12,iron);
      }
      for(const x of [-.86,.84,2.68,4.62]){
        if(f===6 && x===4.62)continue;
        block(x,y+1.08,7.74,1.14,2.16,.13,iron);
        block(x,y+1.04,7.65,.99,2.08,.08,x<1?'#714731':'#563e33');
        block(x+.35,y+1,7.57,.14,.06,.13,gold);
        if(!ctx.lean)block(x,y+1.55,7.6,.05,.05,.035,gold);
      }
      block(-1.63,y+1.4,6.6,.14,.81,.62,'#737972');
      block(-1.54,y+1.4,6.6,.06,.19,.045,iron);
      block(2.86,y+1.6,.16,.53,.68,.08,iron);number(f+1,2.86,y+1.6,.21,.117);
      block(1,y+1.65,5.68,.62,.82,.04,iron);number(f+1,1,y+1.65,5.71,.145);
      block(2.4,y+2.57,6.56,.46,.1,.46,'#ffffff',lamps);
      block(0,y+2.56,.9,.38,.08,.38,'#ffffff',lamps);
      if(f<8){
        block(-1.26,y+2.32,5.31,.12,.37,.32,iron);
        block(0,y+1.325,4.82,3.4,.15,1.56,tile);
        for(const side of [-1,1]){
          for(let k=0;k<8;k++){
            const z=1.94+k*.28,h=y+(side<0?k+1:15-k)*H/16;
            block(side*.85,h-.1,z,1.68,.2,.28,tile);
            if(!ctx.lean || k%3===0)block(side*.065,h+.44,z,.035,.91,.035,iron);
            if(!ctx.lean)block(side*.85,h+.005,z-.115,1.65,.01,.038,'#554d43');
          }
          block(side*.065,y+(side<0?.79:2.01)+.9,2.92,.08,.08,2.66,'#513627',fixed,side*.559);
        }
      } else block(0,y+H-.1,3.7,3.4,.18,3.8,cream);
      if(!f)block(.85,.46,1.82,1.7,.92,.08,iron);
      if(f===8)block(-.85,y+.45,1.82,1.7,.9,.08,iron);
      for(const x of [3.68,5.32])block(x,y+1.15,5.57,.36,2.3,.16,iron);
      block(4.5,y+2.51,5.57,2,.58,.16,green);
      block(5.28,y+1.28,5.69,.18,.24,.09,gold);
      const call=world(5.28,y+1.28,5.76);
      action(call,'Call lift',()=>{if(m.ride(p,f,false))play('click',call);},
        ()=>Math.abs(p.y-entry.floor-y)<.65&&local(p).z>=5.87&&local(p).z<7.4&&lift.phase==='idle');
      yield;
    }
    block(4.5,-.07,4.6,1.96,.14,1.95,tile,moving);
    block(4.5,2.34,4.6,1.96,.1,1.95,cream,moving);
    block(4.5,1.15,3.71,1.94,2.3,.09,'#71614c',moving);
    for(const x of [3.6,5.4])block(x,1.15,4.6,.09,2.3,1.86,'#897660',moving);
    block(4.5,1.34,3.8,.82,.84,.07,iron,moving);
    for(let i=0;i<9;i++){
      const x=4.5+(i%3-1)*.24,y=1.1+Math.floor(i/3)*.24;
      block(x,y,3.85,.21,.21,.035,'#52534d',moving);
      number(i+1,x,y,3.88,.034,moving);
      const q=world(x,y,3.91);
      keys.push({q,y});
      action(q,'Floor '+(i+1),()=>{if(m.ride(p,i,true))play('click',q);},
        ()=>{const a=local(p);return a.x>3.76&&a.z>3.91&&a.z<5.32&&lift.phase==='idle'&&lift.open===1;},2.3);
    }
    batch(fixed,root,material);batch(lamps,root,warm);batch(moving,cab,material);
    const mesh=new T.InstancedMesh(cube,material,18);root.add(mesh);
    for(let i=0;i<18;i++)mesh.setColorAt(i,new T.Color('#676960'));
    mesh.frustumCulled=false;
    doors.push(mesh);
  }

  const flatDoor=new T.Mesh(cube,new T.MeshStandardMaterial({color:0x563e33}));
  flatDoor.scale.set(1.09,2.16,.09);
  flatDoor.position.set(4.62,6*H+1.08,7.8);
  root.add(flatDoor);
  let loadingFlat=false;
  const keys=[],job=construct();
  let ready=false,building=true,was=false,previous=-1;
  root.visible=false;
  const wait=world(1.55,0,-2.2);
  wait.y=ctx.groundAt(wait.x,wait.z);
  function update(dt){
    const actor=ctx.fixedCam?ctx.camera.position:p;
    if(!actor)return;
    const near=Math.hypot(actor.x-entry.position[0],actor.z-entry.position[2])<39;
    if(!near&&!root.visible)return;
    if(building){
      const end=performance.now()+2;
      do {building=!job.next().done;} while(building&&performance.now()<end);
      if(!building)ctx.precompile(root).then(()=>{
        ctx.scene.add(root);ctx.interactables.push(...items);ready=true;
      }).catch(e=>console.warn('[entrance]',e));
      return;
    }
    if(!ready)return;
    root.visible=near;
    ctx.entryCover.visible=!near;
    ctx.flatCover.visible=!near || !m.flat;
    ctx.artistsMotion=near?m:null;
    if(!near){hum?.();hum=null;lift.rider=false;return;}
    if(!loadingFlat && p && m.inside(p)){
      loadingFlat=true;
      import('./kurganovska-kvartira.js').then(({default:build})=>{
        m.flat=build(ctx,m,root,flatDoor);
        ctx.flatCover.visible=!root.visible;
      }).catch(e=>console.warn('[flat]',e));
    }
    m.flat?.update(dt);
    if(!opening && p && Math.abs(local(p).z)<.35 && Math.abs(local(p).x)<1 && m.door>.99)opening=true;
    m.door=Math.max(0,Math.min(1,m.door+(opening?1:-1)*dt*1.8));
    hinge.rotation.y=m.door*Math.PI/2;
    const phase=lift.phase;
    if(lift.phase==='idle' && lift.open===1 && p && !m.inside(p)){
      lift.phase='closing';
    }
    if(lift.rider && !m.inside(p))lift.rider=false;
    m.tick(p,dt);
    const pos=world(4.5,lift.y+1,5);
    if(phase!==lift.phase){
      if(lift.phase==='moving')hum=ctx.sound?.loop('hum',{gain:.25});
      if(lift.phase==='opening'){hum?.();hum=null;play('uiOk',pos);}
      if(lift.phase==='idle')play('slide',pos);
    }
    if(previous!==lift.open||was!==lift.y){
      previous=lift.open;was=lift.y;
      cab.position.y=lift.y;
      for(const {q,y} of keys)q.y=entry.floor+lift.y+y;
      for(let i=0;i<18;i++){
        const y=Math.floor(i/2)*H,d=y===lift.y?lift.open:0;
        const a=new T.Matrix4().makeScale(.65,2.24,.07);
        a.setPosition(4.5+(i%2?1:-1)*(.325+.66*d),y+1.12,5.56);
        doors[0].setMatrixAt(i,a);
      }
      doors[0].instanceMatrix.needsUpdate=true;
    }
  }
  m.wait=wait;
  ctx.updaters.unshift(update);
}
