import {createDocumentView} from './document-view.js';
import {createRichTextEditor,createDocumentBodyEditor} from './text-editor.js';
import {folderFanLayout,resizeCard,DOCUMENT_SIZE,createDocument,createItem,screenToWorld,zoomAt,selectedBounds,rectIntersects,validateDocument,History,createStack,unstackItems,translateItems,normalizeStacks,stackScatterLayout,canFileItems,fileItems,nativeFolderDropContains,nativeFolderDropMotionAllows} from './model.js';
import {captureRects,animateLayout,animateCamera,animateFolderLid,createVelocityTracker} from './motion.js';

import {nativeMotionSpring,nativePullShouldDetach} from './spring.js';

const $ = selector => document.querySelector(selector);
const icons = {
  back:'<path d="m13 6-6 6 6 6M7 12h12"/>', select:'<path d="m5 3 14 9-7 1-3 7Z"/>',hand:'<path d="M8 12V5a2 2 0 0 1 4 0v7-8a2 2 0 0 1 4 0v8-5a2 2 0 0 1 4 0v9c0 4-3 6-7 6-3 0-5-2-7-5l-3-5a2 2 0 0 1 3-2l2 2Z"/>',
  sticky:'<path d="M5 3h14v12l-6 6H5Z"/><path d="M13 21v-6h6"/>',note:'<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 8h6M9 12h6M9 16h4"/>',image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m3 17 6-5 4 3 4-5 4 5"/>',video:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3Z"/>',
  webclip:'<path d="m10 14 4-4M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(2 0) scale(.85 1)"/>',folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',layers:'<path d="m12 3 9 5-9 5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',spaces:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v16M4 9h5"/>',settings:'<path d="M4 7h6m4 0h6M4 17h10m4 0h2"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',duplicate:'<rect x="8" y="3" width="12" height="15" rx="2"/><path d="M16 18v3H4V6h4"/>',trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 17v4h16v-4"/>',undo:'<path d="m8 5-5 5 5 5M3 10h10a6 6 0 0 1 0 12"/>',redo:'<path d="m16 5 5 5-5 5m5-5H11a6 6 0 0 0 0 12"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3v.1"/>',corners:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',up:'<path d="M12 19V5m-5 5 5-5 5 5"/>',edit:'<path d="m4 16 12-12 4 4L8 20H4ZM13 7l4 4"/>',external:'<path d="M14 3h7v7m0-7L10 14M10 4H4v16h16v-6"/>'
};
icons.stack='<path d="m12 3 9 5-9 5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>';
icons.unstack='<path d="M3 6h9v6H3zM12 12h9v6h-9zM16 4l4 4m0-4-4 4M4 17l4 4m0-4-4 4"/>';
icons.grid='<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/>';
const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.note}</svg>`;
const el = (tag,attrs={},text) => { const node=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')node.className=v;else node.setAttribute(k,v);}if(text!==undefined)node.textContent=text;return node; };
const button = (label,icon,handler) => { const b=el('button',{'aria-label':label,title:label});b.innerHTML=svg(icon);b.onclick=handler;return b; };
const colors={neutral:'#f7f9f9',yellow:'#f9edab',pink:'#f5d8df',blue:'#d5eafa',mint:'#c7f1e8'};
const viewport=$('#viewport'),world=$('#world'),history=new History();
let doc=createDocument(),folderId=null,selection=new Set(),mode='select',space=false,gesture=null,panelKind=null,editId=null,db=null,saveTimer=null,toastTimer=null,renderFrame=null,dirty=false,revision=0;
const nodes=new Map(),parkedNodes=new Map();
const folderGroups=new Map();
let folderFlight=null,folderFlightToken=0;
const filing=new Map(),folderPocketStyles=new Map();
let stackCamera=null,expandedStack=null,scatter=new Map(),dropCandidate=null,dropSince=0,previewState=null;
const stackMembers=id=>doc.items.filter(i=>i.parentStack===id);
const displayItem=item=>folderFlight?.layout.has(item.id)?{...item,...folderFlight.layout.get(item.id)}:scatter.has(item.id)?{...item,...scatter.get(item.id)}:item;
const selectionWithStacks=()=>{const ids=new Set(selection);for(const item of selected())if(item.parentStack&&item.parentStack!==expandedStack)stackMembers(item.parentStack).forEach(i=>ids.add(i.id));return doc.items.filter(i=>ids.has(i.id));};
const currentCanvas=()=>doc.canvases.find(c=>c.id===doc.currentCanvas);
const currentFolder=()=>doc.items.find(i=>i.id===folderId);
const camera=()=>folderId ? (currentFolder().viewport ||= {x:100,y:100,scale:1}) : currentCanvas().viewport;
const visible=()=>doc.items.filter(i=>i.canvasId===doc.currentCanvas && (i.folderId===folderId||folderFlight&&i.folderId===folderFlight.id||filing.has(i.id)));
const selected=()=>doc.items.filter(i=>selection.has(i.id));
const worldPoint=e=>screenToWorld({x:e.clientX,y:e.clientY},camera());
const center=()=>screenToWorld({x:innerWidth/2,y:innerHeight/2},camera());
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200);}
function checkpoint(){history.push(doc);}
function save(delay=180){revision++;dirty=true;$('#save-state').textContent='Saving…';clearTimeout(saveTimer);saveTimer=setTimeout(persist,delay);}
function persist(){if(!db){$('#save-state').textContent='Not saved — export a backup';return;}try{const savingRevision=revision;const tx=db.transaction('documents','readwrite');tx.objectStore('documents').put(doc,'current');tx.oncomplete=()=>{if(savingRevision===revision){dirty=false;$('#save-state').textContent='Saved on this device';}};tx.onerror=()=>{$('#save-state').textContent='Save failed — export a backup';toast('Browser storage is full. Export your canvas to keep a backup.');};}catch{toast('Could not save. Export a backup from Settings.');}}
function seed(){
 doc=createDocument();doc.canvases[0].title='My space';
 const add=(type,x,y,data)=>{const item=createItem(type,x,y,data);doc.items.push(item);return item;};
 add('image',10,28,{src:'/assets/DebugImage-photo.png',width:300,height:394,radiusKind:0,rotation:-2,zIndex:1});
 add('image',24,37,{src:'/assets/DebugImage-photo.png',width:300,height:394,radiusKind:0,rotation:2,zIndex:2});
 add('image',17,21,{src:'/assets/DebugImage-photo.png',width:300,height:394,radiusKind:0,zIndex:3});
 add('sticky',69,279,{title:'Visual concept',text:'- [ ] A place for loose thoughts\n- [ ] Keep ideas close to the visuals\n- [x] Make room for happy accidents',width:205,height:162,zIndex:4});
 add('sticky',365,-3,{title:'Today',text:'- [ ] Collect things that catch my eye\n- [ ] Put a little order to the chaos\n- [x] Find a home for this idea\n- [ ] Make something just for fun\n- [ ] Keep the good bits together\n\nA thought, a picture, a half-finished plan.\nThere’s room for all of it here.',width:282,height:464,zIndex:5});
 add('sticky',365,486,{title:'Some day',text:'- [ ] Start a tiny collection\n- [ ] Take the scenic route\n- [ ] Make something unexpected',width:282,height:157,zIndex:6});
 add('image',673,-3,{src:'/assets/DebugImage-pernie-paints.png',width:480,height:333,radiusKind:0,zIndex:7});
 add('webclip',792,111,{title:'A little inspiration',url:'https://www.get-spatial.com',src:'/assets/DebugWebClip-sdl.png',width:233,height:239,radiusKind:0,zIndex:8});
 add('note',677,364,{title:'A brief history of graphic design and communication.',text:'Every image belongs to a much longer conversation.\n\nA collection of things seen, remembered and rearranged. The things we keep tell a story about the things we care about.\n\nGood ideas rarely arrive fully formed. They need a place to sit beside other ideas, to bump into them, and become something new.\n\nLeave a little space for that.',...DOCUMENT_SIZE,zIndex:9});
 add('note',867,372,{title:'Spatial organisation for notes, prose, visuals and webclips.',text:'A space for thinking with your eyes.\n\nPull your ideas out of folders and into view. Put a picture next to a sentence. A reminder next to a reference.\n\nLet things find their own place.\n\nDouble-click any note to start writing. Select a few things and make a folder.',...DOCUMENT_SIZE,zIndex:10});
 createStack(doc.items.filter(i=>i.type==='image'&&i.zIndex<4),'demo-stack');
 const folder=add('folder',112,471,{title:'Archived notes\nOctober 2026',width:228,height:176,zIndex:11});
 for(let i=0;i<3;i++)add('sticky',i*250,0,{folderId:folder.id,title:['A small beginning','Worth keeping','A future idea'][i],text:['Everything starts somewhere.','Some things make more sense when you come back to them.','Let this one grow a little.'][i],color:['mint','yellow','pink'][i]});
 fit(false);
}
function applyCamera(){const c=camera();world.style.transform=`translate(${c.x}px,${c.y}px) scale(${c.scale})`;$('#zoom-level').textContent=`${Math.round(c.scale*100)}%`;}
function setCamera(next){Object.assign(camera(),next);applyCamera();save();}
function fit(persistIt=true){const from=getComputedStyle(world).transform;const bounds=selectedBounds(visible().map(displayItem));if(!bounds){Object.assign(camera(),{x:innerWidth/2-120,y:innerHeight/2-100,scale:1});}else{const s=Math.max(.15,Math.min(1.1,(innerWidth-120)/bounds.width,(innerHeight-190)/bounds.height));Object.assign(camera(),{x:(innerWidth-bounds.width*s)/2-bounds.x*s,y:(innerHeight-bounds.height*s)/2-bounds.y*s-5,scale:s});}applyCamera();if(persistIt){animateCamera(world,from,world.style.transform);save();}}
function makeItem(item){
 const node=el('article',{class:'item','data-id':item.id,tabindex:'0','aria-label':`${item.type}: ${item.title || 'Untitled'}`});
 node.addEventListener('pointerleave',()=>node.classList.remove('resize-dismissed'));
 node.addEventListener('pointerdown',e=>{if(!e.target.closest('.handle'))node.classList.add('resize-dismissed');},true);
 const surface=el('div',{class:'surface'});node.append(surface);
 if(item.type==='note'){const content=el('div',{class:'document-content','aria-hidden':'true'}),title=el('textarea',{class:'document-title',rows:'1','aria-label':'Title',tabindex:'-1',readonly:''});let body=el('div',{class:'rich-text','aria-label':'Document text',role:'textbox','aria-multiline':'true',contenteditable:'false',spellcheck:'true'});title.value=item.title;content.append(title,body);surface.append(content);const editor=createDocumentBodyEditor(body),mountedBody=editor.root;body=mountedBody;editor.load(item.text);node._document={content,title,body,editor,text:item.text};body.addEventListener('input',e=>{if(e.isComposing)return;if(body.closest('.document-view'))return;{const current=doc.items.find(i=>i.id===item.id),text=editor.value().slice(0,100000);if(current&&current.text!==text){checkpoint();current.text=text;node._document.text=text;save(1000);render(false);}}});title.addEventListener('input',e=>{title.style.height='auto';title.style.height=title.scrollHeight+'px';});}
 if(item.type==='sticky'){
  const title=el('h2',{class:'item-title'},item.title);let body=el('div',{class:'item-body rich-text',contenteditable:'false',spellcheck:'true'});
  surface.append(title,body);const editor=createRichTextEditor(body);body=editor.root;editor.load(item.text);
  node._sticky={title,body,editor,text:item.text};
  const sync=()=>{
   const current=doc.items.find(i=>i.id===item.id);if(!current)return;
   const nextTitle=title.innerText.slice(0,1000),nextText=editor.value().slice(0,100000);
   if(current.title===nextTitle&&current.text===nextText)return;
   if(!node._stickyEditing||!node._stickyCheckpoint){checkpoint();node._stickyCheckpoint=true;}
   current.title=nextTitle;current.text=nextText;node._sticky.text=nextText;save();
  };
  for(const field of [title,body]){
   field.addEventListener('input',e=>{if(!e.isComposing)sync();});
   field.addEventListener('compositionend',sync);
   field.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();e.target.blur();}else if(field===title&&e.key==='Enter'&&!e.isComposing){e.preventDefault();body.focus();}});
  }
  node.addEventListener('focusout',()=>requestAnimationFrame(()=>{
   if(!node._stickyEditing||node.contains(document.activeElement))return;
   sync();node._stickyEditing=false;
   for(const field of [title,body]){if(field===body)editor.setEditable(false);else field.removeAttribute('contenteditable');field.removeAttribute('role');field.removeAttribute('aria-label');field.removeAttribute('tabindex');}
   const current=doc.items.find(i=>i.id===item.id);if(current){title.textContent=current.title;render(false);}
  }));
 }

 if(item.type==='image'){surface.append(el('img',{src:item.src||'',alt:item.title||'Image',draggable:'false'}));}
 if(item.type==='video'){surface.append(el('video',{src:item.src||'',muted:'',preload:'metadata',playsinline:''}));}
 if(item.type==='webclip'){surface.append(el('div',{class:'clip-title'},item.title||'Web link'));if(item.src)surface.append(el('img',{class:'clip-preview',src:item.src,alt:item.title||'Web reference',draggable:'false'}));else{const placeholder=el('div',{class:'clip-placeholder'});placeholder.innerHTML=svg('webclip');placeholder.append(el('strong',{},item.url ? new URL(item.url).hostname : 'Web link'));surface.append(placeholder);}const footer=el('div',{class:'clip-footer'});footer.innerHTML=svg('external');footer.append(el('span',{},item.url?new URL(item.url).hostname:'Add a link'));surface.append(footer);}
 if(item.type==='folder'){node._folderBack=el('div',{class:'folder-back','aria-hidden':'true'});node._folderBack.innerHTML='<svg viewBox="0 0 240 200" preserveAspectRatio="none"><path d="M1 43 Q1 1 40 1 H57 Q73 1 87 12 L119 34 H206 Q239 34 239 66 V164 Q239 199 205 199 H35 Q1 199 1 164 Z"/></svg>';surface.append(el('div',{class:'folder-lid'}));const count=doc.items.filter(i=>i.folderId===item.id).length;const label=el('div',{class:'folder-label'});label.append(el('div',{class:'folder-count'},`${count} items`),document.createTextNode(item.title));surface.append(label,el('span',{class:'folder-symbol'},'☆'));const open=el('div',{class:'folder-open'});open.innerHTML=svg('up');surface.append(open);}
 node.addEventListener('dblclick',e=>{if(e.target.closest('input,label'))return;e.stopPropagation();openItem(doc.items.find(i=>i.id===item.id));});
 node.addEventListener('focus',()=>{if(!gesture&&!selection.has(item.id)){selection=new Set([item.id]);updateSelection();}});
 return node;
}
function positionNode(item,node){
 const display=displayItem(item);
 node.style.setProperty('--paper-scale',String(item.width/280));if(node._document&&!node._document.content.dataset.open){const width=Math.min(760,innerWidth-44),pad=item.width*26/280,scale=(display.width-pad*2)/width;const view=node._document,titleChanged=view.content.style.width!==width+'px'||view.layoutTitle!==view.title.value;view.content.style.width=width+'px';view.content.style.transform=`translate(${pad}px,${item.height*29/280}px) scale(${scale})`;if(titleChanged){view.title.style.height='auto';view.title.style.height=view.title.scrollHeight+'px';view.layoutTitle=view.title.value;}}
 node.style.left='0';node.style.top='0';node.style.width=`${display.width}px`;node.style.height=`${display.height}px`;
 node.style.transform=`translate3d(${display.x}px,${display.y}px,0) rotate(${display.rotation}deg)`;
 const refolding=folderFlight?.closing&&item.folderId===folderFlight.id,refoldOwner=refolding?doc.items.find(i=>i.id===folderFlight.id):null;
 if(refolding)node.style.transform=folderPocket(item,refoldOwner,!pocketMembers(refoldOwner).some(i=>i.id===item.id));
 node.classList.toggle('folder-refolding',!!refolding);
 const pocketOwner=item.folderId&&item.folderId!==folderId&&item.folderId!==folderFlight?.id&&!filing.has(item.id)?doc.items.find(i=>i.id===item.folderId):null;
 node.classList.toggle('folder-pocket',!!pocketOwner);node.tabIndex=pocketOwner||refolding?-1:0;if(pocketOwner||refolding)node.setAttribute('aria-hidden','true');else node.removeAttribute('aria-hidden');if(pocketOwner){node.style.transform=folderPocket(item,pocketOwner);node.style.pointerEvents='none';}else if(!filing.has(item.id))node.style.pointerEvents='';
 let layer=(node._paintOrder||0)*10;if(pocketOwner)layer=[...filing.values()].some(f=>f.id===pocketOwner.id)?200000:(nodes.get(pocketOwner.id)?._paintOrder||0)*10+1+pocketMembers(pocketOwner).findIndex(i=>i.id===item.id);if(expandedStack&&item.parentStack===expandedStack)layer+=100000;if(folderFlight&&item.folderId===folderFlight.id&&!node.classList.contains('folder-exit-preview'))layer=refolding?200000+pocketMembers(refoldOwner).findIndex(i=>i.id===item.id):layer+200000;if(folderFlight?.id===item.id)layer=300000;if(filing.has(item.id))layer=400000;if([...filing.values()].some(f=>f.id===item.id))layer=500000;if(item.type==='folder'&&layer<100000)layer+=9;node.style.zIndex=String(layer);
 if(node._folderBack){if(!node._folderBack.isConnected)world.append(node._folderBack);Object.assign(node._folderBack.style,{width:node.style.width,height:node.style.height,transform:node.style.transform,zIndex:String(layer>=100000?199990:layer-9),opacity:folderFlight&&!folderFlight.closing&&item.id!==folderFlight.id?'.12':'1'});}
}
function render(animate=true){
 for(const id of folderPocketStyles.keys())if(!doc.items.some(i=>i.id===id&&i.type==='folder'))folderPocketStyles.delete(id);
 let normalized=false;
 for(const item of doc.items)if(item.type==='note'){
  if(item.width!==DOCUMENT_SIZE.width||item.height!==DOCUMENT_SIZE.height||item.rotation!==0){Object.assign(item,DOCUMENT_SIZE,{rotation:0});normalized=true;}
  if(item.color!=='neutral'||item.radiusKind!==1){item.color='neutral';item.radiusKind=1;normalized=true;}
  if(item.stackRestore&&item.stackRestore.rotation!==0){item.stackRestore.rotation=0;normalized=true;}
 }
 if(normalized)save();
 const before=captureRects(nodes);normalizeStacks(doc.items);
 if(folderFlight&&!doc.items.some(i=>i.id===folderFlight.id&&i.folderId===folderId&&i.canvasId===doc.currentCanvas)){folderFlight=null;folderFlightToken++;$('#folder-controls')?.remove();}
 if(expandedStack&&!stackMembers(expandedStack).length)resetStackView();
 scatter=expandedStack?stackScatterLayout(stackMembers(expandedStack)):new Map();
 const shown=visible(),folderOwners=new Set(shown.filter(i=>i.type==='folder'&&i.id!==folderFlight?.id).map(i=>i.id)),pocketChildren=[];for(const id of folderOwners)pocketChildren.push(...pocketMembers(doc.items.find(i=>i.id===id)));const current=[...shown,...pocketChildren.filter(i=>!shown.some(s=>s.id===i.id))],ids=new Set(current.map(i=>i.id));
 for(const [id,node]of nodes){if(!ids.has(id)){nodes.delete(id);node.remove();node._folderBack?.remove();if(doc.items.some(i=>i.id===id))parkedNodes.set(id,node);else{node._document?.editor.destroy();node._sticky?.editor.destroy();}}}
 for(const [id,node] of parkedNodes)if(!doc.items.some(i=>i.id===id)){node._document?.editor.destroy();node._sticky?.editor.destroy();parkedNodes.delete(id);}
 const paintOrder=new Map([...current].sort((a,b)=>a.zIndex-b.zIndex||a.id.localeCompare(b.id)).map((item,index)=>[item.id,index+1]));
 const tops=new Map();for(const item of current)if(item.parentStack){const top=tops.get(item.parentStack);if(!top||item.zIndex>top.zIndex)tops.set(item.parentStack,item);}
 for(const item of current){
  let node=nodes.get(item.id)||parkedNodes.get(item.id);if(node&&!nodes.has(item.id)){parkedNodes.delete(item.id);nodes.set(item.id,node);world.append(node);}const signature=JSON.stringify([item.type,item.title,item.type==='image'?null:item.text,item.src,item.url,item.type==='folder'?doc.items.filter(i=>i.folderId===item.id).length:0]);
  if(!node){node=makeItem(item);nodes.set(item.id,node);world.append(node);}
  else if(node._signature!==signature&&item.type==='note'){if(!($('#editor').open&&editId===item.id)){node._document.title.value=item.title;if(node._document.text!==item.text){node._document.editor.load(item.text);node._document.text=item.text;}}}
  else if(node._signature!==signature&&item.type==='sticky'){if(!node._stickyEditing){node._sticky.title.textContent=item.title;if(node._sticky.text!==item.text){node._sticky.editor.load(item.text);node._sticky.text=item.text;}}}
  else if(node._signature!==signature){const replacement=makeItem(item);if(item.type==='folder'){const lid=node.querySelector('.folder-lid');if(lid)replacement.querySelector('.folder-lid').replaceWith(lid);}node.querySelector('.surface').replaceWith(replacement.querySelector('.surface'));}
  node._paintOrder=paintOrder.get(item.id);node._signature=signature;node.setAttribute('aria-label',`${item.type}: ${item.title||'Untitled'}`);
  node.className=`item ${item.type} ${item.radiusKind===0?'':'soft'} ${item.parentStack?'stack-member':''} ${expandedStack&&item.parentStack===expandedStack?'stack-scattered':''} ${expandedStack&&item.parentStack!==expandedStack?'stack-muted':''}`;
  node.classList.toggle('editing-source',$('#editor').open&&editId===item.id);
  node.classList.toggle('folder-unfolded',folderFlight?.id===item.id&&!folderFlight.closing);
  node.classList.toggle('folder-child',!!folderFlight&&item.folderId===folderFlight.id);
  node.classList.toggle('folder-muted',!!folderFlight&&!folderFlight.closing&&item.folderId!==folderFlight.id&&item.id!==folderFlight.id);
  node.dataset.stack=item.parentStack||'';
  if(item.type==='sticky'||item.type==='note')node.querySelector('.surface').style.background=item.type==='note'?'#fff':colors[item.color]||colors.neutral;
  node.querySelector('.stack-badge')?.remove();
  if(item.parentStack&&tops.get(item.parentStack)===item&&item.parentStack!==expandedStack){const badge=el('span',{class:'stack-badge'},String(stackMembers(item.parentStack).length));badge.innerHTML=svg('stack')+badge.textContent;node.append(badge);}
  positionNode(item,node);
 }
 syncFolderGroups();
 $('#breadcrumb').textContent=folderId?`${currentCanvas().title} / ${currentFolder().title}`:currentCanvas().title;
 document.body.classList.toggle('in-folder',!!folderId);document.body.classList.toggle('stack-open',!!expandedStack);
 $('.empty-space')?.remove();if(!current.length){const empty=el('div',{class:'empty-space'});empty.innerHTML=svg('spaces');empty.append(el('p',{},'Start a note or drop something in'));viewport.append(empty);}
 applyCamera();updateSelection();if(panelKind)renderPanel();
 if(animate)animateLayout(nodes,before);
}
// Composite the shell and its contents before dimming the closed folder.
function syncFolderGroups(){
 const owners=new Set([...nodes].filter(([id])=>doc.items.find(i=>i.id===id)?.type==='folder'&&(folderFlight?.id!==id||folderFlight.closing)).map(([id])=>id));
 for(const [id,group]of folderGroups)if(!owners.has(id)){for(const node of [...group.children])world.append(node);group.remove();folderGroups.delete(id);}
 for(const id of owners){
  const owner=nodes.get(id);let group=folderGroups.get(id);if(!group){group=el('div',{class:'folder-group','data-folder-group':id});folderGroups.set(id,group);world.append(group);}
  group.classList.toggle('muted',owner.classList.contains('stack-muted')||owner.classList.contains('folder-muted'));group.style.zIndex=owner.style.zIndex;
  const children=[...nodes].filter(([key,node])=>doc.items.find(i=>i.id===key)?.folderId===id&&(node.classList.contains('folder-pocket')||node.classList.contains('folder-refolding'))).map(([,node])=>node);
  for(const node of [owner._folderBack,...children,owner].filter(Boolean))if(node.parentNode!==group)group.append(node);
 }
}
function toggleStack(id){
 const closing=expandedStack===id;const from=getComputedStyle(world).transform;
 if(!closing&&!expandedStack)stackCamera={...camera()};expandedStack=closing?null:id;selection.clear();render();
 if(closing&&stackCamera){Object.assign(camera(),stackCamera);stackCamera=null;}
 else if(expandedStack){const bounds=selectedBounds(stackMembers(id).map(displayItem));const c=camera(),scale=Math.min(c.scale,(innerWidth-100)/bounds.width,(innerHeight-180)/bounds.height);const left=bounds.x*scale+c.x,top=bounds.y*scale+c.y;const x=left<50||left+bounds.width*scale>innerWidth-50?(innerWidth-bounds.width*scale)/2-bounds.x*scale:c.x;const y=top<75||top+bounds.height*scale>innerHeight-105?(innerHeight-30-bounds.height*scale)/2-bounds.y*scale:c.y;Object.assign(c,{x,y,scale:Math.max(.15,scale)});}
 applyCamera();animateCamera(world,from,world.style.transform);save();
}
function reactFolderShell(id,opening){
 const node=nodes.get(id),lid=node?.querySelector('.folder-lid');if(!lid)return Promise.resolve();
 clearTimeout(node._lidTimer);node._lidResolve?.();node._lidResolve=null;
 const run=()=>animateFolderLid(lid,opening,{spring:nativeMotionSpring(opening?'lidOpen':'lidClose'),preserveVelocity:false});
 if(opening||matchMedia('(prefers-reduced-motion: reduce)').matches)return run();
 return new Promise(resolve=>{node._lidResolve=resolve;node._lidTimer=setTimeout(()=>{node._lidTimer=null;node._lidResolve=null;resolve(run());},100);});
}
function pocketMembers(folder){return doc.items.filter(i=>i.folderId===folder.id&&!filing.has(i.id)).sort((a,b)=>a.zIndex-b.zIndex||a.id.localeCompare(b.id)).slice(-4);}
function pocketStyle(item,folder){
 let styles=folderPocketStyles.get(folder.id);if(!styles){styles=new Map();folderPocketStyles.set(folder.id,styles);}
 if(!styles.has(item.id))styles.set(item.id,{angle:(Math.random()-.5)*7,x:(Math.random()-.5)*6,lift:8+Math.random()*5});
 return styles.get(item.id);
}
function folderPocket(item,folder,hidden=false){
 const scale=Math.min(folder.width*.88/item.width,(hidden?Math.max(20,folder.height-48):folder.height*.82)/item.height),style=pocketStyle(item,folder);
 return `translate(${folder.x+folder.width/2+style.x-item.width/2}px,${folder.y+(hidden?32:22-style.lift)+item.height*scale/2-item.height/2}px) rotate(${style.angle}deg) scale(${scale})`;
}
function folderLayout(folder){
 return folderFanLayout(folder,doc.items.filter(i=>i.folderId===folder.id));
}
function toggleFolder(id,{restoreCamera=true}={}){
 const folder=doc.items.find(i=>i.id===id);if(!folder)return;
 if(expandedStack){resetStackView(true);render(false);}
 const token=++folderFlightToken,closing=folderFlight?.id===id&&!folderFlight.closing;
 const from=getComputedStyle(world).transform;
 if(closing){
  folderFlight.closing=true;selection.clear();folderPocketStyles.delete(id);
  const children=new Map([...nodes].filter(([key])=>doc.items.find(i=>i.id===key)?.folderId===id)),before=captureRects(children);
  const previews=pocketMembers(folder);
  for(const [key,node]of children){const rank=previews.findIndex(i=>i.id===key);node.style.transform=folderPocket(doc.items.find(i=>i.id===key),folder,rank<0);node.style.zIndex=String(200000+rank);node.classList.add('folder-refolding');node.tabIndex=-1;node.setAttribute('aria-hidden','true');node.style.pointerEvents='none';}
  nodes.get(id)?.classList.remove('folder-unfolded');const lidClosing=reactFolderShell(id,false);document.querySelectorAll('.folder-muted').forEach(n=>n.classList.remove('folder-muted'));
  if(restoreCamera)Object.assign(camera(),folderFlight.camera);applyCamera();const cameraClosing=restoreCamera?animateCamera(world,from,world.style.transform):Promise.resolve();
  Promise.all([lidClosing,cameraClosing,animateLayout(children,before,{spring:()=>nativeMotionSpring('refold'),preserveVelocity:false})]).then(()=>{
   if(token!==folderFlightToken)return;
   for(const node of children.values())node.style.removeProperty('translate');folderFlight=null;$('#folder-controls')?.remove();render(false);save();
  });return;
 }
 const previous=folderFlight,children=doc.items.filter(i=>i.folderId===id);
 folderFlight={id,layout:folderLayout(folder),camera:previous?.id===id?previous.camera:{...camera()},closing:false};
 const before=captureRects(nodes);selection.clear();render(false);
 for(const item of children){const node=nodes.get(item.id);node.style.pointerEvents='';if(!before.has(item.id)){
   const final=node.style.transform;node.style.transform=folderPocket(item,folder);before.set(item.id,captureRects(new Map([[item.id,node]])).get(item.id));node.style.transform=final;
  }}
 const bounds=selectedBounds([folder,...children.map(displayItem)]),c=camera();
 if(bounds){const scale=Math.max(.15,Math.min(c.scale,(innerWidth-100)/bounds.width,(innerHeight-170)/bounds.height));const left=bounds.x*scale+c.x,top=bounds.y*scale+c.y;Object.assign(c,{scale,x:left<50||left+bounds.width*scale>innerWidth-50?innerWidth/2-(bounds.x+bounds.width/2)*scale:c.x,y:top<65||top+bounds.height*scale>innerHeight-105?(innerHeight-30)/2-(bounds.y+bounds.height/2)*scale:c.y});}
 applyCamera();animateLayout(nodes,before,{spring:(key)=>children.some(i=>i.id===key)?nativeMotionSpring('unfold'):{stiffness:400,damping:38},preserveVelocity:false});animateCamera(world,from,world.style.transform);reactFolderShell(id,true);
 $('#folder-controls')?.remove();const controls=el('div',{id:'folder-controls'});controls.append(button('Close folder','back',()=>{if(!folderFlight?.closing)toggleFolder(id);}));document.body.append(controls);save();
}
function resetStackView(restoreCamera=false){if(restoreCamera&&stackCamera)Object.assign(camera(),stackCamera);expandedStack=null;stackCamera=null;scatter=new Map();}
function detachDisplayed(items){for(const item of items){if(scatter.has(item.id))Object.assign(item,scatter.get(item.id));}unstackItems(items,false);normalizeStacks(doc.items);}
function sampledItem(item){const node=nodes.get(item.id),result=structuredClone(displayItem(item));if(node?.getAnimations().length){const style=getComputedStyle(node),matrix=new DOMMatrix(style.transform);Object.assign(result,{x:matrix.e,y:matrix.f,width:parseFloat(style.width),height:parseFloat(style.height),rotation:Math.atan2(matrix.b,matrix.a)*180/Math.PI});}return result;}
function makeStack(){const items=selectionWithStacks();if(items.length<2)return;if(items.some(i=>i.folderId!==items[0].folderId))return toast('Select items from the same collection.');checkpoint();resetStackView();const id=createStack(items);selection=new Set(items.map(i=>i.id));render();save();toast('Stack created · Click to open');}
function unstack(){const groupIds=new Set(selected().map(i=>i.parentStack).filter(Boolean));if(expandedStack)groupIds.add(expandedStack);if(!groupIds.size)return;checkpoint();const members=doc.items.filter(i=>groupIds.has(i.parentStack));for(const item of members){if(scatter.has(item.id))Object.assign(item,scatter.get(item.id));}unstackItems(members,!expandedStack);resetStackView();selection=new Set(members.map(i=>i.id));render();save();}
function arrangeGrid(){const items=selectionWithStacks();if(items.length<2)return;checkpoint();const layout=stackScatterLayout(items);unstackItems(items,false);for(const item of items)Object.assign(item,layout.get(item.id));resetStackView();selection=new Set(items.map(i=>i.id));render();save();}
function updateSelection(){
 for(const [id,node] of nodes){
  const active=selection.has(id),item=doc.items.find(i=>i.id===id);node.classList.toggle('selected',active);node.querySelectorAll('.handle,.rotate-handle').forEach(n=>n.remove());
  if(!item?.parentStack&&['sticky','image'].includes(item?.type)){
   const directions=item.type==='image'?['nw','ne','sw','se']:['nw','ne','sw','se','n','s','w','e'];
   for(const direction of directions)node.append(el('div',{class:`handle resize-${direction}`,'data-resize':direction,'aria-label':`Resize ${direction}`}));
  }
  if(active&&selection.size===1&&!item?.parentStack&&item?.type==='image')node.append(el('div',{class:'rotate-handle','aria-label':'Rotate object'}));
 }
 document.body.classList.toggle('has-selection',selection.size>0);const bar=$('#selection-tools');bar.hidden=selection.size===0&&!expandedStack;bar.replaceChildren();if(!selection.size&&!expandedStack)return;
 if(expandedStack)bar.append(button('Close stack','close',()=>toggleStack(expandedStack)));
 if(selected().some(i=>i.parentStack)||expandedStack)bar.append(button('Unstack (⌘⇧S)','unstack',unstack));
 if(!selection.size)return;
 if(selection.size>1){bar.append(button('Create Stack (⌘S)','stack',makeStack),button('Arrange in grid (⌘G)','grid',arrangeGrid));}
 const hasNotes=selected().some(i=>i.type==='sticky');if(hasNotes)for(const [key,color]of Object.entries(colors)){const b=button(`Color ${key}`,'',()=>{checkpoint();selected().filter(i=>i.type==='sticky').forEach(i=>i.color=key);render();save();});b.replaceChildren();b.className=`swatch ${selected().filter(i=>i.type==='sticky').every(i=>i.color===key)?'active':''}`;b.style.background=color;bar.append(b);}
 if(hasNotes)bar.append(el('span',{class:'separator'}));
 if(selection.size===1)bar.append(button(selected()[0]?.type==='image'?'Edit note':'Edit object','edit',()=>editItem(selected()[0])));
 bar.append(button('Duplicate','duplicate',duplicate));
 if(selected().some(i=>i.type!=='note'))bar.append(button('Round / sharp corners','corners',()=>{checkpoint();selected().filter(i=>i.type!=='note').forEach(i=>i.radiusKind=i.radiusKind===0?1:0);render();save();}));
 if(selection.size>1)bar.append(button('Group in folder','folder',group));
 if(folderId||folderFlight&&selected().some(i=>i.folderId===folderFlight.id))bar.append(button('Move to parent space','up',()=>moveOut()));
 bar.append(button('Delete','trash',remove));
}
function refreshPositions(){if(renderFrame)return;renderFrame=requestAnimationFrame(()=>{renderFrame=null;for(const [id,node]of nodes){const item=doc.items.find(i=>i.id===id);if(item&&!filing.has(id)&&!(folderFlight?.draggingClosure&&item.folderId===folderFlight.id))positionNode(item,node);}applyCamera();});}
function addItem(type,point=center()){
 if(type==='folder'&&folderId)return toast('Folders cannot contain other folders.');
 if(doc.items.length>=2000){toast('This canvas supports up to 2,000 objects.');return;}
 if(type==='webclip'){const url=prompt('Website URL','https://');if(!url)return;let parsed;try{parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error();}catch{toast('Enter a valid http or https URL.');return;}checkpoint();const item=createItem(type,point.x-140,point.y-160,{canvasId:doc.currentCanvas,folderId,url:parsed.href,title:parsed.hostname});doc.items.push(item);selection=new Set([item.id]);render();save();return;}
 checkpoint();const item=createItem(type,point.x-110,point.y-100,{canvasId:doc.currentCanvas,folderId,title:type==='folder'?'Untitled folder':type==='note'?'Untitled':'A new thought',text:type==='folder'?'':'Double-click to make it yours.'});doc.items.push(item);selection=new Set([item.id]);render();save();if(type!=='folder')editItem(item);
}
const documentView=createDocumentView({dialog:$('#editor'),sourceFor:id=>nodes.get(id),prepareSource:(item,node)=>positionNode(item,node),onClosed:()=>{previewState=null;render(false);viewport.focus({preventScroll:true});},onSave:(id,{text,title},first)=>{const item=doc.items.find(i=>i.id===id);if(!item)return;if(first)checkpoint();Object.assign(item,{text,title});if(nodes.get(id)?._document)nodes.get(id)._document.text=text;save(1000);}});
function showDocument(item,{focusBody=false}={}){if(previewState){if(previewState.id===item.id&&focusBody)documentView.focusBody();return;}previewState={id:item.id,type:'document'};documentView.open(item,{focusBody});}
function fitEditorTitle(){const title=$('#edit-title');title.style.height='auto';title.style.height=`${title.scrollHeight}px`;}
const legacyTitle=$('#edit-title');legacyTitle.addEventListener('input',fitEditorTitle);
window.addEventListener('resize',()=>{if($('#editor').open&&!documentView.isOpen)fitEditorTitle();});
// Sticky notes share the document Markdown editor without changing layout.
function editSticky(item){
 const node=nodes.get(item.id);if(!node||node._stickyEditing)return;
 node._stickyEditing=true;node._stickyCheckpoint=false;
 for(const [selector,label] of [['.item-title','Sticky title'],['.item-body','Sticky text']]){
  const field=node.querySelector(selector);if(selector==='.item-body')node._sticky.editor.setEditable(true);else field.contentEditable='plaintext-only';
  field.setAttribute('role','textbox');field.setAttribute('aria-label',label);field.tabIndex=0;
 }
 node._sticky.editor.focus();
}
function editItem(item){if(!item||$('#editor').open)return;if(item.type==='sticky'){editSticky(item);return;}if(['note','image'].includes(item.type)){showDocument(item,{focusBody:true});return;}editId=item.id;$('#editor').classList.remove('document-view','document-editor','image-dialog');$('#editor').setAttribute('aria-label','Edit '+item.type);$('#editor footer span').textContent='Done saves · Esc discards · ⌘ Enter to save';$('#save-editor').textContent='Done';$('#close-editor').setAttribute('aria-label','Close editor without saving');$('#close-editor').title='Discard changes and close';$('#edit-title').value=item.title;$('#edit-text').value=item.type==='webclip'?(item.url||''):item.text;$('#edit-text').hidden=['folder','video'].includes(item.type);$('#rich-editor').hidden=true;$('#editor-kind').textContent=item.type==='webclip'?'Web link · URL':item.type==='folder'?'Folder':'Caption';nodes.get(item.id)?.classList.add('editing-source');$('#editor').showModal();animateEditorFromItem(item.id);$('#edit-title').focus({preventScroll:true});fitEditorTitle();}
function editorOrigin(id){const source=nodes.get(id)?.getBoundingClientRect(),target=$('#editor').getBoundingClientRect();if(!source)return 'none';return `translate(${source.x+source.width/2-target.x-target.width/2}px,${source.y+source.height/2-target.y-target.height/2}px) scale(${source.width/target.width},${source.height/target.height})`;}
function animateEditorFromItem(id){if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('#editor').animate([{transform:editorOrigin(id),opacity:.7},{transform:'none',opacity:1}],{duration:380,easing:'cubic-bezier(.22,.8,.25,1)'});}
function closeEditor(){if(documentView.isOpen)return documentView.close();const editor=$('#editor'),id=editId;if(!editor.open||editor.dataset.closing)return;editor.dataset.closing='true';const complete=()=>{editor.close();delete editor.dataset.closing;nodes.get(id)?.classList.remove('editing-source');viewport.focus({preventScroll:true});};if(matchMedia('(prefers-reduced-motion: reduce)').matches)complete();else{const current=getComputedStyle(editor).transform;editor.getAnimations().forEach(a=>a.cancel());editor.animate([{transform:current,opacity:1},{transform:editorOrigin(id),opacity:0}],{duration:260,easing:'cubic-bezier(.4,0,.8,1)'}).finished.then(complete,complete);}}
function saveEditor(){if(documentView.isOpen)return documentView.close();if($('#editor').dataset.closing)return;const item=doc.items.find(i=>i.id===editId);if(!item)return;let url;if(item.type==='webclip'){try{url=new URL($('#edit-text').value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();}catch{toast('Enter a valid http or https URL.');return;}}checkpoint();item.title=$('#edit-title').value.slice(0,1000);if(url)item.url=url.href;else item.text=$('#edit-text').value.slice(0,100000);closeEditor();render();save();}
function openItem(item){if(!item)return;if(item.parentStack&&item.parentStack!==expandedStack){toggleStack(item.parentStack);return;}if(item.type==='folder'){if(folderFlight?.id!==item.id||folderFlight.closing)toggleFolder(item.id);return;}if(item.type==='webclip'){if(item.url)window.open(item.url,'_blank','noopener,noreferrer');return;}if(item.type==='image'||item.type==='video'){showMedia(item);return;}editItem(item);}
function showMedia(item,{editNote=false}={}){
 if(item.type==='image'){showDocument(item,{focusBody:editNote});return;}
 if(previewState)return;
 const node=nodes.get(item.id);if(!node)return;
 const before=captureRects(new Map([[item.id,node]]));
 previewState={id:item.id,type:'video'};document.body.classList.add('preview-active');
 const shade=el('div',{id:'preview-shade'});shade.onclick=closePreview;viewport.insertBefore(shade,world);
 const controls=el('div',{id:'preview-controls'});const close=button('Close preview','back',closePreview);close.className='round glass';controls.append(close);document.body.append(controls);
 node.classList.add('previewing');
 const ratio=item.width/item.height,w=Math.min(innerWidth-96,(innerHeight-130)*ratio),h=w/ratio,c=camera();
 Object.assign(node.style,{width:`${w/c.scale}px`,height:`${h/c.scale}px`,transform:`translate3d(${((innerWidth-w)/2-c.x)/c.scale}px,${((innerHeight-h)/2-c.y)/c.scale}px,0) rotate(0deg)`});
 if(item.type==='video'){const video=node.querySelector('video');video.controls=true;video.play().catch(()=>{});}
 animateLayout(new Map([[item.id,node]]),before,{duration:440});
}
async function closePreview(){
 if(!previewState||previewState.closing)return;if(previewState.type==='document'){previewState.closing=true;return documentView.close();}previewState.closing=true;const id=previewState.id,node=nodes.get(id),item=doc.items.find(i=>i.id===id);
 if(!node||!item){previewState=null;document.body.classList.remove('preview-active');$('#preview-shade')?.remove();$('#preview-controls')?.remove();return;}
 const before=captureRects(new Map([[id,node]]));positionNode(item,node);
 const video=node.querySelector('video');if(video){video.pause();video.controls=false;}
 $('#preview-controls')?.remove();await animateLayout(new Map([[id,node]]),before,{duration:360});
 node.classList.remove('previewing');$('#preview-shade')?.remove();document.body.classList.remove('preview-active');previewState=null;
}
function descendants(ids){const result=new Set(ids);let changed=true;while(changed){changed=false;for(const i of doc.items)if(i.folderId&&result.has(i.folderId)&&!result.has(i.id)){result.add(i.id);changed=true;}}return result;}
function remove(){if(!selection.size)return;checkpoint();const ids=descendants(selectionWithStacks().map(i=>i.id));doc.items=doc.items.filter(i=>!ids.has(i.id));normalizeStacks(doc.items);selection.clear();render();save();}
function duplicate(){if(!selection.size)return;checkpoint();const ids=descendants(selectionWithStacks().map(i=>i.id)),copies=doc.items.filter(i=>ids.has(i.id)).map(i=>({...structuredClone(displayItem(i)),id:crypto.randomUUID()}));const original=doc.items.filter(i=>ids.has(i.id)),mapping=new Map(original.map((i,n)=>[i.id,copies[n].id]));const stackCopies=new Map();copies.forEach(i=>{if(i.parentStack&&!stackCopies.has(i.parentStack))stackCopies.set(i.parentStack,crypto.randomUUID());});copies.forEach((i,n)=>{if(i.parentStack)i.parentStack=stackCopies.get(i.parentStack);i.folderId=mapping.get(i.folderId)||i.folderId;if(selection.has(original[n].id)){translateItems([i],26,26);}i.zIndex=Date.now()+n;});if(doc.items.length+copies.length>2000){toast('Too many objects to duplicate.');return;}doc.items.push(...copies);selection=new Set([...selection].map(id=>mapping.get(id)));render();save();}
function group(){if(!selection.size)return;if(folderId||selectionWithStacks().some(i=>i.type==='folder'))return toast('Folders cannot contain other folders.');if(doc.items.length>=2000)return toast('Object limit reached.');checkpoint();const items=selectionWithStacks(),ids=new Set(items.map(i=>i.id));const partial=items.filter(i=>i.parentStack&&stackMembers(i.parentStack).some(other=>!ids.has(other.id)));detachDisplayed(partial);const bounds=selectedBounds(items.map(displayItem));for(const item of items)if(folderFlight?.layout.has(item.id))Object.assign(item,displayItem(item));resetStackView();const folder=createItem('folder',0,0,{title:'Untitled',canvasId:doc.currentCanvas,folderId});folder.x=bounds.x+(bounds.width-folder.width)/2;folder.y=bounds.y+(bounds.height-folder.height)/2;items.forEach(i=>{i.folderId=folder.id;});translateItems(items,-folder.x,-folder.y);doc.items.push(folder);selection=new Set([folder.id]);render();save();}
function moveOut(all=false){const container=folderId||folderFlight?.id;if(!container)return;const folder=doc.items.find(i=>i.id===container),moving=(all?doc.items.filter(i=>i.folderId===container):selectionWithStacks().filter(i=>i.folderId===container));if(!moving.length)return;checkpoint();resetStackView();unstackItems(moving,false);moving.forEach((i,index)=>{i.folderId=folder.folderId;i.x=folder.x+folder.width+30+index*28;i.y=folder.y+index*28;});folderId=folder.folderId;folderFlight=null;folderFlightToken++;$('#folder-controls')?.remove();selection=new Set(moving.map(i=>i.id));render();save();}
function restore(direction){const next=history[direction](doc);if(!next)return;for(const id of filing.keys()){const node=nodes.get(id);node?.getAnimations().forEach(a=>a.cancel());if(node)node.style.pointerEvents='';}filing.clear();doc=next;folderFlight=null;folderFlightToken++;$('#folder-controls')?.remove();resetStackView();if(folderId&&!doc.items.some(i=>i.id===folderId))folderId=null;selection.clear();render();save();}
function goBack(){if(folderFlight){if(!folderFlight.closing)toggleFolder(folderFlight.id);return;}if(expandedStack){toggleStack(expandedStack);return;}if(folderId){folderId=currentFolder().folderId;selection.clear();render();}else togglePanel('spaces');}

const pointers=new Map();
let cameraFrame=null;
function stopCameraMotion(){if(cameraFrame){cancelAnimationFrame(cameraFrame);cameraFrame=null;}if(world.getAnimations().length){const matrix=new DOMMatrix(getComputedStyle(world).transform);Object.assign(camera(),{x:matrix.e,y:matrix.f,scale:matrix.a});world.getAnimations().forEach(a=>a.cancel());applyCamera();}}
function clearDrop(){
 const old=doc.items.find(i=>i.id===dropCandidate);dropCandidate=null;dropSince=0;
 document.querySelectorAll('.folder-hover-preview').forEach(n=>{n.classList.remove('folder-hover-preview');n.style.removeProperty('--folder-preview-scale');});
 document.querySelectorAll('.stack-drop-target,.folder-drop-target').forEach(n=>n.classList.remove('stack-drop-target','folder-drop-target'));$('#drop-hint')?.remove();
 if(old?.type==='folder'&&folderFlight?.id!==old.id)reactFolderShell(old.id,false);
}
function trackDrop(point,excluded){
 const moving=doc.items.filter(i=>gesture?.items.some(g=>g.id===i.id));
 const target=visible().filter(i=>!excluded.has(i.id)&&!filing.has(i.id)&&(i.type!=='folder'||canFileItems(moving,i)&&(i.id===dropCandidate||nativeFolderDropMotionAllows(gesture?.screenVelocity?.sample(performance.now())||{x:0,y:0})))).sort((a,b)=>(b.type==='folder')-(a.type==='folder')||b.zIndex-a.zIndex).find(i=>{const r=displayItem(i);if(i.type==='folder'){const frame=selectedBounds([r]);return nativeFolderDropContains({x:point.x,y:-point.y},{...frame,y:-frame.y-frame.height})||(point.x>frame.x+12&&point.x<frame.x+frame.width-12&&point.y>=frame.y-Math.max(30,frame.height*.22)&&point.y<frame.y+frame.height*.45);}return point.x>r.x+r.width*.18&&point.x<r.x+r.width*.82&&point.y>r.y+r.height*.18&&point.y<r.y+r.height*.82;});
 if(target?.id===dropCandidate)return;
 clearDrop();if(!target)return;dropCandidate=target.id;dropSince=performance.now();nodes.get(target.id)?.classList.add(target.type==='folder'?'folder-drop-target':'stack-drop-target');
 if(target.type==='folder'){for(const item of moving){const node=nodes.get(item.id);node?.style.setProperty('--folder-preview-scale',String(Math.min(.72,target.width*.82/item.width,target.height*.85/item.height)));node?.classList.add('folder-hover-preview');}const lid=nodes.get(target.id)?.querySelector('.folder-lid');if(lid)animateFolderLid(lid,true,{angle:24,spring:{stiffness:100,damping:10,mass:.32},preserveVelocity:false});}
 if(target.type!=='folder'){const hint=el('div',{id:'drop-hint'},'Release to stack');document.body.append(hint);}
}
function fileIntoFolder(items,folder){
 if(!canFileItems(items,folder))return false;
 const moving=new Map(items.map(i=>[i.id,nodes.get(i.id)]).filter(([,n])=>n)),owner=doc;
 for(const node of moving.values())if(node.classList.contains('folder-hover-preview')){const surface=node.querySelector('.surface'),scale=new DOMMatrix(getComputedStyle(surface).transform).a;node.style.transform+=` scale(${scale})`;surface.style.transition='none';node.classList.remove('folder-hover-preview');surface.style.transform='none';requestAnimationFrame(()=>{surface.style.removeProperty('transition');surface.style.removeProperty('transform');});}
 const before=captureRects(moving);
 for(const item of items){Object.assign(item,displayItem(item));folderFlight?.layout.delete(item.id);filing.set(item.id,folder);}
 let nextLayer=Math.max(...doc.items.map(i=>i.zIndex))+1;for(const item of [...items].sort((a,b)=>a.zIndex-b.zIndex||a.id.localeCompare(b.id)))item.zIndex=nextLayer++;
 fileItems(items,folder);resetStackView();selection.clear();render(false);
 // Native root/inner-layer transforms are represented by a single CSS transform.
 // AppKit's upward Y and scalar spring velocity use the browser mappings recorded in the report.
 const gathered=[...moving].map(([id,node])=>{
  const item=doc.items.find(i=>i.id===id),one=new Map([[id,node]]),gather=nativeMotionSpring('dropGather');
  const fit=Math.round(Math.min(.96,(folder.height-48)/item.height,(folder.width-24)/item.width)*50)/50;
  const scale=.72*fit,rotation=item.rotation;
  node.style.transform=`translate(${folder.x+folder.width/2-item.width/2}px,${folder.y+folder.height*.05-item.height/2}px) rotate(${rotation}deg) scale(${scale})`;
  node.style.pointerEvents='none';node.style.zIndex='600000';node.dataset.filingPhase='gather';
  animateLayout(one,before,{spring:gather,preserveVelocity:false});
  return {id,node,item,one,scale,rotation,gather};
 });
 // Native's shared counter waits for every first-phase perceptual callback.
 // Local CASpringAnimation probes confirm this duration at all mass-range endpoints.
 const delay=Math.max(...gathered.map(({gather})=>2*Math.PI*Math.sqrt(gather.mass/gather.stiffness)*1000));
 const ready=matchMedia('(prefers-reduced-motion: reduce)').matches?Promise.resolve():new Promise(resolve=>setTimeout(resolve,delay));
 ready.then(()=>Promise.all(gathered.map(async({id,node,item,one,scale,rotation})=>{
  if(doc!==owner||filing.get(id)!==folder||!doc.items.includes(folder))return;
  const current=captureRects(one);
  node.dataset.filingPhase='sink';node.style.zIndex='400000';
  node.style.transform=folderPocket(item,folder);
  await animateLayout(one,current,{spring:nativeMotionSpring('dropSink'),preserveVelocity:false,progressVelocity:2});
 }))).then(()=>{
  for(const [id,node]of moving){if(filing.get(id)===folder){filing.delete(id);node.style.pointerEvents='';delete node.dataset.filingPhase;}}
  if(doc!==owner)return;
  if(folderFlight?.id===folder.id&&!folderFlight.closing)folderFlight.layout=folderLayout(folder);
  render(false);
 });return true;
}
function alignDelta(items,dx,dy,disabled){
 $('#snap-guides')?.remove();if(disabled)return {dx,dy};
 const original=selectedBounds(items),moved={...original,x:original.x+dx,y:original.y+dy},excluded=new Set(items.map(i=>i.id));
 let sx=null,sy=null;const tolerance=5/camera().scale;
 for(const other of visible())if(!excluded.has(other.id)){const r=selectedBounds([displayItem(other)]);for(const edge of [r.x,r.x+r.width/2,r.x+r.width])for(const value of [moved.x,moved.x+moved.width/2,moved.x+moved.width]){const d=edge-value;if(Math.abs(d)<tolerance&&(!sx||Math.abs(d)<Math.abs(sx.d)))sx={d,edge};}for(const edge of [r.y,r.y+r.height/2,r.y+r.height])for(const value of [moved.y,moved.y+moved.height/2,moved.y+moved.height]){const d=edge-value;if(Math.abs(d)<tolerance&&(!sy||Math.abs(d)<Math.abs(sy.d)))sy={d,edge};}}
 if(sx||sy){const guides=el('div',{id:'snap-guides'});if(sx){const line=el('i',{class:'vertical'});line.style.left=`${sx.edge*camera().scale+camera().x}px`;guides.append(line);}if(sy){const line=el('i',{class:'horizontal'});line.style.top=`${sy.edge*camera().scale+camera().y}px`;guides.append(line);}viewport.append(guides);}
 return {dx:dx+(sx?.d||0),dy:dy+(sy?.d||0)};
}
viewport.addEventListener('pointerdown',e=>{
 if(e.button>1||e.target.closest('input,label,[contenteditable="plaintext-only"],[contenteditable="true"]')||previewState||filing.size)return;e.preventDefault();hideMenu();stopCameraMotion();
 if(e.pointerType==='touch'){pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){endGesture();const [a,b]=[...pointers.values()];const middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture={kind:'pinch',distance:Math.hypot(a.x-b.x,a.y-b.y),anchor:screenToWorld(middle,camera()),scale:camera().scale};viewport.setPointerCapture(e.pointerId);return;}}
 const start={x:e.clientX,y:e.clientY},point=worldPoint(e),node=e.target.closest('.item'),item=node&&doc.items.find(i=>i.id===node.dataset.id);
 if(space||mode==='hand'||e.button===1||(e.pointerType==='touch'&&!item)){gesture={kind:'pan',start,camera:{...camera()},last:start,time:performance.now(),velocity:{x:0,y:0}};viewport.classList.add('panning');}
 else if(item){
  if(folderFlight&&!folderFlight.closing&&item.id!==folderFlight.id&&item.folderId!==folderFlight.id){toggleFolder(folderFlight.id);return;}
  if(expandedStack&&item.parentStack!==expandedStack){toggleStack(expandedStack);stopCameraMotion();}
  const clicked=!!item.parentStack&&item.parentStack!==expandedStack?stackMembers(item.parentStack):[item];
  if(e.shiftKey){const remove=clicked.every(i=>selection.has(i.id));clicked.forEach(i=>remove?selection.delete(i.id):selection.add(i.id));}else if(!selection.has(item.id))selection=new Set(clicked.map(i=>i.id));
  const kind=e.target.classList.contains('handle')&&['sticky','image'].includes(item.type)?'resize':e.target.classList.contains('rotate-handle')&&item.type==='image'?'rotate':'move';
  updateSelection();if(!selection.has(item.id))return;
  const items=selectionWithStacks().map(sampledItem);
  gesture={kind,resizeDirection:e.target.dataset.resize||'se',start,point,items,changed:false,folderClick:item.type==='folder'?item.id:null,openStack:item.parentStack&&item.parentStack!==expandedStack?item.parentStack:null,pullOut:!!expandedStack||!!folderFlight&&item.folderId===folderFlight.id,pullFromFolder:folderFlight&&item.folderId===folderFlight.id?folderFlight.id:null,startedAt:performance.now(),velocity:createVelocityTracker(),screenVelocity:createVelocityTracker()};
  if(gesture.pullFromFolder){gesture.folderBounds=selectedBounds([...folderFlight.layout.values(),displayItem(doc.items.find(i=>i.id===folderFlight.id))]);}
  gesture.velocity.add(point.x,point.y,performance.now());gesture.screenVelocity.add(e.clientX,e.clientY,performance.now());
 }else{
  if(folderFlight&&!folderFlight.closing){toggleFolder(folderFlight.id);return;}
  if(expandedStack){toggleStack(expandedStack);return;}
  if(!e.shiftKey)selection.clear();gesture={kind:'marquee',start,point,initial:new Set(selection)};updateSelection();
 }
 (node||viewport).setPointerCapture(e.pointerId);
});
viewport.addEventListener('pointermove',e=>{
 if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(!gesture)return;const dx=e.clientX-gesture.start?.x,dy=e.clientY-gesture.start?.y,g=gesture;
 if(g.kind==='pinch'){if(pointers.size<2)return;const[a,b]=[...pointers.values()],middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};const scale=Math.max(.15,Math.min(3,g.scale*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,g.distance)));Object.assign(camera(),{scale,x:middle.x-g.anchor.x*scale,y:middle.y-g.anchor.y*scale});applyCamera();return;}
 if(g.kind==='pan'){const now=performance.now(),dt=Math.max(8,now-g.time);g.velocity={x:(e.clientX-g.last.x)/dt,y:(e.clientY-g.last.y)/dt};g.time=now;g.last={x:e.clientX,y:e.clientY};Object.assign(camera(),{x:g.camera.x+dx,y:g.camera.y+dy});refreshPositions();return;}
 const p=worldPoint(e);g.screenVelocity?.add(e.clientX,e.clientY,performance.now());if(g.velocity)g.velocity.add(p.x,p.y,performance.now());
 if(g.kind==='marquee'){const box={x:Math.min(g.point.x,p.x),y:Math.min(g.point.y,p.y),width:Math.abs(p.x-g.point.x),height:Math.abs(p.y-g.point.y)};selection=new Set(g.initial);for(const item of visible())if(rectIntersects(selectedBounds([displayItem(item)]),box)){selection.add(item.id);if(item.parentStack)stackMembers(item.parentStack).forEach(i=>selection.add(i.id));}const m=$('#marquee');m.hidden=false;Object.assign(m.style,{left:`${Math.min(g.start.x,e.clientX)}px`,top:`${Math.min(g.start.y,e.clientY)}px`,width:`${Math.abs(dx)}px`,height:`${Math.abs(dy)}px`});updateSelection();return;}
 if(g.pullFromFolder&&g.kind==='move'&&folderFlight?.id===g.pullFromFolder&&!folderFlight.closing){
  if(!g.changed){if(Math.hypot(dx,dy)<4)return;checkpoint();g.changed=true;for(const old of g.items)nodes.get(old.id)?.getAnimations().forEach(a=>a.cancel());}
  const bounds=g.folderBounds,margin=40/camera().scale;
  const anchor=g.items[0],cx=anchor.x+anchor.width/2+dx/camera().scale,cy=anchor.y+anchor.height/2+dy/camera().scale;
  g.folderExit=cx<bounds.x-margin||cx>bounds.x+bounds.width+margin||cy<bounds.y-margin||cy>bounds.y+bounds.height+margin;
  for(const old of g.items){folderFlight.layout.set(old.id,{...old,x:old.x+dx/camera().scale,y:old.y+dy/camera().scale});nodes.get(old.id)?.classList.toggle('folder-exit-preview',g.folderExit);}
  refreshPositions();return;
 }
 if(!g.changed){
  const distance=Math.hypot(dx,dy);if(distance<4)return;
  if(g.pullOut&&g.kind==='move'){
   if(!g.tethered){g.tethered=true;g.pullStartedAt=performance.now();for(const old of g.items){const placeholder=el('div',{class:'pull-placeholder'});Object.assign(placeholder.style,{left:`${old.x}px`,top:`${old.y}px`,width:`${old.width}px`,height:`${old.height}px`});world.append(placeholder);nodes.get(old.id)?.classList.add('pull-tether');}}
   if(!nativePullShouldDetach(performance.now()-g.pullStartedAt,dx/camera().scale,dy/camera().scale,camera().scale)){
    for(const old of g.items){const node=nodes.get(old.id);node.getAnimations().forEach(a=>a.cancel());node.style.transform=`translate(${old.x+dx/camera().scale}px,${old.y+dy/camera().scale}px) rotate(${old.rotation}deg)`;}return;
   }
  }
  checkpoint();g.changed=true;
  if(g.kind==='move'&&folderFlight?.id===g.folderClick&&!folderFlight.closing){g.closingFolder=true;toggleFolder(g.folderClick,{restoreCamera:false});folderFlight.draggingClosure=true;}
  for(const old of g.items){
   if(!g.pullOut)nodes.get(old.id)?.getAnimations().forEach(a=>a.cancel());
   if(g.pullOut){const item=doc.items.find(i=>i.id===old.id);Object.assign(item,{x:old.x,y:old.y,rotation:old.rotation,parentStack:null});if(g.pullFromFolder)item.folderId=folderId;delete item.stackRestore;scatter.delete(item.id);folderFlight?.layout.delete(item.id);old.parentStack=null;delete old.stackRestore;}
  }
  if(g.pullOut){normalizeStacks(doc.items);updateSelection();}
 }
 if(g.closingFolder&&folderFlight?.closing){for(const [id,node]of nodes)if(doc.items.find(i=>i.id===id)?.folderId===g.folderClick)node.style.translate=`${dx/camera().scale}px ${dy/camera().scale}px`;}
 const delta=g.kind==='move'?alignDelta(g.items,dx/camera().scale,dy/camera().scale,e.altKey||g.openStack):null;
 for(const old of g.items){const item=doc.items.find(i=>i.id===old.id);if(!item)continue;
  if(g.kind==='move'){item.x=old.x;item.y=old.y;if(old.stackRestore)item.stackRestore={...old.stackRestore};translateItems([item],delta.dx,delta.dy);if(e.shiftKey){item.x=Math.round(item.x/10)*10;item.y=Math.round(item.y/10)*10;}}
  else if(g.kind==='resize'&&['sticky','image'].includes(item.type)){
   const rad=old.rotation*Math.PI/180,
    localDx=(dx*Math.cos(rad)+dy*Math.sin(rad))/camera().scale,
    localDy=(-dx*Math.sin(rad)+dy*Math.cos(rad))/camera().scale;
   Object.assign(item,resizeCard(old,g.resizeDirection,localDx,localDy,item.type==='image'||e.shiftKey&&g.resizeDirection.length===2));
  }
  else if(g.kind==='rotate'&&item.type==='image'){const cx=old.x+old.width/2,cy=old.y+old.height/2;item.rotation=old.rotation+(Math.atan2(p.y-cy,p.x-cx)-Math.atan2(g.point.y-cy,g.point.x-cx))*180/Math.PI;if(e.shiftKey)item.rotation=Math.round(item.rotation/15)*15;}
 }
 if(g.kind==='move')trackDrop(p,new Set([...g.items.map(i=>i.id),...visible().filter(i=>i.folderId!==doc.items.find(j=>j.id===g.items[0].id)?.folderId).map(i=>i.id)]));
 refreshPositions();
});
function endGesture(e){
 if(e)pointers.delete(e.pointerId);if(!gesture)return;const g=gesture;gesture=null;
 if(g.pullFromFolder&&g.kind==='move'&&g.changed&&folderFlight?.id===g.pullFromFolder&&!folderFlight.closing){
  const moving=new Map([...folderFlight.layout.keys()].map(id=>[id,nodes.get(id)])),before=captureRects(moving),folder=doc.items.find(i=>i.id===g.pullFromFolder);
  for(const old of g.items){const item=doc.items.find(i=>i.id===old.id),pose=folderFlight.layout.get(old.id);nodes.get(old.id)?.classList.remove('folder-exit-preview');if(e?.type==='pointerup'&&g.folderExit){Object.assign(item,{x:pose.x,y:pose.y,rotation:pose.rotation,folderId:folder.folderId,parentStack:null});delete item.stackRestore;folderFlight.layout.delete(old.id);}else folderFlight.layout.set(old.id,old);}
  if(e?.type==='pointerup'&&g.folderExit)folderFlight.layout=folderLayout(folder);
  normalizeStacks(doc.items);render(false);animateLayout(moving,before,{spring:id=>nativeMotionSpring(g.items.some(i=>i.id===id)?'pullReturn':'unfold'),preserveVelocity:false});save();return;
 }
 if(e?.type==='pointerup'&&g.changed&&g.kind==='move'&&dropCandidate){const target=doc.items.find(i=>i.id===dropCandidate);if(target?.type==='folder'){fileIntoFolder(doc.items.filter(i=>g.items.some(old=>old.id===i.id)),target);}else if(target&&performance.now()-dropSince>180){const ids=new Set(g.items.map(i=>i.id));(target.parentStack?stackMembers(target.parentStack):[target]).forEach(i=>ids.add(i.id));const members=doc.items.filter(i=>ids.has(i.id));if(members.every(i=>i.folderId===members[0].folderId)){createStack(members,target.parentStack||undefined);resetStackView();selection=new Set(members.map(i=>i.id));}}}
 clearDrop();document.querySelectorAll('.pull-placeholder').forEach(n=>n.remove());document.querySelectorAll('.pull-tether').forEach(n=>n.classList.remove('pull-tether'));$('#snap-guides')?.remove();viewport.classList.remove('panning');$('#marquee').hidden=true;
 if(g.changed){normalizeStacks(doc.items);if(!filing.size&&!(g.closingFolder&&folderFlight?.closing))render();save();}
 else if(g.tethered){const returning=new Map(g.items.map(i=>[i.id,nodes.get(i.id)])),before=captureRects(returning);render(false);animateLayout(returning,before,{spring:()=>nativeMotionSpring('pullReturn'),preserveVelocity:false});}
 else if(e?.type==='pointerup'&&g.folderClick&&!e?.shiftKey&&e?.detail!==2)toggleFolder(g.folderClick);
 else if(e?.type==='pointerup'&&g.openStack&&!e?.shiftKey)toggleStack(g.openStack);
 if(g.kind==='pan'||g.kind==='pinch')save();
}
viewport.addEventListener('pointerup',endGesture);
viewport.addEventListener('pointercancel',e=>{clearDrop();endGesture(e);});
viewport.addEventListener('dblclick',e=>{if(!e.target.closest('.item')&&!space&&mode!=='hand'&&!previewState)addItem('sticky',worldPoint(e));});
viewport.addEventListener('wheel',e=>{if(previewState)return;e.preventDefault();stopCameraMotion();if(e.ctrlKey||e.metaKey)setCamera(zoomAt(camera(),{x:e.clientX,y:e.clientY},camera().scale*Math.exp(-e.deltaY*.008)));else setCamera({...camera(),x:camera().x-e.deltaX,y:camera().y-e.deltaY});},{passive:false});
function setMode(value){mode=value;viewport.classList.toggle('hand',mode==='hand'||space);document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===mode));}

function hideMenu(){$('#menu').hidden=true;}
function showMenu(x,y,entries){const menu=$('#menu');menu.replaceChildren();for(const entry of entries){if(!entry){menu.append(el('hr'));continue;}const [label,icon,action]=entry;const b=button(label,icon,()=>{hideMenu();action();});b.append(el('span',{},label));menu.append(b);}menu.hidden=false;menu.style.left=`${Math.max(12,Math.min(x,innerWidth-menu.offsetWidth-12))}px`;menu.style.top=`${Math.max(12,Math.min(y,innerHeight-menu.offsetHeight-12))}px`;}
const addMenu=(x,y)=>showMenu(x,y,[['Sticky note','sticky',()=>addItem('sticky')],['Document','note',()=>addItem('note')],['Images / video / text','image',()=>$('#media-input').click()],['Web link','webclip',()=>addItem('webclip')],['Folder','folder',()=>addItem('folder')]]);
viewport.oncontextmenu=e=>{e.preventDefault();if(previewState)return;const node=e.target.closest('.item');if(node){if(!selection.has(node.dataset.id)){const item=doc.items.find(i=>i.id===node.dataset.id);selection=new Set((item.parentStack&&item.parentStack!==expandedStack?stackMembers(item.parentStack):[item]).map(i=>i.id));}updateSelection();showMenu(e.clientX,e.clientY,[['Open','external',()=>openItem(selected()[0])],['Edit','edit',()=>editItem(selected()[0])],['Create Stack','stack',makeStack],['Unstack','unstack',unstack],['Arrange in grid','grid',arrangeGrid],['Duplicate','duplicate',duplicate],['Bring to front','up',()=>{checkpoint();selected().forEach(i=>i.zIndex=Date.now());render();save();}],['Delete','trash',remove]]);}else addMenu(e.clientX,e.clientY);};
document.addEventListener('pointerdown',e=>{const active=document.activeElement,sticky=active?.closest('.item.sticky');if(sticky?._stickyEditing&&!sticky.contains(e.target))active.blur();if(!e.target.closest('#menu,#add,#settings'))hideMenu();});
function togglePanel(kind){panelKind=panelKind===kind?null:kind;$('#panel').hidden=!panelKind;if(panelKind)renderPanel();}
function renderPanel(){const panel=$('#panel'),query=panel.querySelector('input')?.value||'';panel.replaceChildren();panel.hidden=false;const header=el('header');header.append(el('span',{},panelKind==='spaces'?'Spaces':panelKind==='search'?'Find something':'On this canvas'),button('Close panel','close',()=>togglePanel(panelKind)));panel.append(header);
 if(panelKind==='search'){const input=el('input',{type:'search',placeholder:'Search your spaces…','aria-label':'Search your spaces'});input.value=query;panel.append(input);const results=el('div');panel.append(results);const search=()=>{results.replaceChildren();const term=input.value.trim().toLowerCase();const matches=term?doc.items.filter(i=>(i.title+' '+i.text).toLowerCase().includes(term)).slice(0,100):[];for(const item of matches)results.append(itemRow(item,true));if(!matches.length)results.append(el('p',{class:'panel-empty'},term?'No matching notes or objects.':'A title, a sentence, a half-remembered thought.'));};input.oninput=search;search();return;}
 if(panelKind==='spaces'){for(const canvas of doc.canvases){const b=button(canvas.title,'spaces',()=>{resetStackView(true);doc.currentCanvas=canvas.id;folderId=null;selection.clear();render();save();});b.className=`row ${canvas.id===doc.currentCanvas?'active':''}`;b.append(el('span',{class:'row-title'},canvas.title));panel.append(b);}const add=button('New space','plus',()=>{if(doc.canvases.length>=100)return toast('Up to 100 spaces are supported.');const title=prompt('Name your space','Untitled space');if(title===null)return;checkpoint();const canvas={id:crypto.randomUUID(),title:title.slice(0,1000)||'Untitled space',icon:'◈',viewport:{x:innerWidth/2-110,y:innerHeight/2-100,scale:1}};doc.canvases.push(canvas);resetStackView(true);doc.currentCanvas=canvas.id;folderId=null;selection.clear();render();save();});add.className='row';add.append(el('span',{},'New space'));panel.append(add,el('p',{class:'panel-foot'},'Saved locally in this browser.'));}
 else{for(const item of visible().sort((a,b)=>b.zIndex-a.zIndex))panel.append(itemRow(item));if(!visible().length)panel.append(el('p',{class:'panel-empty'},'Nothing here yet. Add your first thought.'));}}
function itemRow(item,search=false){const b=button(item.title||item.type,item.type,()=>{if(search){resetStackView(true);doc.currentCanvas=item.canvasId;folderId=item.folderId;}selection=new Set([item.id]);const c=camera();c.x=innerWidth/2-(item.x+item.width/2)*c.scale;c.y=innerHeight/2-(item.y+item.height/2)*c.scale;render();nodes.get(item.id)?.classList.add('focused');save();});b.className='row';b.append(el('span',{class:'row-title'},item.title||item.type));return b;}

async function importMedia(files,point=center()){
 const loaded=[];let offset=0;for(const file of files){if(doc.items.length+loaded.length>=2000){toast('Object limit reached.');break;}if(file.size>15*1024*1024){toast(`${file.name}: use a file under 15 MB.`);continue;}
 const base={canvasId:doc.currentCanvas,folderId,title:file.name.slice(0,1000)};try{let item;if(/\.(txt|md)$/i.test(file.name)){item=createItem('note',point.x+offset,point.y+offset,{...base,text:(await file.text()).slice(0,100000)});}else if(/^image\/(png|jpeg|gif|webp)$/.test(file.type)||/^video\/(mp4|webm)$/.test(file.type)){const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});const isImage=file.type.startsWith('image/');item=createItem(isImage?'image':'video',point.x+offset,point.y+offset,{...base,src,radiusKind:0});if(isImage){const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=src;});item.width=320;item.height=Math.max(70,Math.min(2000,320*image.naturalHeight/image.naturalWidth));}}else{toast(`Unsupported format: ${file.name}`);continue;}loaded.push(item);offset+=35;}catch{toast(`Could not read ${file.name}`);}}
 if(loaded.length){if(doc.items.length+loaded.length>2000)return toast('Object limit reached.');if(!doc.canvases.some(c=>c.id===loaded[0].canvasId)||loaded[0].folderId&&!doc.items.some(i=>i.id===loaded[0].folderId))return toast('Import destination changed. Please try again.');checkpoint();doc.items.push(...loaded);selection=new Set(loaded.map(i=>i.id));render();save();toast(`Added ${loaded.length} ${loaded.length===1?'item':'items'}`);}
}
viewport.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';});
viewport.addEventListener('drop',e=>{e.preventDefault();if(previewState)return;if(e.dataTransfer.files.length)importMedia([...e.dataTransfer.files],worldPoint(e));else{const text=e.dataTransfer.getData('text/plain');if(text){if(doc.items.length>=2000)return toast('Object limit reached.');checkpoint();const p=worldPoint(e),item=createItem('sticky',p.x,p.y,{canvasId:doc.currentCanvas,folderId,text:text.slice(0,100000),title:'Dropped text'});doc.items.push(item);selection=new Set([item.id]);render();save();}}});
document.addEventListener('paste',e=>{if(previewState||editable(e.target)||$('dialog[open]'))return;const files=[...e.clipboardData.files];if(files.length){e.preventDefault();importMedia(files);return;}const text=e.clipboardData.getData('text/plain');if(text){e.preventDefault();if(doc.items.length>=2000)return toast('Object limit reached.');checkpoint();const p=center(),item=createItem('sticky',p.x-110,p.y-100,{canvasId:doc.currentCanvas,folderId,title:'Pasted thought',text:text.slice(0,100000)});doc.items.push(item);selection=new Set([item.id]);render();save();}});
function exportDocument(){const blob=new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a',{href:url,download:'spatial-canvas.json'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Canvas backup exported.');}
$('#document-input').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const next=validateDocument(JSON.parse(await file.text()));checkpoint();cancelFiling();doc=next;folderFlight=null;folderFlightToken++;$('#folder-controls')?.remove();resetStackView();folderId=null;selection.clear();render();save();toast('Canvas imported. Undo restores the previous canvas.');}catch(error){toast(error.message||'Could not import this backup.');}e.target.value='';};
$('#media-input').onchange=e=>{importMedia([...e.target.files]);e.target.value='';};
function editable(target){return target instanceof HTMLElement && !!target.closest('input,textarea,[contenteditable]');}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(previewState){closePreview();return;}if($('dialog[open]'))return;if(folderFlight){if(!folderFlight.closing)toggleFolder(folderFlight.id);return;}if(expandedStack){toggleStack(expandedStack);return;}hideMenu();if(!$('dialog[open]')){selection.clear();updateSelection();panelKind=null;$('#panel').hidden=true;}return;}
 if(previewState){if(previewState.type==='video')e.preventDefault();return;}
 if($('dialog[open]')){if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&$('#editor').open){e.preventDefault();saveEditor();}return;}
 if(editable(e.target))return;const mod=e.metaKey||e.ctrlKey,k=e.key.toLowerCase();
 if(mod&&['z','a','d','s','g','n','e'].includes(k)){e.preventDefault();if(k==='z')restore(e.shiftKey?'redo':'undo');if(k==='a'){selection=new Set(visible().map(i=>i.id));updateSelection();}if(k==='d'){if(e.shiftKey&&(folderId||folderFlight))moveOut(true);else if(selection.size)group();else addItem('folder');}if(k==='s')e.shiftKey?unstack():makeStack();if(k==='g')arrangeGrid();if(k==='n')addItem(e.shiftKey?'sticky':'note');if(k==='e'&&e.shiftKey)exportDocument();return;}
 if(e.code==='Space'){e.preventDefault();space=true;viewport.classList.add('hand');return;}
 if(['Backspace','Delete'].includes(e.key)){e.preventDefault();remove();return;}
 if(e.key==='Enter'&&selection.size===1){openItem(selected()[0]);return;}
 if(e.key.startsWith('Arrow')&&selection.size){e.preventDefault();if(!e.repeat)checkpoint();const n=e.shiftKey?10:1,items=selectionWithStacks();if(expandedStack)detachDisplayed(items);if(folderFlight){for(const item of items)if(item.folderId===folderFlight.id){Object.assign(item,displayItem(item));item.folderId=folderId;folderFlight.layout.delete(item.id);}unstackItems(items,false);}translateItems(items,k==='arrowleft'?-n:k==='arrowright'?n:0,k==='arrowup'?-n:k==='arrowdown'?n:0);render(false);save();return;}
 if(mod||e.altKey)return;
 if(k==='v'||k==='h')setMode(k==='v'?'select':'hand');else if(k==='s')addItem('sticky');else if(k==='n')addItem('note');else if(k==='l')addItem('webclip');else if(k==='f')addItem('folder');else if(k==='0')fit();else if(k==='+'||k==='=')zoom(1.15);else if(k==='-')zoom(1/1.15);else if(k==='/'){e.preventDefault();if(panelKind!=='search')togglePanel('search');$('#panel input')?.focus();}else if(k==='?')$('#help').showModal();
});
document.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;viewport.classList.toggle('hand',mode==='hand');}});
window.addEventListener('blur',()=>{space=false;endGesture();setMode(mode);});
window.addEventListener('beforeunload',e=>{if(dirty){persist();e.preventDefault();e.returnValue='';}});
let lastWidth=innerWidth,lastHeight=innerHeight;
window.addEventListener('resize',()=>{camera().x+=(innerWidth-lastWidth)/2;camera().y+=(innerHeight-lastHeight)/2;lastWidth=innerWidth;lastHeight=innerHeight;applyCamera();for(const [id,node]of nodes){const item=doc.items.find(i=>i.id===id);if(item?.type==='note'&&!node._document.content.dataset.open)positionNode(item,node);}});
const zoom=factor=>{const from=world.style.transform;setCamera(zoomAt(camera(),{x:innerWidth/2,y:innerHeight/2},camera().scale*factor));animateCamera(world,from,world.style.transform);};
$('#zoom-in').onclick=()=>zoom(1.2);$('#zoom-out').onclick=()=>zoom(1/1.2);$('#zoom-level').onclick=()=>fit();
const switcher=button('Spaces','layers',()=>togglePanel('spaces'));switcher.id='space-switcher';switcher.className='round glass';$('.bottom-right').insertBefore(switcher,$('#add'));
$('#back').innerHTML=svg('back');$('#back').onclick=goBack;
$('#settings').innerHTML=svg('settings');$('#settings').onclick=()=>showMenu(22,innerHeight-345,[['Undo','undo',()=>restore('undo')],['Redo','redo',()=>restore('redo')],null,['Export canvas','download',exportDocument],['Import canvas','upload',()=>$('#document-input').click()],null,['Light / dark','sun',()=>{document.body.classList.toggle('dark');try{localStorage.setItem('spatial-theme',document.body.classList.contains('dark')?'dark':'light');}catch{}}],['Accent color','corners',()=>$('#accent-settings').showModal()],['Keyboard shortcuts','help',()=>$('#help').showModal()]]);
$('#add').onclick=()=>addMenu(innerWidth-240,innerHeight-285);
$('#import-media').innerHTML=svg('image');$('#import-media').onclick=()=>$('#media-input').click();
$('#breadcrumb').onclick=()=>{const target=currentFolder()||currentCanvas(),title=prompt('Rename',target.title);if(title===null)return;checkpoint();target.title=title.slice(0,1000)||'Untitled';render();save();};
$('#save-editor').onclick=saveEditor;
$('#editor form').addEventListener('submit',e=>{e.preventDefault();saveEditor();});
$('#editor').addEventListener('cancel',e=>{e.preventDefault();closeEditor();});
$('#close-editor').onclick=e=>{e.preventDefault();closeEditor();};
document.querySelectorAll('[data-panel]').forEach(b=>{b.innerHTML=svg(b.dataset.panel);b.onclick=()=>togglePanel(b.dataset.panel);});
document.querySelectorAll('[data-tool]').forEach(b=>{b.innerHTML=svg(b.dataset.tool);b.onclick=()=>setMode(b.dataset.tool);});
document.querySelectorAll('[data-add]').forEach(b=>{b.innerHTML=svg(b.dataset.add);b.onclick=()=>addItem(b.dataset.add);});
const defaultAccent='#002fa7';
function setAccent(value){
 if(!/^#[0-9a-f]{6}$/i.test(value))return;
 const color=value.toLowerCase();document.documentElement.style.setProperty('--accent',color);$('#accent-picker').value=color;$('#accent-hex').value=color.toUpperCase();
 try{localStorage.setItem('spatial-accent',color);}catch{}
}
$('#accent-picker').addEventListener('input',e=>setAccent(e.target.value));
$('#accent-hex').addEventListener('input',e=>setAccent(e.target.value));
$('#accent-hex').addEventListener('blur',()=>{$('#accent-hex').value=$('#accent-picker').value.toUpperCase();});
$('#accent-reset').onclick=()=>setAccent(defaultAccent);
try{setAccent(localStorage.getItem('spatial-accent')||defaultAccent);}catch{setAccent(defaultAccent);}
try{if(localStorage.getItem('spatial-theme')==='dark')document.body.classList.add('dark');}catch{}
async function boot(){try{db=await new Promise((resolve,reject)=>{const req=indexedDB.open('spatial-learning',1);req.onupgradeneeded=()=>req.result.createObjectStore('documents');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});const saved=await new Promise((resolve,reject)=>{const req=db.transaction('documents').objectStore('documents').get('current');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});if(saved)doc=validateDocument(saved);else{seed();save();}}catch{seed();toast('Local storage is unavailable or invalid. Export a backup before leaving.');$('#save-state').textContent='Not saved — export a backup';}render();}
boot();
