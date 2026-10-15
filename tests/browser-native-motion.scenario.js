// Verify recovered native motion constants through real browser WAAPI in isolated contexts.
export default async function verify(existingPage){
  const results=[];
  for(const reducedMotion of ['no-preference','reduce']){
    const context=await existingPage.context().browser().newContext({reducedMotion});
    try{
      const page=await context.newPage();await page.goto('http://127.0.0.1:4173');
      results.push(...await page.evaluate(async reduced=>{
        const {animateFolderLid,animateLayout,captureRects,sampleMotion}=await import('/src/motion.js');
        const {sampleSpring}=await import('/src/spring.js');
        const out=[],check=(value,name)=>{if(!value)throw Error(name);out.push(name);};
        const holder=document.createElement('div'),lid=document.createElement('div');
        holder.style.cssText='position:fixed;left:0;top:0;width:100px;height:100px;transform:translate(0px,0px)';
        lid.style.cssText='width:100px;height:100px;transform:perspective(2000px) rotateX(0deg);transform-origin:center bottom';
        holder.append(lid);document.body.append(holder);
        const matrix=()=>new DOMMatrix(getComputedStyle(lid).transform),angle=()=>Math.atan2(matrix().m23,matrix().m22)*180/Math.PI;
        const opening=animateFolderLid(lid,true);
        if(reduced){
          check(lid.getAnimations().length===0&&Math.abs(angle()-20)<.0001,'Reduced motion commits native lid opening immediately');
          await opening;await animateFolderLid(lid,false);
          check(lid.getAnimations().length===0&&Math.abs(angle())<.0001,'Reduced motion commits native lid closing immediately');
          holder.remove();return out;
        }
        check(Math.abs(angle())<.0001,'Native lid first frame retains closed angle');
        const first=lid.getAnimations()[0];first.currentTime=100;
        const expected=sampleSpring(0,20,0,.1,{stiffness:100,damping:10,mass:.64});
        check(Math.abs(angle()-expected.position)<.001,'Native lid uses recovered100/10/0.64 spring');
        const before=Array.from(matrix().toFloat64Array()),speed=sampleMotion(lid).velocity.angle;
        const closing=animateFolderLid(lid,false),after=Array.from(matrix().toFloat64Array());
        check(before.every((v,i)=>Math.abs(v-after[i])<.00001),'Lid reversal preserves complete3D matrix including perspective');
        check(Math.abs(sampleMotion(lid).velocity.angle-speed)<.001,'Lid interruption preserves physical angle velocity');
        lid.getAnimations()[0].finish();await closing;await opening;
        check(Math.abs(angle())<.0001,'Native lid closes at exact zero angle');
        const next=animateFolderLid(lid,true);lid.getAnimations()[0].currentTime=100;
        const zeroed=animateFolderLid(lid,false,{preserveVelocity:false});
        check(sampleMotion(lid).velocity.angle===0,'Native zero-initialVelocity lid path can explicitly discard interruption speed');
        lid.getAnimations()[0].finish();await next;await zeroed;
        lid.style.transform='translate(0px,0px)';
        const nodes=new Map([['child',lid]]),snapshot=captureRects(nodes);lid.style.transform='translate(100px,0px)';
        let resolved=false;
        const move=animateLayout(nodes,snapshot,{spring:(id,node)=>{resolved=id==='child'&&node===lid;return {stiffness:240,damping:20,mass:.8};}});
        const animation=lid.getAnimations()[0];animation.currentTime=100;
        check(resolved&&Math.abs(matrix().e-sampleSpring(0,100,0,.1,{stiffness:240,damping:20,mass:.8}).position)<.001,'Per-item native mass callback drives the correct unfold trajectory');
        const interrupted=captureRects(nodes);lid.style.transform='translate(0px,0px)';
        const back=animateLayout(nodes,interrupted,{spring:{stiffness:400,damping:24,mass:.64},preserveVelocity:false});
        check(sampleMotion(lid).velocity.x===0,'Cancel-pull spring honors native initialVelocity zero');
        lid.getAnimations()[0].finish();await back;await move;
        holder.remove();return out;
      },reducedMotion==='reduce'));
    }finally{await context.close();}
  }
  return results;
}
