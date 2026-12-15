"""Build a custom-model index after training and ONNX export.
Usage: python deploy_model.py https://YOUR.github.io/REPO/models/ RUN_ID
Host files at models/paklitgeo/onnx/model.onnx and tokenizer/config at models/paklitgeo/.
The model is primary NER; existing contextual classifier and strict verification remain.
"""
import argparse,json,re
from pathlib import Path
from urllib.parse import urlparse
a=argparse.ArgumentParser();a.add_argument('model_root');a.add_argument('run_id');args=a.parse_args()
if urlparse(args.model_root).scheme!='https' or not re.fullmatch(r'[A-Za-z0-9_-]+',args.run_id):raise ValueError('HTTPS root and unique safe run identifier required')
root=Path(__file__).parent; html=(root/'index.html').read_text();worker=(root/'litgeo-ner-worker.js').read_text()
new=worker.replace('env.allowLocalModels=false;', 'env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath='+json.dumps(args.model_root.rstrip('/')+'/')+';').replace("'Xenova/bert-base-NER',{device,dtype:'q8'", "'paklitgeo',{device,dtype:'fp32'")
pattern=r'const nerWorkerSource="(?:\\.|[^"\\])*";'
html,n=re.subn(pattern,lambda _: 'const nerWorkerSource='+json.dumps(new)+';',html,count=1)
if n!=1:raise ValueError('Embedded worker not found')
html=html.replace("geo-litgeo-v28-annotation-gates-1","geo-litgeo-v28-model-"+args.run_id)
# invalidate model-dependent extraction caches too (inspect existing key prefixes)
html=html.replace("ner:v25-offset-q8-window65:", "ner:v28-custom-"+args.run_id+":")
(root/'index-custom-model.html').write_text(html)
print('Created index-custom-model.html. Verify hosted inference before deployment.')
