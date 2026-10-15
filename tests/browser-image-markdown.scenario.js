export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto('http://127.0.0.1:4173/');const card=p.locator('.item.image:not(.stack-member):not(.folder-pocket)').first();await card.waitFor();await p.waitForTimeout(400);const id=await card.getAttribute('data-id');
  const markdown='# Photo notes\n\n**Bold** and *italic* with `inline code`.\n\n- A list\n  - Nested item\n\n- [ ] Review shot\n\n> A quote\n\n```text\nA small code block\n```';
  await p.evaluate(({id,markdown})=>new Promise(resolve=>{const r=indexedDB.open('spatial-learning',1);r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite'),store=tx.objectStore('documents'),get=store.get('current');get.onsuccess=()=>{const d=get.result;d.items.find(i=>i.id===id).text=markdown;store.put(d,'current');};tx.oncomplete=()=>{r.result.close();resolve();};};}),{id,markdown});
  await p.reload();const source=p.locator('[data-id="'+id+'"]');await source.dispatchEvent('dblclick');await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');const body=p.getByRole('textbox',{name:'Image note'});
  check(await body.locator('h1').innerText()==='Photo notes'&&await body.locator('ul ul').count()===1,'Image note shares heading and nested-list rendering');
  check(await body.locator('strong').innerText()==='Bold'&&await body.locator('em').innerText()==='italic'&&await body.locator('code').innerText()==='inline code','Image note shares inline Markdown formatting');
  check(await body.locator('blockquote').innerText()==='A quote'&&await body.locator('.lite-code').inputValue()==='A small code block','Image note shares quotes and lightweight code blocks');
  check(await body.evaluate((n,md)=>n._mdxEditor.value()===md,markdown),'Loading an image note preserves the original Markdown');
  await body.evaluate(n=>window.imageNoteRoot=n);await body.locator('h1').click();await p.keyboard.press('End');await p.keyboard.type(' edited');
  await body.getByRole('checkbox',{name:'Review shot',exact:true}).click({position:{x:3,y:8}});check(await body.getByRole('checkbox',{name:'Review shot',exact:true}).getAttribute('aria-checked')==='true','Image checklist toggles through the shared editor');
  const saved=await body.evaluate(n=>n._mdxEditor.value());check(saved.includes('# Photo notes edited')&&saved.includes('[x] Review shot'),'Real edits export Markdown for image-note autosave');
  await p.screenshot({path:'output/playwright/image-markdown-note.png'});
  await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);await source.dispatchEvent('dblclick');
  check(await body.evaluate(n=>n===window.imageNoteRoot),'Reopening reuses the mounted note editor');
  await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);await p.waitForTimeout(1100);await p.reload();await source.dispatchEvent('dblclick');
  check(await body.locator('h1').innerText()==='Photo notes edited'&&await body.getByRole('checkbox',{name:'Review shot',exact:true}).getAttribute('aria-checked')==='true','Rich image-note edits survive a reload');
  check(errors.length===0,'Image Markdown flow has no runtime errors');
 }finally{await c.close();}return results;
}
