export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),p=await c.newPage();
 try{
  await p.goto('http://127.0.0.1:4173/');await p.locator('.item.folder').waitFor();await p.waitForTimeout(350);
  await p.evaluate(async()=>{const {createDocument,createItem}=await import('/src/model.js'),d=createDocument(),f=createItem('folder',500,400,{id:'f',title:'17 cards'});d.items=[f,...Array.from({length:17},(_,i)=>createItem('sticky',0,0,{id:'child-'+i,folderId:'f',title:'Card '+i,zIndex:1000+17-i,color:['mint','yellow','pink'][i%3]}))];await new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite');tx.objectStore('documents').put(d,'current');tx.oncomplete=()=>{r.result.close();resolve();};};});});
  await p.reload();const folder=p.locator('[data-id=f]');await folder.waitFor();
  const settle=()=>p.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
  await folder.dispatchEvent('dblclick');await settle();check(await p.locator('.folder-child').count()===17,'All seventeen cards unfold');
  const fan=await p.locator('.folder-child').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};}));
  const rows=[];for(const r of fan){let row=rows.find(row=>Math.abs(row.bottom-r.bottom)<13);if(!row){row={bottom:r.bottom,cards:[]};rows.push(row);}row.cards.push(r);}rows.sort((a,b)=>b.bottom-a.bottom);
  check(rows.length>=3&&rows.every((r,i)=>i===0||r.cards.length<=rows[i-1].cards.length),'Expanded folder forms dense rows narrowing upward');
  await p.screenshot({path:'output/playwright/folder-fan-open.png'});
  const atStart=await p.evaluate(()=>{
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   const cards=[...document.querySelectorAll('.folder-refolding')],rank=cards.map(n=>({id:n.dataset.id,z:Number(n.style.zIndex),transform:n.style.transform})).sort((a,b)=>b.z-a.z);
   window.expectedClosed=rank.slice(0,4);window.closeSamples=[];
   const sample=()=>{const nodes=window.expectedClosed.map(v=>document.querySelector('[data-id="'+v.id+'"]'));window.closeSamples.push(nodes.map(n=>{const r=n.getBoundingClientRect();return{id:n.dataset.id,x:r.x,y:r.y,width:r.width,height:r.height,shadow:getComputedStyle(n.querySelector('.surface')).boxShadow};}));if(document.querySelector('#folder-controls'))requestAnimationFrame(sample);};requestAnimationFrame(sample);
   return rank;
  });
  check(atStart.slice(0,4).every(n=>['child-0','child-1','child-2','child-3'].includes(n.id)),'Closing uses the final four-card paint order immediately');
  await p.waitForFunction(()=>!document.querySelector('#folder-controls'));await p.waitForTimeout(40);
  const after=await p.evaluate(()=>{
   const frames=window.closeSamples,last=frames.at(-1),prior=frames.at(-2);
   const stable=[...document.querySelectorAll('.folder-pocket')].map(n=>({id:n.dataset.id,z:Number(n.style.zIndex),transform:n.style.transform})).sort((a,b)=>b.z-a.z);
   return {stable,expected:window.expectedClosed,jump:Math.max(...last.flatMap((n,i)=>['x','y','width','height'].map(k=>Math.abs(n[k]-prior[i][k])))),shadowsMatch:last.every((n,i)=>n.shadow===prior[i].shadow)};
  });
  check(after.stable.map(n=>n.id).join()===after.expected.map(n=>n.id).join(),'Final render keeps exactly the same top-card ordering');
  check(after.stable.every(n=>n.transform===after.expected.find(e=>e.id===n.id).transform),'Closing targets exactly the settled preview transforms');
  check(after.jump<1,'No final-frame position or scale jump');
  check(after.shadowsMatch,'Card shadows do not switch at animation completion');
  check(await p.locator('.item').count()===5,'Other cards finish hidden before their nodes are parked');
 }finally{await c.close();}return results;
}
