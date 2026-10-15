export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const context=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}});
 try{
  const page=await context.newPage();await page.goto('http://127.0.0.1:4173');const card=page.locator('.item.sticky').first();await card.waitFor();
  const before=await card.boundingBox();await card.dispatchEvent('dblclick');
  check(await page.locator('#editor').evaluate(n=>!n.open),'Sticky does not open the modal editor');
  const after=await card.boundingBox();check(['x','y','width','height'].every(k=>Math.abs(before[k]-after[k])<1),'Inline editing keeps the sticky card geometry');
  const body=card.getByRole('textbox',{name:'Sticky text'}),title=card.getByRole('textbox',{name:'Sticky title'});
  check(await body.isVisible()&&await title.isVisible(),'Title and body are editable in the card');
  await title.fill('Inline title');check(await card.locator('li[role=checkbox]').count()===3,'Title edits preserve the rendered checklist');
  await card.locator('li[role=checkbox]').first().click({position:{x:3,y:8}});
  check(await body.count()===1,'Sticky remains editable after checkbox interaction');await body.fill('An inline thought');await body.press('End');await body.press('Enter');await body.pressSequentially('Second line');
  check(await page.locator('#editor').evaluate(n=>!n.open),'Typing remains on canvas');
  await page.mouse.click(20,200);await page.waitForTimeout(350);
  check(await card.locator('[contenteditable=true],[contenteditable=plaintext-only]').count()===0,'Clicking outside exits inline editing');
  check((await card.locator('.item-body').innerText()).includes('Second line'),'Inline edits remain in the card');
  await page.reload();await card.waitFor();check(await card.locator('.item-title').innerText()==='Inline title'&&(await card.locator('.item-body').innerText()).includes('Second line'),'Inline title and body persist after reload');
  await card.dispatchEvent('dblclick');await card.getByRole('textbox',{name:'Sticky text'}).press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.item.sticky [contenteditable=true],.item.sticky [contenteditable=plaintext-only]'));check(await card.locator('[contenteditable=true],[contenteditable=plaintext-only]').count()===0,'Escape finishes editing in place');
 }finally{await context.close();}return results;
}
