import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';
export async function buildEditor(){
 const result=await build({entryPoints:['src/mdx-lite.jsx'],bundle:true,format:'esm',outdir:'dist',minify:true,define:{'process.env.NODE_ENV':'"production"'},metafile:true,legalComments:'eof',target:'es2022'});
 await writeFile('dist/editor-meta.json',JSON.stringify(result.metafile,null,2));
}
if(process.argv[1]?.endsWith('build-editor.mjs'))await buildEditor();
