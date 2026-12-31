import * as THREE from 'three';
import { ROOMS, OPENINGS, LAMPS, BALCONY, YF, H, ceilH, STAIR, STOREY, PLINTH, FLOORS } from './plan.js';

// Свет в квартире считается аналитически в шейдере: небо из каждого окна, лампы, отражённый свет комнаты.
// Один проход, без PointLight. Источник виден из своей комнаты и через открытые проёмы (PORTALS), сквозь стены нет.
const lit = ROOMS.map(r => ({ ...r }));
export const litRooms = [...lit, { id: 'stair', x0: STAIR.x0, x1: STAIR.x1, z0: STAIR.z0, z1: STAIR.z1 }, { id: 'balcony', ...BALCONY }];
const wins = OPENINGS.filter(o => o.win && o.id !== 'dBalcony').map(o => o.id === 'wCommon' ? { ...o, u: [4.72, 6.66] } : o);
export const windowsLit = wins;
const NR = litRooms.length, NW = wins.length, NL = LAMPS.length;
// комната с полем part делит свет, небо и лампы с основной: roomIndex всегда отвечает основной
export const roomIndex = id => { const r = litRooms.find(q => q.id === id); return litRooms.findIndex(q => q.id === (r?.part ?? id)); };
export const PARTS = litRooms.flatMap((r, i) => r.part ? [{ i, main: litRooms.findIndex(q => q.id === r.part) }] : []);
const ri = roomIndex;
const col = n => Array.from({ length: n }, () => new THREE.Color(0, 0, 0));

// Проёмы, через которые свет попадает в соседнее помещение
const PR = { entry: ['stair', 'hall'], dKitchen: ['kitchen', 'common'], dHall: ['hall', 'common'], dVlad: ['common', 'vlad'], dBath: ['hall', 'bath'],
  oCorr: ['common', 'corr'], dDenis: ['corr', 'denis'], dCloset: ['corr', 'closet'], wCommon: ['balcony', 'common'] };
export const PORTALS = [...OPENINGS.filter(o => PR[o.id] && o.id !== 'wCommon'), wins.find(w => w.id === 'wCommon')].map(o => ({
  id: o.id, axis: o.axis, c: (o.a[0] + o.a[1]) / 2, u: o.u, v: o.v, a: ri(PR[o.id][0]), b: ri(PR[o.id][1]),
  area: (o.u[1] - o.u[0]) * (o.v[1] - o.v[0]), open: o.door ? (o.open || 0) : 1 }));
export const MAX_L = 28; // все точечные источники разом: LAMPS + розовая + гирлянда + addLight

