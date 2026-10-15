export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),p=await c.newPage();
 try{
  await p.goto('http://127.0.0.1:4173/');await p.locator('.item.sticky').first().waitFor();
  const card=p.locator('.item.sticky:not(.folder-pocket)').first(),handle=card.locator('.resize-se');
  await p.mouse.move(5,5);check(!await handle.isVisible(),'No resize handles without hover');
  await card.hover();check(await handle.isVisible(),'Unselected card shows handles on hover');
  await p.waitForTimeout(220);check(await card.locator('.surface').evaluate(n=>Math.abs(Number(getComputedStyle(n).scale)-1.012)<.001),'Canvas card gives a subtle hover enlargement');
  check(await card.locator('.item-body').evaluate(n=>getComputedStyle(n).cursor)==='default','Readonly note text uses the normal cursor');
  check(await handle.evaluate(n=>getComputedStyle(n).cursor)==='nwse-resize','Corner handle uses the resize cursor');
  await card.click();check(!await handle.isVisible(),'Clicking the card hides handles while selected');
  await p.mouse.move(5,5);await card.hover();check(await handle.isVisible(),'Leaving and hovering again restores handles');
  const before=await card.boundingBox(),h=await handle.boundingBox();
  await p.mouse.move(h.x+h.width/2,h.y+h.height/2);await p.mouse.down();await p.mouse.move(h.x+h.width/2+40,h.y+h.height/2+30,{steps:8});await p.mouse.up();
  const after=await card.boundingBox();check(after.width>before.width+20&&after.height>before.height+15,'Hover handle still resizes the card');
  await p.mouse.move(5,5);check(!await handle.isVisible(),'Selected card hides handles when pointer leaves');
  await card.dispatchEvent('dblclick');const body=card.getByRole('textbox',{name:'Sticky text'});
  check(await body.evaluate(n=>getComputedStyle(n).cursor)==='text','Editing note text uses the input cursor');
  await body.press('Escape');await p.waitForFunction(()=>!document.querySelector('.item.sticky [contenteditable=true]'));
  check(await card.locator('.item-body').evaluate(n=>getComputedStyle(n).cursor)==='default','Finishing editing restores the normal cursor');
 }finally{await c.close();}return results;
}
