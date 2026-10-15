export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
  const c=await existingPage.context().browser().newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.goto('http://127.0.0.1:4173/');const card=p.locator('.item.image:not(.stack-member):not(.folder-pocket)').first();await card.waitFor();
   await card.locator('img').evaluate(img=>img.decode());const id=await card.getAttribute('data-id');
   const first=await card.evaluate(n=>{window.sharedImage=n.querySelector('img');window.sourceCard=n;const before=window.sharedImage.getBoundingClientRect().toJSON();n.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return{before,after:window.sharedImage.getBoundingClientRect().toJSON()};});
   check(['x','y','width','height'].every(k=>Math.abs(first.before[k]-first.after[k])<1),'Image opens from the exact canvas frame '+viewport.width);
   await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');
   check(await p.locator('.image-stage img').evaluate(n=>n===window.sharedImage),'Viewer uses the original image node '+viewport.width);
   const geometry=await p.locator('.image-stage img').evaluate(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,ratio:n.naturalWidth/n.naturalHeight};});
   check(Math.abs(geometry.width/geometry.height-geometry.ratio)<.001&&geometry.x>=0&&geometry.y>=0&&geometry.x+geometry.width<=viewport.width&&geometry.y+geometry.height<=viewport.height,'Full image fits without stretching or cropping '+viewport.width);
   check(await p.locator('.image-dialog').evaluate(n=>getComputedStyle(n,'::backdrop').backgroundColor==='rgb(255, 255, 255)'),'Viewer has the white document-style background '+viewport.width);
   check((await p.locator('.image-info').innerText()).toLowerCase().includes('unknown'),'Missing date is shown as Unknown '+viewport.width);
   check(await p.locator('.image-actions').count()===0&&await p.getByRole('button',{name:/^(Duplicate|Download|Delete) image$/}).count()===0,'Expanded image has no redundant action dock '+viewport.width);
   await p.getByRole('textbox',{name:'Image note'}).fill('A retained image');await p.getByRole('textbox',{name:'Image note'}).pressSequentially(' note');check(await p.getByRole('textbox',{name:'Image note'}).innerText()==='A retained image note','Image note accepts real keyboard input '+viewport.width);
   await p.screenshot({path:'output/playwright/image-presentation-'+viewport.width+'.png'});
   await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);
   check(await card.locator('img').evaluate(n=>n===window.sharedImage&&n.closest('.item')===window.sourceCard),'Closing hands the same image back to the same card '+viewport.width);
   check(await card.evaluate(n=>!n.hasAttribute('data-media-presentation')&&getComputedStyle(n.querySelector('.surface')).visibility==='visible'),'Canvas card is visible immediately after handoff '+viewport.width);
   await card.dispatchEvent('dblclick');await p.waitForTimeout(35);await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);
   check(await card.locator('img').evaluate(n=>n===window.sharedImage),'Rapid reversal preserves image identity '+viewport.width);
   await p.waitForTimeout(1100);await p.reload();const restored=p.locator('[data-id="'+id+'"]');await restored.waitFor();await restored.dispatchEvent('dblclick');
   check(await p.getByRole('textbox',{name:'Image note'}).innerText()==='A retained image note','Image note persists after reload '+viewport.width);
   await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');
   await p.setViewportSize({width:viewport.width===1440?1000:430,height:700});await p.waitForFunction(()=>document.querySelector('.image-dialog').style.getPropertyValue('--presentation-reveal')==='1');
   const r=await p.locator('.image-stage').boundingBox();check(r.y+r.height<=700,'Resize retargets the same image within the visible area '+viewport.width);
   await p.getByRole('button',{name:'Close image',exact:true}).click();await p.waitForFunction(()=>!document.querySelector('.image-dialog').open);
   check(errors.length===0,'No image presentation runtime errors '+viewport.width);
  }catch(e){e.message+='; completed='+JSON.stringify(results)+'; errors='+JSON.stringify(errors)+'; state='+JSON.stringify(await p.locator('.image-dialog').evaluate(n=>({open:n.open,style:n.style.cssText,frame:n.querySelector('.image-stage').style.cssText})));throw e;}finally{await c.close();}
 }
 return results;
}
