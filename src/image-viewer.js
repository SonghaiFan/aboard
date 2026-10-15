// Image-only adornments. Layout, editing, scrolling and transitions belong to
// the shared document view; this module does not create a viewer or editor.
export function createImageExtras(){
 const aside=document.createElement('dl');aside.className='image-info';
 function metadata(label,value){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;aside.append(dt,dd);}
 function filename(item){try{const url=new URL(item.src,location.href);return item.title||(url.protocol==='data:'?'':decodeURIComponent(url.pathname.split('/').pop()))||'Unknown';}catch{return item.title||'Unknown';}}
 return {aside,render(item,image){
  aside.replaceChildren();metadata('Resolution',image.naturalWidth&&image.naturalHeight?`${image.naturalWidth} × ${image.naturalHeight}`:'Unknown');metadata('Filename',filename(item));metadata('Date','Unknown');
 }};
}
