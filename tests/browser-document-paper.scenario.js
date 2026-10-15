export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const context=await existingPage.context().browser().newContext({viewport:{width:1100,height:780}});
 try{
  const page=await context.newPage();await page.goto('http://127.0.0.1:4173');
  const card=page.locator('.item.note').first();await card.waitFor();
  check(await card.locator('.surface').evaluate(n=>getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).backgroundColor==='rgb(255, 255, 255)'&&parseFloat(getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).borderRadius)>0),'Preview is a white rounded sheet');
  // Hold one real animation frame for reproducible screenshots of both directions.
  await page.evaluate(()=>{window.realRAF=requestAnimationFrame;window.holdDocumentFrame=direction=>{window.requestAnimationFrame=callback=>window.realRAF(time=>{callback(time);const editor=document.querySelector('#editor'),phase=Number(editor.style.getPropertyValue('--document-reveal'));if(editor.open&&phase>.35&&phase<.65&&Boolean(editor.dataset.closing)===(direction==='close')){window.requestAnimationFrame=next=>{window.resumeDocumentFrame=()=>{window.requestAnimationFrame=window.realRAF;window.realRAF(next);};return 0;};window.documentFrameHeld=true;}});};window.holdDocumentFrame('open');});
  const first=await card.evaluate(n=>{const before=n.getBoundingClientRect();n.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));const after=document.querySelector('.document-paper').getBoundingClientRect();return {before:{x:before.x,y:before.y,width:before.width,height:before.height},after:{x:after.x,y:after.y,width:after.width,height:after.height},jump:Math.max(...['x','y','width','height'].map(k=>Math.abs(before[k]-after[k]))),ratio:before.width/before.height};});check(first.jump<1,'Paper starts at the preview card bounds without a jump');
  await page.waitForFunction(()=>window.documentFrameHeld);
  const middle=await page.locator('#editor').evaluate(n=>{const s=getComputedStyle(n.querySelector('.document-paper')),b=getComputedStyle(n,'::backdrop');return {white:s.backgroundColor,radius:parseFloat(s.borderRadius),film:b.backgroundColor,opacity:Number(b.opacity),width:n.querySelector('.document-paper').getBoundingClientRect().width,height:n.querySelector('.document-paper').getBoundingClientRect().height};});
  check(middle.white==='rgb(255, 255, 255)'&&middle.radius>0,'Opening sheet keeps its white fill and rounded corners');
  check(middle.film==='rgb(255, 255, 255)'&&middle.opacity>.35&&middle.opacity<.65,'Canvas whitens independently behind the moving sheet');
  check(Math.abs(middle.width/middle.height-first.ratio)<.01,'Moving portrait sheet preserves the preview proportions');
  check(middle.width<1100,'Intermediate sheet has not snapped to fullscreen');
  await page.screenshot({path:'output/playwright/document-paper-opening.png'});
  await page.evaluate(()=>window.resumeDocumentFrame());
  await page.waitForFunction(()=>document.querySelector('#editor').style.getPropertyValue('--document-reveal')==='1');
  check(await page.locator('#editor').evaluate(n=>getComputedStyle(n,'::backdrop').opacity==='1'&&getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).backgroundColor==='rgb(255, 255, 255)'),'Fullscreen sheet and canvas both settle to white');
  await page.evaluate(()=>{window.openBody=document.querySelector('#rich-editor');window.documentFrameHeld=false;window.holdDocumentFrame('close');});
  await page.keyboard.press('Escape');await page.waitForFunction(()=>window.documentFrameHeld);
  check(await page.locator('#editor').evaluate(n=>Number(getComputedStyle(n,'::backdrop').opacity)<.65&&getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).backgroundColor==='rgb(255, 255, 255)'&&parseFloat(getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).borderRadius)>0),'Closing reveals the canvas while the sheet stays white and rounded');
  await page.screenshot({path:'output/playwright/document-paper-closing.png'});
  await page.evaluate(()=>window.resumeDocumentFrame());await page.waitForFunction(()=>!document.querySelector('#editor').open);
  check(await card.evaluate(n=>n.querySelector('.rich-text')===window.openBody),'Closing returns the actual text to its preview card');
  check(await card.locator('.surface').evaluate(n=>getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).backgroundColor==='rgb(255, 255, 255)'&&parseFloat(getComputedStyle(n.matches('#editor')?n.querySelector('.document-paper'):n).borderRadius)>0),'Settled preview retains its white rounded shell');
  await page.screenshot({path:'output/playwright/document-paper-preview.png'});
  await page.locator('.item.sticky').first().dispatchEvent('dblclick');
  check(await page.locator('.document-paper').evaluate(n=>getComputedStyle(n).display==='none'),'Document paper does not leak into other editors');
 }finally{await context.close();}
 return results;
}
