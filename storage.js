const opened=new Promise((resolve,reject)=>{
 const req=indexedDB.open('flower-studio-v1',1);
 req.onupgradeneeded=()=>{for(const key of ['assets','draft'])req.result.createObjectStore(key)};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
});
export async function store(table,method,...args){
 const db=await opened;
 return new Promise((resolve,reject)=>{const tx=db.transaction(table,method==='get'||method==='getAll'?'readonly':'readwrite');
 const req=tx.objectStore(table)[method](...args);tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error||req.error)})
}
// A provider receives a source Blob and normalized bounds and returns an alpha image Blob.
export async function requestCutout(photo,bounds,provider){if(!provider)throw Error('请上传透明切图');return provider({photo,bounds})}

export async function removeAssets(changes){
 const db=await opened;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('assets','readwrite'),table=tx.objectStore('assets');
  tx.oncomplete=resolve;
  tx.onabort=()=>reject(tx.error||new Error('未能删除素材'));
  for(const {id,archive} of changes){
   if(archive)table.put(archive,id);
   else table.delete(id);
  }
 });
}
