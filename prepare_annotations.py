"""Create PRIVATE Label Studio tasks; seed matches are suggestions, never ground truth."""
import argparse, json, re
from pathlib import Path
import fitz
def main():
    a=argparse.ArgumentParser(); a.add_argument('pdf_dir',type=Path); a.add_argument('output',type=Path); a.add_argument('--pages-per-book',type=int,default=18); args=a.parse_args()
    specs=json.loads(Path(__file__).with_name('seed-names.json').read_text())
    tasks=[]; report=[]
    for prefix,places,people in specs:
        path=next(p for p in args.pdf_dir.glob('*.pdf') if p.name.startswith(prefix))
        with fitz.open(path) as doc:
            pages=[p.get_text() for p in doc]
        available=[i for i,t in enumerate(pages) if len(t.strip())>=100]
        if not available: continue
        n=min(args.pages_per_book,len(available))
        chosen=sorted({available[round(j*(len(available)-1)/max(1,n-1))] for j in range(n)})
        for i in chosen:
            t=pages[i]; spans=[]
            for label,names in [('LOC',places),('PERSON',people)]:
                for name in names:
                    if not name or name in ('Anarkali','Ali','Napier','Ravi'): continue
                    for m in re.finditer(r'(?<!\w)'+r'\s+'.join(map(re.escape,name.split()))+r'(?!\w)',t):
                        spans.append((m.start(),m.end(),label))
            selected=[]
            for start,end,label in sorted(set(spans),key=lambda x:(-(x[1]-x[0]),x[0])):
                if any(start<b and end>a for a,b,_ in selected): continue
                selected.append((start,end,label))
            result=[{'id':f's{j}','from_name':'ner','to_name':'text','type':'labels','value':{'start':a,'end':b,'text':t[a:b],'labels':[label]}} for j,(a,b,label) in enumerate(sorted(selected))]
            tasks.append({'data':{'text':t,'book':prefix,'page':i+1,'review_note':'Check narrative vs paratext; omit non-narrative pages from reviewed export.' if i<20 or i>=len(pages)-8 else 'Review complete page; suggested labels are incomplete.'},'predictions':[{'model_version':'weak-seed-v28','result':result}]})
        report.append({'book':prefix,'pages':len(pages),'pages_with_text':sum(bool(t.strip()) for t in pages),'pages_below_100_chars':sum(len(t.strip())<100 for t in pages),'characters':sum(map(len,pages)),'sampled_pages':len(chosen),'sample_page_numbers':[i+1 for i in chosen]})
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/'label-studio-private.json').write_text(json.dumps(tasks,ensure_ascii=False))
    (args.output/'coverage.json').write_text(json.dumps(report,indent=2))
    print('Private tasks:',len(tasks),'suggested spans:',sum(len(t['predictions'][0]['result']) for t in tasks))
if __name__=='__main__':main()