// Пока сетка света не запечена: грубое приближение по комнатам, средние готового запекания. Иначе комната плоская и почти белая.
// По четыре окна: видимость окна, отражённый свет (у пола того и другого меньше: там мебель)
function roughBake() {
  const T = { kitchen: [200, 26, 0, 0, 77, 19, 0, 0], common: [38, 205, 43, 0, 10, 66, 12, 1], vlad: [0, 37, 230, 0, 1, 15, 68, 0], denis: [7, 9, 2, 244, 2, 2, 2, 68], corr: [30, 8, 10, 120, 8, 11, 9, 15] };
  const [nx, ny, nz] = [28, 10, 42], [gx, gy, gz] = GRID.n.map(n => n * GRID.c), D = [0, 1, 2].map(() => new Uint8Array(nx * ny * nz * 4));
  for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++, i += 4) {
    const X = GRID.o[0] + (x + .5) / nx * gx, Z = GRID.o[2] + (z + .5) / nz * gz; let r = null, m = 9;
    for (const q of litRooms) { const d = Math.hypot(Math.max(q.x0 - X, X - q.x1, 0), Math.max(q.z0 - Z, Z - q.z1, 0)); if (d < m) { m = d; r = q; } }
    const t = T[r.part ?? r.id] || [0, 0, 0, 0, 2, 4, 4, 1], f = Math.min(1, .45 + (y + .5) / ny * 1.3);
    for (let k = 0; k < 4; k++) { D[0][i + k] = t[k] * f; D[1][i + k] = t[k + 4] * (.35 + .65 * f); D[2][i + k] = 255; } D[2][i] = 125 + 85 * f; }
  return D.map(d => { const t = new THREE.Data3DTexture(d, nx, nz, ny); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; });
}
export const GRID = { o: [1.0, YF - .08, -1.12], n: [112, Math.ceil((H + .16) / .08), 168], c: .08 }; // по высоте сетка накрывает потолок
export const GUV = `vec3 guv(vec3 p){ return ((p-vec3(${GRID.o.map(v => v.toFixed(3))}))/vec3(${GRID.n.map(v => (v * GRID.c).toFixed(3))})).xzy; }`;
const ROUGH = roughBake();
export const U = {
  uBox: { value: litRooms.map(r => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1)) },
  uAmb: { value: col(NR) },
  uWinP: { value: wins.map(w => new THREE.Vector3((w.u[0] + w.u[1]) / 2, YF + (w.v[0] + w.v[1]) / 2, w.a[0] < 1 ? 0.25 : 12.37)) }, // за рамами (их внутренняя грань 0.26 и 12.36)
  uWinA: { value: wins.map(w => (w.u[1] - w.u[0]) * (w.v[1] - w.v[0]) * (w.a[0] < 1 ? 1 : -1)) },
  uWinC: { value: new THREE.Color() },        // небо в окнах, общий цвет (для справки другим модулям)
  uWinL: { value: col(NW) },                  // то же по каждому окну: это читает шейдер
  uLampP: { value: LAMPS.map(l => new THREE.Vector3(l.x, YF + ceilH(l.z) - 0.42, l.z)) },
  uLampC: { value: col(NL) },                 // текущий цвет люстр (для справки); в шейдер идёт общий список uL*
  uLP: { value: Array.from({ length: MAX_L }, () => new THREE.Vector4()) },  // xyz, полудлина по x
  uLC: { value: Array.from({ length: MAX_L }, () => new THREE.Vector4()) },  // rgb, смягчение
  uLR: { value: new Int32Array(MAX_L) }, uLN: { value: 0 },
  uSee: { value: new Int32Array(NR) },        // биты помещений, откуда видно помещение i: дешёвый отсев источников (updateSee)
  uDoor: { value: PORTALS.map(p => p.open) },
  uSunD: { value: new THREE.Vector3(0, 1, 0) }, // солнце комнат: условное, пока игрок внутри, снаружи настоящее
  uSunR: { value: new THREE.Vector3(0, 1, 0) }, // настоящее солнце: двор, дом, подъезд
  uSunA: { value: new THREE.Color(0, 0, 0) }, uRoomSun: { value: 1 }, uShA: { value: null }, uSMA: { value: new THREE.Matrix4() }, uShS: { value: new THREE.Vector2(2048, 2048) }, // цвет и карта теней солнца комнат
  uStair: { value: new THREE.Color(0, 0, 0) }, // плафоны подъезда, по одному на этаж (STAIR_LAMP)
  uLK: { value: new Int32Array(MAX_L) },      // какой канал uVC хранит тень этого источника: 0 нет, 1 g, 2 b, 3 a
  uReach: { value: litRooms.map(() => new THREE.Vector4()) }, // доля света окна k, доходящая в помещение через двери
  // запечённая сетка 8 см (light.js): видимость окон, отражённый свет окон, затенение и тени ламп
  uVA: { value: ROUGH[0] }, uVB: { value: ROUGH[1] }, uVC: { value: ROUGH[2] },
};
// пересчитать после изменения uDoor
export function updateSee() {
  const m = U.uSee.value; for (let i = 0; i < NR; i++) m[i] = 1 << i;
  PORTALS.forEach((p, j) => { if (U.uDoor.value[j] > .01) { m[p.a] |= 1 << p.b; m[p.b] |= 1 << p.a; } });
}
updateSee();
// low: упрощённый шейдер комнат (без бликов окон и ламп, без света ламп сквозь двери). Переключает light.js
const LV = { lite: false }, INDOOR = new Set();
export function setLite(v) { if (LV.lite === v) return; LV.lite = v; INDOOR.forEach(m => m.needsUpdate = true); }
export const STAIR_LAMP = [0, 2.5, 5.75]; // x, высота от пола площадки, z
const expand = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n');
const f3 = x => x.toFixed(3);
const k0 = (H - ceilH(0.51)) / 6.10, k1 = (H - ceilH(12.11)) / 5.12; // наклоны потолка из plan.js

