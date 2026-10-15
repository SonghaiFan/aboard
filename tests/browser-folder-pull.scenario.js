export default async function verify(existingPage){
 const results=[],check=(value,label)=>{if(!value)throw Error(label);results.push(label);};
 const context=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const settle=()=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
 try{
  await page.goto('http://127.0.0.1:4173');await page.locator('.stack-badge').waitFor();await settle();
  const folder=page.locator('.item.folder'),folderId=await folder.getAttribute('data-id'),count=await page.locator('.item:not(.folder-pocket)').count();
  await folder.evaluate(n=>window.__folder=n);await folder.click({position:{x:70,y:70}});await settle();
  check(await page.locator('.folder-child').count()===3,'Single click unfolds all three children on the same canvas');
  check(await page.locator('.item').count()===count+3,'Parent canvas remains mounted during folder unfold');
  check(await folder.evaluate(n=>n===window.__folder),'Folder shell retains its original DOM node');
  const layout=await page.locator('.folder-child').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,right:r.right,bottom:r.bottom};})),f=await folder.boundingBox();
  check(Math.max(...layout.map(r=>r.bottom))-Math.min(...layout.map(r=>r.bottom))<13&&Math.max(...layout.map(r=>r.bottom))-Math.min(...layout.map(r=>r.bottom))>1,'Folder cards form a shallow arc');
  check(layout.every(r=>r.bottom<f.y),'Folder cards emerge above the folder mouth');
  await page.locator('.folder-child').evaluateAll(ns=>window.__children=ns);
  await page.screenshot({path:'output/playwright/folder-unfolded.png'});
  await page.keyboard.press('Escape');await page.waitForTimeout(55);
  const reversal=await page.evaluate(id=>{
   const child=window.__children[0],before=child.getBoundingClientRect();
   document.querySelector(`[data-id="${id}"]`).dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
   const after=child.getBoundingClientRect();return{same:child===window.__children[0],delta:Math.hypot(before.x-after.x,before.y-after.y)};
  },folderId);
  check(reversal.same&&reversal.delta<1,'Folder reopening interrupts collapse without a position jump');await settle();
  await page.keyboard.press('Escape');await settle();await page.waitForFunction(()=>!document.querySelector('#folder-controls'));
  check(await page.locator('.item:not(.folder-pocket)').count()===count,'Refold retains children as upper-edge previews behind the shell');
  await folder.click({position:{x:70,y:70}});await settle();
  check(await page.evaluate(()=>window.__children.every(n=>n.isConnected&&document.querySelector(`[data-id="${n.dataset.id}"]`)===n)),'Reopening reuses each child DOM node');
  const child=page.locator('.folder-child').first(),childId=await child.getAttribute('data-id');
  await child.dblclick({position:{x:35,y:25}});await child.getByRole('textbox',{name:'Sticky title',exact:true}).fill('Unfolded edit');await child.getByRole('textbox',{name:'Sticky title',exact:true}).press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);await settle();
  await page.keyboard.press('Escape');await settle();await page.waitForTimeout(250);await page.reload();await page.locator('.stack-badge').waitFor();await settle();
  await page.locator(`[data-id="${folderId}"]`).click({position:{x:70,y:70}});await settle();
  check(await page.locator(`[data-id="${childId}"]`).getAttribute('aria-label')==='sticky: Unfolded edit','Editing unfolded content persists without moving its folder membership');
  await page.keyboard.press('Escape');await settle();await page.keyboard.press('0');await settle();
  await page.locator('[data-stack="demo-stack"]').last().click({position:{x:70,y:45}});await settle();
  const member=page.locator('[data-stack="demo-stack"]').first(),id=await member.getAttribute('data-id'),before=await member.boundingBox();
  await page.mouse.move(before.x+45,before.y+30);await page.mouse.down();await page.mouse.move(before.x+63,before.y+30,{steps:4});
  const tether=await member.boundingBox();check(Math.abs(tether.x-before.x-18)<1,'Native pre-detach tracking follows the pointer one-to-one');
  check(await member.getAttribute('data-stack')==='demo-stack','Short pull retains Stack membership');
  await page.mouse.up();await settle();const returned=await member.boundingBox();
  check(Math.abs(returned.x-before.x)<1,'Releasing below threshold springs back into the Stack');
  const start=await member.boundingBox();await page.mouse.move(start.x+45,start.y+30);await page.mouse.down();await page.mouse.move(start.x+150,start.y+45,{steps:12});await page.waitForTimeout(810);check(await member.getAttribute('data-stack')==='demo-stack','Waiting without a movement update does not detach');await page.mouse.move(start.x+200,start.y+60,{steps:6});await page.mouse.up();await settle();
  const detached=page.locator(`[data-id="${id}"]`);check(await detached.getAttribute('data-stack')==='','Crossing pull threshold detaches the member');
  check(await page.locator('.pull-placeholder').count()===0,'Pull-out removes its temporary placeholder');
  await page.keyboard.press('Meta+z');await settle();check(await detached.getAttribute('data-stack')==='demo-stack','One undo restores the complete pull-out operation');
  await page.locator('[data-stack="demo-stack"]').last().click({position:{x:70,y:45}});await settle();const large=await detached.boundingBox();await page.mouse.move(large.x+45,large.y+30);await page.mouse.down();await page.mouse.move(large.x+55,large.y+30);await page.mouse.move(large.x+555,large.y+30);await page.mouse.up();await settle();
  check(await detached.getAttribute('data-stack')==='','A displacement above 500 screen points detaches without waiting 800ms');
  check(errors.length===0,'Folder and pull-out scenarios have no browser errors');
  return results;
 }finally{await context.close();}
}
