"""Task-local REA MCP client; retains canonical evidence without a 300s transport cap."""
import json,os,subprocess,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
env=os.environ.copy();env['NODE_OPTIONS']='--import='+str(root/'scripts/rea-long-startup.mjs');env['HOPPER_LAUNCHER_PATH']='/Applications/Hopper Disassembler.app/Contents/MacOS/hopper'
process=subprocess.Popen(['/Users/songhaifan/.npm/_npx/af752b90495482d7/node_modules/.bin/rea','--mcp'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,env=env)
seq=0
def request(method,params):
 global seq
 seq+=1;current=seq
 process.stdin.write(json.dumps({'jsonrpc':'2.0','id':current,'method':method,'params':params})+'\n');process.stdin.flush()
 while True:
  line=process.stdout.readline()
  if not line:raise RuntimeError('REA process ended')
  value=json.loads(line)
  if value.get('id')==current:
   if 'error' in value:raise RuntimeError(value['error'].get('message','REA error'))
   return value['result']
def call(name,args):
 r=request('tools/call',{'name':name,'arguments':args})
 if r.get('isError'):
  for item in r.get('content',[]):
   if item.get('type')=='text':
    try:
     error=json.loads(item['text']);print('REA failure',error.get('error',{}).get('code'),error.get('error',{}).get('message'),flush=True)
    except ValueError:print('REA failure without structured diagnostic',flush=True)
  raise RuntimeError('REA operation failed: '+name)
 return r
try:
 request('initialize',{'protocolVersion':'2024-11-05','capabilities':{},'clientInfo':{'name':'spatial-notes-pass','version':'1'}})
 process.stdin.write(json.dumps({'jsonrpc':'2.0','method':'notifications/initialized'})+'\n');process.stdin.flush()
 call('open_binary',{'path':'/Applications/Spatial.app/Contents/MacOS/Spatial','provider_id':'hopper','snapshot_path':str(root/'research/evidence/rea-notes-editing-2026-10-15.snapshot.json')})
 for address in ['0x1001dfe88','0x1001df754','0x1001e6f98','0x10033d7f8','0x1004b0d74','0x1004b1c90','0x1004d01c0','0x1004e2858']:
  r=call('analyze_function',{'procedure':address});path=root/'research/evidence'/('rea-notes-detail-'+address+'.json');path.write_text(json.dumps(r));print(address,'saved',flush=True)
 call('export_evidence_bundle',{'path':str(root/'research/evidence/rea-notes-continuity-2026-10-15.json'),'overwrite':True})
 call('close_binary',{'snapshot_path':str(root/'research/evidence/rea-notes-continuity-2026-10-15.snapshot.json'),'overwrite':True});print('REA evidence exported and session closed',flush=True)
finally:
 process.terminate();process.wait(timeout=30)
