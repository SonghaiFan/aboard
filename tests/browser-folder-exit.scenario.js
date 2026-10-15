export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),p=await c.newPage();
 try{
  await p.goto('http://127.0.0.1:4173/');await p.locator('.item.folder').first().waitFor();await p.waitForTimeout(400);
  await p.evaluate(async()=>{const {createDocument,createItem}=await import('/src/model.js'),d=createDocument();d.items=[createItem('folder',600,600,{id:'f'}),...Array.from({length:3},(_,i)=>createItem('sticky',0,0,{id:'c'+i,folderId:'f',title:'Child '+i}))];await new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite');tx.objectStore('documents').put(d,'current');tx.oncomplete=()=>{r.result.close();resolve();};};});});
  await p.reload();const f=p.locator('[data-id=f]'),card=p.locator('[data-id=c0]'),settle=()=>p.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
  await f.dispatchEvent('dblclick');await settle();const original=await card.boundingBox();
  const start=async()=>{const r=await card.boundingBox();await p.mouse.move(r.x+40,r.y+35);await p.mouse.down();return r;};
  await start();await p.mouse.move(1400,200,{steps:12});await p.waitForFunction(()=>{const n=document.querySelector('[data-id=c0]');return n.classList.contains('folder-exit-preview')&&Number(getComputedStyle(n).opacity)<.121;});
  check(await card.evaluate(n=>n.classList.contains('folder-exit-preview')&&Math.abs(Number(getComputedStyle(n).opacity)-.12)<.002),'Outside the fan, card adopts the outer-canvas dimming');
  check(await f.locator('.folder-count').innerText()==='3 items','Crossing the boundary does not remove membership before release');
  await p.mouse.move(original.x+60,original.y+35,{steps:12});await p.waitForTimeout(40);check(!await card.evaluate(n=>n.classList.contains('folder-exit-preview')),'Returning inside clears the exit preview');
  await p.mouse.up();await settle();const returned=await card.boundingBox();check(Math.abs(returned.x-original.x)<1&&Math.abs(returned.y-original.y)<1,'Release inside springs back into its folder slot');
  await start();await p.mouse.move(1400,200,{steps:12});
  const survivor=p.locator('[data-id=c1]'),survivorBefore=await survivor.boundingBox();await survivor.evaluate(n=>window.survivorNode=n);
  await p.mouse.up();check(await survivor.evaluate(n=>n.getAnimations().length>0),'Remaining cards start a spring to fill the vacated slot');await settle();
  const survivorAfter=await survivor.boundingBox();check(Math.hypot(survivorAfter.x-survivorBefore.x,survivorAfter.y-survivorBefore.y)>10,'Remaining fan repacks instead of keeping the empty slot');
  const packed=await p.locator('.folder-child').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,right:r.right};})),folderRect=await f.boundingBox();
  check(Math.abs((Math.min(...packed.map(r=>r.x))+Math.max(...packed.map(r=>r.right)))/2-(folderRect.x+folderRect.width/2))<1,'Repacked cards remain centered above the folder');
  check(await survivor.evaluate(n=>n===window.survivorNode),'Repacking preserves the existing card node');
  check(await f.locator('.folder-count').innerText()==='2 items'&&await card.evaluate(n=>n.classList.contains('folder-muted')&&!n.classList.contains('folder-child')),'Release outside commits the card to the muted parent canvas');
  await p.keyboard.press('Meta+z');await settle();check(await f.locator('.folder-count').innerText()==='3 items','One undo restores folder membership');
  await f.dispatchEvent('dblclick');await settle();const before=await f.boundingBox();
  await p.mouse.move(before.x+60,before.y+80);await p.mouse.down();await p.mouse.move(before.x+160,before.y+130,{steps:10});
  check(!await f.evaluate(n=>n.classList.contains('folder-unfolded')),'Moving an open folder starts closing it');
  await p.mouse.up();await settle();await p.waitForFunction(()=>!document.querySelector('#folder-controls'));
  const after=await f.boundingBox();check(Math.abs(after.x-before.x-100)<6&&Math.abs(after.y-before.y-50)<6,'Folder continues following the drag while closing');
  check(await p.locator('.folder-pocket').count()===3&&await p.locator('.folder-child').count()===0,'Moved folder finishes closed with retained content previews');
 }catch(e){e.message+='; completed='+JSON.stringify(results)+'; state='+JSON.stringify(await p.locator('.item').evaluateAll(ns=>ns.map(n=>({id:n.dataset.id,cls:n.className,transform:n.style.transform,opacity:getComputedStyle(n).opacity}))));throw e;}finally{await c.close();}return results;
}
