import {createStage} from './scene.js';
import {store,removeAssets} from './storage.js';
const $=id=>document.getElementById(id), assets=new Map(), keys=['x','y','w','h'];
const image=src=>new Promise((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>fail(Error('图片读取失败'));i.src=src});
const clamp=v=>Math.max(0,Math.min(1,v));
const uid=()=>crypto.randomUUID();
export async function create(){
 let records=[],history=[],wrapped=false,editing='',drag=null,storing=true;
 const stage=createStage($('stage'),save,(id,place)=>plant(assets.get(id),place));
 const undoable=()=>({records:structuredClone(records),wrapped});
 function save(){if(!storing)return;
  store('draft','put',{...undoable(),history:structuredClone(history),view:stage.view()},'current').then(()=>$('status').textContent='已保存到本机').catch(()=>$('status').textContent='保存失败，请检查浏览器存储空间')}
 function checkpoint(){history.push(undoable());if(history.length>40)history.shift()}
 async function loadAsset(row){
  const url=b=>b instanceof Blob?URL.createObjectURL(b):b;
  const photoURL=url(row.photo),cutURL=url(row.cut),[img,original]=await Promise.all([image(cutURL),image(photoURL)]);
  const c=document.createElement('canvas');c.width=Math.min(512,img.width);c.height=Math.max(1,Math.round(c.width*img.height/img.width));const ctx=c.getContext('2d');ctx.drawImage(img,0,0,c.width,c.height);
  let photoKey=row.photoKey;
  if(row.photo instanceof Blob){
   const digest=await crypto.subtle.digest('SHA-256',await row.photo.arrayBuffer());
   photoKey=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  return {...row,photoKey,photoURL,cutURL,img,original,pixels:ctx.getImageData(0,0,c.width,c.height)};
 }
 const release=a=>{for(const u of [a.photoURL,a.cutURL])if(u.startsWith('blob:'))URL.revokeObjectURL(u)};
 function draw(){stage.setWrap(wrapped);$('count').textContent=records.length+' 枝';$('empty').hidden=!!records.length;
  for(const id of ['clear','share','export'])$(id).disabled=!records.length;$('undo').disabled=!history.length}
 function restore(s){for(const r of records)stage.remove(r.id);records=s.records.filter(r=>assets.has(r.asset));wrapped=!!s.wrapped&&!!records.length;
  for(const r of records)stage.add(r,assets.get(r.asset),true);draw()}
 function plant(a,place=stage.autoPlacement()){if(wrapped){$('status').textContent='请先拆开包装，再添加花枝';return}checkpoint();
  const r={id:uid(),asset:a.id,phase:Math.random()*6.28,pos:place.H.toArray(),normal:place.N.toArray(),roll:place.roll};records.push(r);stage.add(r,a);draw();save()}
 let activePhoto;
 function library(){
  $('library').replaceChildren();const groups=new Map();
  for(const a of assets.values()){if(a.deleted)continue;const key=a.photoKey||a.photo;let group=groups.get(key);
   if(!group){const fig=document.createElement('figure'),pic=document.createElement('div'),im=new Image(),cap=document.createElement('figcaption');
    pic.className='picture';const aspect=a.original.width/a.original.height;pic.style.width=Math.min(1,aspect/.75)*100+'%';pic.style.height=Math.min(1,.75/aspect)*100+'%';im.src=a.photoURL;im.alt=a.name;pic.append(im);fig.append(pic,cap);$('library').append(fig);
    group={pic,cap,list:[]};groups.set(key,group);
    const shadow=new Image();shadow.className='ghost';shadow.alt='';pic.append(shadow);
    group.slide={el:pic,defs:[],ghost:shadow};im.className='photo';
    const hover=new Image();hover.className='hover-cutout';hover.alt='';hover.style.position='absolute';hover.style.pointerEvents='none';hover.hidden=true;pic.append(hover);
    let hovered=null;
    const clearHover=()=>{hover.classList.remove('visible');hover.hidden=true;hovered=null};
    pic.onpointerleave=clearHover;
    pic.onpointermove=e=>{
     if(e.pointerType!=='mouse'||e.buttons||fig.dataset.current!=='true'||$('library').classList.contains('lifting')){clearHover();return}
     const def=group.slide.defs.find(d=>d.key===e.target.dataset.id)||stage.hitFlower(group.slide,e.clientX,e.clientY);
     if(!def){clearHover();return}
     if(hovered===def.key)return;
     hovered=def.key;const asset=assets.get(def.key);
     hover.src=asset.cutURL;hover.hidden=false;
     Object.assign(hover.style,{left:asset.x*100+'%',top:asset.y*100+'%',width:asset.w*100+'%',height:asset.h*100+'%',transformOrigin:(asset.cx??.5)*100+'% '+(asset.cy??.5)*100+'%'});
     hover.classList.add('visible');
    };
    pic.onpointerdown=e=>{if(fig.dataset.current!=='true'){choose(key);return}if(e.button!==0||wrapped)return;
     const def=group.slide.defs.find(d=>d.key===e.target.dataset.id)||stage.hitFlower(group.slide,e.clientX,e.clientY);
     if(def){clearHover();e.preventDefault();stage.startLift(def,group.slide,e)}
    };
   }
   group.slide.defs.push(stage.register(a));
   group.list.push(a);group.cap.textContent=group.list.map(i=>i.name).join(' · ');
   const b=document.createElement('button');b.className='marker';b.dataset.id=a.id;b.style.left=(a.x+a.w*(a.cx??.5))*100+'%';b.style.top=(a.y+a.h*(a.cy??.5))*100+'%';b.setAttribute('aria-label','拾取'+a.name);b.onclick=e=>{if(e.detail===0)plant(a)};group.pic.append(b);
  }
  const photos=[...groups.keys()],thumbs=$('thumbs');
  thumbs.replaceChildren();
  function choose(key){
   activePhoto=key;
   const current=photos.indexOf(key);
   photos.forEach((k,i)=>{
    const fig=groups.get(k).pic.parentNode;
    let offset=(i-current+photos.length)%photos.length;
    if(offset>photos.length/2)offset-=photos.length;
    const previous=fig.style.getPropertyValue('--offset');
    // A recycled slide must jump around the back of the carousel, not cross the viewport.
    const jump=previous==='' || Math.abs(offset-Number(previous))>1;
    if(jump)fig.style.transition='none';
    fig.style.setProperty('--offset',offset);
    if(jump){void fig.offsetWidth;fig.style.removeProperty('transition')}
    fig.dataset.current=String(offset===0);
    const overlay=fig.querySelector('.hover-cutout');if(overlay){overlay.classList.remove('visible');overlay.hidden=true;}
    fig.inert=Math.abs(offset)>1;
    for(const marker of fig.querySelectorAll('.marker'))marker.tabIndex=offset===0?0:-1;
    thumbs.children[i].setAttribute('aria-current',String(offset===0));
   });
  }
  photos.forEach(key=>{
   const a=groups.get(key).list[0],button=document.createElement('button'),img=new Image();
   button.setAttribute('aria-label','查看'+a.name);img.src=a.photoURL;img.alt='';button.append(img);
   button.onclick=()=>choose(key);thumbs.append(button);
  });
  choose(groups.has(activePhoto)?activePhoto:photos[0]);
  function step(dir){if(photos.length)choose(photos[(photos.indexOf(activePhoto)+dir+photos.length)%photos.length])}
  let start=null;
  $('library').onpointerdown=e=>{start=e.defaultPrevented?null:e.clientX};
  $('library').onpointerup=e=>{if(start!==null&&Math.abs(e.clientX-start)>30)step(Math.sign(start-e.clientX));start=null};
  let travel=0,lastWheel=0,lastStep=-Infinity;
  $('library').onwheel=e=>{
   if(photos.length<2||e.ctrlKey)return;
   e.preventDefault();
   const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
   const pixels=delta*(e.deltaMode===1?16:e.deltaMode===2?$('library').clientWidth:1);
   const now=performance.now();
   if(now-lastWheel>180||Math.sign(pixels)!==Math.sign(travel))travel=0;
   lastWheel=now;
   travel+=pixels;
   if(Math.abs(travel)>=20 && now-lastStep>=170){
    step(Math.sign(travel));travel=0;lastStep=now;
   }
  };
  $('album').onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}};

 }
 $('undo').onclick=()=>{if(history.length){restore(history.pop());save()}};
 $('clear').onclick=()=>{checkpoint();restore({records:[],wrapped:false});save()};
 async function outputBouquet(share){
  try{
   const blob=await stage.png();
   if(!blob)throw Error();
   const file=new File([blob],'newjeans is 5.png',{type:'image/png'});
   if(share && navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file],title:'newjeans is 5'});return;
   }
   const link=document.createElement('a');
   link.href=URL.createObjectURL(file);link.download=file.name;link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);
   if(share)$('status').textContent='已下载花束图片，可发送给朋友';
  }catch(error){if(error.name!=='AbortError')$('status').textContent='图片输出失败，请重试'}
 }
 $('export').onclick=()=>outputBouquet(false);
 $('share').onclick=()=>outputBouquet(true);
 const more=$('more');
 document.addEventListener('pointerdown',e=>{if(!more.contains(e.target))more.open=false});
 more.addEventListener('keydown',e=>{if(e.key==='Escape'){more.open=false;more.querySelector('summary').focus()}});

 for(const [i,k] of keys.entries()){const l=document.createElement('label'),input=document.createElement('input');l.textContent=['左 %','上 %','宽 %','高 %'][i];input.type='number';input.step='any';input.min=i<2?0:.01;input.max=100;input.required=true;input.id='coord'+k;input.oninput=box;l.append(input);document.querySelector('.fields').append(l)}
 const coords=()=>Object.fromEntries(keys.map(k=>[k,Number($('coord'+k).value)/100]));
 function setCoords(v){for(const k of keys)$('coord'+k).value=+(v[k]*100).toFixed(3);box()}
 function box(){const {x,y,w,h}=coords();Object.assign($('box').style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})}
 let previewURL,anchor=null,sourcePhoto=null;
 function preview(src){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('editor').hidden=!src;if(src)$('preview').src=src instanceof Blob?(previewURL=URL.createObjectURL(src)):src}
 function edit(id){sourcePhoto=null;editing=id;const a=assets.get(id);$('form').reset();$('name').value=a?.name||'';$('issue').textContent='';$('del').disabled=!a;$('addHotspot').disabled=!a;preview(a?.photoURL);setCoords(a||{x:.25,y:.25,w:.5,h:.5})}
 function menu(){const sel=$('existing');sel.replaceChildren(new Option('新增素材',''));for(const a of assets.values())if(!a.deleted)sel.add(new Option(a.name,a.id));sel.value='';edit('');renderBatch()}
 $('manage').onclick=()=>{more.open=false;$('batch').open=false;menu();$('dialog').showModal()};$('close').onclick=()=>$('dialog').close();$('existing').onchange=e=>edit(e.target.value);
 $('addHotspot').onclick=()=>{
  const a=assets.get(editing);if(!a)return;
  edit('');sourcePhoto=a;$('existing').value='';
  preview(a.photoURL);$('issue').textContent='上传另一个透明切图，并框出它在这张照片中的位置。';
 };
 $('photo').onchange=e=>{sourcePhoto=null;preview(e.target.files[0]||assets.get(editing)?.photoURL)};
 const ed=$('editor'),uv=e=>{const r=ed.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]};
 ed.onpointerdown=e=>{anchor=uv(e);ed.setPointerCapture(e.pointerId)};ed.onpointermove=e=>{if(!anchor)return;const [x,y]=uv(e);setCoords({x:Math.min(x,anchor[0]),y:Math.min(y,anchor[1]),w:Math.abs(x-anchor[0]),h:Math.abs(y-anchor[1])})};ed.onpointerup=ed.onpointercancel=()=>anchor=null;
 $('form').onsubmit=async e=>{e.preventDefault();const old=assets.get(editing),v=coords(),row={...v,id:editing||uid(),custom:true,name:$('name').value.trim(),photo:$('photo').files[0]||sourcePhoto?.photo||old?.photo,photoKey:$('photo').files[0]?uid():(sourcePhoto?.photoKey||sourcePhoto?.photo||old?.photoKey||old?.photo||uid()),cut:$('cut').files[0]||old?.cut};
  try{if(!row.name||!row.photo||!row.cut)throw Error('请填写名称并选择照片和切图');if(v.x+v.w>1.00001||v.y+v.h>1.00001)throw Error('标注超出了照片边界');
   const a=await loadAsset(row);let clear=false,opaque=false;for(let i=3;i<a.pixels.data.length;i+=4){clear||=a.pixels.data[i]<50;opaque||=a.pixels.data[i]>70}
   if(!clear||!opaque){release(a);throw Error('切图需要同时包含透明背景和可见花朵')}
   await store('assets','put',row,row.id);assets.set(row.id,a);library();restore(undoable());if(old)release(old);$('dialog').close();save()
  }catch(err){$('issue').textContent=err.message}};
 function batchInputs(){return [...$('batchList').querySelectorAll('input')]}
 function updateSelection(){
  const inputs=batchInputs(),count=inputs.filter(input=>input.checked).length;
  $('allAssets').disabled=!inputs.length;
  $('allAssets').checked=count>0&&count===inputs.length;
  $('allAssets').indeterminate=count>0&&count<inputs.length;
  $('removeBatch').disabled=!count;
  $('removeBatch').textContent='删除所选（'+count+'）';
 }
 function renderBatch(){
  const list=$('batchList');list.replaceChildren();$('batchMessage').textContent='';
  for(const asset of assets.values()){
   if(asset.deleted)continue;
   const label=document.createElement('label'),input=document.createElement('input'),image=new Image();
   input.type='checkbox';input.value=asset.id;image.src=asset.cutURL;image.alt='';
   label.append(input,image,document.createTextNode(asset.name));list.append(label);
  }
  updateSelection();
 }
 $('batchList').onchange=updateSelection;
 $('allAssets').onchange=e=>{for(const input of batchInputs())input.checked=e.target.checked;updateSelection()};
 async function deleteSelection(ids,message){
  if(!ids.length||!confirm(message))return;
  const used=new Set([ {records},...history ].flatMap(snapshot=>snapshot.records.map(r=>r.asset)));
  const changes=ids.map(id=>{
   const a=assets.get(id);
   const builtin=!a.custom||id.startsWith('sample')||id.startsWith('original-');
   let archive=null;
   if(builtin||used.has(id)){
    archive={id,deleted:true};
    if(a.custom)Object.assign(archive,{name:a.name,photo:a.photo,cut:a.cut,x:a.x,y:a.y,w:a.w,h:a.h,custom:true});
   }
   return {id,archive};
  });
  try{
   await removeAssets(changes);
   for(const {id,archive} of changes){
    const a=assets.get(id);if(archive)a.deleted=true;else{assets.delete(id);release(a)}
   }
   menu();library();$('status').textContent=$('batchMessage').textContent='已删除 '+ids.length+' 项素材';
  }catch(err){$('issue').textContent=$('batchMessage').textContent=err.message}
 }
 $('del').onclick=()=>{if(editing)deleteSelection([editing],'从素材库删除「'+assets.get(editing).name+'」？')};
 $('removeBatch').onclick=()=>{
  const ids=batchInputs().filter(input=>input.checked).map(input=>input.value);
  deleteSelection(ids,'从素材库删除所选的 '+ids.length+' 项素材？');
 };
 const response = await fetch('assets/newjeans-assets.json');
