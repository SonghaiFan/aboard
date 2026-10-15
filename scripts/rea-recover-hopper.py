"""Recover this task's timed-out REA launch through its own authenticated bridge.
Only uses the original closed bridge operations. Never exports capability values.
"""
import ast,json,socket,pathlib,hashlib
root=pathlib.Path('/tmp/rea-0Ohl63')
values={}
for node in ast.parse((root/'bootstrap.py').read_text()).body:
 if isinstance(node,ast.Assign) and isinstance(node.targets[0],ast.Name):
  try: values[node.targets[0].id]=ast.literal_eval(node.value)
  except (ValueError,TypeError): pass
assert values['REA_TARGET_PATH']=='/Applications/Spatial.app/Contents/MacOS/Spatial'
source=pathlib.Path(values['REA_TARGET_PATH']);digest=hashlib.sha256(source.read_bytes()).hexdigest()
assert digest=='8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887'
s=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);s.settimeout(120);s.connect(values['REA_SOCKET']);stream=s.makefile('rwb')
seq=0
def query(method,params):
 global seq
 seq+=1
 stream.write((json.dumps({'id':seq,'token':values['REA_TOKEN'],'method':method,'params':params})+'\n').encode());stream.flush()
 while True:
  line=stream.readline()
  if not line: raise RuntimeError('Bridge closed')
  result=json.loads(line)
  if 'event' not in result:return result
health=query('health',{});print('Authenticated REA bridge ready',flush=True)
for address in ['0x100046288','0x100046e30','0x100047298','0x10003f11c','0x10003e978','0x10004ea30','0x10004a8c4','0x10004b704','0x10004ac04','0x100153394','0x10014ea34','0x10014f4bc','0x100124474']:
 result=query('analyze_function',{'procedure':address})
 out=pathlib.Path('research/evidence')/('rea-hopper-'+address+'.json')
 out.write_text(json.dumps({'source_sha256':digest,'method':'analyze_function','procedure':address,'recovery':'original task-owned REA bridge after CLI startup timeout','response':result},indent=2))
 print(address,'error' if 'error' in result else 'saved',flush=True)
result=query('shutdown_document',{});pathlib.Path('research/evidence/rea-hopper-recovery-cleanup.json').write_text(json.dumps(result,indent=2));print('Cleanup',result,flush=True)
stream.close();s.close()
