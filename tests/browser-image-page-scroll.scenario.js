export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
  const c=await existingPage.context().browser().newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.goto('http://127.0.0.1:4173/');const card=p.locator('.item.image:not(.stack-member):not(.folder-pocket)').first();await card.waitFor();await p.waitForTimeout(400);const id=await card.getAttribute('data-id');
   const markdown='# Image as a document\n\n'+Array.from({length:60},(_,i)=>`## Section ${i+1}\n\nA paragraph below the lead image. The entire image and document scroll together, while the same Markdown editor remains mounted.`).join('\n\n');
   await p.evaluate(({id,markdown})=>new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite'),store=tx.objectStore('documents'),get=store.get('current');get.onsuccess=()=>{const d=get.result;d.items.find(i=>i.id===id).text=markdown;store.put(d,'current');};tx.oncomplete=()=>{r.result.close();resolve();};};}),{id,markdown});
   await p.reload();const source=p.locator('[data-id="'+id+'"]');await source.dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');
   check(await p.locator('.image-scroll').evaluate(n=>n.scrollTop===0&&n.scrollHeight>n.clientHeight*3),'Long image document starts at the top and extends the page '+viewport.width);
   check(await p.getByRole('textbox',{name:'Image note'}).evaluate(n=>getComputedStyle(n).overflowY==='visible'&&n.offsetHeight>1000&&getComputedStyle(n.closest('.image-note')).overflowY==='clip'),'Markdown body grows naturally without an inner scroll area '+viewport.width);
   const initial=await p.locator('.image-stage').boundingBox();await p.locator('.image-stage img').evaluate(n=>window.sharedLeadImage=n);
   const bodyBox=await p.getByRole('textbox',{name:'Image note'}).boundingBox();await p.mouse.move(bodyBox.x+20,Math.min(viewport.height-120,bodyBox.y+30));await p.mouse.wheel(0,450);await p.waitForFunction(()=>document.querySelector('.image-scroll').scrollTop>300);
   const scrolling=await p.locator('.image-scroll').evaluate(n=>({scroll:n.scrollTop,editorScroll:n.querySelector('[data-lexical-editor]').scrollTop,noteScroll:n.querySelector('.image-note').scrollTop})),moved=await p.locator('.image-stage').boundingBox();
   check(Math.abs(initial.y-moved.y-scrolling.scroll)<1&&scrolling.editorScroll===0&&scrolling.noteScroll===0,'Wheel over the body scrolls the lead image and text together '+viewport.width);
   await p.screenshot({path:'output/playwright/image-whole-page-scroll-'+viewport.width+'.png'});
   const jump=await p.evaluate(()=>{const img=window.sharedLeadImage,before=img.getBoundingClientRect().toJSON();window.closeFrames=[];const sample=()=>{window.closeFrames.push(img.getBoundingClientRect().toJSON());if(document.querySelector('.image-dialog').open||window.closeFrames.length<3)requestAnimationFrame(sample);};document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const after=img.getBoundingClientRect().toJSON();requestAnimationFrame(sample);return Math.max(...['x','y','width','height'].map(k=>Math.abs(before[k]-after[k])));});
   check(jump<1,'Closing from a scrolled page preserves the first image frame '+viewport.width);
   await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);await p.waitForTimeout(50);
   check(await p.evaluate(()=>{const f=window.closeFrames,a=f.at(-1),b=f.at(-2);return ['x','y','width','height'].every(k=>Math.abs(a[k]-b[k])<1);}), 'Scrolled close has no final handoff jump '+viewport.width);
   check(await source.locator('img').evaluate(n=>n===window.sharedLeadImage),'Scrolled image returns as the original canvas node '+viewport.width);
   await source.dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');check(await p.locator('.image-scroll').evaluate(n=>n.scrollTop===0),'Reopening resets the document page to its lead image '+viewport.width);
   check(errors.length===0,'Whole-page image scrolling has no runtime errors '+viewport.width);
  }finally{await c.close();}
 }
 return results;
}
