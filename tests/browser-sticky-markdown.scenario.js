export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 const c=await existingPage.context().browser().newContext({viewport:{width:1440,height:960}});
 try{
  const p=await c.newPage();await p.goto('http://127.0.0.1:4173/');const card=p.locator('.item.sticky').first();await card.waitFor();await card.dispatchEvent('dblclick');
  await card.evaluate(n=>{window.stickyBody=n._sticky.body;n._sticky.editor.load('## A heading\n\n**bold** and *italic*\n- A bullet\n1. First\n2. Second\n- [ ] A task');n._sticky.body.dispatchEvent(new Event('input',{bubbles:true}));});
  check(await card.locator('h2').count()===2&&await card.locator('strong').count()===1&&await card.locator('em').count()===1,'Sticky renders headings and inline formatting through the document editor');
  check(await card.locator('.rich-list-item').count()===3,'Bullet and numbered lists render within the card');
  await card.locator('.rich-check-item').click({position:{x:3,y:8}});
  check(await card.locator('.rich-check-item').getAttribute('data-check')==='checked','Rendered Markdown checkbox toggles');
  await card.evaluate(n=>{const root=n._sticky.body,block=root.querySelector('h2');block.textContent='#';root.focus();const r=document.createRange();r.selectNodeContents(block);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);});
  await p.keyboard.type(' ');await p.keyboard.type('Live heading');
  check(await card.locator('h1').innerText()==='Live heading','Typing a Markdown heading converts directly in place');
  await card.evaluate(n=>{const root=n._sticky.body,node=root.querySelector('strong');root.focus();const r=document.createRange();r.selectNodeContents(node);getSelection().removeAllRanges();getSelection().addRange(r);});
  await p.keyboard.press('ControlOrMeta+u');check(await card.locator('u').count()===1,'Document formatting shortcut works on sticky text');
  await p.mouse.click(20,200);await p.waitForTimeout(400);
  check(await card.evaluate(n=>n._sticky.body===window.stickyBody),'Ending editing retains the same formatted text surface');
  check(await p.locator('#editor').evaluate(n=>!n.open),'Sticky Markdown never opens a modal');
  await p.reload();await card.waitFor();
  check(await card.locator('h1').innerText()==='Live heading'&&await card.locator('u').count()===1&&await card.locator('.rich-check-item').getAttribute('data-check')==='checked','Markdown formatting and checkbox state survive reload');
 }finally{await c.close();}return results;
}
