"""Loopback-only same-origin static UI and Ollama proxy. No remote forwarding, credentials or book logging."""
import argparse, json, shutil, urllib.request, urllib.error, os, time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT=Path(__file__).resolve().parent
MODELS={'gpt-oss:20b','gpt-oss:120b'}
SPEC=json.loads((ROOT/'openai-schema.json').read_text())
CLOUD_MODELS=set(os.environ.get('LITGEO_OPENAI_MODELS','gpt-5-mini,gpt-5,gpt-4.1-mini').split(','))
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
OPENER=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_): pass
    def allowed_host(self): return self.headers.get('Host') in {f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}'}
    def reply(self,status,data,kind='application/json; charset=utf-8'):
        self.send_response(status);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(data)
    def error(self,status,msg): self.reply(status,json.dumps({'error':msg}).encode())
    def do_GET(self):
        if not self.allowed_host():return self.error(403,'Loopback host required')
        if self.path not in ('/','/index.html'):return self.error(404,'Not found')
        f=ROOT/'index.html';self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(f.stat().st_size));self.send_header('Cache-Control','no-store');self.end_headers()
        with f.open('rb') as src:shutil.copyfileobj(src,self.wfile)
    def do_POST(self):
        if not self.allowed_host() or self.headers.get('Origin') not in {f'http://127.0.0.1:{self.server.server_port}',f'http://localhost:{self.server.server_port}'}:return self.error(403,'Only the local application origin may call the proxy')
        if self.path not in ('/v1/chat/completions','/api/litgeo'):return self.error(404,'Not found')
        if self.headers.get_content_type()!='application/json':return self.error(415,'JSON required')
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=160000:return self.error(413,'Invalid request size')
            obj=json.loads(self.rfile.read(size))
            if self.path=='/api/litgeo':return self.cloud(obj)
            messages=obj.get('messages')
            if obj.get('model') not in MODELS or not isinstance(messages,list) or len(messages)!=2 or [m.get('role') for m in messages]!=['system','user'] or not all(isinstance(m.get('content'),str) for m in messages):return self.error(400,'Invalid model or messages')
            body=json.dumps({'model':obj['model'],'messages':messages,'stream':False,'temperature':0,'max_tokens':8192 if obj.get('max_tokens')==8192 else 4096}).encode()
        except (ValueError,TypeError,AttributeError):return self.error(400,'Invalid JSON')
        url=f'http://127.0.0.1:{self.server.ollama_port}/v1/chat/completions'
        try:
            with OPENER.open(urllib.request.Request(url,body,{'Content-Type':'application/json'}),timeout=85) as r:
                data=r.read(300001)
                if len(data)>300000:return self.error(502,'Upstream response too large')
                json.loads(data)
            self.reply(200,data)
        except (OSError,ValueError,urllib.error.URLError):self.error(502,'Local Ollama model unavailable or invalid response')

    def cloud(self,obj):
        # Same-origin loopback only. No key or provider URL accepted from client.
        key=os.environ.get('OPENAI_API_KEY')
        if not key:return self.error(503,'Set OPENAI_API_KEY in the server environment.')
        if not isinstance(obj,dict):return self.error(400,'Object required')
        kind,model,data=obj.get('kind'),obj.get('model'),obj.get('data')
        if kind not in SPEC['schemas'] or model not in CLOUD_MODELS or not isinstance(data,dict):
            return self.error(400,'Unsupported action or model')
        if kind=='discover':
            passage=data.get('passage')
            if not isinstance(passage,str) or not 0<len(passage)<=6000:return self.error(400,'Invalid passage')
            data={'passage':passage,'categories':SPEC['labels']}
        else:
            candidates=data.get('candidates')
            if not isinstance(candidates,list) or not 1<=len(candidates)<=4 or not all(isinstance(c,dict) for c in candidates):return self.error(400,'Invalid candidates')
            data={'candidates':candidates}
        body={'model':model,'input':[{'role':'system','content':SPEC['system'][kind]},{'role':'user','content':json.dumps(data,ensure_ascii=False)}],
              'text':{'format':{'type':'json_schema','name':'literary_'+kind,'schema':SPEC['schemas'][kind],'strict':True}},
              'max_output_tokens':8192,'store':False}
        if model.startswith('gpt-5'):body['reasoning']={'effort':'low'}
        req=urllib.request.Request('https://api.openai.com/v1/responses',json.dumps(body).encode(),{'Content-Type':'application/json','Authorization':'Bearer '+key})
        for attempt in range(2):
            try:
                with OPENER.open(req,timeout=50) as r:
                    raw=r.read(1000001)
                    if len(raw)>1000000:return self.error(502,'Response too large')
                    result=json.loads(raw)
                if result.get('status')!='completed':return self.error(502,'OpenAI returned incomplete analysis')
                parts=[c.get('text','') for item in result.get('output',[]) if item.get('type')=='message' for c in item.get('content',[]) if c.get('type')=='output_text']
                if not parts:return self.error(502,'No structured result (possible refusal)')
                parsed=json.loads(''.join(parts))
                return self.reply(200,json.dumps({'result':parsed,'usage':result.get('usage',{})}).encode())
            except urllib.error.HTTPError as e:
                if e.code==429 and attempt==0:time.sleep(2);continue
                return self.error(e.code if e.code in (401,403,429) else 502,'OpenAI request failed; check model, key, quota and network')
            except (OSError,ValueError,TypeError):return self.error(502,'OpenAI unavailable or response invalid')

def main():
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8765);p.add_argument('--ollama-port',type=int,default=11434);a=p.parse_args()
    server=ThreadingHTTPServer(('127.0.0.1',a.port),Handler);server.ollama_port=a.ollama_port
    print(f'Open http://127.0.0.1:{server.server_port}/index.html. Local Ollama proxy at /v1/chat/completions; OpenAI proxy at /api/litgeo.',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':main()
