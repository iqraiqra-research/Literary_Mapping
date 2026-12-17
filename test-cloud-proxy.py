import json, os, threading, urllib.request, urllib.error
from http.server import ThreadingHTTPServer
import serve_local as app
from preannotate_v30 import predictions
class Response:
    def __enter__(self):return self
    def __exit__(self,*x):pass
    def read(self,*x):return json.dumps({'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'{"mentions": []}'}]}],'usage':{'input_tokens':10,'output_tokens':4}}).encode()
class Mock:
    def open(self,req,timeout):
        assert req.full_url=='https://api.openai.com/v1/responses'
        assert req.get_header('Authorization')=='Bearer synthetic-test-not-a-key'
        obj=json.loads(req.data);assert obj['store'] is False and obj['text']['format']['strict'] is True
        assert obj['text']['format']['schema']==app.SPEC['schemas']['discover']
        assert obj['model']=='gpt-5-mini' and 'tools' not in obj
        return Response()
app.OPENER=Mock();os.environ['OPENAI_API_KEY']='synthetic-test-not-a-key'
server=ThreadingHTTPServer(('127.0.0.1',0),app.Handler);threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def req(body,where=origin):
    return urllib.request.urlopen(urllib.request.Request(origin+'/api/litgeo',json.dumps(body).encode(),{'Origin':where,'Content-Type':'application/json'}))
body={'kind':'discover','model':'gpt-5-mini','data':{'passage':'She visited Lahore.'},'tools':[{'type':'untrusted'}]}
try:
    with req(body) as r:out=json.load(r);assert out=={'result':{'mentions':[]},'usage':{'input_tokens':10,'output_tokens':4}}
    print('PASS Responses API proxy constructs fixed strict JSON Schema and returns usage (mocked upstream).')
    for invalid,where,code in [(body,'https://untrusted.example',403),({**body,'model':'unapproved'},origin,400)]:
        try:req(invalid,where);raise AssertionError('invalid accepted')
        except urllib.error.HTTPError as e:assert e.code==code
    print('PASS Untrusted origin and non-allowlisted model blocked.')
    os.environ.pop('OPENAI_API_KEY')
    try:req(body);raise AssertionError('missing key accepted')
    except urllib.error.HTTPError as e:assert e.code==503
    print('PASS Missing key handled without outbound requests.')
    row=predictions('Ali visited Lahore.',{'mentions':[{'raw':'Lahore','occurrence':0,'category':'CITY','evidence':'Ali visited Lahore.'}]})
    assert row==[{'start':12,'end':18,'text':'Lahore','label':'GPE'}]
    print('PASS Private annotation conversion preserves original Unicode offsets and training label.')
finally:server.shutdown();server.server_close()
