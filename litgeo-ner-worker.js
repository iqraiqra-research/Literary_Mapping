let model=null,backend='wasm',library;
async function load(device,id){library??=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');const {pipeline,env}=library;env.allowLocalModels=false;env.useBrowserCache=true;model=await pipeline('token-classification','Xenova/bert-base-NER',{device,dtype:'q8',progress_callback:()=>self.postMessage({id,activity:true})});backend=device;}
async function choose(id,forceWasm){if(model&&(!forceWasm||backend==='wasm'))return;if(model){try{await model.dispose();}catch{}model=null;}if(!forceWasm&&self.navigator?.gpu){try{if(await navigator.gpu.requestAdapter()){await load('webgpu',id);return;}}catch(e){model=null;}}await load('wasm',id);}
// Keep V20's normal context windows. Recursively split any window that exceeds the BERT token limit.
function safeChunks(c){const n=model.tokenizer.encode(c.text,{add_special_tokens:true}).length;if(n<=512)return [c];const words=[...c.text.matchAll(/\S+/gu)];let l,r;if(words.length>=4){const mid=Math.floor(words.length/2),overlap=Math.min(12,Math.floor(words.length/4));l=words[mid+overlap].index;r=words[mid-overlap].index;}else{const chars=Array.from(c.text);if(chars.length<2)throw Error('Cannot split oversized tokenizer input');const mid=Math.floor(chars.length/2),o=Math.min(16,Math.floor(chars.length/4));l=chars.slice(0,mid+o).join('').length;r=chars.slice(0,mid-o).join('').length;}if(l<=0||l>=c.text.length||r<=0||r>=c.text.length)throw Error('Cannot safely split tokenizer input');return [...safeChunks({base:c.base,text:c.text.slice(0,l)}),...safeChunks({base:c.base+r,text:c.text.slice(r)})];}
// Adaptive batching; exact text reuse only within the same model/backend.
const windowMemo=new Map();let batchTarget=4,goodBatches=0,memoBackend=null;
function remember(text,entities){if(windowMemo.size>=1024)windowMemo.delete(windowMemo.keys().next().value);windowMemo.set(text,entities);}
async function infer(chunks,id){
 if(memoBackend!==backend){windowMemo.clear();memoBackend=backend;batchTarget=backend==='webgpu'?8:4;goodBatches=0;}
 const prepared=chunks.flatMap(safeChunks),results=new Array(prepared.length),pending=new Map();
 for(let j=0;j<prepared.length;j++){const c=prepared[j];if(windowMemo.has(c.text))results[j]={...c,entities:windowMemo.get(c.text)};else{if(!pending.has(c.text))pending.set(c.text,[]);pending.get(c.text).push(j);}}
 const tasks=[...pending.entries()].sort((a,b)=>a[0].length-b[0].length);
 let i=0;while(i<tasks.length){const max=backend==='webgpu'?16:((self.navigator?.hardwareConcurrency||2)>=8?8:4);const batch=tasks.slice(i,i+Math.min(batchTarget,max));let output;const t=performance.now();
 try{output=await model(batch.map(c=>c[0]),{aggregation_strategy:'simple'});if(!Array.isArray(output)||output.length!==batch.length||!output.every(Array.isArray))throw Error('Batch shape unsupported');}
 catch(e){goodBatches=0;if(batch.length>1){batchTarget=Math.max(1,Math.floor(batch.length/2));continue;}output=[await model(batch[0][0],{aggregation_strategy:'simple'})];}
 for(let j=0;j<batch.length;j++){const [text,positions]=batch[j];remember(text,output[j]);for(const pos of positions)results[pos]={...prepared[pos],entities:output[j]};}
 i+=batch.length;const ms=performance.now()-t;if(ms<1200&&++goodBatches>=3){batchTarget=Math.min(max,batchTarget+1);goodBatches=0;}else if(ms>8000){batchTarget=Math.max(1,Math.floor(batchTarget/2));goodBatches=0;}self.postMessage({id,activity:true});
 }return results;
}
self.onmessage=async({data})=>{const {id,chunks,forceWasm}=data;try{await choose(id,forceWasm);self.postMessage({id,ready:true,backend});let results;try{results=await infer(chunks,id);}catch(e){if(backend!=='webgpu')throw e;try{await model.dispose();}catch{}model=null;await load('wasm',id);self.postMessage({id,ready:true,backend});results=await infer(chunks,id);}self.postMessage({id,results,covered:chunks.length,backend});}catch(e){self.postMessage({id,error:String(e.message||e)});}};