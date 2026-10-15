export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const context=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),page=await context.newPage();
 const settle=()=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
 try{
  await page.goto('http://127.0.0.1:4173');await page.locator('.stack-badge').waitFor();await settle();
  const sample=await page.locator('.item.folder').evaluate(folder=>{
   folder.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
   const animations=document.getAnimations();animations.forEach(a=>{a.pause();a.currentTime=60;});
   const surface=folder.querySelector('.surface'),lid=folder.querySelector('.folder-lid'),f=lid.getBoundingClientRect(),children=[...document.querySelectorAll('.folder-child')];
   const overlaps=children.map(child=>{const r=child.getBoundingClientRect(),left=Math.max(f.left,r.left),right=Math.min(f.right,r.right),top=Math.max(f.top,r.top),bottom=Math.min(f.bottom,r.bottom);if(right-left<10||bottom-top<10)return null;const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2);return {covered:hit?.closest('.item')===folder,area:(right-left)*(bottom-top)};}).filter(Boolean);
   const m=new DOMMatrix(getComputedStyle(lid).transform),label=folder.querySelector('.folder-label');
   window.__shellAnimations=animations;
   return{overlaps,z:Number(getComputedStyle(folder).zIndex),childZ:children.map(n=>Number(getComputedStyle(n).zIndex)),motion:{angle:Math.atan2(m.m23,m.m22)*180/Math.PI,perspective:m.m34,label:getComputedStyle(label).transform,surface:getComputedStyle(surface).transform}};
  });
  check(sample.overlaps.length>0,'Opening midframe contains real card/front-shell overlap');
  check(sample.overlaps.every(o=>o.covered),'Front shell covers cards at every sampled overlap');
  check(sample.childZ.every(z=>z<sample.z)&&sample.z<2147483647,'Folder and child paint layers are distinct and within CSS integer limits');
  check(sample.motion.angle>0&&sample.motion.angle<20&&sample.motion.perspective<0,'Native lid opens through a real perspective X rotation');
  check(sample.motion.label==='none'&&sample.motion.surface==='none','Folder label and surface remain untransformed while the lid rotates');
  await page.screenshot({path:'output/playwright/folder-shell-midframe.png'});
  await page.evaluate(()=>window.__shellAnimations.forEach(a=>a.play()));await settle();
  const opened=await page.locator('.folder-lid').first().evaluate(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return Math.atan2(m.m23,m.m22)*180/Math.PI;});
  check(Math.abs(opened-20)<.001,'Native lid settles at recovered positive20-degree opening');
  const closeStart=await page.evaluate(()=>{
   const folder=document.querySelector('.item.folder'),lid=folder.querySelector('.folder-lid');
   const original=window.setTimeout;
   window.__lidTimerTrace={scheduled:null,fired:null};
   window.setTimeout=function(fn,delay,...args){if(delay===100){window.__lidTimerTrace.scheduled=performance.now();return original(()=>{window.__lidTimerTrace.fired=performance.now();fn(...args);},delay);}return original(fn,delay,...args);};
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   window.setTimeout=original;
   const m=new DOMMatrix(getComputedStyle(lid).transform);
   return {animations:lid.getAnimations().length,angle:Math.atan2(m.m23,m.m22)*180/Math.PI,scheduled:window.__lidTimerTrace.scheduled};
  });
  check(closeStart.animations===0&&Math.abs(closeStart.angle-20)<.001&&closeStart.scheduled!==null,'Closing leaves lid open while scheduling native100ms delay');
  await page.waitForFunction(()=>window.__lidTimerTrace.fired!==null);
  const closing=await page.evaluate(async()=>{
   const lid=document.querySelector('.folder-lid'),animation=lid.getAnimations()[0];
   animation.pause();animation.currentTime=100;
   const m=new DOMMatrix(getComputedStyle(lid).transform),angle=Math.atan2(m.m23,m.m22)*180/Math.PI;
   const {sampleSpring}=await import('/src/spring.js');
   const expected=sampleSpring(20,0,0,.1,{stiffness:100,damping:2*Math.sqrt(100*.32),mass:.32}).position;
   const elapsed=window.__lidTimerTrace.fired-window.__lidTimerTrace.scheduled;
   animation.finish();return {angle,expected,elapsed};
  });
  check(closing.elapsed>=95,'Lid return starts only after the100ms scheduled delay');
  check(Math.abs(closing.angle-closing.expected)<.001,'Lid return follows native mass0.32 critically damped trajectory');
  await settle();
  const closed=await page.locator('.folder-lid').first().evaluate(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return Math.abs(Math.atan2(m.m23,m.m22));});
  check(closed<.001,'Front lid returns exactly to its resting angle');
  await page.locator('.item.folder').first().evaluate(folder=>folder.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));await settle();
  await page.locator('.item.folder').first().evaluate(folder=>{
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   folder.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  });
  await page.waitForTimeout(150);await settle();
  const reopened=await page.locator('.item.folder').first().evaluate(folder=>{const lid=folder.querySelector('.folder-lid'),m=new DOMMatrix(getComputedStyle(lid).transform);return {angle:Math.atan2(m.m23,m.m22)*180/Math.PI,open:folder.classList.contains('folder-unfolded'),children:document.querySelectorAll('.folder-child').length};});
  check(reopened.open&&reopened.children>0&&Math.abs(reopened.angle-20)<.001,'Reopening during close delay cancels pending lid return and preserves children');
  return results;
 }finally{await context.close();}
}
