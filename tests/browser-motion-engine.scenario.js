// Actual browser/WAAPI geometry assertions in isolated contexts; never clears user storage.
// Exported function can be passed to Playwright CLI run-code.
export default async function verify(existingPage) {
  const results = [];
  for (const reducedMotion of ['no-preference','reduce']) {
    const context = await existingPage.context().browser().newContext({viewport:{width:1440,height:960},reducedMotion});
    try {
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:4173');
      const checks = await page.evaluate(async reduced => {
        const {captureRects,animateLayout,animateCamera,sampleMotion,animateInertia} = await import('/src/motion.js');
        const {sampleSpring} = await import('/src/spring.js');
        const messages = [], check = (condition,message) => {if(!condition)throw new Error(message);messages.push(message);};
        const world = document.createElement('div');
        world.style.cssText='position:fixed;left:0;top:0;transform:translate(0px,0px);transform-origin:0 0;width:1000px;height:800px;pointer-events:none;z-index:99999';
        const node = document.createElement('div');
        node.style.cssText='position:absolute;left:0;top:0;width:100px;height:80px;transform:translate(20px,30px);transform-origin:50% 50%';
        world.append(node);document.body.append(world);
        const nodes = new Map([['test',node]]);
        const x = () => node.getBoundingClientRect().x;
        const before = captureRects(nodes);
        node.style.transform='translate(320px,30px)';
        const first = animateLayout(nodes,before);
        if(reduced){
          check(node.getAnimations().length===0 && Math.abs(x()-320)<.01,'Reduced motion commits layout immediately without animations');
          await first;
          await animateCamera(world,'translate(0px,0px)','translate(60px,0px)');
          check(world.getAnimations().length===0 && Math.abs(x()-380)<.01,'Reduced motion commits camera immediately');
          await animateInertia(node,{velocity:{x:700,y:0},maxDistance:100});
          check(node.getAnimations().length===0 && Math.abs(x()-480)<.01,'Reduced motion commits bounded inertial destination immediately');
          world.remove();return messages;
        }
        check(Math.abs(x()-20)<.1,'Spring first frame retains pre-change painted position within 0.1px');
        const a = node.getAnimations()[0];
        check(a?.effect.getKeyframes().length>20,'Motion runs sampled physical keyframes through actual WAAPI');
        const end = a.effect.getTiming().duration;
        let max=-Infinity;
        for(let t=0;t<end;t+=8){a.currentTime=t;max=Math.max(max,x());}
        check(max>320 && max<335,'Default spring has a bounded overshoot below 5 percent');
        a.currentTime=100;
        const previousX=x(),previousVelocity=sampleMotion(node).velocity.x;
        const reversal = captureRects(nodes);
        node.style.transform='translate(20px,30px)';
        const second=animateLayout(nodes,reversal),b=node.getAnimations()[0];
        check(Math.abs(x()-previousX)<.1,'Interrupted reversal retains actual painted position within 0.1px');
        check(Math.abs(sampleMotion(node).velocity.x-previousVelocity)<.01,'Interrupted reversal retains physical velocity exactly');
        b.currentTime=1;
        const measuredVelocity=(x()-previousX)*1000;
        const expectedIntervalVelocity=(sampleSpring(previousX,20,previousVelocity,.001).position-previousX)*1000;
        check(measuredVelocity>0 && Math.abs(measuredVelocity-expectedIntervalVelocity)<1,'Painted first reversal interval matches physical trajectory within 1px/s');
        b.finish();await second;await first;
        check(Math.abs(x()-20)<.01,'Settled spring reaches exact inline destination');
        const camera=animateCamera(world,'translate(0px,0px)','translate(200px,0px)');
        const c=world.getAnimations()[0];c.currentTime=100;
        const cameraBefore=world.getBoundingClientRect().x,speed=sampleMotion(world).velocity.x;
        const reverseCamera=animateCamera(world,'translate(200px,0px)','translate(0px,0px)');
        check(Math.abs(world.getBoundingClientRect().x-cameraBefore)<.1 && Math.abs(sampleMotion(world).velocity.x-speed)<.01,'Camera reversal preserves position and physical velocity');
        world.getAnimations()[0].finish();await camera;await reverseCamera;
        const releaseStart=x(),release=animateInertia(node,{velocity:{x:7000,y:0},maxDistance:100});
        const inertia=node.getAnimations()[0],inertiaEnd=inertia.effect.getTiming().duration;
        let previous=releaseStart,monotonic=true;
        for(let t=0;t<inertiaEnd;t+=12){inertia.currentTime=t;const current=x();monotonic&&=current>=previous-.01 && current<=releaseStart+100.01;previous=current;}
        check(monotonic,'Inertial release moves monotonically and never exceeds bounded destination');
        inertia.finish();await release;
        check(Math.abs(x()-releaseStart-100)<.01,'Inertial release settles at exact bounded destination');
        const snapshot=captureRects(nodes);node.style.transform='translate(800px,30px)';
        const interrupted=animateLayout(nodes,snapshot);node.getAnimations()[0].cancel();
        check(Object.keys(sampleMotion(node).velocity).length===0,'Externally cancelled animations expose no stale velocity');
        await interrupted;
        world.style.transform='none';node.style.transform='translate(200px,200px)';
        const originMove=animateLayout(nodes,new Map(),{origins:new Map([['test',{left:50,top:60,width:50,height:40}]])});
        const originRect=node.getBoundingClientRect();
        check(Math.abs(originRect.x-50)<.1 && Math.abs(originRect.y-60)<.1 && Math.abs(originRect.width-50)<.1,'New folder child starts at screen origin under an untransformed parent');
        node.getAnimations()[0].finish();await originMove;
        check(Math.abs(x()-200)<.01,'Origin transition settles to final child geometry');
        world.remove();return messages;
      },reducedMotion==='reduce');
      results.push(...checks);
    } finally {await context.close();}
  }
  return results;
}
