// Fresh contexts only: never touches the user's current IndexedDB.
export default async function verify(existingPage){
 const results=[],check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 for(const reducedMotion of ['no-preference','reduce']){
  const context=await existingPage.context().browser().newContext({viewport:{width:1440,height:960},reducedMotion});
  try{const page=await context.newPage();await page.goto('http://127.0.0.1:4173');await page.locator('.item.note').first().waitFor();
   const open=()=>page.locator('.item.note').first().dispatchEvent('dblclick');
   const settle=()=>page.waitForFunction(()=>{const r=document.querySelector('#editor').getBoundingClientRect();return Math.abs(r.width-innerWidth)<.2&&Math.abs(r.height-innerHeight)<.2;});
   await open();await settle();check(await page.locator('#rich-editor').isVisible(),'Document opens as full-viewport formatted Markdown ('+reducedMotion+')');
   const original=await page.locator('#rich-editor').innerHTML();
   const markdown='# Retained heading\n\n**bold** and *italic*\n\n<script>window.injected=true</script>\n\n[Safe](https://example.com) [Unsafe](javascript:alert(1))\n\n```js\nconst x = 1;\n```';
   await page.locator('#rich-editor').fill('Unsaved rich edit');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);await open();await settle();
   check(await page.locator('#rich-editor').textContent()==='Unsaved rich edit','Escape retains automatic rich edits');
   await page.locator('#rich-editor').fill('Saved rich edit');await page.locator('#close-editor').click();await page.waitForFunction(()=>!document.querySelector('#editor').open);await open();await settle();
   check(await page.locator('#rich-editor').textContent()==='Saved rich edit','Top close button retains rich edits');
   const roundtrip=await page.evaluate(async markdown=>{const {createRichTextEditor}=await import('/src/text-editor.js');const root=document.createElement('div');document.body.append(root);const editor=createRichTextEditor(root);editor.load(markdown);const unchanged=editor.value()===markdown,safe=!root.querySelector('script');root.querySelector('h1').append(' edited');const changed=editor.value();root.remove();return {unchanged,safe,changed};},markdown);
   check(roundtrip.unchanged&&roundtrip.safe,'Original Markdown preserved and HTML stays inert');
   check(roundtrip.changed.includes('**bold** and *italic*')&&roundtrip.changed.includes('<script>window.injected=true</script>'),'Editing one block preserves other source blocks exactly');
   await page.locator('#rich-editor').click();await page.keyboard.press('ControlOrMeta+End');await page.keyboard.press('Enter');await page.keyboard.type('New paragraph');await page.keyboard.press('Backspace');
   check((await page.locator('#rich-editor').textContent()).includes('New paragrap'),'Enter and Backspace edit directly');
   await page.keyboard.press('ControlOrMeta+z');check((await page.locator('#rich-editor').textContent()).includes('New paragraph'),'Native undo restores edit');await page.keyboard.press('ControlOrMeta+Shift+z');check((await page.locator('#rich-editor').textContent()).includes('New paragrap')&&!(await page.locator('#rich-editor').textContent()).includes('New paragraph'),'Native redo reapplies edit');
   const richChecks=await page.evaluate(async()=>{const {createRichTextEditor}=await import('/src/text-editor.js');const root=document.createElement('div');root.contentEditable='true';document.querySelector('#editor').append(root);const editor=createRichTextEditor(root),checks=[];
    editor.load('literal * [ ] <');root.firstChild.append(' edited');const saved=editor.value();editor.load(saved);checks.push(root.textContent==='literal * [ ] < edited');
    editor.load('- first');root.focus();const selectEnd=()=>{const r=document.createRange();r.selectNodeContents(root.lastChild);r.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);};selectEnd();root.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));checks.push(root.children.length===2&&root.lastChild.dataset.marker==='-');
    root.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));checks.push(!root.lastChild.classList.contains('rich-list-item'));
    editor.load('- first');selectEnd();root.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));root.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true}));checks.push(root.children.length===1);root.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
    editor.load('alpha\n\nbeta\n\n**untouched**');root.focus();const cross=document.createRange();cross.setStart(root.firstChild.firstChild,2);cross.setEnd(root.children[2].firstChild,2);getSelection().removeAllRanges();getSelection().addRange(cross);document.execCommand('delete');checks.push(editor.value().includes('**untouched**')&&!editor.value().includes('alpha'));
    editor.load('bold word');root.focus();const range=document.createRange();range.selectNodeContents(root.firstChild);getSelection().removeAllRanges();getSelection().addRange(range);root.dispatchEvent(new KeyboardEvent('keydown',{key:'b',ctrlKey:true,bubbles:true,cancelable:true}));checks.push(editor.value().includes('**bold word**'));
    const data=new DataTransfer();data.setData('text/plain','<img src=x onerror=alert(1)>');data.setData('text/html','<img src=x onerror=alert(1)>');root.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));checks.push(!root.querySelector('img')&&root.textContent.includes('<img'));editor.load('');root.focus();const pasteRange=document.createRange();pasteRange.selectNodeContents(root);getSelection().removeAllRanges();getSelection().addRange(pasteRange);const rich=new DataTransfer();rich.setData('text/html','<h2 onclick="evil()">Heading</h2><p><strong>bold</strong> <em>italic</em> <u>under</u> <s>strike</s> <strong><em>nested</em></strong> <a href="https://example.com" onclick="evil()">safe</a><a href="javascript:evil()">unsafe</a></p><script>window.injected=true</script><img src="https://invalid.example/pixel" onerror="evil()">');rich.setData('text/plain','Heading bold italic under strike');root.dispatchEvent(new ClipboardEvent('paste',{clipboardData:rich,bubbles:true,cancelable:true}));checks.push(!root.querySelector('script,img,[onclick],[onerror],[href^="javascript:"]')&&!!root.querySelector('strong,b'));const richSaved=editor.value();editor.load(richSaved);checks.push(!!root.querySelector('h2')&&!!root.querySelector('u')&&!!root.querySelector('s')&&!!root.querySelector('strong em')&&!!root.querySelector('a[href^="https:"]'));root.remove();return checks;});
   check(richChecks.every(Boolean),'Literal escapes, list Enter/exit, composition, cross-block delete, bold and safe paste remain correct '+JSON.stringify(richChecks));
   await page.setViewportSize({width:900,height:700});await settle();check(await page.locator('#editor').evaluate(n=>n.getBoundingClientRect().x===0),'Resize retargets full viewport');await page.waitForFunction(()=>{const t=document.querySelector('#edit-title');return t.scrollHeight<=t.clientHeight+1;});check(true,'Long title remains fully visible after resize');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);
   await open();await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);
   check(await page.locator('.editing-source').count()===0,'Rapid close restores source and releases modal');
   await page.locator('.item.note').first().evaluate(n=>{n.style.width='1800px';n.style.height='1200px';});await open();await settle();
   check(await page.locator('#editor .editor-shell').evaluate(n=>Number(getComputedStyle(n).opacity)>.99),'Oversized source card shrinks into fully visible editor');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#editor').open);
  }finally{await context.close();}
 }
 return results;
}
