// Adapted with permission from renee-du/bouquet, index.html (dbc509a).
import * as THREE from './vendor/three.js';
export function createStage(canvas,onTurn,onPlant){
const viewer=document.querySelector('#library'), stageEl=canvas, instances=new Map();
const byKey={},imgs={},avg={},alpha={},FL=[],SCALE={};
const typeOf=()=> 'garden';
const toast=message=>document.querySelector('#status').textContent=message;
/* ================= helpers ================= */
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const smooth = t => t*t*(3-2*t);
const easeInOut = t => t<.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2;
const easeOut = t => 1 - Math.pow(1-t,3);
const easeOutBack = t => { const c1=1.4, c3=c1+1; return 1 + c3*Math.pow(t-1,3) + c1*Math.pow(t-1,2); };
const rnd = (a=1) => (Math.random()*2-1)*a;

const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TYPES={garden:{size:.85,cup:.13,stemR:.023,stemCol:0x347820,k:26,zeta:.15,calyx:.055,
 leaves:{shape:'lance',n:5,t0:.46,t1:.84,len:.38,wid:.12,col:0x327528,ang:.73},
 extras:[{kind:'bud',t:.83,len:.22,size:[.054,.10],tint:.35,base:0x9ab975}]}};
function hitFlower(slide, clientX, clientY){
  const r=slide.el.querySelector('img.photo').getBoundingClientRect();
  const nx=(clientX-r.left)/r.width, ny=(clientY-r.top)/r.height;
  if(nx<0||ny<0||nx>1||ny>1) return null;
  let best=null;
  for(const f of slide.defs){
    const px=nx*f.W, py=ny*f.H;
    if(px<f.x||py<f.y||px>f.x+f.w||py>f.y+f.h) continue;
    const a=alpha[f.key]; if(!a) continue;
    const ix=Math.floor((px-f.x)/f.w*a.w), iy=Math.floor((py-f.y)/f.h*a.h);
    const v=a.data[(iy*a.w+ix)*4+3];
    if(v>90 && (!best || f.w*f.h < best.w*best.h)) best=f;   // prefer the smaller (front) flower
  }
  if(best) return best;
  // forgiving fallback for small or lacy flowers (cherry blossom): a press near the flower still picks it
  let bestD=Infinity;
  for(const f of slide.defs){
    const fx=r.left+f.x/f.W*r.width, fy=r.top+f.y/f.H*r.height, fw=f.w/f.W*r.width, fh=f.h/f.H*r.height;
    const pad=Math.max(22, 44-Math.min(fw,fh)*.25);
    if(clientX<fx-pad||clientX>fx+fw+pad||clientY<fy-pad||clientY>fy+fh+pad) continue;
    const d=Math.hypot(clientX-(fx+f.cx*fw), clientY-(fy+f.cy*fh)) / Math.max(1,Math.sqrt(fw*fh));
    if(d<bestD){ bestD=d; best=f; }
  }
  return best;
}
function flowerRect(slide, f){
  const r=slide.el.querySelector('img.photo').getBoundingClientRect();
  return {left:r.left + f.x/f.W*r.width, top:r.top + f.y/f.H*r.height, width:f.w/f.W*r.width, height:f.h/f.H*r.height};
}
function placeOver(el, slide, f){
  el.src = imgs[f.key].src;
  el.style.left=(f.x/f.W*100)+'%'; el.style.top=(f.y/f.H*100)+'%'; el.style.width=(f.w/f.W*100)+'%'; el.style.height=(f.h/f.H*100)+'%';
}

let swipe=null, hoverDef=null;
let lift=null;
function startLift(f, slide, e){
  
  const r=flowerRect(slide,f);
  const el=document.createElement('div'); el.className='lift';
  const im=document.createElement('img'); im.src=imgs[f.key].src; im.alt=''; el.appendChild(im);
  const sh=document.createElement('div'); sh.className='shim'; sh.style.webkitMaskImage=sh.style.maskImage=`url(${imgs[f.key].src})`; el.appendChild(sh);
  el.style.width=r.width+'px'; el.style.height=r.height+'px';
  document.body.appendChild(el);
  requestAnimationFrame(()=>sh.classList.add('run'));
  placeOver(slide.ghost, slide, f); slide.ghost.classList.add('on'); viewer.classList.add('lifting');
  lift = {def:f, slide, el, sh, w:r.width, h:r.height, ox:e.clientX-r.left, oy:e.clientY-r.top,
          px:e.clientX, py:e.clientY, tx:e.clientX, ty:e.clientY, vx:0, vy:0, home:{x:e.clientX,y:e.clientY},
          rot:0, rotV:0, s:1, sV:0, sT:1.09, lastX:e.clientX, lastT:performance.now(), pvx:0,
          phase:'held', t0:performance.now(), moved:0, over:false, pointerId:e.pointerId, tw:null};
  render_lift();
  addEventListener('pointermove', onLiftMove); addEventListener('pointerup', onLiftUp); addEventListener('pointercancel', onLiftUp);
}
function onLiftMove(e){
  if(!lift||lift.phase!=='held'||e.pointerId!==lift.pointerId) return;
  lift.moved = Math.max(lift.moved, Math.hypot(e.clientX-lift.home.x, e.clientY-lift.home.y));
  lift.tx=e.clientX; lift.ty=e.clientY;
}
function onLiftUp(e){
  if(!lift||lift.phase!=='held'||e.pointerId!==lift.pointerId) return;
  removeEventListener('pointermove', onLiftMove); removeEventListener('pointerup', onLiftUp); removeEventListener('pointercancel', onLiftUp);
  const bounds=canvas.getBoundingClientRect();
  lift.tx=e.clientX;lift.ty=e.clientY;
  lift.over=e.clientX>=bounds.left && e.clientX<=bounds.right && e.clientY>=bounds.top && e.clientY<=bounds.bottom;
  const quick = lift.moved<7 && performance.now()-lift.t0<450;
  if(e.type!=='pointercancel' && (lift.over || quick)){
    if(state!=='build'){ toast('Unwrap the bouquet to add more stems'); returnLift(); return; }
    if(flowers.length>=24){ toast('That’s a full armful — 24 stems is the limit'); returnLift(); return; }
    let place = lift.over ? placementFromScreen(lift.tx, lift.ty) : autoPlacement();
    dropLift(place);
  } else returnLift();
}
function render_lift(){
  const L=lift; if(!L) return;
  L.el.style.transformOrigin=`${L.ox}px ${L.oy}px`;
  L.el.style.transform=`translate3d(${L.px-L.ox}px,${L.py-L.oy}px,0) rotate(${L.rot}deg) scale(${L.s})`;
}
function updateLift(dt){
  const L=lift; if(!L) return;
  const f=dt*60;
  if(L.phase==='held'){
    // springy follow with lag, pendulum swing around the grab point
    const k=.32, damp=.62;
    L.vx = (L.vx + (L.tx-L.px)*k*f) * Math.pow(damp,f); L.vy = (L.vy + (L.ty-L.py)*k*f) * Math.pow(damp,f);
    L.px+=L.vx*f; L.py+=L.vy*f;
    const sr=stageEl.getBoundingClientRect();
    const over = L.tx>sr.left && L.tx<sr.right && L.ty>sr.top && L.ty<sr.bottom;
    if(over!==L.over){ L.over=over; $('empty').classList.toggle('ready', over); }
    if(over && state==='build'){
      const pl = placementFromScreen(L.tx, L.ty);
      hoverPoint = pl.H; ringTarget=1;
      const proj = projectPlacement(pl, L.def);
      L.sT = clamp(proj.w / L.w, .35, 1.8);
    } else { hoverPoint=null; ringTarget=0; L.sT = 1.09; }
    const swingT = clamp(-L.vx*1.1, -24, 24) + Math.sin(performance.now()/420)*1.2;
    L.rotV = (L.rotV + (swingT - L.rot)*.09*f) * Math.pow(.84,f); L.rot += L.rotV*f;
    L.sV = (L.sV + (L.sT - L.s)*.12*f) * Math.pow(.72,f); L.s += L.sV*f;
  } else if(L.tw){
    const tw=L.tw; const t=clamp((performance.now()-tw.t0)/tw.dur,0,1); const e=tw.ease(t);
    L.px=lerp(tw.a.px,tw.b.px,e); L.py=lerp(tw.a.py,tw.b.py,e); L.rot=lerp(tw.a.rot,tw.b.rot,e); L.s=lerp(tw.a.s,tw.b.s,e);
    if(t>=1){ const done=tw.done; L.tw=null; done&&done(); }
  }
  render_lift();
}
function tweenLift(b, dur, ease, done){ const L=lift; L.tw={a:{px:L.px,py:L.py,rot:L.rot,s:L.s}, b, dur, ease, done, t0:performance.now()}; }
function endLift(fadeMs=160){
  const L=lift; if(!L) return; lift=null; hoverPoint=null; ringTarget=0;
  L.slide.ghost.classList.remove('on'); viewer.classList.remove('lifting'); $('empty').classList.remove('ready');
  L.el.style.transition=`opacity ${fadeMs}ms ease`; L.el.style.opacity=0; setTimeout(()=>L.el.remove(), fadeMs+40);
}
function returnLift(){
  const L=lift; L.phase='return';
  tweenLift({px:L.home.x, py:L.home.y, rot:0, s:1}, 520, easeOutBack, ()=>endLift(220));
}
function dropLift(place){
  const L=lift; L.phase='drop';
  const proj = projectPlacement(place, L.def);
  const s = proj.w / L.w;
  // where the cutout's own centre must land so that the flower centre lines up with the 3D head
  const cxEl = L.def.cx*L.w, cyEl = L.def.cy*L.h;
  // re-anchor the overlay on the flower centre without a visual jump, then fly it onto the 3D head
  const a=L.rot*Math.PI/180, dx=(cxEl-L.ox)*L.s, dy=(cyEl-L.oy)*L.s;
  L.px += dx*Math.cos(a)-dy*Math.sin(a); L.py += dx*Math.sin(a)+dy*Math.cos(a);
  L.ox=cxEl; L.oy=cyEl;
  tweenLift({px:proj.x, py:proj.y, rot:-place.roll*180/Math.PI, s}, 300, easeInOut, ()=>{
    onPlant(L.def.key, place); endLift(140);
  });
}

const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'high-performance'});
renderer.setClearColor(0xffffff,1);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
const CAM_TARGET = new THREE.Vector3(0,.82,0);
const hemi = new THREE.HemisphereLight(0xffffff, 0xe6dfd3, .5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfffaf2, .5); sun.position.set(2.6,6,4.5); sun.castShadow=true;
sun.shadow.mapSize.set(1536,1536); Object.assign(sun.shadow.camera,{left:-3,right:3,top:4,bottom:-3,near:1,far:16}); sun.shadow.bias=-.0006; sun.shadow.normalBias=.02; sun.shadow.radius=4;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xf4f0ff, .18); fill.position.set(-4,2,-2); scene.add(fill);

