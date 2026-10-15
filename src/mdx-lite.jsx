import React, {createRef, useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {
 MDXEditor, headingsPlugin, listsPlugin, quotePlugin, linkPlugin,
 thematicBreakPlugin, markdownShortcutPlugin, codeBlockPlugin,
 realmPlugin, rootEditor$, readOnly$, addImportVisitor$, applyFormat$,
 convertSelectionToNode$, insertCodeBlock$, useCodeBlockEditorContext, lexicalTheme
} from '@mdxeditor/editor';
import {useCellValue} from '@mdxeditor/gurx';
import {$getSelection,$isRangeSelection,$isTextNode,$getRoot,$createParagraphNode,$createTextNode,$getNearestNodeFromDOMNode} from 'lexical';
import {$setBlocksType} from '@lexical/selection';
import {$createHeadingNode} from '@lexical/rich-text';
import {INSERT_UNORDERED_LIST_COMMAND,INSERT_CHECK_LIST_COMMAND,$isListItemNode} from '@lexical/list';
import '@mdxeditor/editor/style.css';

// A small code surface instead of loading CodeMirror, Sandpack or language packs.
function PlainCode({code,focusEmitter}){
 const {setCode}=useCodeBlockEditorContext(),readOnly=useCellValue(readOnly$),ref=useRef(null);
 useEffect(()=>{focusEmitter.subscribe(()=>ref.current?.focus());},[focusEmitter]);
 return <textarea ref={ref} className="lite-code" aria-label="Code block" readOnly={readOnly}
  value={code} rows={Math.max(2,code.split('\n').length)} spellCheck={false}
  onChange={e=>setCode(e.target.value)} onKeyDown={e=>{if(e.key!=='Escape')e.stopPropagation();}}/>;
}
const codeDescriptor={priority:0,match:()=>true,Editor:PlainCode};
const safeFormatTags=new Set(['u','mark','s','del','strong','em','b','i','code','br']);

export function createMdxEditor(host){
 const parent=host.parentNode,next=host.nextSibling,detached=!host.isConnected;
 if(detached)document.body.append(host);
 const original={className:host.className,id:host.id,label:host.getAttribute('aria-label')},ref=createRef(),reactRoot=createRoot(host);
 let source='',value='',loading=false,edited=false,editable=false,realm,lexical;
 host.className='mdxeditor-host';host.removeAttribute('contenteditable');host.removeAttribute('role');host.removeAttribute('id');host.removeAttribute('aria-label');
 const bridge=realmPlugin({
  init(r){r.pub(addImportVisitor$,{
   priority:100,
   testNode:n=>['mdxJsxFlowElement','mdxJsxTextElement','html','image','table','definition'].includes(n.type)&&!(safeFormatTags.has(n.name)&&!n.attributes?.length),
   visitNode({mdastNode:n,lexicalParent}){
    const raw=source.slice(n.position?.start.offset,n.position?.end.offset)||n.value||n.alt||'';
    const text=$createTextNode(raw);
    if(lexicalParent.getType()==='root')lexicalParent.append($createParagraphNode().append(text));else lexicalParent.append(text);
   }
  });},
  postInit(r){realm=r;lexical=r.getValue(rootEditor$);}
 });
 const plugins=[headingsPlugin(),listsPlugin(),quotePlugin(),linkPlugin({validateUrl:url=>/^(https?:|mailto:|#|\/)/i.test(url)}),thematicBreakPlugin(),codeBlockPlugin({codeBlockEditorDescriptors:[codeDescriptor]}),bridge(),markdownShortcutPlugin()];
 const changed=(markdown,initial)=>{
  if(loading||initial)return;
  value=markdown;edited=true;
  const root=lexical?.getRootElement();root?.dispatchEvent(new Event('input',{bubbles:true}));
 };
 const view=<MDXEditor ref={ref} markdown="" trim={false} readOnly
  className="mdx-lite" translation={(key,fallback)=>key==='contentArea.editableMarkdown'?(original.label||(original.className.includes('item-body')?'Sticky text':'Document text')):fallback} contentEditableClassName={original.className||'rich-text'}
  lexicalTheme={{...lexicalTheme,text:{...lexicalTheme.text,highlight:'lite-highlight'}}}
  placeholder="" plugins={plugins} onChange={changed}
  toMarkdownOptions={{bullet:'-',emphasis:'*',strong:'*',listItemIndent:'one'}}/>;
 // MDXEditor 4 initializes its realm in an effect. Flush its pending state
 // before exposing the DOM node; the second render retains the same tree.
 flushSync(()=>reactRoot.render(view));
 flushSync(()=>reactRoot.render(view));
 const root=lexical.getRootElement()||host.querySelector('[role=textbox]');
 if(!root)throw new Error('MDXEditor did not mount a content root');
 if(!lexical.getRootElement())lexical.setRootElement(root);
 if(detached&&parent)parent.insertBefore(host,next);
 if(original.id)root.id=original.id;
 root.setAttribute('aria-label',original.label||'Markdown text');
 root._mdxEditor=api();
 // Read-only checklist interaction stays useful in canvas previews.
 root.addEventListener('click',e=>{
  const li=e.target.closest('li[role=checkbox]');
  if(editable||!li||e.clientX>li.getBoundingClientRect().left+22*li.getBoundingClientRect().width/li.offsetWidth)return;
  e.preventDefault();e.stopPropagation();lexical.update(()=>{const n=$getNearestNodeFromDOMNode(li);if($isListItemNode(n))n.setChecked(!n.getChecked());},{discrete:true});
 });
 root.addEventListener('pointerdown',e=>{if(e.target.closest('li[role=checkbox]'))e.stopPropagation();});
 root.addEventListener('keydown',e=>{
  if(e.isComposing||!(e.metaKey||e.ctrlKey))return;
  const k=e.key.toLowerCase(),command=e.shiftKey?({e:'highlight',x:'strike'}[k]):({'1':'heading1','2':'heading2','3':'heading3','4':'paragraph',l:'bullet',t:'checkbox',backspace:'clear'}[k]);
  if(command){e.preventDefault();format(command);}
 });
 function format(command){
  if(!editable)return;
  const formats={bold:'bold',italic:'italic',underline:'underline',strike:'strikethrough',highlight:'highlight',inlineCode:'code'};
  if(formats[command])realm.pub(applyFormat$,formats[command]);
  else if(/^heading[123]$/.test(command))realm.pub(convertSelectionToNode$,()=>$createHeadingNode('h'+command.slice(-1)));
  else if(command==='paragraph')realm.pub(convertSelectionToNode$,$createParagraphNode);
  else if(command==='bullet')lexical.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND,undefined);
  else if(command==='checkbox')lexical.dispatchCommand(INSERT_CHECK_LIST_COMMAND,undefined);
  else if(command==='codeBlock')realm.pub(insertCodeBlock$,{code:'',language:'text'});
  else if(command==='clear')lexical.update(()=>{const s=$getSelection();if($isRangeSelection(s)){for(const n of s.getNodes())if($isTextNode(n)){n.setFormat(0);n.setStyle('');}$setBlocksType(s,$createParagraphNode);}},{discrete:true});
  lexical.update(()=>{},{discrete:true});
 }
 function api(){return {
  root,host,
  load(text){source=text;value=text;edited=false;loading=true;ref.current.setMarkdown(text);lexical.update(()=>{},{discrete:true});loading=false;root.scrollTop=0;},
  value(){return edited?value:source;},
  setEditable(next){editable=Boolean(next);realm.pub(readOnly$,!editable);root.tabIndex=editable?0:-1;},
  focus(){ref.current.focus(undefined,{preventScroll:true});},
  format,
  formatState(command){let active=false;lexical.getEditorState().read(()=>{const s=$getSelection();if($isRangeSelection(s))active=s.hasFormat({strike:'strikethrough',inlineCode:'code'}[command]||command);});return active;},
  destroy(){reactRoot.unmount();}
 };}
 return root._mdxEditor;
}
