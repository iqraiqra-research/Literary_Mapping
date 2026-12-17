"""Synthetic local integration tests; no actual model service or book data used."""
import json, threading, urllib.request, urllib.error
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from serve_local import Handler
from preannotate_open_models import validated,windows
class Fake(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        obj=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path=='/v1/chat/completions' and obj['model']=='gpt-oss:20b' and obj['stream'] is False
        assert set(obj)=={'model','messages','stream','temperature','max_tokens'}
        data=json.dumps({'choices':[{'message':{'content':'{"reviews":[]}'}}]}).encode()
        self.send_response(200);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
up=ThreadingHTTPServer(('127.0.0.1',0),Fake);server=ThreadingHTTPServer(('127.0.0.1',0),Handler);server.ollama_port=up.server_port
for x in (up,server):threading.Thread(target=x.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}';body=json.dumps({'model':'gpt-oss:20b','messages':[{'role':'system','content':'Review locations.'},{'role':'user','content':'Synthetic test.'}],'stream':True,'tools':['ignored']}).encode()
try:
    with urllib.request.urlopen(urllib.request.Request(url+'/v1/chat/completions',body,{'Content-Type':'application/json','Origin':url})) as r:assert json.loads(r.read())['choices']
    print('PASS Local same-origin bridge forwarded a sanitized request and returned JSON from synthetic upstream.')
    try:urllib.request.urlopen(urllib.request.Request(url+'/v1/chat/completions',body,{'Content-Type':'application/json','Origin':'https://untrusted.example'}));raise AssertionError('cross-origin request passed')
    except urllib.error.HTTPError as e:assert e.code==403
    print('PASS Local bridge rejects unapproved origins.')
    try:urllib.request.urlopen(url+'/preannotate_open_models.py');raise AssertionError('private path exposed')
    except urllib.error.HTTPError as e:assert e.code==404
    print('PASS Local static server does not expose other project files.')
finally:
    for x in (server,up):x.shutdown();x.server_close()
text='Ali visited Lahore High Court. 🧭 Lahore is in Pakistan.'
rows=validated(text,0,text,[{'start':0,'end':3,'text':'Ali','label':'PERSON'},{'start':12,'end':29,'text':'Lahore High Court','label':'FAC'},{'start':12,'end':17,'text':'Lahor','label':'LOC'},{'start':0,'end':3,'text':'Ali','label':'UNKNOWN'}]);assert [r['text'] for r in rows]==['Ali','Lahore High Court'];print('PASS Private annotation validator preserves exact full spans and rejects unsupported labels or token fragments.')
long=('Lahore Karachi Peshawar. ')*1000;spans=list(windows(long,900,100));assert spans[0][0]==0 and spans[-1][0]+len(spans[-1][1])==len(long);assert all(a+len(s)>=b for (a,s),(b,t) in zip(spans,spans[1:]));print('PASS Private annotation windowing covers complete text without gaps.')
