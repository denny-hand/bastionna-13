// Локальные метры подъезда. На плане квартиры вверх = +x, вправо = +z.
// Наружная облицовка, стекло и переплёты по линии фасада остаются в west.
export default function apartment(ctx,m,root,door){
  const {THREE:T,player:p}=ctx, level=6*ctx.artistsEntry.step;
  const group=new T.Group(),solid=[],glass=[],lights=[],bounds=[],overhead=[];
  group.name='artists:apartment7';
  group.position.y=level;
  const plaster='#e8deca',oak='#b48762',dark='#60493d',white='#f4efe5',stone='#858887';
  function box(x,z,w,d,y,h,c,list=solid){
    const a=new T.Matrix4().makeScale(w,h,d);
    a.setPosition(x,y+h/2,z);
    list.push([a,c]);
    if(y>=2 && y<2.65)overhead.push([x,z,w/2,d/2,y]);
  }
  // Координаты препятствий и видимых предметов берём из одних размеров.
  function base(x,z,w,d,h,c){
    bounds.push([x,z,w/2,d/2]);
    box(x,z,w,d,0,h,c);
  }
  function wall(a,b,c,d,tint=plaster){
    base((a+b)/2,(c+d)/2,b-a,d-c,2.65,tint);
    if(!ctx.lean)box((a+b)/2,(c+d)/2,b-a+.024,d-c+.024,0,.085,dark);
  }
  function slab(a,b,c,d,col){
    const x=(a+b)/2,z=(c+d)/2;
    box(x,z,b-a,d-c,-.14,.14,col);
    box(x,z,b-a,d-c,2.65,.14,white);
  }
  slab(5.6,13.24,.01,8.4,'#c69e76');
  slab(6.64,13.24,8.4,12.08,'#c69e76');
  slab(3.85,5.6,7.8,9.48,oak);
  slab(5.6,6.64,8.4,9.48,oak);
  slab(5.6,9.65,-1.19,.01,stone);
  slab(6.64,13.24,12.08,13.26,stone);
  // Прихожая, ниша шкафа и стена шахты.
  wall(3.85,4,7.88,9.48);
  wall(4,6.64,9.32,9.48);
  wall(5.59,5.74,.02,7.9);
  wall(6.64,6.8,8.3,12.08);
  base(5.19,9.05,2.32,.53,2.52,oak);
  for(let i=0;i<4;i++){
    const x=4.32+.58*i;
    box(x,8.77,.56,.04,.1,2.37,i===1?'#b3c3c6':dark);
    box(x+.21,8.73,.025,.05,.9,.32,oak);
  }
  // Комната с торцевым окном. Остальные участки торца без проёмов.
  wall(9.65,13.24,.01,.46);
  wall(12.81,13.24,.46,1.2);
  wall(12.81,13.24,3,12.08);
  base(13.025,2.1,.43,1.8,.78,plaster);
  box(13.025,2.1,.43,1.8,2.24,.41,plaster);
  for(const z of [1.25,2.35,2.95])box(13.21,z,.06,.065,.78,1.46,white);
  box(12.99,2.1,.55,1.84,.78,.05,white);
  wall(9.57,9.73,.46,2.62);
  wall(9.57,9.73,3.64,4.1);
  box(9.65,3.13,.16,1.02,2.24,.41,plaster);
  wall(9.57,12.81,4,4.12);
  // Ванная, отдельный туалет, кладовая. Входы из конца коридора.
  const aqua='#adc1bd';
  for(const [a,b] of [[4.12,6.02],[6.14,7.32],[7.44,8.65]]){
    const z=(a+b)/2;
    wall(10.85,12.81,b,b+.12,aqua);
    wall(10.85,10.98,a,z-.46);
    wall(10.85,10.98,z+.46,b);
    box(10.915,z,.13,.92,2.18,.47,plaster);
    box(11.895,z,1.83,b-a,0,.012,'#a3aca9');
  }
  base(12.42,5.06,.76,1.78,.56,white);
  box(12.42,5.06,.59,1.57,.56,.012,aqua);
  base(11.42,4.34,.65,.42,.84,white);
  box(11.42,4.15,.62,.045,1.08,.74,'#8ba3ac');
  base(12.35,6.73,.74,.44,.43,white);
  box(12.62,6.73,.26,.51,.43,.48,white);
  box(12.27,6.73,.39,.26,.43,.02,aqua);
  base(12.58,8.05,.44,1.12,1.96,oak);
  for(let i=0;i<4;i++)box(12.35,8.05,.04,1.04,.18+i*.46,.37,dark);
  // Две спальни со смежной лоджией.
  wall(6.8,7.06,8.28,8.43);
  wall(8.08,9.75,8.28,8.43);
  wall(10.75,10.85,8.28,8.77);
  wall(9.29,9.43,8.43,11.69);
  for(const x of [7.57,10.25])box(x,8.355,1.02,.15,2.24,.41,plaster);
  // Только балки на месте снесённых перегородок.
  box(7.45,3.16,.16,5.92,2.49,.16,white);
  box(7.66,6.04,3.84,.16,2.49,.16,white);

  // Дверные проёмы до пола, рядом глухой подоконник и стекло.
  function garden(a,b,z,opening){
    const x=(a+b)/2;
    for(const t of [a+.06,b-.06])base(t,z,.12,.4,2.65,plaster);
    box(x,z,b-a-.24,.4,2.34,.31,plaster);
    const edge=opening<x?a+.12:opening+.54;
    const gap=opening<x?opening-.54-edge:b-.12-edge;
    if(gap>0)base(edge+gap/2,z,gap,.4,2.65,plaster);
    const l=opening<x?opening+.54:a+.12,r=opening<x?b-.12:opening-.54;
    base((l+r)/2,z,r-l,.4,.79,plaster);
    box((l+r)/2,z,r-l,.07,.79,1.55,'#c0d8e0',glass);
    for(const t of [l,(l+r)/2,r])box(t,z,.06,.1,.79,1.55,white);
    box((l+r)/2,z,r-l,.46,.79,.05,white);
    for(const t of [opening-.54,opening+.54])base(t,z,.06,.13,2.34,white);
  }
  garden(5.6,7.56,.21,6.33);
  garden(7.56,9.65,.21,8.93);
  garden(6.64,9.36,11.88,7.38);
  garden(9.36,13.24,11.88,10.1);
  for(const [a,b,z,sign] of [[5.6,9.65,-1.14,1],[6.64,13.24,13.2,-1]]){
    const x=(a+b)/2;
    base(x,z,b-a,.075,1.05,'#9d998f');
    box(x,z,b-a,.1,1.05,.05,dark);
    for(let k=1;k<5;k++)box(a+k*(b-a)/5,z,.045,.045,1.08,1.57,white);
    for(const t of [a+.055,b-.055]){
      base(t,z+sign*.55,.1,1.19,1.08,stone);
      box(t,z+sign*.55,.045,1.19,1.08,1.57,'#b3cfdb',glass);
      for(const k of [0,.55,1.1])box(t,z+sign*k,.08,.06,1.08,1.57,white);
    }
  }

  // Кухонный ряд, мойка, варочная панель и холодильник.
  base(6.06,2.97,.62,3.78,.88,'#77887d');
  box(6.06,2.97,.68,3.82,.88,.055,white);
  for(let i=0;i<6;i++){
    const z=1.4+i*.625;
    box(5.92,z,.36,.61,1.53,.77,'#cfbd9f');
    box(6.39,z,.04,.22,.76,.03,dark);
    box(6.12,z,.04,.22,1.61,.03,dark);
  }
  box(6.1,1.87,.44,.68,.94,.02,stone);
  box(5.89,1.87,.045,.045,.96,.29,stone);
  box(5.99,1.87,.21,.045,1.22,.04,stone);
  box(6.09,4.12,.52,.65,.94,.022,'#303437');
  base(6.08,5.24,.66,.72,1.95,white);
  box(6.42,5.24,.03,.72,.66,.035,stone);

  base(9.15,5.3,.93,2.26,.38,'#597279');
  box(9.52,5.3,.19,2.26,.38,.51,'#597279');
  for(const z of [4.25,6.35])box(9.15,z,.93,.16,.38,.29,'#597279');
  for(let i=0;i<3;i++)box(9.04,4.65+i*.65,.69,.63,.38,.12,'#839c9c');
  bounds.push([7.69,2.26,.52,.78]);
  box(7.69,2.26,1.04,1.56,.67,.07,oak);
  for(const x of [7.26,8.12])for(const z of [1.58,2.94])box(x,z,.08,.08,0,.67,dark);
  for(const z of [1.15,3.37]){
    base(7.69,z,.46,.46,.44,dark);
    box(7.69,z+Math.sign(z-2)*.2,.46,.06,.44,.44,oak);
  }
  function bed(x,z,w,c){
    base(x,z,w,2,.32,dark);
    box(x,z,w-.03,1.98,.32,.18,white);
    box(x,z+.3,w,1.38,.5,.09,c);
    box(x,z-.71,w*.76,.39,.5,.13,white);
    box(x,z-.96,w,.08,.32,.54,oak);
  }
  bed(10.53,1.51,1.44,'#7f9283');
  bed(8.63,9.55,1.06,'#b98262');
  bed(12,9.85,1.52,'#8194a8');
  for(const [x,z,d] of [[12.47,3.52,.89],[7.03,9.96,1.12],[9.69,9.9,1.44]]){
    base(x,z,x===7.03 ? .38 : .45,d,2.22,oak);
    box(x,z,.47,.025,.08,2.1,dark);
  }
  for(const [x,z] of [[7.69,2.26],[7.51,5.44],[11.36,2],[10.01,6.86],[8,10],[11,10],[5,8.3],[11.78,5],[11.78,6.7],[11.78,8]]){
    if(!ctx.lean)box(x,z,.065,.065,2.43,.22,dark);
    box(x,z,.35,.35,ctx.lean ? 2.54 : 2.36,.11,'#fff2ce',lights);
  }
  if(!ctx.lean){
    for(let i=0;i<22;i++)box(7.65,.55+i*.35,3.76,.009,0,.003,'#ad815e');
    for(const x of [6.93,8.46])box(x,2.26,.17,1.51,.005,.006,'#b99673');
  }
  const cube=door.geometry;
  function batch(list,material){
    const mesh=new T.InstancedMesh(cube,material,list.length);
    list.forEach(([a,c],i)=>{mesh.setMatrixAt(i,a);mesh.setColorAt(i,new T.Color(c));});
    group.add(mesh);
  }
  batch(solid,new T.MeshStandardMaterial({roughness:.82,emissive:0x30271f}));
  batch(glass,new T.MeshStandardMaterial({transparent:true,opacity:.18,depthWrite:false}));
  batch(lights,new T.MeshBasicMaterial());
  root.add(group);

  const pos=m.world(4.62,level+1.1,7.8);
  let opening=false,slide=0;
  const crossing=q=>q.z>7.36 && q.z<8.12 && q.x<5.5;
  function enabled(){
    const q=m.local(p);
    return root.visible && Math.abs(q.y-level)<.8 && !crossing(q) &&
      q.x<5.5 && q.z>5.9;
  }
  ctx.interactables.push({pos,r:1.95,aim:.14,get off(){return !enabled();},
    label:()=>opening?'Close apartment':'Open apartment',
    act(){
      if(!enabled())return;
      opening=!opening;
      ctx.sound?.play('latch',{pos});
    }});
  return {
    update(dt){
      const q=m.local(p);
      if(Math.abs(q.y-level)<1 && crossing(q) && slide>.98)opening=true;
      slide=Math.max(0,Math.min(1,slide+(opening?1:-1)*dt*1.8));
      door.position.x=4.62-slide*1.13;
    },
    ceiling(x,z){
      let h=x<5.5 && z<8.12 ? 2.16 : 2.65;
      for(const [u,v,w,d,y] of overhead)
        if(Math.abs(u-x)<w+.22 && Math.abs(v-z)<d+.22)h=Math.min(h,y);
      return h-.03;
    },
    allow(x,z){
      if(x<5.74 && z<8.12 && (slide<.99 || x<4.33 || x>4.91))return false;
      for(const [u,v,w,d] of bounds){
        const dx=Math.max(0,Math.abs(u-x)-w),dz=Math.max(0,Math.abs(v-z)-d);
        if(dx*dx+dz*dz<.22*.22)return false;
      }
      return true;
    }
  };
}
