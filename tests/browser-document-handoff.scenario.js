export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const viewport of [{width:1100,height:780},{width:390,height:844}]){
  const context=await existingPage.context().browser().newContext({viewport});
  try{
   const page=await context.newPage();await page.goto('http://127.0.0.1:4173');
   const card=page.locator('.item.note').first();await card.waitFor();
   await card.dispatchEvent('dblclick');
   await page.waitForFunction(()=>document.querySelector('#editor').style.getPropertyValue('--document-reveal')==='1');
   const scope=await page.locator('.document-paper').evaluate(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
   check(Math.abs(scope.x+scope.width/2-viewport.width/2)<1,'Expanded sheet is horizontally centered '+viewport.width);
   check(scope.y>=-.1&&scope.y+scope.height<=viewport.height+.1,'Expanded sheet stays within viewport height '+viewport.width);
   check(scope.height>scope.width,'Expanded sheet keeps its portrait scope '+viewport.width);
   await page.screenshot({path:'output/playwright/document-scope-'+viewport.width+'.png'});
   // Sample the actual closing frame and the first restored preview frame.
   await page.evaluate(()=>{
    const dialog=document.querySelector('#editor'),close=dialog.close.bind(dialog);
    const glyph=n=>{const text=document.createTreeWalker(n.querySelector('.rich-text'),NodeFilter.SHOW_TEXT).nextNode(),r=document.createRange();r.setStart(text,0);r.setEnd(text,Math.min(5,text.length));const b=r.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height};};
    window.handoffFrames=[];
    dialog.close=function(){window.lastSheetGlyph=glyph(dialog);window.lastSheetBounds=document.querySelector('.document-paper').getBoundingClientRect().toJSON();close();requestAnimationFrame(()=>{
     const source=document.querySelector('.item.note'),sample=()=>{const s=getComputedStyle(source);window.handoffFrames.push({opacity:Number(s.opacity),glyph:glyph(source),radius:parseFloat(getComputedStyle(source.querySelector('.surface')).borderRadius)});};
     sample();requestAnimationFrame(()=>{sample();requestAnimationFrame(()=>sample());});
    });};
   });
   await page.keyboard.press('Escape');await page.waitForFunction(()=>window.handoffFrames.length===3);
   const frames=await page.evaluate(()=>({last:window.lastSheetGlyph,frames:window.handoffFrames}));
   check(frames.frames.every(f=>f.opacity===1),'Preview is fully opaque in every handoff frame '+viewport.width);
   check(frames.frames.every(f=>Math.max(...['x','y','width','height'].map(k=>Math.abs(f.glyph[k]-frames.last[k])))<1),'Text does not jump or resize at the final handoff '+viewport.width);
   await card.dispatchEvent('dblclick');await page.waitForTimeout(35);await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);
   check(await card.evaluate(n=>getComputedStyle(n).opacity==='1'),'Rapid reversal also restores an opaque preview '+viewport.width);
  }finally{await context.close();}
 }
 return results;
}