export const CEIL = `float ceilAt(float z){ return ${f3(H)}-max(max((6.61-z)*${k0.toFixed(5)},(z-6.99)*${k1.toFixed(5)}),0.); }`; // высота потолка от пола
const FN = `
uniform vec4 uBox[${NR}]; uniform vec3 uAmb[${NR}];
uniform vec3 uWinP[${NW}]; uniform float uWinA[${NW}]; uniform vec3 uWinL[${NW}];
uniform vec4 uLP[${MAX_L}]; uniform vec4 uLC[${MAX_L}]; uniform int uLR[${MAX_L}]; uniform int uLN;
uniform vec4 uReach[${NR}]; uniform int uLK[${MAX_L}]; uniform highp sampler3D uVA,uVB,uVC;
${GUV}
uniform float uDoor[${PORTALS.length}]; uniform int uSee[${NR}]; uniform vec3 uSunD, uSunA, uStair; uniform float uRoomSun; uniform sampler2D uShA; uniform mat4 uSMA; uniform vec2 uShS;
varying vec3 vWP;
float gW[${NR}]; int gM=0;
${CEIL}
float rectM(vec2 p, vec4 r, float s){ vec2 a=smoothstep(r.xy-s,r.xy+s,p)*(1.-smoothstep(r.zw-s,r.zw+s,p)); return a.x*a.y; }
// доля источника, видимая из точки: своя комната либо луч сквозь открытый проём
float vis(int r, vec3 P, vec3 L, float s){
  float k=gW[r]; if(k>.97) return k;
  #ifndef LITE
  ${expand(PORTALS.length, i => { const p = PORTALS[i], ax = p.axis, u = ax === 'x' ? 'z' : 'x';
    return `if(r==${p.a}||r==${p.b}){ float o=gW[r==${p.a}?${p.b}:${p.a}]*uDoor[${i}]; float t=(${f3(p.c)}-P.${ax})/(L.${ax}-P.${ax});
      if(o>.01&&t>0.&&t<1.) k+=o*rectM(mix(P,L,t).${u}y, vec4(${f3(p.u[0])},${f3(YF + p.v[0] - .1)},${f3(p.u[1])},${f3(YF + p.v[1])}), s); }`; })}
  #endif
  return min(k,1.);
}
// солнце внутри квартиры бывает только там, откуда видно окно: закрывает любые щели карты теней
float sunGuard(vec3 P){
  float h=P.y-${f3(YF)};
  if(P.x<1.3||P.x>9.95||P.z<.02||P.z>12.6||h<-.05||h>${f3(H + .02)}) return 1.;
  float zf=uSunD.z<0.?0.:12.62, t=(zf-P.z)/(abs(uSunD.z)<1e-3?1e-3:uSunD.z); if(t<0.) return 0.;
  vec2 q=(P+uSunD*t).xy; float g=0.;
  ${expand(NW, i => { const w = wins[i]; return `if(${w.a[0] < 1 ? 'uSunD.z<0.' : 'uSunD.z>0.'}) g=max(g,rectM(q,vec4(${f3(w.u[0])},${f3(YF + (w.id === 'wCommon' ? 0 : w.v[0]))},${f3(w.u[1])},${f3(YF + w.v[1])})+vec4(-.05,-.05,.05,.05),.03));`; })}
  return g;
}
vec3 flatLight(vec3 P, vec3 N, vec3 R, float rough, float fres, out vec3 spec){
  spec=vec3(0.);
  vec2 q=(P+N*.10).xz, qe=(P+N*.35).xz; float sum=0., edge=-9.; vec3 amb=vec3(0.); vec4 reach=vec4(0.);
  for(int i=0;i<${NR};i++){ vec4 b=uBox[i]; float d=length(max(max(b.xy-q,q-b.zw),0.));
    float k=.02/(d+.02); k*=k; k*=k; if(i==${ri('stair')}&&P.x>1.12) k*=uDoor[${PORTALS.findIndex(p => p.id === 'entry')}]; gW[i]=k; sum+=k; amb+=uAmb[i]*k; reach+=uReach[i]*k;
    vec2 e=max(b.xy-qe,qe-b.zw); edge=max(edge,-max(e.x,e.y)); }
  amb/=sum; reach/=sum; for(int i=0;i<${NR};i++) gW[i]/=sum;
  ${PARTS.map(p => `gW[${p.main}]+=gW[${p.i}];`).join(' ')}
  for(int i=0;i<${NR};i++) if(gW[i]>.004) gM|=1<<i;
  float h=P.y-${f3(YF)}, ch=ceilAt(P.z), ao=1.;
  bool inF=P.x>1.1&&P.z>.0&&P.z<12.62&&h>-.1&&h<ch+.12;
  vec4 VA=vec4(0.), VC=vec4(1.); vec3 L;
  if(inF){
    VA=texture(uVA,guv(P+N*.17))*reach; VC=texture(uVC,guv(P+N*.17)); vec4 VB=texture(uVB,guv(P+N*.20)); VB*=VB*.5*reach;
    float up=smoothstep(1.7,ch,h), e=mix(.80,1.,smoothstep(0.,.30,abs(edge))); // up: у потолка подсвечивает пол
    ao=(abs(N.y)>.5 ? e : e*mix(.84,1.,smoothstep(0.,.30,h))*mix(.90,1.,smoothstep(0.,.30,ch-h)))*mix(mix(.38,.58,up),1.,smoothstep(.10,.92,VC.r));
    L=amb*ao*(.92+.08*N.y);
    ${expand(NW, i => `L+=uWinL[${i}]*vec3(1.04,.945,.82)*((VB.${'xyzw'[i]}*1.4+reach.${'xyzw'[i]}*.028*up)*ao);`)}
  } else L=amb*(.90+.10*N.y);
  float gloss=1.-smoothstep(.3,.75,rough);
  if(inF){
    ${expand(NW, i => { const w = wins[i], s = w.a[0] < 1 ? 1 : -1, hx = (w.u[1] - w.u[0]) / 2, hy = (w.v[1] - w.v[0]) / 2, ch = 'xyzw'[i];
      return `if(reach.${ch}>.01){ vec3 W=uWinP[${i}], v=W-P;
      float A=${f3(hx * hy * 4)}, dd=dot(v,v); v/=sqrt(dd); float cw=clamp(-v.z*${f3(s)}*1.1+.06,0.,1.);
      float wr=max(dot(N,v)*.92+.08,0.);
      #ifdef CLOTH
        wr=max(abs(wr),.45);
      #endif
      L+=uWinL[${i}]*(VA.${ch}*A*wr*cw/(3.14*dd+A));
      #ifndef LITE
      float t=(W.z-P.z)/R.z; if(gloss>0.&&t>0.){ vec2 h2=abs((P+R*t).xy-W.xy)/vec2(${f3(hx)},${f3(hy)}); float s2=.05+t*rough*rough*1.1;
        spec+=uWinL[${i}]*(1.2*gloss*fres*VA.${ch}*(1.-smoothstep(1.-s2,1.+s2,h2.x))*(1.-smoothstep(1.-s2,1.+s2,h2.y))/(1.+s2)); }
      #endif
      }`; })}
  }
  float pw=mix(60.,6.,sqrt(rough));
  for(int i=0;i<uLN;i++){
    if((uSee[uLR[i]]&gM)==0) continue;
    vec3 Q=uLP[i].xyz; if(uLK[i]>3&&N.y>.3&&inF){ vec3 u=vec3(Q.x,${f3(YF)}+ceilAt(Q.z),Q.z)-P; float d2=dot(u,u); L+=uLC[i].rgb*(vis(uLR[i],P,Q,.06)*smoothstep(.3,.97,N.y)*3.6*u.y*u.y/(d2*d2+.4)); } // пятно торшера на потолке светит вниз на стол
    Q.x+=clamp(P.x-Q.x,-uLP[i].w,uLP[i].w); vec3 v=Q-P; float o=vis(uLR[i],P,Q,.06); int lk=uLK[i]&3; if(o<.004) continue;
    if(uLK[i]>3){ float up=abs(v.y)/length(v); o*=mix(.62,2.6,smoothstep(.62,.80,up)); } // абажур: пятно на потолке и круг на полу, вбок приглушённо
    float sh=lk==1?VC.g:lk==2?mix(.35,1.,VC.b):lk==3?VC.a:smoothstep(.10,.80,VC.r); o*=mix(1.,sh,gW[uLR[i]]*smoothstep(.02,.12,dot(v,v)));
    float dd=dot(v,v); v/=sqrt(dd+1e-5); float wr=dot(N,v)*.85+.15;
    #ifdef CLOTH
      wr=max(wr,.4);
    #endif
    float fo=o/(dd+uLC[i].w);
    L+=uLC[i].rgb*(fo*max(wr,0.)+o*1.1*exp(-dd*45.));
    #ifndef LITE
      if(gloss>0.) spec+=uLC[i].rgb*(fo*gloss*fres*6.*pow(max(dot(R,v),0.),pw));
    #endif
  }
  // плафон своей площадки; на маршах видны и соседние, перекрытие площадки их закрывает
  if(uStair.r>.001&&gW[${ri('stair')}]>.02){ float y=P.y-${f3(PLINTH)}, f=floor((y+.05)/${f3(STOREY)}), s=0.;
    for(int k=-1;k<2;k++){ float n=f+float(k); if(n<0.||n>${f3(FLOORS - 1)}) continue; vec3 v=vec3(${f3(0)},n*${f3(STOREY)}+2.5,5.75)-vec3(P.x,y,P.z); float dd=dot(v,v);
      float w=mix(smoothstep(-2.4,-.4,v.y)*(1.-smoothstep(2.7,4.6,v.y)),k==0?1.:0.,smoothstep(4.7,4.98,P.z)); s+=w*max(dot(N,v)/sqrt(dd+1e-4)*.68+.32,0.)/(dd+.35); }
    L+=uStair*(s*gW[${ri('stair')}]); }
  if(inF) L*=1.+.55*smoothstep(.7,.95,N.y)*(1.-smoothstep(.04,.12,h))*(1.-gW[${ri('hall')}]); // паркет светлее: на фото он ярче, чем давал наш расчёт
  return L;
}`;
// в комнатах и на балконе солнце и тень свои (light.js, карта A), в подъезде и снаружи общие
const ROOMSUN = `float sGuard=sunGuard(vWP); bool rmA=uRoomSun>.5&&vWP.x>1.3&&vWP.x<9.95&&vWP.z>-1.2&&vWP.z<12.6&&vWP.y>${f3(YF - .05)}&&vWP.y<${f3(YF + H + .05)}; vec4 shA=vec4(0.);
  if(rmA&&sGuard>.001){
    #ifdef FLAT_SHADED
      vec3 nA=normalize(cross(dFdx(vWP),dFdy(vWP)));
    #else
      vec3 nA=inverseTransformDirection(normalize(vNormal),viewMatrix);
    #endif
    shA=uSMA*vec4(vWP+nA*(dot(nA,uSunD)<0.?-.025:.025),1.); }
` + THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.visible && receiveShadow/g, 'directLight.visible && receiveShadow && sGuard > .001')
  .replace('getDirectionalLightInfo( directionalLight, directLight );', '$& if(rmA){ directLight.direction=normalize((viewMatrix*vec4(uSunD,0.)).xyz); directLight.color=uSunA; }')
  .replace(/getShadow\( directionalShadowMap\[ i \]([^;]*?)vDirectionalShadowCoord\[ i \] \)/, (m, a) => '( rmA ? getShadow( uShA' + a.replace('directionalLightShadow.shadowMapSize', 'uShS') + 'shA ) : ' + m + ' )');