const tilt = new THREE.Group(); scene.add(tilt);
const bouquet = new THREE.Group(); tilt.add(bouquet);

function resize(){
  const w=stageEl.clientWidth, h=stageEl.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setSize(w,h,false);
  camera.aspect=w/h;
  const small = h<620; CAM_TARGET.y = small ? 1.12 : .82;
  const phoneStage = innerWidth<=820;
  const needH = phoneStage ? 5.4 : small ? 6.3 : 5.3, needW = phoneStage ? 3.1 : 3.6;
  if(phoneStage) CAM_TARGET.y = 1.0;
  const tanH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const dist=Math.max(needH/(2*tanH), needW/(2*tanH*camera.aspect));
  camera.position.set(0, CAM_TARGET.y+dist*.17, dist); camera.lookAt(CAM_TARGET);
  camera.updateProjectionMatrix();

}
new ResizeObserver(resize).observe(stageEl);


/* ---- procedural textures ---- */
function cnv(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return [c,c.getContext('2d')]; }
function wrapDraw(W,H,x,y,m,fn){ for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){ if(x+dx<-m||x+dx>W+m||y+dy<-m||y+dy>H+m) continue; fn(x+dx,y+dy); } }
function makeCrinkle(){
  const S=512, [c,g]=cnv(S,S); g.fillStyle='#808080'; g.fillRect(0,0,S,S);
  // long creases: a light edge beside a dark edge, the way pressed cellophane catches light
  for(let i=0;i<70;i++){ let x=Math.random()*S, y=Math.random()*S, a=Math.random()*Math.PI*2; const pts=[]; const n=3+Math.floor(Math.random()*6);
    for(let k=0;k<n;k++){ pts.push([x,y]); a+=rnd(.5); const l=20+Math.random()*60; x+=Math.cos(a)*l; y+=Math.sin(a)*l; }
    const al=.25+Math.random()*.4;
    for(const [col,off] of [[`rgba(255,255,255,${al})`,0],[`rgba(0,0,0,${al})`,1.8]]){ g.strokeStyle=col; g.lineWidth=1+Math.random()*1.4;
      for(const dx of [-S,0,S]) for(const dy of [-S,0,S]){ g.beginPath(); pts.forEach(([X,Y],k)=>k?g.lineTo(X+dx+off,Y+dy+off):g.moveTo(X+dx+off,Y+dy+off)); g.stroke(); } } }
  // facets
  for(let i=0;i<260;i++){ const x=Math.random()*S,y=Math.random()*S,r=8+Math.random()*30; g.fillStyle=`rgba(${Math.random()<.5?255:0},${Math.random()<.5?255:0},${Math.random()<.5?255:0},.05)`;
    g.beginPath(); for(let k=0;k<5;k++){ const a=k/5*Math.PI*2+rnd(.4); g.lineTo(x+Math.cos(a)*r*(0.6+Math.random()*.6), y+Math.sin(a)*r*(0.6+Math.random()*.6)); } g.fill(); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function makeStudioEnv(){
  const [c,g]=cnv(1024,512);
  const gr=g.createLinearGradient(0,0,0,512); gr.addColorStop(0,'#ffffff'); gr.addColorStop(.45,'#eef0f4'); gr.addColorStop(.55,'#8f95a0'); gr.addColorStop(1,'#5d626b'); g.fillStyle=gr; g.fillRect(0,0,1024,512);
  const box=(x,y,w,h,a)=>{ g.fillStyle=`rgba(255,255,255,${a})`; g.shadowColor='#fff'; g.shadowBlur=30; g.fillRect(x,y,w,h); g.shadowBlur=0; };
  box(120,90,170,190,1); box(560,60,260,120,1); box(880,150,90,230,.9); box(380,300,60,80,.7);
  g.fillStyle='rgba(60,64,72,.55)'; g.fillRect(0,250,1024,26);
  const t=new THREE.CanvasTexture(c); t.mapping=THREE.EquirectangularReflectionMapping; t.encoding=THREE.sRGBEncoding;
  const pm=new THREE.PMREMGenerator(renderer); const env=pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return env;
}
function makeStemTex(bark){
  const [c,g]=cnv(128,256);
  g.fillStyle='#d8d8d8'; g.fillRect(0,0,128,256);
  if(!bark){
    for(let i=0;i<70;i++){ const x=Math.random()*128; g.strokeStyle=`rgba(${Math.random()<.5?'255,255,255':'60,80,40'},${.05+Math.random()*.12})`; g.lineWidth=.6+Math.random()*1.6; g.beginPath(); g.moveTo(x,0); g.lineTo(x+rnd(3),256); g.stroke(); }
    const gr=g.createLinearGradient(0,0,128,0); gr.addColorStop(0,'rgba(255,255,255,.0)'); gr.addColorStop(.5,'rgba(255,255,255,.12)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,128,256);
  } else {
    for(let i=0;i<1600;i++){ g.fillStyle=`rgba(${Math.random()<.5?'255,255,255':'30,20,15'},${Math.random()*.12})`; g.fillRect(Math.random()*128,Math.random()*256,1+Math.random()*3,1); }
    for(let i=0;i<70;i++){ const x=Math.random()*128,y=Math.random()*256,l=4+Math.random()*10; g.strokeStyle='rgba(235,215,190,.55)'; g.lineWidth=1.3; g.beginPath(); g.moveTo(x,y); g.lineTo(x+l,y+rnd(.6)); g.stroke(); g.strokeStyle='rgba(40,25,18,.35)'; g.beginPath(); g.moveTo(x,y+1.4); g.lineTo(x+l,y+1.4); g.stroke(); }
  }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.encoding=THREE.sRGBEncoding; return t;
}
function makeLeafTex(){
  const [c,g]=cnv(128,256);
  const gr=g.createLinearGradient(0,256,0,0); gr.addColorStop(0,'#bdbdbd'); gr.addColorStop(1,'#e6e6e6'); g.fillStyle=gr; g.fillRect(0,0,128,256);
  const eg=g.createLinearGradient(0,0,128,0); eg.addColorStop(0,'rgba(0,0,0,.12)'); eg.addColorStop(.3,'rgba(0,0,0,0)'); eg.addColorStop(.7,'rgba(0,0,0,0)'); eg.addColorStop(1,'rgba(0,0,0,.12)'); g.fillStyle=eg; g.fillRect(0,0,128,256);
  g.strokeStyle='rgba(255,255,255,.55)'; for(let y=250;y>10;y-=14){ g.lineWidth=1; g.beginPath(); g.moveTo(64,y); g.quadraticCurveTo(40,y-10,4,y-34); g.moveTo(64,y); g.quadraticCurveTo(88,y-10,124,y-34); g.stroke(); }
  g.fillStyle='rgba(255,255,255,.8)'; g.fillRect(62,0,4,256);
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
}
function makeDot(){ const [c,g]=cnv(64,64); const gr=g.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.35,'rgba(255,255,255,.6)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); }
const CRINKLE = makeCrinkle(), STUDIO = makeStudioEnv(), STEM_TEX = makeStemTex(false), BARK_TEX = makeStemTex(true), LEAF_TEX = makeLeafTex(), DOT_TEX = makeDot();

/* ---- shared geometry ---- */
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const UP=V(0,1,0), ZAX=V(0,0,1);
const segGeo = new THREE.CylinderGeometry(1,1,1,7,1,true); segGeo.translate(0,.5,0);
const budGeo = new THREE.SphereGeometry(1,14,10); budGeo.translate(0,1,0);
const capGeo = new THREE.CircleGeometry(1,10);
const calyxGeo = (() => { const g=new THREE.ConeGeometry(1,1,10,1,true); g.rotateX(-Math.PI/2); g.translate(0,0,-.5); return g; })();
const leafGeoCache = {};
function leafGeo(spec){
  const id=spec.shape; if(leafGeoCache[id]) return leafGeoCache[id];
  const nx=6, ny=16, pos=[], uv=[], idx=[];
  for(let j=0;j<=ny;j++){ const s=j/ny;
    let w;
    if(spec.shape==='lance') w=Math.pow(Math.sin(Math.PI*Math.pow(s,.72)),.8);
    else if(spec.shape==='oblong') w=Math.pow(Math.sin(Math.PI*Math.pow(s,.62)),.55);
    else if(spec.shape==='round') w=Math.pow(Math.sin(Math.PI*Math.pow(s,.5)),.6)*(1+.07*Math.sin(s*22));
    else if(spec.shape==='serrate') w=Math.pow(Math.sin(Math.PI*Math.pow(s,.68)),.8)*(1+.1*Math.abs(Math.sin(s*30))*(s>.1&&s<.95?1:0));
    else w=Math.pow(Math.sin(Math.PI*Math.pow(s,.75)),.75);
    for(let i=0;i<=nx;i++){ const a=i/nx*2-1; const x=a*w*.5; const z=Math.abs(a)*w*.16 - .22*s*s; pos.push(x, s, z); uv.push(i/nx, s); } }
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const a=j*(nx+1)+i, b=a+1, c=a+nx+1, d=c+1; idx.push(a,c,b, b,c,d); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
  return leafGeoCache[id]=g;
}

/* ---- dynamic tube (stems bend every frame) ---- */
class Tube{
  constructor(R,L,mat){
    this.R=R; this.L=L; const n=(L+1)*(R+1);
    this.pos=new Float32Array(n*3); this.nor=new Float32Array(n*3); const uv=new Float32Array(n*2); const idx=[];
    for(let i=0;i<=L;i++) for(let j=0;j<=R;j++){ uv[(i*(R+1)+j)*2]=j/R; uv[(i*(R+1)+j)*2+1]=i/L; }
    for(let i=0;i<L;i++) for(let j=0;j<R;j++){ const a=i*(R+1)+j, b=a+1, c=a+R+1, d=c+1; idx.push(a,b,c, b,d,c); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(this.pos,3)); g.setAttribute('normal',new THREE.BufferAttribute(this.nor,3)); g.setAttribute('uv',new THREE.BufferAttribute(uv,2)); g.setIndex(idx);
    this.geo=g; this.uvA=g.attributes.uv; this.mesh=new THREE.Mesh(g,mat); this.mesh.castShadow=true; this.mesh.receiveShadow=true; this.mesh.frustumCulled=false;
  }
  update(curve,t0,t1,rFn,len){
    const {R,L,pos,nor}=this; const p=_p, T=_t, n=_n, b=_b;
    for(let i=0;i<=L;i++){
      const t=t0+(t1-t0)*i/L; curve.getPoint(t,p); curve.getTangent(t,T);
      frame(T,n,b); const r=rFn(t);
      for(let j=0;j<=R;j++){ const a=j/R*Math.PI*2, ca=Math.cos(a), sa=Math.sin(a); const k=(i*(R+1)+j)*3;
        const nx=n.x*ca+b.x*sa, ny=n.y*ca+b.y*sa, nz=n.z*ca+b.z*sa;
        pos[k]=p.x+nx*r; pos[k+1]=p.y+ny*r; pos[k+2]=p.z+nz*r; nor[k]=nx; nor[k+1]=ny; nor[k+2]=nz; }
      for(let j=0;j<=R;j++) this.uvA.array[(i*(R+1)+j)*2+1]=t*len*3;
    }
    this.geo.attributes.position.needsUpdate=true; this.geo.attributes.normal.needsUpdate=true; this.uvA.needsUpdate=true;
  }
}
const _p=V(),_t=V(),_n=V(),_b=V(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_m=new THREE.Matrix4(),_v=V(),_v2=V(),_v3=V(),_s=V();
function frame(T,n,b){ const ref = Math.abs(T.z)>.92 ? V(1,0,0) : ZAX; n.crossVectors(T,ref).normalize(); b.crossVectors(T,n).normalize(); }
function orientTo(mesh, base, dir, sx, sy, sz){ _q.setFromUnitVectors(UP, _v3.copy(dir).normalize()); _s.set(sx,sy,sz); mesh.matrix.compose(base,_q,_s); }

/* ---- flower material: photo cutout, cupped + breathing in the vertex shader ---- */
function cupPatch(u){ return sh => { sh.uniforms.uCup=u.uCup; sh.uniforms.uBreath=u.uBreath;
  sh.vertexShader='uniform float uCup; uniform float uBreath;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat rr=dot(position.xy,position.xy); transformed.z += rr*(uCup+uBreath) - rr*rr*uCup*0.35;'); }; }
const texCache={};
function flowerTex(key){ if(texCache[key]) return texCache[key]; const t=new THREE.Texture(imgs[key]); t.encoding=THREE.sRGBEncoding; t.anisotropy=8; t.needsUpdate=true; return texCache[key]=t; }
function headMesh(key, size, cup){
  const d=byKey[key]; const tex=flowerTex(key);
  const ar=imgs[key].width/imgs[key].height; const w = ar>=1 ? size : size*ar, h = ar>=1 ? size/ar : size;
  const g=new THREE.PlaneGeometry(w,h,12,12); g.translate(-(d.cx-.5)*w, (d.cy-.5)*h, 0);
  const u={uCup:{value:cup/(Math.max(w,h)*.5)**2*.6}, uBreath:{value:0}};
  const m=new THREE.MeshLambertMaterial({map:tex, emissive:0xffffff, emissiveMap:tex, emissiveIntensity:.36, side:THREE.DoubleSide, alphaTest:.04});
  m.alphaToCoverage=true; m.onBeforeCompile=cupPatch(u);
  if(d.highlightEdge){
    const bend=m.onBeforeCompile;
    const radius=.008*Math.min(imgs[key].width,imgs[key].height);
    m.onBeforeCompile=shader=>{
      bend(shader);
      shader.uniforms.edgeStep={value:new THREE.Vector2(radius/imgs[key].width,radius/imgs[key].height)};
      shader.fragmentShader='uniform vec2 edgeStep;\n'+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
        float edgeCoverage = 0.0;
        for(int i=0;i<8;i++){
          float angle=float(i)*0.78539816;
          vec2 offset=edgeStep*vec2(cos(angle),sin(angle));
          edgeCoverage+=texture2D(map,vUv+offset).a;
        }
        float rim=smoothstep(0.02,0.52,diffuseColor.a-edgeCoverage/8.0);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.0,0.98,0.94),rim*0.63);
        #include <tonemapping_fragment>
      `);
    };
    m.customProgramCacheKey=()=>'five-inner-rim-v1';
  }
  const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, map:tex, alphaTest:.5, side:THREE.DoubleSide}); dm.onBeforeCompile=cupPatch(u);
  const mesh=new THREE.Mesh(g,m); mesh.customDepthMaterial=dm; mesh.castShadow=true; mesh.receiveShadow=true;
  return {mesh, u, w, h};
}

/* ================= flowers ================= */
const flowers=[]; let state='build';
let hoverPoint=null, ringTarget=0;
let dome = {C:V(0,1.72,0), R:1.0};
function updateDome(){ dome.R = .95 + Math.min(flowers.length,18)*.028; }

function projectPlacement(pl, def){
  const T=TYPES[typeOf(def.key)]; const size=T.size*(SCALE[def.key]||1);
  const ar=imgs[def.key].width/imgs[def.key].height; const w = ar>=1? size : size*ar;
  bouquet.updateMatrixWorld(true);
  const wp = bouquet.localToWorld(pl.H.clone());
  const dist = wp.distanceTo(camera.position);
  const r=canvas.getBoundingClientRect();
  const pxu = r.height/(2*dist*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  // foreshortening: how much the head faces the camera
  const nW = pl.N.clone().transformDirection(bouquet.matrixWorld); const toCam=camera.position.clone().sub(wp).normalize();
  const face = clamp(nW.dot(toCam),.35,1);
  wp.project(camera);
  return {x:r.left+(wp.x+1)/2*r.width, y:r.top+(1-wp.y)/2*r.height, w:w*pxu*(.55+.45*face)};
}
const raycaster=new THREE.Raycaster();
function placementFromScreen(cx,cy){
  const r=canvas.getBoundingClientRect();
  const ndc=new THREE.Vector2(((cx-r.left)/r.width)*2-1, -((cy-r.top)/r.height)*2+1);
  raycaster.setFromCamera(ndc,camera); bouquet.updateMatrixWorld(true);
  const inv=bouquet.matrixWorld.clone().invert(); const ray=raycaster.ray.clone().applyMatrix4(inv);
  const C=dome.C, R=dome.R; let p=V();
  if(!ray.intersectSphere(new THREE.Sphere(C,R),p)){ ray.closestPointToPoint(C,p); p.sub(C).setLength(R).add(C); }
  return finishPlacement(p);
}
function autoPlacement(){
  const camL = bouquet.worldToLocal(camera.position.clone()); const az0=Math.atan2(camL.x,camL.z);
  const n=flowers.length; const a=az0 + Math.sin(n*2.39996)*1.0; const el = .25 + ((n*0.618)%1)*.9;
  const C=dome.C,R=dome.R; const p=V(Math.sin(a)*Math.cos(el)*R, Math.sin(el)*R, Math.cos(a)*Math.cos(el)*R).add(C);
  return finishPlacement(p);
}
function finishPlacement(p){
  const C=dome.C, R=dome.R;
  if(p.y < C.y-.75){ const dy=-.75, hr=Math.sqrt(Math.max(R*R-dy*dy,.01)); const a=Math.atan2(p.x-C.x,p.z-C.z); p.set(C.x+Math.sin(a)*hr, C.y+dy, C.z+Math.cos(a)*hr); }
  for(const f of flowers){ const d=f.H.distanceTo(p); if(d<.32){ p.add(p.clone().sub(C).setLength((.32-d)*.5)); } }
  const camL = bouquet.worldToLocal(camera.position.clone());
  const out = p.clone().sub(V(0,.85,0)).normalize();
  const toCam = camL.clone().sub(p).normalize();
  const N = out.multiplyScalar(.58).add(toCam.multiplyScalar(.42)).normalize();
  return {H:p, N, roll:rnd(.35)};
}

function curveFor(f){
  const pts=[f.E, f.Tj];
  if(f.T.bark){ pts.push(V(),V(),V()); } else pts.push(V(),V());
  return new THREE.CatmullRomCurve3(pts,false,'catmullrom',.5);
}
function addFlower(def, pl){
  const type=typeOf(def.key), T=TYPES[type];
  const f={def, type, T, H:pl.H.clone(), N:pl.N.clone(), roll:pl.roll, d:V(), v:V(), born:clock, grow:0, alive:true, out:0, phase:Math.random()*6.28, group:new THREE.Group()};
  f.qBase = new THREE.Quaternion().setFromUnitVectors(ZAX, f.N); f.qBase.premultiply(new THREE.Quaternion().setFromAxisAngle(f.N, f.roll));
  const hr=Math.hypot(f.H.x,f.H.z);
  f.E0 = V(-f.H.x*.2+rnd(.05), -1.36-Math.random()*.18, -f.H.z*.2+rnd(.05)); f.E=f.E0.clone();
  f.Tj0 = V(rnd(.045), rnd(.03), rnd(.045)); f.Tj=f.Tj0.clone();
  f.kinks=[V(rnd(.07),rnd(.03),rnd(.07)), V(rnd(.07),rnd(.03),rnd(.07))];
  f.bowOut = V(f.H.x,0,f.H.z).normalize().multiplyScalar(.04+hr*.05);
  f.curve = curveFor(f);
  const len = f.H.length()+1.8; f.len=len;
  // stem
  const stemMat = new THREE.MeshStandardMaterial({color:T.stemCol, map:T.bark?BARK_TEX:STEM_TEX, roughness:T.bark?.9:.55, metalness:0});
  f.tube = new Tube(T.bark?7:8, 34, stemMat); f.group.add(f.tube.mesh);
  f.cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({color:T.bark?0xcaa985:0xd7e2b0, roughness:.8, side:THREE.DoubleSide})); f.cap.matrixAutoUpdate=false; f.group.add(f.cap);
  // head
  const size=T.size*(SCALE[def.key]||1);
  f.head = headMesh(def.key, size, T.cup); f.headGroup=new THREE.Group(); f.headGroup.add(f.head.mesh);
  if(T.calyx){ const cm=new THREE.Mesh(calyxGeo, stemMat); cm.scale.set(T.calyx*.9,T.calyx*.9,T.calyx*1.2); cm.castShadow=true; f.headGroup.add(cm); }
  f.group.add(f.headGroup);
  // leaves
  f.leaves=[];
  if(T.leaves){ const L=T.leaves; const lm=new THREE.MeshStandardMaterial({color:L.col, map:LEAF_TEX, roughness:.62, side:THREE.DoubleSide});
    for(let i=0;i<L.n;i++){ const m=new THREE.Mesh(leafGeo(L), lm); m.matrixAutoUpdate=false; m.castShadow=true; m.receiveShadow=true; f.group.add(m);
      const t = L.pairs ? lerp(L.t0,L.t1,Math.floor(i/2)/Math.max(1,Math.floor((L.n-1)/2))) : lerp(L.t0,L.t1,L.n>1?i/(L.n-1):.5) + rnd(.015);
      const az = L.pairs ? (Math.floor(i/2)*Math.PI/2 + (i%2)*Math.PI) : i*2.4 + rnd(.3);
      f.leaves.push({m, t, az, ang:L.ang+rnd(.15), len:L.len*(.8+Math.random()*.35)*(L.shape==='lance'? (1.15-.5*((i/(L.n||1)))) :1), wid:L.wid*(.85+Math.random()*.3), ph:Math.random()*6}); } }
  // extras: buds, secondary blooms, cherry twigs
  f.extras=[];
  for(const x of T.extras){
    const e={...x, az:Math.random()*6.28, up:.35+Math.random()*.3, ph:Math.random()*6};
    e.seg=new THREE.Mesh(segGeo, stemMat); e.seg.matrixAutoUpdate=false; e.seg.castShadow=true; f.group.add(e.seg);
    if(x.kind==='bud'){ const col=new THREE.Color(x.base).lerp(avg[def.key]||new THREE.Color(0xffffff), x.tint);
      e.obj=new THREE.Mesh(budGeo, new THREE.MeshStandardMaterial({color:col, roughness:.5})); e.obj.matrixAutoUpdate=false; e.obj.castShadow=true; f.group.add(e.obj); }
    else { const sib = FL.filter(o=>typeOf(o.key)===type && o.key!==def.key && !o.key.endsWith('-bud')); const key = x.alt ? (sib[Math.floor(Math.random()*sib.length)]||def).key : (x.key||def.key);
      const hm=headMesh(key, T.size*(x.scale||.6)*(x.alt?1:1), T.cup*.6); e.obj=hm.mesh; e.u=hm.u; e.obj.matrixAutoUpdate=false; f.group.add(e.obj); }
    f.extras.push(e);
  }
  bouquet.add(f.group);
  flowers.push(f); updateDome(); 
  // the new head lands with a little weight; neighbours rustle
  f.v.set(0,-1.1,0);
  for(const o of flowers) if(o!==f){ const dd=o.H.distanceTo(f.H); if(dd<1.1){ o.v.add(o.H.clone().sub(f.H).setLength((1.1-dd)*1.6)); } }
  burst(f.H);
  updateFlower(f,0);
  return f;
}
function disposeFlower(f){
  bouquet.remove(f.group);
  f.group.traverse(o=>{ if(o.geometry && o.geometry!==segGeo && o.geometry!==budGeo && o.geometry!==capGeo && o.geometry!==calyxGeo && !Object.values(leafGeoCache).includes(o.geometry)) o.geometry.dispose(); if(o.material){ o.material.dispose(); } });
}

/* ---- physics ---- */
let omega=V(), alphaA=V(), yaw=0, pitch=.06, yawVel=0, pitchVel=0, prevYaw=0, prevPitch=.06, omegaPrev=V();
let gust=0, gustTarget=0, nextGust=4;
const tmpA=V(), tmpB=V();
function stepPhysics(f, dt, time){
  const T=f.T, k=T.k, c=2*T.zeta*Math.sqrt(k);
  const p=tmpA.copy(f.H).add(f.d);
  const acc=tmpB.copy(f.d).multiplyScalar(-k).addScaledVector(f.v,-c);
  // inertial forces from turning the bouquet (Euler, centrifugal, Coriolis)
  const eul=_v.crossVectors(alphaA,p).multiplyScalar(-.16);
  const cen=_v2.crossVectors(omega,_v3.crossVectors(omega,p)).multiplyScalar(-.12);
  acc.add(eul).add(cen); acc.addScaledVector(_v.crossVectors(omega,f.v), -.4);
  // breeze: slow breathing plus gusts
  const w = (.35 + gust*2.6) * (reduceMotion?.3:1);
  acc.x += w*(Math.sin(time*.9+f.phase)+.6*Math.sin(time*1.73+f.H.y*2.1+f.phase*2));
  acc.z += w*.8*(Math.cos(time*.77+f.phase*1.3)+.5*Math.sin(time*1.41+f.H.x*1.7));
  acc.y += w*.25*Math.sin(time*1.2+f.phase);
  if(hoverPoint){ const dd=p.distanceTo(hoverPoint); if(dd<.75){ acc.add(_v.copy(p).sub(hoverPoint).setLength((.75-dd)*9)); } }
  f.v.addScaledVector(acc,dt); f.d.addScaledVector(f.v,dt);
  const m=f.d.length(); if(m>.34){ f.d.multiplyScalar(.34/m); f.v.multiplyScalar(.6); }
}
const _cp=V(), _ct=V(), _rad=V(), _dir=V(), _side=V(), _nrm=V(), _tip=V();
function updateFlower(f, dt){
  const age=clock-f.born; f.grow = f.out>0 ? 1-easeInOut(f.out)*.999 : Math.min(1, easeOut(clamp(age/.85,0,1)));
  const head=_v.copy(f.H).add(f.d);
  if(f.out>0){ head.y += f.out*f.out*2.4; }
  // head orientation: base + sway tilt
  const tiltAxis=_v2.crossVectors(UP,f.d); const ang=f.d.length()*1.25;
  _q.copy(f.qBase); if(ang>1e-5){ _q2.setFromAxisAngle(tiltAxis.normalize(),ang); _q.premultiply(_q2); }
  f.headGroup.position.copy(head); f.headGroup.quaternion.copy(_q);
  const pop = age<1.2 ? 1 + .1*Math.exp(-5*age)*Math.sin(age*16) : 1;
  f.headGroup.scale.setScalar(pop*(f.out>0?1-f.out:1));
  f.head.u.uBreath.value = .012*Math.sin(clock*.9+f.phase)*(1+gust);
  // stem curve: end, tie, (kinks), behind-head
  const back=_v3.set(0,0,-1).applyQuaternion(_q).multiplyScalar(.035);
  const pts=f.curve.points; const Hs=pts[pts.length-1].copy(head).add(back);
  pts[0].copy(f.E); pts[1].copy(f.Tj);
  if(f.T.bark){ pts[2].lerpVectors(f.Tj,Hs,.36).add(f.kinks[0]).addScaledVector(f.d,.2); pts[3].lerpVectors(f.Tj,Hs,.7).add(f.kinks[1]).addScaledVector(f.d,.55); }
  else { pts[2].lerpVectors(f.Tj,Hs,.55).add(f.bowOut).addScaledVector(f.d,.42); }
  const t0=1-f.grow, R=f.T.stemR, bark=f.T.bark;
  f.tube.update(f.curve, t0, 1, t=>{ let r=R*(1.12-.32*t); if(t>.965) r*=1+(t-.965)/.035*.35; if(bark) r*=1+.18*Math.pow(Math.abs(Math.sin(t*42)),12); return r; }, f.len);
  // cut end cap
  f.curve.getPoint(t0,_cp); f.curve.getTangent(t0,_ct); _q2.setFromUnitVectors(ZAX,_ct.clone().negate()); _s.setScalar(R*1.12); f.cap.matrix.compose(_cp,_q2,_s); f.cap.visible=f.grow>.98;
  // leaves
  for(const L of f.leaves){
    const vis = clamp((f.grow-(1-L.t))/.15,0,1);
    f.curve.getPoint(L.t,_cp); f.curve.getTangent(L.t,_ct); frame(_ct,_n,_b);
    const az=L.az + Math.sin(clock*1.7+L.ph)*.06*(1+gust*2);
    _rad.copy(_n).multiplyScalar(Math.cos(az)).addScaledVector(_b,Math.sin(az));
    const a=L.ang + Math.sin(clock*1.3+L.ph)*.05*(1+gust*3);
    _dir.copy(_ct).multiplyScalar(Math.cos(a)).addScaledVector(_rad,Math.sin(a)).normalize();
    _side.crossVectors(_ct,_rad); _side.addScaledVector(_dir,-_side.dot(_dir)).normalize();
    _nrm.crossVectors(_side,_dir);
    _m.makeBasis(_side,_dir,_nrm); _q2.setFromRotationMatrix(_m);
    const s=vis*(f.out>0?1-f.out:1)+1e-4; _s.set(L.wid*s, L.len*s, L.len*s);
    L.m.matrix.compose(_cp,_q2,_s);
  }
  // extras
  for(const e of f.extras){
    const vis = clamp((f.grow-(1-e.t))/.2,0,1)*(f.out>0?1-f.out:1)+1e-4;
    f.curve.getPoint(e.t,_cp); f.curve.getTangent(e.t,_ct); frame(_ct,_n,_b);
    const az=e.az+Math.sin(clock*1.1+e.ph)*.08*(1+gust*2);
    _rad.copy(_n).multiplyScalar(Math.cos(az)).addScaledVector(_b,Math.sin(az));
    _dir.copy(_ct).multiplyScalar(e.up+.4).addScaledVector(_rad,.7).normalize();
    const len=e.len*vis; const r=e.kind==='bud'? R*.32 : R*.45;
    orientTo(e.seg,_cp,_dir,r,len,r);
    _tip.copy(_cp).addScaledVector(_dir,len);
    if(e.kind==='bud'){ _q.setFromUnitVectors(UP,_dir); _s.set(e.size[0]*vis,e.size[1]*.5*vis,e.size[0]*vis); e.obj.matrix.compose(_tip,_q,_s); }
    else { const nrm=_v3.copy(_rad).multiplyScalar(.75).addScaledVector(f.N,.5).addScaledVector(UP,.25).normalize();
      _q.setFromUnitVectors(ZAX,nrm); _q2.setFromAxisAngle(nrm,e.az); _q.premultiply(_q2); _s.setScalar(vis); e.obj.matrix.compose(_tip,_q,_s);
      e.u.uBreath.value=.01*Math.sin(clock*1.1+e.ph); }
  }
}

/* ================= paper + ribbon ================= */
const paperU = {uTime:{value:0}};
const paperMat = new THREE.MeshPhysicalMaterial({color:0xe9eef4, roughness:.06, metalness:0, clearcoat:1, clearcoatRoughness:.05, envMap:STUDIO, envMapIntensity:1.25,
  bumpMap:CRINKLE, bumpScale:.035, transparent:true, opacity:.13, side:THREE.DoubleSide, depthWrite:false});
paperMat.onBeforeCompile = sh => { sh.uniforms.uTime=paperU.uTime;
  sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
    vec3 vd = normalize( vViewPosition );
    float ndv = abs( dot( normalize( normal ), vd ) );
    float fr = pow( 1.0 - ndv, 2.2 );
    vec3 irid = 0.5 + 0.5*cos( 6.2831*( vec3(0.0,0.33,0.67) + ndv*1.9 + vUv.x*0.35 + vUv.y*0.6 + uTime*0.025 ) );
    float spec = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b );
    vec3 col = mix( outgoingLight, irid*0.95 + 0.15, 0.32 + 0.4*fr );
    float a = clamp( diffuseColor.a + fr*0.5 + smoothstep(0.9, 1.6, spec)*0.5, 0.0, 0.85 );
    gl_FragColor = vec4( col, a );`); };
const sheets=[];
let env=null; const ENV_Y0=-.6, ENV_DY=.1, ENV_N=46;
const TIE_Y=-.26, PAPER_Y0=-.52;
function rIn(y){ if(!env) return .3; const f=clamp((y-ENV_Y0)/ENV_DY,0,ENV_N-1.001); const i=Math.floor(f); return lerp(env[i],env[i+1],f-i); }
function computeEnvelope(){
  env=new Array(ENV_N).fill(0);
  const put=(p,m=0)=>{ const i=Math.round((p.y-ENV_Y0)/ENV_DY); if(i<0||i>=ENV_N) return; env[i]=Math.max(env[i],Math.hypot(p.x,p.z)+m); };
  for(const f of flowers){ for(let i=0;i<=30;i++){ f.curve.getPoint(.3+.7*i/30,_cp); put(_cp,.05); }
    for(const L of f.leaves){ _tip.set(0,1,0).applyMatrix4(L.m.matrix); put(_tip,.03); }
    put(f.headGroup.position, f.T.size*.18); }
  for(let i=0;i<ENV_N;i++){ const y=ENV_Y0+i*ENV_DY; env[i]=Math.max(env[i]+.05, .13+Math.max(0,y-PAPER_Y0)*.36); }
  for(let i=1;i<ENV_N;i++) env[i]=Math.max(env[i],env[i-1]);         // keep it a cone
  for(let pass=0;pass<3;pass++) for(let i=1;i<ENV_N-1;i++) env[i]=Math.max(env[i-1], (env[i-1]+env[i]*2+env[i+1])/4);
}
function hash(i){ const x=Math.sin(i*127.1)*43758.5453; return x-Math.floor(x); }
class Sheet{
  constructor(o){ Object.assign(this,o); const nx=this.nx=30, ny=this.ny=22;
    const n=(nx+1)*(ny+1); this.pos=new Float32Array(n*3); const uv=new Float32Array(n*2); const idx=[]; this.noise=new Float32Array(n*2);
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){ const k=j*(nx+1)+i; this.noise[k*2]=hash(k+o.seed)*2-1; this.noise[k*2+1]=hash(k*3.1+o.seed)*2-1; }
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1; idx.push(a,b,c,b,d,c); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(this.pos,3)); g.setAttribute('uv',new THREE.BufferAttribute(uv,2)); g.setIndex(idx);
    this.uv=uv; this.geo=g; this.mesh=new THREE.Mesh(g,paperMat); this.mesh.renderOrder=5; this.mesh.frustumCulled=false;
    this.p=0; this.settle=-9; this.folds=5+Math.floor(hash(o.seed)*3); }
  update(time){
    const {nx,ny,pos,uv}=this; const p=this.p; const rMid=rIn(1);
    const o=_v.set(Math.sin(this.th),0,Math.cos(this.th)), tg=_v2.set(Math.cos(this.th),0,-Math.sin(this.th));
    const wob = Math.exp(-(time-this.settle)*3.2)*(time>this.settle?1:0);
    for(let j=0;j<=ny;j++){ const v=j/ny;
      for(let i=0;i<=nx;i++){ const u=i/nx, k=j*(nx+1)+i, e=Math.abs(2*u-1);
        const top = this.top + this.peak*Math.pow(1-e,1.1) + .16*Math.pow(Math.max(0,Math.sin(u*Math.PI*9+this.seed)),5) + this.noise[k*2]*.012;
        const y = lerp(PAPER_Y0, top, v);
        const th = this.th + (u-.5)*this.span;
        let r = rIn(y) + this.off + .05*u + .1*Math.pow(v,2.4) + .07*smooth(clamp((v-.82)/.18,0,1));
        r += .045*Math.pow(1-v,3)*(.5+.5*Math.sin(th*11+this.seed));      // gathered pleats at the tie
        r += .018*Math.sin(u*9.3+this.seed)*Math.sin(v*7.1+this.seed*.7)*v; // soft waves
        const fu=u*this.folds+this.seed; r += .028*(Math.abs(((fu%1)+1)%1-.5)*2-.5)*(.4+.6*v);   // hand-made fold ridges
        r += .012*Math.sin(u*23+v*9+this.seed)*Math.sin(v*17-u*5)*v;                          // crumple
        r += this.noise[k*2+1]*.006 + wob*.03*Math.sin(time*11+u*8)*e*v;
        r += Math.sin(time*1.6+u*5+this.seed)*.004*v*(1+gust*3);
        const fx=Math.sin(th)*r, fz=Math.cos(th)*r;
        // flat sheet held below/outside before it wraps in
        const sx = o.x*(rMid+1.3+this.off) + tg.x*(u-.5)*this.span*rMid*.95;
        const sz = o.z*(rMid+1.3+this.off) + tg.z*(u-.5)*this.span*rMid*.95;
        const sy = y - 1.9 + Math.sin(u*6+time*4)*.05*(1-p);
        const q = clamp(p*1.75 - e*.6 - (1-v)*.15, 0, 1), w=easeInOut(q);
        const arc = Math.sin(w*Math.PI)*.35;
        pos[k*3]=lerp(sx,fx,w) + o.x*arc; pos[k*3+1]=lerp(sy,y,w) + arc*.6; pos[k*3+2]=lerp(sz,fz,w) + o.z*arc;
        uv[k*2]=(this.th+(u-.5)*this.span)*.55+this.seed; uv[k*2+1]=y*.55;
      } }
    this.geo.attributes.position.needsUpdate=true; this.geo.attributes.uv.needsUpdate=true; this.geo.computeVertexNormals();
  }
}
/* ribbon: flat strips along curves */
class Strip{
  constructor(n,mat){ this.n=n; this.pos=new Float32Array(n*2*3); const idx=[]; for(let i=0;i<n-1;i++){ const a=i*2; idx.push(a,a+1,a+2, a+1,a+3,a+2); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(this.pos,3)); g.setIndex(idx); this.geo=g;
    this.mesh=new THREE.Mesh(g,mat); this.mesh.castShadow=true; this.mesh.receiveShadow=true; this.mesh.frustumCulled=false; }
  set(points, sides, width){ const P=this.pos; for(let i=0;i<this.n;i++){ const p=points[i], s=sides[i]; const hw=(typeof width==='function'?width(i/(this.n-1)):width)/2;
      P[i*6]=p.x-s.x*hw; P[i*6+1]=p.y-s.y*hw; P[i*6+2]=p.z-s.z*hw; P[i*6+3]=p.x+s.x*hw; P[i*6+4]=p.y+s.y*hw; P[i*6+5]=p.z+s.z*hw; }
    this.geo.attributes.position.needsUpdate=true; this.geo.computeVertexNormals(); }
}
const ribbonMat=new THREE.MeshStandardMaterial({color:0xb46d80, roughness:.34, metalness:.06, side:THREE.DoubleSide, envMap:STUDIO, envMapIntensity:.35});
const ribbon={group:new THREE.Group(), band:new Strip(65,ribbonMat), loops:[new Strip(40,ribbonMat),new Strip(40,ribbonMat)], tails:[new Strip(12,ribbonMat),new Strip(12,ribbonMat)],
  knot:new THREE.Mesh(new THREE.SphereGeometry(1,16,12), ribbonMat), chains:null, t:0, bow:0, rb:.6};
ribbon.group.add(ribbon.band.mesh, ...ribbon.loops.map(l=>l.mesh), ...ribbon.tails.map(t=>t.mesh), ribbon.knot);
ribbon.knot.castShadow=true; ribbon.group.visible=false; bouquet.add(ribbon.group);
const loopShape=[V(0,0,0),V(-.08,.065,.03),V(-.2,.085,.02),V(-.27,.02,-.01),V(-.21,-.055,.01),V(-.08,-.035,.03)];
const loopCurves=[ new THREE.CatmullRomCurve3(loopShape.map(p=>p.clone()),true,'catmullrom',.5), new THREE.CatmullRomCurve3(loopShape.map(p=>V(-p.x,p.y*1.05,p.z)),true,'catmullrom',.5) ];
function initChains(){
  ribbon.chains=[-1,1].map(sgn=>{ const pts=[]; for(let i=0;i<12;i++) pts.push({p:V(sgn*.03+sgn*i*.012, TIE_Y-i*.06, ribbon.rb+.04), o:V()}); pts.forEach(q=>q.o.copy(q.p)); return pts; });
}
function updateRibbon(dt, time){
  const R=ribbon; if(!R.group.visible) return;
  const rb=R.rb, front=V(0,TIE_Y,rb+.012);
  // band around the gathered paper
  const pts=[], sides=[];
  for(let i=0;i<65;i++){ const a=i/64*Math.PI*2; pts.push(V(Math.sin(a)*rb, TIE_Y+Math.sin(a*3)*.003, Math.cos(a)*rb)); sides.push(UP); }
  R.band.set(pts,sides,.085);
  const bs=Math.max(1e-4,R.bow);
  R.knot.position.copy(front).add(V(0,0,.012)); R.knot.scale.set(.055*bs,.048*bs,.034*bs);
  // loops
  R.loops.forEach((L,li)=>{ const c=loopCurves[li]; const P=[],S=[];
    for(let i=0;i<40;i++){ const t=i/39; const p=c.getPoint(t).multiplyScalar(bs*1.45); p.y += Math.sin(time*1.3+li)*.004*bs; p.add(front).add(V(0,0,.02)); P.push(p);
      const tg=c.getTangent(t); const sd=V(0,0,1).addScaledVector(tg,-tg.z).normalize(); sd.lerp(V().crossVectors(tg,V(0,0,1)).normalize(),.55).normalize(); S.push(sd); }
    L.set(P,S,.075*Math.max(bs,.01)); });
  // tails: verlet chains that swing as the bouquet turns
  if(!R.chains) initChains();
  const inv=_q.copy(bouquet.quaternion).premultiply(tilt.quaternion).invert();
  const g=V(0,-5.5,0).applyQuaternion(inv);
  R.chains.forEach((ch,ci)=>{
    ch[0].p.set((ci?1:-1)*.03, TIE_Y-.005, rb+.035);
    for(let i=1;i<ch.length;i++){ const q=ch[i]; const vel=_v.copy(q.p).sub(q.o).multiplyScalar(.985); q.o.copy(q.p);
      const a=_v2.copy(g).addScaledVector(_v3.crossVectors(alphaA,q.p),-.2).addScaledVector(_v3.crossVectors(omega,_tip.crossVectors(omega,q.p)),-.2);
      a.x += (ci?1:-1)*.35 + Math.sin(time*1.4+i*.5+ci)*(.3+gust*1.5); a.z += .6 + Math.cos(time*1.1+i)*.2*(1+gust*3);
      q.p.add(vel).addScaledVector(a,dt*dt); }
    for(let it=0;it<4;it++){ for(let i=1;i<ch.length;i++){ const A=ch[i-1].p,B=ch[i].p; const d=_v.copy(B).sub(A); const l=d.length()||1e-6; const seg=.058*(R.bow>.5?1:Math.max(R.bow*2,.01)); const corr=(l-seg)/l; if(i===1){ B.addScaledVector(d,-corr); } else { A.addScaledVector(d,corr*.5); B.addScaledVector(d,-corr*.5); } }
      for(let i=1;i<ch.length;i++){ const q=ch[i].p; const r=Math.hypot(q.x,q.z), rm=rIn(q.y)+.06; if(r<rm && q.z>0){ q.x*=rm/r; q.z*=rm/r; } } }
    const P=ch.map(q=>q.p.clone()), S=[];
    for(let i=0;i<P.length;i++){ const tg=_v.copy(P[Math.min(i+1,P.length-1)]).sub(P[Math.max(i-1,0)]).normalize(); const out=V(P[i].x,0,P[i].z).normalize(); const sd=V().crossVectors(tg,out).normalize(); sd.applyAxisAngle(tg,(ci?-1:1)*.25+i*.04); S.push(sd); }
    R.tails[ci].set(P,S,t=>.07*(1-t*.1)); R.tails[ci].mesh.visible=R.bow>.05;
  });
}

/* ================= wrap / unwrap ================= */
let wrapClock=0;
function buildSheets(){
  sheets.forEach(s=>{ bouquet.remove(s.mesh); s.geo.dispose(); }); sheets.length=0;
  computeEnvelope();
  let minY=9,maxY=-9; flowers.forEach(f=>{ minY=Math.min(minY,f.H.y); maxY=Math.max(maxY,f.H.y); });
  const ys=flowers.map(f=>f.H.y).sort((a,b)=>a-b), med=ys[Math.floor(ys.length/2)];
  const backTop = maxY-.35, frontTop = Math.max(.45, Math.min(minY-.05, med-.6));
  const defs=[ {th:Math.PI, span:Math.PI*2*1.04, top:frontTop, peak:backTop+.45-frontTop, off:.02, seed:2.7, delay:0} ];
  for(const d of defs){ const s=new Sheet(d); bouquet.add(s.mesh); sheets.push(s); }
}
function wrap(){
  if(state!=='build'||!flowers.length) return;
  state='wrapping'; wrapClock=0;
  // spin the bouquet's face back to the front
  const twoPi=Math.PI*2; yawGoal = Math.round(yaw/twoPi)*twoPi; pitchGoal=.08; yawVel=0;
  buildSheets(); ribbon.group.visible=false; ribbon.bow=0; ribbon.chains=null;
  
}
function unwrap(){
  if(state!=='wrapped') return; state='unwrapping'; wrapClock=0; 
}
let yawGoal=null, pitchGoal=null;
function updateWrap(dt,time){
  if(state==='wrapping'){
    wrapClock+=dt; const t=wrapClock;
    const g=easeInOut(clamp(t/.6,0,1));
    for(const f of flowers){ f.E.set(lerp(f.E0.x,f.E0.x*.45,g), lerp(f.E0.y,-1.3+(f.E0.y+1.45)*.15,g), lerp(f.E0.z,f.E0.z*.45,g)); f.Tj.lerpVectors(f.Tj0, f.Tj0.clone().multiplyScalar(.35), g); }
    sheets.forEach(s=>{ const p=clamp((t-.3-s.delay)/1.3,0,1); if(p>=1 && s.p<1) s.settle=time; s.p=p; s.update(time); });
    const rt=clamp((t-1.7)/.5,0,1);
    if(t>1.7){ if(!ribbon.group.visible){ ribbon.group.visible=true; } ribbon.rb = lerp(.62, rIn(TIE_Y)+.045, easeOut(rt)); }
    if(t>2.1){ ribbon.bow = easeOutBack(clamp((t-2.1)/.45,0,1)); }
    if(t>2.65){ state='wrapped'; ribbon.bow=1;  for(const f of flowers) f.v.add(V(rnd(.6),.4,rnd(.6))); }
  } else if(state==='unwrapping'){
    wrapClock+=dt; const t=wrapClock;
    ribbon.bow = 1-easeInOut(clamp(t/.3,0,1)); ribbon.rb = lerp(rIn(TIE_Y)+.045,.7,easeInOut(clamp(t/.35,0,1)));
    if(t>.35) ribbon.group.visible=false;
    sheets.forEach((s,i)=>{ s.p = 1-easeInOut(clamp((t-.2-(sheets.length-1-i)*.15)/.75,0,1)); s.update(time); });
    const g=1-easeInOut(clamp((t-.9)/.5,0,1));
    for(const f of flowers){ f.E.set(lerp(f.E0.x,f.E0.x*.45,g), lerp(f.E0.y,-1.3+(f.E0.y+1.45)*.15,g), lerp(f.E0.z,f.E0.z*.45,g)); f.Tj.lerpVectors(f.Tj0,f.Tj0.clone().multiplyScalar(.35),g); }
    if(t>1.45){ sheets.forEach(s=>{ bouquet.remove(s.mesh); s.geo.dispose(); }); sheets.length=0; state='build';  }
  } else if(state==='wrapped'){
    sheets.forEach(s=>s.update(time));
  }
}

/* ================= ambience: pollen motes, falling petals, drop ring ================= */
const MOTES=46;
const moteGeo=new THREE.BufferGeometry(); const moteP=new Float32Array(MOTES*3); const moteSeed=[];
for(let i=0;i<MOTES;i++){ moteSeed.push({a:Math.random()*6.28, r:.6+Math.random()*1.9, y:-1.5+Math.random()*4.6, s:.04+Math.random()*.1, ph:Math.random()*6}); }
moteGeo.setAttribute('position',new THREE.BufferAttribute(moteP,3));
const motes=new THREE.Points(moteGeo,new THREE.PointsMaterial({size:.045, map:DOT_TEX, color:0xc9a45e, transparent:true, opacity:.55, depthWrite:false, sizeAttenuation:true}));
scene.add(motes);
const bursts=[];
function burst(H){
  const n=14; const g=new THREE.BufferGeometry(); const P=new Float32Array(n*3), vel=[];
  for(let i=0;i<n;i++){ P.set([H.x,H.y,H.z],i*3); vel.push(V(rnd(1),Math.random()*1.2,rnd(1)).multiplyScalar(.9)); }
  g.setAttribute('position',new THREE.BufferAttribute(P,3));
  const pts=new THREE.Points(g,new THREE.PointsMaterial({size:.05,map:DOT_TEX,color:0xe1b86a,transparent:true,opacity:.9,depthWrite:false}));
  bouquet.add(pts); bursts.push({pts,vel,t:0});
}
const petals=[]; let nextPetal=5;
const petalGeo=(()=>{ const s=new THREE.Shape(); s.moveTo(0,0); s.bezierCurveTo(.05,.02,.05,.09,0,.12); s.bezierCurveTo(-.05,.09,-.05,.02,0,0); const g=new THREE.ShapeGeometry(s,8); g.translate(0,-.06,0); return g; })();
function dropPetal(){
  const live=flowers.filter(f=>f.grow>=1 && f.type!=='orchid'); if(!live.length) return;
  const f=live[Math.floor(Math.random()*live.length)];
  const col=(avg[f.def.key]||new THREE.Color(0xffc0cb)).clone();
  const m=new THREE.Mesh(petalGeo,new THREE.MeshLambertMaterial({color:col, emissive:col, emissiveIntensity:.35, side:THREE.DoubleSide, transparent:true}));
  const sz = f.type==='cherry'? .45 : f.type==='lily'? 1.3 : 1;
  m.scale.setScalar(sz); m.castShadow=true;
  const p=f.headGroup.position.clone().add(V(rnd(.15),rnd(.1),rnd(.15))); m.position.copy(p); bouquet.add(m);
  petals.push({m, v:V(rnd(.1),-.05,rnd(.1)), spin:V(rnd(2),rnd(2),rnd(2)), t:0, ph:Math.random()*6});
}
const ring=new THREE.Mesh(new THREE.RingGeometry(.15,.165,48), new THREE.MeshBasicMaterial({color:0x5b2444, transparent:true, opacity:0, depthWrite:false, depthTest:false}));
const ringInner=new THREE.Mesh(new THREE.CircleGeometry(.15,48), new THREE.MeshBasicMaterial({color:0x5b2444, transparent:true, opacity:0, depthWrite:false, depthTest:false}));
ring.renderOrder=ringInner.renderOrder=10; bouquet.add(ring, ringInner); let ringA=0;

/* ================= turning the bouquet ================= */
let turning=null;
canvas.addEventListener('pointerdown',e=>{ if(lift) return; turning={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}; canvas.setPointerCapture(e.pointerId); canvas.classList.add('turning'); yawGoal=null; pitchGoal=null; });
canvas.addEventListener('pointermove',e=>{ if(!turning||e.pointerId!==turning.id) return; const dx=e.clientX-turning.x, dy=e.clientY-turning.y; const now=performance.now(), dt=Math.max(now-turning.t,1)/1000;
  yaw += dx*.0095; pitch = clamp(pitch+dy*.005,-.45,.6); yawVel = lerp(yawVel, dx*.0095/dt, .5); turning.x=e.clientX; turning.y=e.clientY; turning.t=now; });
const endTurn=e=>{ if(!turning||e.pointerId!==turning.id) return; if(performance.now()-turning.t>90) yawVel=0; turning=null; onTurn(); canvas.classList.remove('turning'); };
canvas.addEventListener('pointerup',endTurn); canvas.addEventListener('pointercancel',endTurn);
canvas.tabIndex=0;
canvas.addEventListener('keydown',e=>{ if(e.key==='ArrowLeft'){ yawVel-=2.2; e.preventDefault(); } if(e.key==='ArrowRight'){ yawVel+=2.2; e.preventDefault(); } if(e.key==='ArrowUp'){ pitch=clamp(pitch-.08,-.45,.6); } if(e.key==='ArrowDown'){ pitch=clamp(pitch+.08,-.45,.6); } });
let clock=0, last=performance.now(), ready=false;
function loop(now){
  const dt=clamp((now-last)/1000, .0001, 1/30); last=now; clock+=dt;
  // carousel spring

  updateLift(dt);
  // bouquet rotation: inertia, idle breathing, auto-face for wrapping
  if(!turning){
    if(yawGoal!=null){ yawVel = lerp(yawVel,(yawGoal-yaw)*4,.15); if(Math.abs(yawGoal-yaw)<.002){ yaw=yawGoal; yawGoal=null; yawVel=0; } }
    else yawVel *= Math.exp(-2.2*dt);
    yaw += yawVel*dt;
    const pg = pitchGoal ?? .06; pitch = lerp(pitch, pg, 1-Math.exp(-.8*dt));
  }
  const idle = Math.sin(clock*.23)*.035;
  bouquet.rotation.y = yaw + idle; tilt.rotation.x = pitch;
  bouquet.position.y = Math.sin(clock*.8)*.012;
  // angular velocity / acceleration in the bouquet's frame
  const yr=(bouquet.rotation.y-prevYaw)/dt, pr=(pitch-prevPitch)/dt; prevYaw=bouquet.rotation.y; prevPitch=pitch;
  const by=bouquet.rotation.y;
  const om=V(pr*Math.cos(by), yr, pr*Math.sin(by));
  omega.lerp(om,.5); alphaA.lerp(_v.copy(omega).sub(omegaPrev).divideScalar(dt),.3); omegaPrev.copy(omega);
  if(alphaA.length()>60) alphaA.setLength(60);
  // gusts of breeze
  if(clock>nextGust){ gustTarget = .5+Math.random()*.6; nextGust = clock + 7+Math.random()*8; setTimeout(()=>gustTarget=0, 1200+Math.random()*900); }
  gust = lerp(gust,gustTarget,1-Math.exp(-1.6*dt));
  // flowers
  for(let i=flowers.length-1;i>=0;i--){ const f=flowers[i];
    if(f.out>0){ f.out=Math.min(1,f.out+dt*2.2); if(f.out>=1){ disposeFlower(f); flowers.splice(i,1); updateDome();  continue; } }
    // sub-stepped springs keep stiff stems stable
    for(let s=0;s<2;s++) stepPhysics(f,dt/2,clock);
    updateFlower(f,dt);
  }
  paperU.uTime.value=clock; updateWrap(dt,clock);
  if(ribbon.group.visible) updateRibbon(dt,clock);
  // motes
  for(let i=0;i<MOTES;i++){ const m=moteSeed[i]; m.y += m.s*dt*(1+gust*2); m.a += dt*(.05+gust*.3)/m.r; if(m.y>3.4) m.y=-1.6;
    moteP[i*3]=Math.sin(m.a)*m.r + Math.sin(clock*.5+m.ph)*.08; moteP[i*3+1]=m.y; moteP[i*3+2]=Math.cos(m.a)*m.r; }
  moteGeo.attributes.position.needsUpdate=true; motes.material.opacity = .35+.2*Math.sin(clock*.7);
  for(let i=bursts.length-1;i>=0;i--){ const b=bursts[i]; b.t+=dt; const P=b.pts.geometry.attributes.position;
    for(let j=0;j<b.vel.length;j++){ b.vel[j].y-=dt*.8; b.vel[j].multiplyScalar(.97); P.array[j*3]+=b.vel[j].x*dt; P.array[j*3+1]+=b.vel[j].y*dt; P.array[j*3+2]+=b.vel[j].z*dt; }
    P.needsUpdate=true; b.pts.material.opacity=Math.max(0,.9*(1-b.t/1.4)); if(b.t>1.4){ bouquet.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i,1); } }
  // petals
  if(clock>nextPetal && !reduceMotion){ nextPetal=clock+9+Math.random()*10; dropPetal(); }
  for(let i=petals.length-1;i>=0;i--){ const p=petals[i]; p.t+=dt; p.v.y=Math.max(p.v.y-dt*.25,-.32); p.m.position.x+= (p.v.x+Math.sin(p.t*2.2+p.ph)*.18)*dt; p.m.position.y+=p.v.y*dt; p.m.position.z+=(p.v.z+Math.cos(p.t*1.7+p.ph)*.12)*dt;
    p.m.rotation.x+=p.spin.x*dt; p.m.rotation.y+=p.spin.y*dt; p.m.rotation.z+=p.spin.z*dt*.5;
    p.m.material.opacity = clamp((p.m.position.y+2.3)/.6,0,1)*clamp(p.t*3,0,1);
    if(p.m.position.y<-2.4){ bouquet.remove(p.m); p.m.material.dispose(); petals.splice(i,1); } }
  // drop target ring
  ringA = lerp(ringA, ringTarget, 1-Math.exp(-10*dt));
  if(hoverPoint){ ring.position.copy(hoverPoint); ringInner.position.copy(hoverPoint); }
  ring.quaternion.copy(bouquet.quaternion).premultiply(tilt.quaternion).invert().multiply(camera.quaternion); ringInner.quaternion.copy(ring.quaternion);
  const pulse=1+.12*Math.sin(clock*5); ring.scale.setScalar(pulse); ringInner.scale.setScalar(pulse*.92);
  ring.material.opacity=ringA*.6; ringInner.material.opacity=ringA*.07; ring.visible=ringInner.visible=ringA>.01;
  renderer.render(scene,camera);
  requestAnimationFrame(loop);
}