if (!response.ok) throw Error('默认素材加载失败');

const rawAssets = await response.json();

async function decodeAsset(value) {
  if (value && value.__file === true) {
    const blob = await fetch(value.data).then(r => r.blob());
    return new File([blob], value.name, {
      type: value.type,
      lastModified: value.lastModified
    });
  }

  if (Array.isArray(value)) {
    return Promise.all(value.map(decodeAsset));
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(value).map(async ([k, v]) =>
          [k, await decodeAsset(v)]
        )
      )
    );
  }

  return value;
}

const demo = (await decodeAsset(rawAssets))
  .map(a => ({...a, custom: false}));

let saved, custom = [];
 try{[custom,saved]=await Promise.all([store('assets','getAll'),store('draft','get','current')])}catch{storing=false}
 const rows=new Map(demo.map((a,i)=>[a.id,{...a}]));
 for(const row of custom)rows.set(row.id,{...rows.get(row.id),...row});
 const pending=[...rows.values()];
 for(let i=0;i<pending.length;i+=4){
  for(const a of await Promise.all(pending.slice(i,i+4).map(loadAsset)))assets.set(a.id,a);
 }
 history=saved?.history||[];if(saved?.view)stage.restore(saved.view);library();restore(saved||{records:[],wrapped:false});$('status').textContent=storing?'本机工作室':'本机存储不可用';
}
