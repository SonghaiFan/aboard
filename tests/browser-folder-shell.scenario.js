export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const context=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}}),page=await context.newPage();
 const settle=()=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
 try{
  await page.goto('http://127.0.0.1:4173');await page.locator('.stack-badge').waitFor();await settle();
  const sample=await page.locator('.item.folder').evaluate(folder=>{
   folder.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
   const animations=document.getAnimations();animations.forEach(a=>{a.pause();a.currentTime=60;});
   const surface=folder.querySelector('.surface'),f=surface.getBoundingClientRect(),children=[...document.querySelectorAll('.folder-child')];
   const overlaps=children.map(child=>{const r=child.getBoundingClientRect(),left=Math.max(f.left,r.left),right=Math.min(f.right,r.right),top=Math.max(f.top,r.top),bottom=Math.min(f.bottom,r.bottom);if(right-left<10||bottom-top<10)return null;const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2);return {covered:hit?.closest('.item')===folder,area:(right-left)*(bottom-top)};}).filter(Boolean);
   const m=new DOMMatrix(getComputedStyle(surface).transform);
   window.__shellAnimations=animations;
   return{overlaps,z:Number(getComputedStyle(folder).zIndex),childZ:children.map(n=>Number(getComputedStyle(n).zIndex)),motion:{x:m.a,y:m.d,ty:m.f}};
  });
  check(sample.overlaps.length>0,'Opening midframe contains real card/front-shell overlap');
  check(sample.overlaps.every(o=>o.covered),'Front shell covers cards at every sampled overlap');
  check(sample.childZ.every(z=>z<sample.z)&&sample.z<2147483647,'Folder and child paint layers are distinct and within CSS integer limits');
  check(Math.abs(sample.motion.ty)>.1&&Math.abs(sample.motion.ty)<5&&Math.abs(sample.motion.y-1)<.04,'Front shell responds with subtle displacement and compression');
  await page.screenshot({path:'output/playwright/folder-shell-midframe.png'});
  await page.evaluate(()=>window.__shellAnimations.forEach(a=>a.play()));await settle();
  await page.keyboard.press('Escape');await settle();
  const closed=await page.locator('.item.folder .surface').evaluate(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return Math.abs(m.a-1)+Math.abs(m.d-1)+Math.abs(m.f);});
  check(closed<.001,'Front shell returns exactly to its resting transform');
  return results;
 }finally{await context.close();}
}