function register(a){
 const def={key:a.id,name:a.name,highlightEdge:a.custom===true,W:a.original.width,H:a.original.height,x:a.x*a.original.width,y:a.y*a.original.height,w:a.w*a.original.width,h:a.h*a.original.height,cx:a.cx??.5,cy:a.cy??.5};
 byKey[a.id]=def;imgs[a.id]=a.img;alpha[a.id]={w:a.pixels.width,h:a.pixels.height,data:a.pixels.data};
 if(texCache[a.id]){texCache[a.id].dispose();delete texCache[a.id]}
 return def;
}
function resetPaper(){
 for(const sheet of sheets){bouquet.remove(sheet.mesh);sheet.geo.dispose()}
 sheets.length=0;ribbon.group.visible=false;ribbon.chains=null;state='build';yawGoal=null;pitchGoal=null;
}
function png(){
 const opacity=renderer.getClearAlpha(), previous=camera.clone();
 try{
  renderer.setPixelRatio(1);renderer.setSize(3072,3072,false);renderer.setClearAlpha(0);
  camera.aspect=1;camera.updateProjectionMatrix();renderer.render(scene,camera);
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 }finally{renderer.setClearAlpha(opacity);camera.copy(previous);resize()}
}
resize();requestAnimationFrame(t=>{last=t;requestAnimationFrame(loop)});
return {register,hitFlower,startLift(def,slide,e){if(!lift&&state==='build')startLift(def,slide,e)},
 autoPlacement, png,
 add(record,a,instant){const def=byKey[a.id]||register(a),H=V(...record.pos);
 const N=record.normal?V(...record.normal):V(H.x*.4,.25,1).normalize();
 const f=addFlower(def,{H,N,roll:record.roll??0});instances.set(record.id,f);
 if(instant){f.born=clock-2;updateFlower(f,0)}},
 remove(id){const f=instances.get(id);if(!f)return;disposeFlower(f);flowers.splice(flowers.indexOf(f),1);instances.delete(id);updateDome();if(!flowers.length)resetPaper()},
 setWrap(value){if(value&&(state==='build'||state==='unwrapping')){if(state==='unwrapping')resetPaper();wrap()}
 else if(!value&&(state==='wrapped'||state==='wrapping')){if(state==='wrapping')state='wrapped';unwrap()}},
 view:()=>[pitch,yaw],restore:([p,y])=>{pitch=prevPitch=p;yaw=prevYaw=y}
};
}
