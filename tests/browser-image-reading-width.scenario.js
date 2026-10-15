export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
  const c=await existingPage.context().browser().newContext({viewport}),p=await c.newPage();
  try{
   await p.goto('http://127.0.0.1:4173/');const doc=p.locator('.item.note').first();await doc.waitFor();await p.waitForTimeout(400);
   await p.evaluate(async()=>{const {createItem}=await import('/src/model.js'),canvas=document.createElement('canvas');canvas.width=100;canvas.height=300;await new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite'),store=tx.objectStore('documents'),get=store.get('current');get.onsuccess=()=>{const d=get.result;d.items.push(createItem('image',500,100,{id:'reading-portrait',src:canvas.toDataURL(),width:100,height:300}));store.put(d,'current');};tx.oncomplete=()=>{r.result.close();resolve();};};});});
   await p.reload();await doc.dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('#editor').style.getPropertyValue('--document-reveal')==='1');
   const reading=await p.locator('#rich-editor').evaluate(n=>{const r=n.getBoundingClientRect();return{x:r.x,width:r.width};});await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#editor').open);
   const ids=await p.locator('.item.image:not(.stack-member):not(.folder-pocket)').evaluateAll(ns=>ns.slice(0,2).map(n=>n.dataset.id)),widths=[];
   for(const id of ids){
    await p.locator('[data-id="'+id+'"]').dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');
    const r=await p.getByRole('textbox',{name:'Image note'}).boundingBox(),image=await p.locator('.image-stage').boundingBox();widths.push(image.width);
    check(Math.abs(r.x-reading.x)<1&&Math.abs(r.width-reading.width)<1,'Image body matches the document reading width and side margins '+viewport.width+' / '+id);
    check(Math.abs(r.x+r.width/2-viewport.width/2)<1&&Math.abs(image.x+image.width/2-viewport.width/2)<1,'Image and body are independently centered '+viewport.width+' / '+id);
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);
   }
   check(ids.length>=2&&Math.abs(widths[0]-widths[1])>1,'Different image widths leave the same body reading column '+viewport.width);
  }finally{await c.close();}
 }
 return results;
}
