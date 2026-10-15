export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),p=await c.newPage();
 try{
  await p.goto('http://127.0.0.1:4173/');const folder=p.locator('.item.folder').first(),stack=p.locator('[data-stack="demo-stack"]').last();await folder.waitFor();
  const settle=()=>p.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
  await settle();await stack.click({position:{x:70,y:45}});await settle();await p.waitForTimeout(250);
  check(await p.locator('.stack-scattered').count()>0,'Other Stack opens');
  check(await folder.evaluate(n=>{const g=n.parentNode;return g.classList.contains('folder-group')&&Math.abs(Number(getComputedStyle(g).opacity)-.12)<.002&&getComputedStyle(n).opacity==='1'&&[...g.querySelectorAll('.folder-pocket')].every(c=>getComputedStyle(c).opacity==='1'&&Number(c.style.zIndex)<Number(n.style.zIndex));}),'Shell and real contents dim as one opaque composited folder');
  await p.screenshot({path:'output/playwright/folder-stack-occlusion.png'});
  await p.keyboard.press('Escape');await settle();
  const open=async()=>{await folder.dispatchEvent('dblclick');await settle();};
  const close=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(55);};
  await open();await close();const other=p.locator('.item.sticky:not(.folder-child):not(.folder-pocket)').first();await other.click({position:{x:40,y:30}});
  check(!await folder.evaluate(n=>n.classList.contains('folder-unfolded')),'Clicking another item during close does not reverse it');
  await settle();await p.waitForFunction(()=>!document.querySelector('#folder-controls'));check(true,'Folder completes closing after clicking another item');
  await open();await close();await p.mouse.click(12,250);await settle();
  check(await p.locator('#folder-controls').count()===0&&!await folder.evaluate(n=>n.classList.contains('folder-unfolded')),'Clicking empty canvas during close keeps the folder closed');
  await open();await close();await stack.click({position:{x:70,y:45}});await settle();
  check(await p.locator('.stack-scattered').count()>0&&await p.locator('#folder-controls').count()===0,'Another Stack can open immediately while the folder finishes closing');
  check(await folder.evaluate(n=>n.parentNode.classList.contains('folder-group')&&getComputedStyle(n).opacity==='1'),'Folder front remains opaque within its dimmed group after interruption');
 }finally{await c.close();}return results;
}
