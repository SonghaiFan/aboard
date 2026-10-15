import {createDocumentBodyEditor,documentReadingLayout} from './text-editor.js';
import {createPresentationMotion} from './presentation-motion.js';
import {createImageExtras} from './image-viewer.js';

// One document surface, with an optional lead image. Only the canvas anchor
// differs: a document hands over its existing text, an image its existing img.
export function createDocumentView({dialog,sourceFor,prepareSource,onSave,onClosed}){
 const scroller=document.createElement('div');scroller.className='document-scroll image-scroll';scroller.hidden=true;
 const page=document.createElement('div');page.className='document-page image-page';scroller.append(page);
 const stage=document.createElement('div');stage.className='document-stage';
 const body=document.createElement('div');body.className='document-body-viewport';
 const extras=createImageExtras();
 extras.aside.hidden=true;
 page.append(stage,extras.aside);dialog.append(scroller);
 const form=dialog.querySelector('form'),closeButton=dialog.querySelector('#close-editor'),closeParent=closeButton.parentNode;
 const defaultTitle=dialog.querySelector('#edit-title'),defaultBody=dialog.querySelector('#rich-editor');
 let session,current,completion,closing=false,closingHeight=0,imageView;
 const motion=createPresentationMotion(()=>current,paint);
 const observer=new ResizeObserver(()=>{if(session&&dialog.open)paint();});
 function createImageBody(){
  const content=document.createElement('div');content.className='document-content';const host=document.createElement('div');host.className='rich-text';host.setAttribute('aria-label','Image note');content.append(host);
  const editor=createDocumentBodyEditor(host);return {content,body:editor.root,editor};
 }
 function sync(){
  if(!session||closing)return;const {item,view}=session,text=view.editor.value().slice(0,100000),title=view.title?view.title.value.slice(0,1000):item.title;
  if(text===item.text&&title===item.title)return;onSave(item.id,{text,title},!session.changed);session.changed=true;
 }
 function input(e){if(!e.isComposing){fitTitle();sync();paint();}}
 function fitTitle(){const title=session?.view.title;if(title){title.style.height='auto';title.style.height=title.scrollHeight+'px';}}
 function measureAnchor(){
  const {source,image}=session,node=image||source.querySelector('.surface'),r=node.getBoundingClientRect(),m=new DOMMatrix(getComputedStyle(source).transform),angle=Math.atan2(m.b,m.a),w=node.offsetWidth,h=node.offsetHeight,c=Math.cos(angle),s=Math.sin(angle),scale=r.width/(Math.abs(w*c)+Math.abs(h*s)||1);
  return {x:r.x-Math.min(0,w*c,-h*s,w*c-h*s)*scale,y:r.y-Math.min(0,w*s,h*c,w*s+h*c)*scale,width:w*scale,height:h*scale,angle:angle*180/Math.PI,radius:(parseFloat(getComputedStyle(source.querySelector('.surface')).borderRadius)||0)*scale,reveal:0,scroll:0};
 }
 function target(){
  const reading=documentReadingLayout(session.geometry);
  if(!session.image)return{x:reading.paperX,y:reading.paperY,width:session.geometry.width*reading.scale,height:session.geometry.height*reading.scale,angle:0,radius:16,reveal:1,scroll:0};
  const {image,item}=session,desktop=innerWidth>=1000,top=Math.min(56,Math.max(24,innerHeight*.045)),nw=image.naturalWidth||item.width,nh=image.naturalHeight||item.height,scale=Math.min(1,Math.max(40,desktop?innerWidth-560:innerWidth-48)/nw,Math.max(80,innerHeight-top-(desktop?180:300))/nh),width=nw*scale;
  return{x:(innerWidth-width)/2,y:top,width,height:nh*scale,angle:0,radius:0,reveal:1,scroll:0};
 }
 function paint(){
  if(!session||!current)return;const {image,view,geometry}=session,{x,y,width,height,angle,radius}=current,reveal=Math.max(0,Math.min(1,current.reveal)),reading=documentReadingLayout(image?undefined:geometry);
  dialog.style.setProperty('--document-reveal',reveal);dialog.style.setProperty('--presentation-reveal',reveal);
  const paperScale=width/geometry.width,textScale=image?reading.textScale:(geometry.width-2*geometry.pad)*paperScale/reading.contentWidth;
  const bodyX=image?reading.x:geometry.pad*paperScale,bodyY=image?y+height+24:geometry.top*paperScale;
  view.content.style.width=reading.contentWidth+'px';view.content.style.transform=`scale(${textScale})`;view.content.style.transformOrigin='0 0';view.content.style.height='auto';
  Object.assign(body.style,{left:bodyX+'px',top:bodyY+'px',width:(reading.contentWidth*textScale)+'px',height:Math.ceil(view.content.offsetHeight*textScale)+'px',opacity:image?reveal:1});
  const stageHeight=image?height:height+Math.max(0,bodyY+body.offsetHeight+geometry.pad*paperScale-height)*reveal;
  Object.assign(stage.style,{width:width+'px',height:stageHeight+'px',left:'0px',top:'0px',transform:`translate3d(${x}px,${y}px,0) rotate(${angle}deg)`,borderRadius:Math.max(0,radius)+'px',overflow:'clip'});
  const bodyBottom=(image?0:y)+bodyY+body.offsetHeight;
  if(image){const desktop=innerWidth>=1000,infoTop=desktop?y:bodyBottom+24;Object.assign(extras.aside.style,{left:(desktop?x-252:reading.x)+'px',top:infoTop+'px',width:(desktop?220:reading.width)+'px',opacity:reveal});}
  const bottom=Math.max(y+stageHeight,bodyBottom,image?extras.aside.offsetTop+extras.aside.offsetHeight:0);
  page.style.height=Math.max(innerHeight,closing?closingHeight:bottom+120)+'px';if(closing)scroller.scrollTop=current.scroll;
  closeButton.style.opacity=reveal;
 }
 function putSource(){
  const {source,image,view}=session;
  if(image)source.querySelector('.surface').append(image);
  else{delete view.content.dataset.open;view.content.style.cssText=session.originStyle;source.querySelector('.surface').append(view.content);}
  prepareSource(session.item,source);
 }
 closeButton.addEventListener('click',e=>{if(session){e.preventDefault();e.stopImmediatePropagation();api.close();}});
 dialog.addEventListener('cancel',e=>{if(session){e.preventDefault();e.stopImmediatePropagation();api.close();}});
 window.addEventListener('resize',()=>{if(session&&dialog.open&&!closing){session.view.content.style.width=documentReadingLayout().contentWidth+'px';fitTitle();motion.run(target());}});
 const api={
  open(item,{focusBody=false}={}){
   if(session){if(session.item.id===item.id&&focusBody)api.focusBody();return;}
   const source=sourceFor(item.id);if(!source)return;const image=item.type==='image'?source.querySelector('img'):null;
   if(item.type==='image'&&!image)return;
   const view=image?(imageView??=createImageBody()):source._document;if(!view)return;
   session={item,source,image,view,changed:false,originStyle:view.content.style.cssText,geometry:{width:source.offsetWidth,height:source.offsetHeight,pad:26*Number(source.style.getPropertyValue('--paper-scale')||1),top:new DOMMatrix(getComputedStyle(view.content).transform).f}};
   current=measureAnchor();closing=false;completion=null;
   if(image){view.editor.load(item.text||'');page.append(body);stage.replaceChildren(image);}
   else{defaultTitle.removeAttribute('id');defaultBody.removeAttribute('id');view.title.id='edit-title';view.body.id='rich-editor';view.title.readOnly=false;view.title.tabIndex=0;stage.replaceChildren(body);}
   view.content.removeAttribute('aria-hidden');view.content.dataset.open='true';body.replaceChildren(view.content);body.classList.toggle('image-note',!!image);
   view.editor.setEditable(true);view.editor.mountToolbar(dialog,{id:image?'image-notes-toolbar':'notes-toolbar'});
   view.body.addEventListener('input',input);view.body.addEventListener('compositionend',input);view.title?.addEventListener('input',input);view.title?.addEventListener('compositionend',input);observer.observe(view.content);
   dialog.classList.add('document-view');dialog.classList.toggle('image-dialog',!!image);dialog.classList.toggle('document-editor',!image);dialog.dataset.kind=image?'image':'document';dialog.setAttribute('aria-label',image?'Image preview':'Document');form.hidden=true;scroller.hidden=false;
   stage.className='document-stage '+(image?'image-stage':'document-paper');extras.aside.hidden=!image;
   if(image)extras.render(item,image);
   closeButton.classList.add('presentation-close');closeButton.setAttribute('aria-label',image?'Close image':'Close document');closeButton.title=closeButton.getAttribute('aria-label');closeButton.autofocus=true;dialog.append(closeButton);
   source.dataset.mediaPresentation='true';if(!image)source.dataset.documentTransition='true';scroller.scrollTop=0;paint();dialog.showModal();scroller.scrollTop=0;
   motion.run(target(),{done:()=>{if(focusBody&&!closing)api.focusBody();}});
  },
  focusBody(){if(!session||closing)return;const scroll=session.image?Math.max(0,body.offsetTop-56):scroller.scrollTop;session.view.body.focus({preventScroll:true});scroller.scrollTop=scroll;},
  close(){
   if(!session)return Promise.resolve();if(closing)return completion;sync();motion.sample();closing=true;closingHeight=page.offsetHeight;current.scroll=scroller.scrollTop;
   const {source,image,view}=session;if(dialog.contains(document.activeElement))document.activeElement.blur();view.editor.setEditable(false);if(view.title)view.title.readOnly=true;
   putSource();const destination=measureAnchor(),returnStyle=view.content.style.cssText;
   if(image)stage.append(image);else{body.append(view.content);view.content.dataset.open='true';}
   completion=new Promise(resolve=>motion.run(destination,{opening:false,done:()=>{
    observer.unobserve(view.content);view.editor.unmountToolbar();view.body.removeEventListener('input',input);view.body.removeEventListener('compositionend',input);view.title?.removeEventListener('input',input);view.title?.removeEventListener('compositionend',input);
    dialog.close();
    if(image)source.querySelector('.surface').append(image);else{delete view.content.dataset.open;view.content.style.cssText=returnStyle;view.content.setAttribute('aria-hidden','true');source.querySelector('.surface').append(view.content);view.title.removeAttribute('id');view.body.removeAttribute('id');view.title.tabIndex=-1;defaultTitle.id='edit-title';defaultBody.id='rich-editor';view.text=session.item.text;}
    view.body.scrollTop=0;delete source.dataset.mediaPresentation;closeButton.style.removeProperty('opacity');closeButton.classList.remove('presentation-close');closeButton.autofocus=false;closeParent.append(closeButton);form.hidden=false;scroller.hidden=true;extras.aside.hidden=true;
    session=null;closing=false;onClosed();resolve();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!dialog.open)delete source.dataset.documentTransition;}));
   }}));return completion;
  },
  get isOpen(){return !!session&&dialog.open;},get closing(){return closing;}
 };
 return api;
}
