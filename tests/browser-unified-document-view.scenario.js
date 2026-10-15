export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
  const c=await existingPage.context().browser().newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.goto('http://127.0.0.1:4173/');await p.locator('.item.note').first().waitFor();await p.waitForTimeout(400);
   const ids={document:await p.locator('.item.note').first().getAttribute('data-id'),image:await p.locator('.item.image:not(.stack-member):not(.folder-pocket)').first().getAttribute('data-id')};
   const markdown='# Shared body\n\n'+Array.from({length:40},(_,i)=>`Paragraph ${i}. A long document uses the same body and scroll surface with or without a lead image.`).join('\n\n');
   await p.evaluate(({ids,markdown})=>new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite'),store=tx.objectStore('documents'),get=store.get('current');get.onsuccess=()=>{const d=get.result;for(const id of Object.values(ids))d.items.find(i=>i.id===id).text=markdown;store.put(d,'current');};tx.oncomplete=()=>{r.result.close();resolve();};};}),{ids,markdown});await p.reload();
   for(const kind of ['document','image','document','image']){
    const card=p.locator('[data-id="'+ids[kind]+'"]');await card.dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('#editor').style.getPropertyValue('--document-reveal')==='1');
    check(await p.locator('#editor').evaluate(n=>{const same=!window.sharedSurface||window.sharedSurface.dialog===n&&window.sharedSurface.scroll===n.querySelector('.document-scroll')&&window.sharedSurface.body===n.querySelector('.document-body-viewport');window.sharedSurface={dialog:n,scroll:n.querySelector('.document-scroll'),body:n.querySelector('.document-body-viewport')};return same&&n.querySelectorAll('.document-scroll').length===1&&n.querySelectorAll('.document-body-viewport>.document-content').length===1&&n.querySelectorAll('.document-body-viewport [data-lexical-editor]').length===1&&n.querySelectorAll('.notes-toolbar').length===1;}),'One identical view, scroll surface, active body and toolbar for '+kind+' '+viewport.width);
    const glyph=await p.locator('.document-body-viewport').evaluate(n=>{const h=n.querySelector('h1'),r=document.createRange();r.selectNodeContents(h);const b=r.getBoundingClientRect();return{width:b.width,height:b.height};});
    if(kind==='document')await p.evaluate(g=>window.documentGlyph=g,glyph);else check(await p.evaluate(g=>Math.abs(g.width-window.documentGlyph.width)<.1&&Math.abs(g.height-window.documentGlyph.height)<.1,glyph),'Optional image preserves the exact document glyph size '+viewport.width);
    check(await p.locator('.document-scroll').evaluate(n=>n.scrollTop===0),'Opening '+kind+' starts at the top of the shared page '+viewport.width);
    check(await p.locator('.document-scroll').evaluate(n=>n.scrollHeight>n.clientHeight*2&&n.querySelector('[data-lexical-editor]').scrollTop===0),'Long '+kind+' uses the shared whole-page scroll '+viewport.width);
    await p.screenshot({path:'output/playwright/unified-'+kind+'-'+viewport.width+'.png'});
    const b=await p.locator('.document-body-viewport').boundingBox();await p.mouse.move(b.x+15,Math.min(viewport.height-100,b.y+30));await p.mouse.wheel(0,400);await p.waitForFunction(()=>document.querySelector('.document-scroll').scrollTop>250);
    const jump=await p.evaluate(()=>{const root=document.querySelector('.document-body-viewport h1'),r=document.createRange();r.selectNodeContents(root);const a=r.getBoundingClientRect(),scrollBefore=document.querySelector('.document-scroll').scrollTop,titleBefore=document.querySelector('.document-title')?.style.height;document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));r.selectNodeContents(document.querySelector('.document-body-viewport h1'));const b=r.getBoundingClientRect();return{jump:Math.hypot(a.x-b.x,a.y-b.y),before:a.toJSON(),after:b.toJSON(),scrollBefore,scrollAfter:document.querySelector('.document-scroll').scrollTop,titleBefore,titleAfter:document.querySelector('.document-title')?.style.height};});
    check(jump.jump<1,'Scrolled '+kind+' closes from the same visible text frame '+viewport.width);
    await p.waitForFunction(()=>!document.querySelector('#editor').open);
    check(await p.locator('#editor .notes-toolbar').count()===0,'Closing '+kind+' releases its toolbar listeners '+viewport.width);
   }
   if(viewport.width===1440){const clip=p.locator('.item.webclip').first();await clip.dispatchEvent('contextmenu',{clientX:100,clientY:100});await p.getByRole('button',{name:'Edit',exact:true}).click();check(await p.locator('#editor form').isVisible()&&await p.locator('.document-scroll').isHidden(),'Common surface does not cover other object editors');await p.locator('#edit-title').fill('Edited link title');await p.locator('#save-editor').click();await p.waitForFunction(()=>!document.querySelector('#editor').open);check(await clip.locator('.clip-title').innerText()==='Edited link title','Other object editors still save after unified view use');}
   check(errors.length===0,'Unified view has no runtime errors '+viewport.width);
  }finally{await c.close();}
 }
 return results;
}
