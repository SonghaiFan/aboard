// Run this exported function through Playwright CLI run-code with its existing page.
// Every scenario owns a fresh browser context; existing user storage is untouched.
export default async function verify(existingPage) {
  const results = [];
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const scenario = async (options, run) => {
    const context = await existingPage.context().browser().newContext({viewport:{width:1440,height:960}, ...options});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const settle = () => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
    try {
      await page.goto('http://127.0.0.1:4173');
      await page.locator('.stack-badge').waitFor();
      await settle();
      await run(page, settle, context);
      check(errors.length === 0, 'Scenario has no browser runtime errors');
    } finally { await context.close(); }
  };
  await scenario({}, async (page, settle) => {
    const top = page.locator('[data-stack="demo-stack"]').last();
    await top.click({position:{x:75,y:40}});
    await page.waitForTimeout(65);
    const reversal = await page.evaluate(() => {
      const node = document.querySelector('[data-stack="demo-stack"]');
      const before = node.getBoundingClientRect();
      document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
      const after = node.getBoundingClientRect();
      return {same:node === document.querySelector('[data-stack="demo-stack"]'), delta:Math.hypot(after.x-before.x,after.y-before.y)};
    });
    check(reversal.same && reversal.delta < 1, 'Reverse animation starts within 1px of the currently painted frame');
    await settle();
    await top.click({position:{x:75,y:40}}); await settle();
    const member = page.locator('[data-stack="demo-stack"]').first();
    await member.click({position:{x:50,y:35}});
    await page.keyboard.press('Meta+d'); await settle();
    check(await page.locator('[data-stack="demo-stack"]').count() === 2, 'Partial folder grouping leaves the other two Stack members');
    const folder = page.getByRole('article',{name:'folder: Untitled',exact:true});
    await folder.dblclick({position:{x:50,y:40}}); await settle();
    check(await page.locator('.folder-child').count() === 1 && await page.locator('.folder-child').getAttribute('data-stack') === '', 'Moved member is detached inside its folder');
    check(!(await page.locator('body').evaluate(n=>n.classList.contains('stack-open'))), 'Folder navigation clears parent Stack presentation');
    await page.getByRole('button',{name:'Close folder',exact:true}).click(); await settle();
    await page.waitForTimeout(250); await page.reload(); await page.locator('.stack-badge').waitFor(); await settle();
    check(await folder.count() === 1 && await page.locator('[data-stack="demo-stack"]').count() === 2, 'Cross-container Stack edit survives document validation and reload');
  });
  await scenario({}, async (page, settle) => {
    await page.locator('[data-stack="demo-stack"]').last().click({position:{x:75,y:40}}); await settle();
    const member = page.locator('[data-stack="demo-stack"]').first();
    const id = await member.getAttribute('data-id');
    await member.click({position:{x:50,y:35}});
    const before = await member.boundingBox();
    await page.keyboard.press('ArrowRight'); await settle();
    const moved = page.locator(`[data-id="${id}"]`), after = await moved.boundingBox();
    check(await moved.getAttribute('data-stack') === '' && after.x > before.x, 'Arrow movement detaches and visibly moves a scattered member');
    await page.keyboard.press('Meta+z'); await settle();
    await page.locator('[data-stack="demo-stack"]').last().click({position:{x:75,y:40}}); await settle();
    const image = page.locator('[data-stack="demo-stack"]').first();
    await image.evaluate(n=>{window.__previewNode=n;});
    await image.dblclick({position:{x:60,y:50}}); await settle();
    const preview = await page.evaluate(()=>{
      const node=document.querySelector('.previewing'),r=node.getBoundingClientRect();
      return {same:node===window.__previewNode,front:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.item')===node};
    });
    check(preview.same && preview.front, 'Preview retains the image node and paints above its shade, including inside a Stack');
    const count=await page.locator('.item').count();
    await page.keyboard.press('Backspace');
    check(await page.locator('.item').count()===count,'Preview blocks destructive canvas shortcuts');
    await page.screenshot({path:'output/playwright/stack-preview.png'});
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle();
    check(await page.locator('#preview-shade').count()===0 && await page.locator('.previewing').count()===0,'Repeated Escape completes preview cleanup');
  });
  await scenario({},async(page,settle)=>{
    const today=page.getByRole('article',{name:'sticky: Today',exact:true});
    await today.dblclick({position:{x:40,y:20}});
    await today.getByRole('textbox',{name:'Sticky title',exact:true}).fill('Animated editor');
    await today.getByRole('textbox',{name:'Sticky title',exact:true}).press('Escape');
    await page.waitForFunction(()=>!document.querySelector('#editor').open);
    await page.getByRole('heading',{name:'Animated editor',exact:true}).waitFor();check(await page.getByRole('heading',{name:'Animated editor',exact:true}).count()===1,'Inline editor saves on the original canvas item');
    await page.waitForTimeout(250);await page.reload();await settle();
    check(await page.getByRole('article',{name:'sticky: Animated editor',exact:true}).count()===1,'Editor result persists after reload');
  });
  await scenario({viewport:{width:390,height:844},isMobile:true,hasTouch:true},async(page,settle,context)=>{
    const cdp=await context.newCDPSession(page);
    const scale=()=>page.locator('#world').evaluate(n=>new DOMMatrix(getComputedStyle(n).transform).a);
    const before=await scale();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:140,y:100,id:1},{x:240,y:100,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:90,y:100,id:1},{x:290,y:100,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    check((await scale())>before*1.8,'Two-pointer pinch increases camera scale around the touch midpoint');
    await page.keyboard.press('0');await settle();
    await page.keyboard.press('Meta+a');
    const toolbar=await page.locator('#selection-tools').boundingBox();
    check(toolbar.x>=0&&toolbar.x+toolbar.width<=390,'Selection toolbar remains within the narrow viewport');
    await page.screenshot({path:'output/playwright/stack-mobile.png'});
  });
  await scenario({reducedMotion:'reduce'},async(page,settle)=>{
    await page.locator('[data-stack="demo-stack"]').last().click({position:{x:75,y:40}});await settle();
    check(await page.locator('.stack-scattered').count()===3,'Reduced-motion mode preserves Stack behavior');
    check(await page.evaluate(()=>document.getAnimations().length===0),'Reduced-motion mode does not run layout animation');
    await page.screenshot({path:'output/playwright/stack-open.png'});
    await page.keyboard.press('Escape');await settle();
    await page.screenshot({path:'output/playwright/stack-desktop.png'});
  });
  return results;
}
