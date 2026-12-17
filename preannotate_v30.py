"""Opt-in private OpenAI suggestions for existing Label Studio tasks. Never marks predictions reviewed."""
import argparse,json,urllib.request,os
from pathlib import Path
from preannotate_open_models import windows,validated
ROOT=Path(__file__).resolve().parent
SPEC=json.loads((ROOT/'openai-schema.json').read_text())
GPE=set('CONTINENT COUNTRY STATE PROVINCE TERRITORY REGION DISTRICT CITY TOWN VILLAGE NEIGHBOURHOOD HOUSING_SOCIETY'.split())
LOC=set('RIVER CANAL MOUNTAIN BEACH HISTORICAL_PLACE'.split())
def predictions(part,reply):
    out=[]
    for r in reply['mentions']:
        raw=r['raw'];occ=r['occurrence'];cat=r['category'];quote=r['evidence']
        if not isinstance(raw,str) or not raw.strip() or not isinstance(occ,int) or occ<0 or occ>len(part) or cat not in SPEC['labels'] or not isinstance(quote,str) or len(quote)<=len(raw):raise ValueError('Invalid annotation')
        a=-1
        for _ in range(occ+1):
            a=part.find(raw,a+1)
            if a<0:raise ValueError('Invented span')
        b=a+len(raw); pos=-1;ok=False
        while True:
            pos=part.find(quote,pos+1)
            if pos<0:break
            if pos<=a and pos+len(quote)>=b:ok=True;break
        if not ok:raise ValueError('Evidence does not cover occurrence')
        if cat in {'UNRESOLVED','NON_LOCATION','COMMON_NOUN'}:continue
        label='GPE' if cat in GPE else 'LOC' if cat in LOC else 'ORG' if cat=='ORGANISATION' else cat if cat in {'PERSON','FICTIONAL_PLACE'} else 'FAC'
        out.append({'start':a,'end':b,'text':raw,'label':label})
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument('input',type=Path);p.add_argument('output',type=Path);p.add_argument('--model',default='gpt-5-mini');p.add_argument('--port',type=int,default=8765);p.add_argument('--limit',type=int);p.add_argument('--allow-cloud-passage-inference',action='store_true');args=p.parse_args()
    if not args.allow_cloud_passage_inference:p.error('Explicit --allow-cloud-passage-inference is required; text may be sent to OpenAI and charges may apply.')
    if args.input.resolve()==args.output.resolve():p.error('Choose a new output path')
    tasks=json.loads(args.input.read_text());origin=f'http://127.0.0.1:{args.port}';n=0;fails=[]
    for i,task in enumerate(tasks):
        if args.limit is not None and n>=args.limit:break
        if task.get('annotations'):continue
        text=task['data']['text'];found={}
        try:
            for offset,part in windows(text,3500,450):
                req=urllib.request.Request(origin+'/api/litgeo',json.dumps({'kind':'discover','model':args.model,'data':{'passage':part}}).encode(),{'Origin':origin,'Content-Type':'application/json'})
                with urllib.request.urlopen(req,timeout=125) as resp:reply=json.load(resp)['result']
                for v in validated(text,offset,part,predictions(part,reply)):found[(v['start'],v['end'],v['labels'][0])]=v
            selected=[]
            for v in sorted(found.values(),key=lambda x:(-(x['end']-x['start']),x['start'])):
                if not any(v['start']<x['end'] and x['start']<v['end'] for x in selected):selected.append(v)
            result=[{'id':f'v30-{i}-{j}','from_name':'ner','to_name':'text','type':'labels','value':v} for j,v in enumerate(sorted(selected,key=lambda x:x['start']))]
            task.setdefault('predictions',[]).insert(0,{'model_version':'weak-v30-'+args.model,'result':result})
            n+=1
        except Exception as e:
            fails.append({'task':i,'error_type':type(e).__name__});break
        args.output.write_text(json.dumps(tasks,ensure_ascii=False,indent=2))
    args.output.write_text(json.dumps(tasks,ensure_ascii=False,indent=2))
    print(json.dumps({'annotated_tasks':n,'failed_tasks':fails,'review_required':True}))
if __name__=='__main__':main()
