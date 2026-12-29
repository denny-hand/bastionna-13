// Насыпь совпадает с маской газона в текстуре земли.
export function island(x,z){
  if(x< -458||x> -435||z<18||z>37)return 0;
  const u=x+446,v=z-28;
  return Math.max(0,1-((u*.92-v*.39)/8)**2-((v*.92+u*.39)/3.8)**2);
}
const trees=[[-471,1,16],[-473,7,18],[-470,12,15],[-466,-6,17],
  [-454,-12,12],[-448,-14,10],[-457,-8,15],[-443,-31,9],[-431,-41,14],
  [-435,-40,12],[-419,-24,11],[-414,-23,14],[-408,-27,12],[-461,-15,11]];
const arc=[[-461,42],[-459,38],[-457,35],[-455,33.7],[-452,33],[-449,32.6],[-446,31.8],[-443,30.6]];
export function paintYard(c,line){
  function patch(x,z,a,b,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,z,a,b,-.4,0,7);c.fill();
  }
  patch(-446,28,7.6,3.7,'#637044');
  for(const [x,z] of trees){
    patch(x,z,2.5,1.9,'#727849');
    patch(x,z,1.6,1.1,'#77694f');
  }
  line(arc,4,'#555451');
  line([[-450,-20],[-427,-29.5]],6,'#666562');
  patch(-433,-35,4.1,3.7,'#ab9876');
}

export function* garden({g,box,beam,solid,put,leaves,lean}){
  const bark='#443d32',blue='#284d8b',red='#a53c32',iron='#353c39';
  function crown(x,z,h,c,r){
    const y=g(x,z);
    box(x,y+h*.25-.12,z,.42,h*.5+.3,.42,bark);
    put(leaves,x,y+h*.63,z,r,h*.48,r,c,x);
    if(!lean)for(const k of [-1,1]){
      beam(x,y+h*.21,z,x+k*r*.53,y+h*.51,z+k,.19,bark);
      put(leaves,x+k*r*.53,y+h*.52,z+k,r*.72,h*.28,r*.68,k>0?c:'#52643a',z);
    }
  }
  for(const [x,z,h] of trees){
    crown(x,z,h,h>14?'#354a29':h===9?'#66814b':'#405b32',h===9?4:4.7);
    solid(x,z,0,.4,.4,3);
    if(h===9)for(let i=0;i<13;i+=lean?2:1){
      const a=i*2.4;
      put(leaves,x+2.85*Math.cos(a),g(x,z)+5.8+Math.sin(i),z+2.85*Math.sin(a),.75,.55,.75,'#e7e8da',i);
    }
    yield;
  }
  // За переулком. Дальние кроны без ветвей.
  for(let i=0;i<(lean?22:72);i++){
    const x=-501+i%11*7.7+Math.sin(i)*2,z=-72+Math.floor(i/11)*3.8+Math.cos(i)*3;
    if(z> -57 && x> -446)continue;
    put(leaves,x,g(x,z)+6,z,6,7+Math.sin(i)*2,6,i%2?'#455b34':'#627848',i);
    if(i%8===0)yield;
  }
  for(const side of [-1,1])for(const start of [55,78,101]){
    for(let i=0;i<4;i++){
      const z=start+i*5,x=-451+(z-55)*.445+side*7.8;
      crown(x,z,10+2*Math.sin(i+start),'#304627',4.6);
      for(let j=0;j<3;j+=lean?2:1){
        const u=x+side*2+j*.67,v=z+j*1.6;
        put(leaves,u,g(u,v)+.72,v,1.6,1+.24*Math.sin(v),1.65,'#344926',v);
      }
    }
    yield;
  }
  for(let i=1;i<arc.length;i++){
    const [x,z]=arc[i-1],[u,v]=arc[i],a=Math.atan2(v-z,u-x);
    const X=(x+u)/2+2*Math.sin(a),Z=(z+v)/2-2*Math.cos(a);
    box(X,g(X,Z)+.042,Z,Math.hypot(x-u,z-v),.2,.16,i%3?'#96958c':'#c9c8ba',a);
  }
  solid(-446.75,29.625,-.4,8,.34,.78);
  for(const d of [0,.45]){
    for(const [x,z,u,v] of [[-469,-12.6,-449.1,-37.2],[-449.1,-37.2,-439.2,-49.7]]){
      const X=(x+u)/2,Z=(z+v)/2+d,Y=(g(x,z)+g(u,v))/2+6.94;
      beam(x,g(x,z)+7.4,z+d,X,Y,Z,.04,'#42423e');
      beam(X,Y,Z,u,g(u,v)+7.4,v+d,.04,'#42423e');
    }
  }
  yield;
  // Догадка: место площадки на газоне между дорожкой и восточным крылом.
  const x=-433,z=-35,y=g(x,z);
  for(const a of [-1,1])for(const b of [-1,1])
    box(x+a*.58,y+1,z+b*.58,.09,2.26,.09,red);
  box(x,y+1.16,z,1.36,.14,1.36,blue);
  for(let i=0;i<6;i++){
    const w=1.75-i*.27;
    box(x,y+2.15+i*.13,z,w,.15,w,'#2456ac');
    box(x-.6,y+.17+i*.2,z,.08,.055,1.15,blue);
  }
  solid(x,z,0,1.32,1.32,2.6);
  for(let i=-2;i<=2;i++)beam(x+.6,y+1.22,z+i*.16,x+2.6,y+.12,z+i*.16,.17,'#c63228');
  solid(x+1.6,z,0,2,.8,1.2);
  for(const t of [-1,1]){
    for(const k of [-1,1])beam(x-2+k*.72,y-.12,z+t,x-2,y+2.2,z+t,.09,red);
    beam(x-2,y+2.2,z+t*.32,x-2,y+.52,z+t*.32,.034,iron);
  }
  box(x-2,y+2.2,z,.1,.1,2.2,red);
  box(x-2,y+.5,z,.39,.08,.8,blue);
  solid(x-2,z,0,.42,.8,.56);
  yield;
  for(const t of [-1,1]){
    const v=z+t*3;
    box(x,g(x,v)+.45,v,1.7,.11,.45,'#315486');
    box(x,g(x,v)+.76,v+t*.21,1.7,.28,.07,'#315486');
    for(const k of [-1,1])box(x+k*.64,g(x,v)+.21,v,.09,.46,.39,iron);
    solid(x,v,0,1.7,.45,.92);
    for(let i=0;i<7;i++){
      const a=i*Math.PI/7,b=(i+1)*Math.PI/7;
      beam(x+1.9+.8*Math.cos(a),y+.98*Math.sin(a),z+2+t*.37,
        x+1.9+.8*Math.cos(b),y+.98*Math.sin(b),z+2+t*.37,.07,blue);
      if(i)box(x+1.9+.8*Math.cos(a),y+.98*Math.sin(a),z+2,.06,.06,.75,blue);
    }
  }
  solid(x+1.9,z+2,0,1.6,.8,1);
  box(x-1.4,y+.35,z+3,.45,.7,.45,'#39747b');
  solid(x-1.4,z+3,0,.45,.45,.7);
}
