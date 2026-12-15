"""Fine-tune DistilBERT from reviewed Label Studio JSON. Run on Colab with GPU."""
import argparse,json
from pathlib import Path
import numpy as np
from datasets import Dataset
from transformers import AutoTokenizer,AutoModelForTokenClassification,TrainingArguments,Trainer,DataCollatorForTokenClassification,EarlyStoppingCallback,set_seed
from seqeval.metrics import precision_score,recall_score,f1_score,classification_report
LABELS=['O']+[p+'-'+x for x in ['PERSON','GPE','LOC','FAC','ORG','FICTIONAL_PLACE'] for p in ['B','I']]
def load_reviewed(path):
    rows=[]
    for task in json.loads(Path(path).read_text()):
        anns=[a for a in task.get('annotations',[]) if not a.get('was_cancelled') and not a.get('skipped')]
        if not anns: continue
        if len(anns)!=1: raise ValueError('Adjudicate multiple annotations before training')
        t=task['data']['text']; spans=[]
        for item in anns[0]['result']:
            if item['type']!='labels': continue
            v=item['value']; a,b=int(v['start']),int(v['end']); label=v['labels'][0]
            if not (0<=a<b<=len(t)) or t[a:b]!=v['text'] or 'B-'+label not in LABELS: raise ValueError('Invalid annotation; check offsets and Unicode')
            spans.append((a,b,label))
        spans.sort()
        if any(x[1]>y[0] for x,y in zip(spans,spans[1:])): raise ValueError('Overlapping primary spans; adjudicate before training')
        rows.append({'text':t,'book':task['data']['book'],'spans':spans})
    return rows
def make_dataset(rows,tok):
    out=[]
    for row in rows:
        enc=tok(row['text'],truncation=True,max_length=384,stride=64,return_overflowing_tokens=True,return_offsets_mapping=True)
        seen=set()
        for ids,mask,offsets in zip(enc['input_ids'],enc['attention_mask'],enc['offset_mapping']):
            labs=[]
            for a,b in offsets:
                if a==b or (a,b) in seen: labs.append(-100); continue
                seen.add((a,b)); hits=[s for s in row['spans'] if a<s[1] and b>s[0]]
                if len(hits)>1: raise ValueError('Ambiguous token boundary')
                if not hits: labs.append(0); continue
                x,y,l=hits[0]; labs.append(LABELS.index(('B-' if a<=x else 'I-')+l))
            out.append({'input_ids':ids,'attention_mask':mask,'labels':labs})
    return Dataset.from_list(out)
def metrics(p):
    pred=np.argmax(p.predictions,axis=-1)
    gold=[[LABELS[y] for y in ys if y!=-100] for ys in p.label_ids]
    guesses=[[LABELS[x] for x,y in zip(xs,ys) if y!=-100] for xs,ys in zip(pred,p.label_ids)]
    return {'precision':precision_score(gold,guesses),'recall':recall_score(gold,guesses),'f1':f1_score(gold,guesses)}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('reviewed');ap.add_argument('--output',default='paklitgeo-model');a=ap.parse_args()
    set_seed(28); rows=load_reviewed(a.reviewed)
    # Hold both Shamsie books together; no author overlap across partitions.
    split={'City of Sin':'train','Written in':'train','twilight':'train','The Last White':'train','A Season':'validation','Home fire':'test','A God':'test'}
    groups={k:[r for r in rows if split[r['book']]==k] for k in ['train','validation','test']}
    if any(not v for v in groups.values()): raise ValueError('Reviewed pages required in every author partition')
    for k,v in groups.items(): print(k,len(v),'pages',sum(len(r['spans']) for r in v),'spans')
    tok=AutoTokenizer.from_pretrained('distilbert-base-cased',use_fast=True)
    ds={k:make_dataset(v,tok) for k,v in groups.items()}
    model=AutoModelForTokenClassification.from_pretrained('distilbert-base-cased',num_labels=len(LABELS),id2label=dict(enumerate(LABELS)),label2id={x:i for i,x in enumerate(LABELS)})
    args=TrainingArguments(output_dir=a.output+'/checkpoints',eval_strategy='epoch',save_strategy='epoch',learning_rate=3e-5,per_device_train_batch_size=8,per_device_eval_batch_size=8,num_train_epochs=8,weight_decay=.01,load_best_model_at_end=True,metric_for_best_model='f1',greater_is_better=True,save_total_limit=2,report_to='none',seed=28)
    trainer=Trainer(model=model,args=args,train_dataset=ds['train'],eval_dataset=ds['validation'],processing_class=tok,data_collator=DataCollatorForTokenClassification(tok),compute_metrics=metrics,callbacks=[EarlyStoppingCallback(early_stopping_patience=2)])
    trainer.train(); trainer.save_model(a.output); tok.save_pretrained(a.output)
    result=trainer.evaluate(ds['test'],metric_key_prefix='test')
    Path(a.output,'evaluation.json').write_text(json.dumps({'partition':{k:len(v) for k,v in groups.items()},'window_level_seqeval':result},indent=2))
if __name__=='__main__':main()