const RELIEF = 'min(.5,.0012/bumpScale)', CAVITY = '.06', PRINT = '.55*min(1.,.0036/bumpScale)';
export function indoor(mat) {
  INDOOR.add(mat); mat.addEventListener('dispose', () => INDOOR.delete(mat));
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); const lite = LV.lite;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uSunR;')
      // сдвиг против самозатенения всегда к солнцу: у двусторонней ткани нормаль может смотреть внутрь
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace(/(vec3 shadowWorldNormal = [^;]+;)/, '$1 if(dot(shadowWorldNormal,uSunR)<0.) shadowWorldNormal=-shadowWorldNormal;'))
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp4=instanceMatrix*wp4;
        #endif
        vWP=(modelMatrix*wp4).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (lite ? '#define LITE\n' : '') + FN)
      // неровный блеск: тёмные волокна и швы матовее, на полу натоптанные пятна
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #if defined(USE_MAP) && !defined(LITE)
          if(roughness>.3&&roughness<.55){ float lu=dot(diffuseColor.rgb,vec3(.3,.55,.15)), rr=(.24-lu)*.55;
            if(vWP.y<${f3(YF + .04)}){ vec2 g=vWP.xz*1.7; rr+=.10*sin(g.x+1.3*sin(g.y*1.3))*sin(g.y*.8+1.7*sin(g.x*.7))+.05*sin(g.x*4.1+g.y*2.3)*sin(g.y*3.7-g.x); }
            roughnessFactor=clamp(roughnessFactor+rr,.2,.8); }
        #endif`)
      // карту теней читаем только там, куда солнце вообще может попасть
      .replace('#include <lights_fragment_begin>', ROOMSUN)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float cav=1.; vec3 Nw=inverseTransformDirection(normal,viewMatrix), Vw=normalize(cameraPosition-vWP), sp;
        float fr=.04+.96*pow(1.-clamp(dot(Nw,Vw),0.,1.),5.);
        
        #if defined(USE_BUMPMAP) && !defined(CLOTH)
          // рельеф обоев задан в метрах, а three считает наклон на пиксель экрана: переводим обратно. Большой bumpScale (ткани) подобран на глаз, его не трогаем
          if(bumpScale<.02){ vec3 Ng=inverseTransformDirection(nonPerturbedNormal,viewMatrix), dN=Nw-Ng; float px=sqrt(length(dFdx(vWP))*length(dFdy(vWP))); float ez=smoothstep(.3,2.8,distance(cameraPosition,vWP))*.7+.3; ez*=smoothstep(.02,.45,abs(dot(Ng,Vw)))*.6+.4; dN*=ez*${RELIEF}/max(px,2e-4); // вблизи и под острым углом слабее, иначе обои похожи на волокна дерева
            float dl=length(dN); Nw=normalize(Ng+dN*min(1.,.55/max(dl,1e-4)));
            cav=clamp(1.+ez*${CAVITY}*(texture2D(bumpMap,vBumpMapUv).x-texture2D(bumpMap,vBumpMapUv,9.).x),.6,1.3);
            #ifdef USE_MAP
              { vec3 lw=vec3(.3,.59,.11); cav*=clamp(1.+ez*${PRINT}*(dot(texture2D(map,vMapUv).rgb,lw)/max(dot(texture2D(map,vMapUv,3.).rgb,lw),.02)-1.),.6,1.3); }
            #endif
          } // впадины темнее, а мелкий рисунок обоев чуть контрастнее (широкие полосы не усиливаем): в светах кривая его съедает
        #endif
        float g=sGuard; reflectedLight.directDiffuse*=g; reflectedLight.directSpecular*=g;
        reflectedLight.indirectDiffuse = flatLight(vWP,Nw,reflect(-Vw,Nw),material.roughness,fr*(1.-.7*material.roughness),sp)*diffuseColor.rgb*cav;
        reflectedLight.indirectSpecular = sp;
        #if defined(CLOTH) && NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*(.22*g*max(-dot(normal,directLight.direction),0.));
        #endif
        }`);
  };
  mat.customProgramCacheKey = () => LV.lite ? 'indoor25L' : 'indoor25';
  return mat;
}

// Металл: краска ровно этих цветов отражает условную комнату (светлый верх, тёмный горизонт, тёплый пол). Отдельной сетки не нужно.
// Жёлтые цвета считаются латунью и красят отражение. Только для материалов indoor() с vertexColors; белый пластик рядом не трогает.
export function metal(mat, colors, tune = c => c) { // tune: поправка краски в сетке, если она есть
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey, id = ':metal' + colors.join('');
  mat.onBeforeCompile = (q, r) => { base.call(mat, q, r); q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 mc=vColor.rgb; if(${colors.map(h => { const c = tune(new THREE.Color(h)); return `distance(mc,vec3(${[c.r, c.g, c.b].map(v => v.toFixed(5))}))<.002`; }).join('||')}){
        vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); float y=rw.y;
        diffuseColor.rgb=y>0.?mix(vec3(.07),mix(vec3(.92,.94,.97),vec3(.36,.37,.39),smoothstep(.30,.85,y)*(.75+.25*sin(rw.x*5.+rw.z*3.))),smoothstep(.02,.30,y)):mix(vec3(.07),vec3(.50,.45,.40),smoothstep(.0,.55,-y)); roughnessFactor=.14;
        if(mc.r>mc.b*1.3) diffuseColor.rgb*=mix(vec3(1.),mc/mc.r,.85); } }`); };
  mat.customProgramCacheKey = () => key.call(mat) + id; return mat;
}

// ---------- телефон: бережём память ----------
// Вкладке на телефоне памяти дают мало, лишнее браузер закрывает вместе с игрой. LEAN: крупные узоры и карты теней вдвое меньше.
// ?lean включает то же самое на компьютере, ?lean=0 выключает на телефоне.
const lean = new URLSearchParams(location.search).get('lean');
export const LEAN = lean === null ? matchMedia('(pointer: coarse)').matches : lean !== '0';
export const fit = c => { if (!LEAN || Math.max(c.width, c.height) < 2048) return c; const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1; s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); c.width = c.height = 1; return s; };
// once(текстура): холст рисуется один раз. Когда он уже в видеокарте, копию в памяти отпускаем (freeCanvases зовёт main.js).
// Не для холстов, которые перерисовываются.
const drawn = new Set(), drop = t => { drawn.delete(t); t.image.width = t.image.height = 1; };
export const once = t => { if (LEAN) { drawn.add(t); t.addEventListener('dispose', () => drawn.has(t) && drop(t)); } return t; };
export const freeCanvases = renderer => { for (const t of [...drawn]) if (t.version > 0 && renderer.properties.get(t).__version === t.version) drop(t); };

// ---------- узоры шейдером: рисуем один раз в текстуру ----------
// Общий шум (GLSL ES 3.00), годится и для своих ShaderMaterial. per: целый период в ячейках.
// Узор бесшовный, если аргумент имеет вид uv*per (плюс любая постоянная): fbm(uv*8., vec2(8.), 5).
export const NOISE = `
uvec2 _pcg(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v; }
vec2 hash22(vec2 p){ return vec2(_pcg(uvec2(ivec2(floor(p))))>>8u)/16777216.; }
float hash21(vec2 p){ return hash22(p).x; }
vec2 hash22(vec2 p, vec2 per){ return hash22(mod(floor(p),per)); }
float hash21(vec2 p, vec2 per){ return hash22(p,per).x; }
float noise(vec2 p, vec2 per){ vec2 i=floor(p), f=p-i; f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash21(i,per),hash21(i+vec2(1,0),per),f.x),mix(hash21(i+vec2(0,1),per),hash21(i+1.,per),f.x),f.y); }
float fbm(vec2 p, vec2 per, int oct){ float a=.5,s=0.,n=0.; for(int i=0;i<oct;i++){ s+=a*noise(p+float(i)*17.,per); n+=a; p*=2.; per*=2.; a*=.5; } return s/n; }
// x: расстояние до ближайшей точки, y: до второй, z: случайное число ячейки
vec3 voronoi(vec2 p, vec2 per){ vec2 i=floor(p), f=p-i; vec3 r=vec3(9.,9.,0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=hash22(i+g,per); float d=length(g+o-f);
    if(d<r.x) r=vec3(d,r.x,fract(o.x*7.+o.y*13.)); else if(d<r.y) r.y=d; } return r; }
`;
// bakeShader(ctx.renderer, `vec3 pattern(vec2 uv){ return mix(vec3(.9,.8,.6),vec3(.7,.5,.3),fbm(uv*8.,vec2(8.),5)); }`, { w:512, h:512, mx:1, my:1 })
// uv 0..1, v вверх; mx, my: размер тайла в метрах (UV в Batch в метрах). Цвет такой же, как в CSS (sRGB). NOISE уже подключён.
// data:true для карт без цвета (roughnessMap, bumpMap); uniforms: свои униформы, значения берутся один раз.
export function bakeShader(renderer, glsl, { w = 512, h = 512, mx = 1, my = 1, data = false, uniforms = {} } = {}) {
  if (LEAN && Math.max(w, h) >= 1024) { w >>= 1; h >>= 1; }
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: data ? THREE.NoColorSpace : THREE.SRGBColorSpace,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  // текстура sRGB: видеокарта сама кодирует при записи, поэтому шейдер отдаёт линейный цвет
  const mat = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vUv;\n${NOISE}\n${glsl}\nvoid main(){ vec3 c=clamp(pattern(vUv),0.,1.);
      ${data ? '' : 'c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));'} gl_FragColor=vec4(c,1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sm = renderer.shadowMap, was = [renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel()], xr = renderer.xr.enabled, need = sm.needsUpdate;
  try { renderer.xr.enabled = false; sm.needsUpdate = false; renderer.setRenderTarget(rt); renderer.render(quad, new THREE.Camera()); }
  finally { renderer.setRenderTarget(...was); renderer.xr.enabled = xr; sm.needsUpdate = need; quad.geometry.dispose(); mat.dispose(); }
  rt.texture.repeat.set(1 / mx, 1 / my); return rt.texture;
}

// ---------- процедурные текстуры (ничего не качаем) ----------
let seed = 7; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tex(w, h, mx, my, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = once(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / mx, 1 / my);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
const speck = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
const bricks = (hue, sat, li, bw, bh, mort) => (g, w, h) => {
  g.fillStyle = mort; g.fillRect(0, 0, w, h);
  const nx = Math.round(w / bw), ny = Math.round(h / bh);
  for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) {
    const v = rnd(); g.fillStyle = hsl(hue + v * 8 - 4, sat + v * 10 - 5, li + rnd() * 13 - 6);
    g.fillRect(i * bw + (j % 2 ? bw / 2 : 0) + 1, j * bh + 1, bw - 2, bh - 2);
  }
  // шов на краю повторяем, чтобы тайл сходился
  speck(g, w, h, 5000, .09);
};
// просвечивающая ткань: свет окна и солнца проходит с обратной стороны
export const asCloth = m => { m.defines.CLOTH = ''; return m; };
const std = o => new THREE.MeshStandardMaterial({ roughness: .9, ...o });
export function makeMaterials() {
  const T = {
    facade: tex(512, 512, 2.08, 2.08, bricks(37, 34, 62, 64, 32, '#8d7a5e')),
    red: tex(256, 256, 1, 1, bricks(17, 38, 45, 64, 21.33, '#8a7767')),
    wood: tex(512, 512, 1.4, 1.4, (g, w, h) => {
      for (let i = 0; i < 8; i++) { let y = -rnd() * 300; while (y < h) { const L = 240 + rnd() * 160;
        g.fillStyle = hsl(29 + rnd() * 5, 46, 50 + rnd() * 10); g.fillRect(i * 64, y, 64, L);
        g.strokeStyle = 'rgba(70,35,10,.16)'; for (let k = 0; k < 6; k++) { const x = i * 64 + rnd() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 6 - 3, y + L); g.stroke(); }
        g.fillStyle = 'rgba(50,25,8,.55)'; g.fillRect(i * 64, y, 64, 1.5); y += L; } g.fillRect(i * 64, 0, 1.5, h); } }),
    tile: tex(256, 256, .6, .6, (g, w, h) => { g.fillStyle = '#b9ab95'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = hsl(38, 26, 77 + rnd() * 5); g.fillRect(i * 128 + 2, j * 128 + 2, 124, 124); } speck(g, w, h, 1500, .05); }),
    wtile: tex(128, 128, .3, .3, (g, w, h) => { g.fillStyle = '#c2cac6'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = hsl(165, 16, 88 + rnd() * 4); g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); } }),
    asphalt: tex(512, 512, 5, 5, (g, w, h) => { g.fillStyle = '#77756f'; g.fillRect(0, 0, w, h); speck(g, w, h, 14000, .16); }),
    grass: tex(512, 512, 5, 5, (g, w, h) => { g.fillStyle = '#6e8a42'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = hsl(75 + rnd() * 25, 38, 28 + rnd() * 24); g.fillRect(rnd() * w, rnd() * h, 1.5, 3 + rnd() * 5); } }),
    pave: tex(256, 256, 1, 1, (g, w, h) => { g.fillStyle = '#8b867c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = hsl(40, 6, 63 + rnd() * 8); g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); } speck(g, w, h, 1500, .08); }),
  };
  return {
    facade: std({ map: T.facade }), red: std({ map: T.red }), asphalt: std({ map: T.asphalt }), grass: std({ map: T.grass }), pave: std({ map: T.pave }),
    ext: std({ vertexColors: true, roughness: .8 }),
    pane: std({ vertexColors: true, roughness: .2 }),
    paneLit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, emissive: new THREE.Color('#ffb566').multiplyScalar(2.2), emissiveIntensity: 0 }),
    plaster: indoor(std({ color: '#efe9dc' })), paint: indoor(std({ vertexColors: true, roughness: .8 })),
    wood: indoor(std({ map: T.wood, roughness: .5 })), tile: indoor(std({ map: T.tile, roughness: .4 })), wtile: indoor(std({ map: T.wtile, roughness: .35 })),
    cloth: asCloth(indoor(std({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .55, depthWrite: false }))),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe4ea', roughness: .05, transparent: true, opacity: .055, depthWrite: false }),
  };
}
// ---------- склейка геометрии: один меш на материал ----------
const tmpC = new THREE.Color(), v3 = new THREE.Vector3(), nM = new THREE.Matrix3();
export class Batch {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, color = '#fff') {
    const k = this.p.length / 3; tmpC.set(color);
    for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(...n); this.c.push(tmpC.r, tmpC.g, tmpC.b);
      this.t.push(...(Math.abs(n[1]) > .5 ? [q[0], q[2]] : Math.abs(n[0]) > .5 ? [q[2], q[1]] : [q[0], q[1]])); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(x0, y0, z0, x1, y1, z1, color) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], color);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], color);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], color);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], color);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], color);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], color);
  }
  geo(g, m, color = '#fff') {
    const k = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal; tmpC.set(color); nM.getNormalMatrix(m);
    for (let j = 0; j < P.count; j++) {
      v3.fromBufferAttribute(P, j).applyMatrix4(m); this.p.push(v3.x, v3.y, v3.z); this.t.push(v3.x, v3.z);
      v3.fromBufferAttribute(N, j).applyMatrix3(nM).normalize(); this.n.push(v3.x, v3.y, v3.z); this.c.push(tmpC.r, tmpC.g, tmpC.b);
    }
    if (g.index) for (const q of g.index.array) this.i.push(k + q); else for (let j = 0; j < P.count; j++) this.i.push(k + j);
  }
  mesh(mat, cast = true, receive = true) {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.t, 2); if (mat.vertexColors) f('color', this.c, 3);
    g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m;
  }
  free() { for (const k of 'pntci') this[k] = []; } // сетка готова, черновик больше не нужен: на телефоне они вместе занимали десятки мегабайт
}
