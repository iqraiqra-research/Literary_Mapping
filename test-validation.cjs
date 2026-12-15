// Offline integration test: reads real embedded GeoNames/HOT rows and the production adapter.
// The supplied NER annotations and contextual classifier outputs are test inputs, NOT measured model output.
const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib'),assert=require('assert/strict'),{performance}=require('perf_hooks');
const root=__dirname,html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const engine=fs.readFileSync(path.join(root,'litgeo-engine.js'),'utf8'),adapter=fs.readFileSync(path.join(root,'litgeo-adapter.js'),'utf8');
const baselinePath=path.join(root,'tests','v24-engine-baseline.js');
const old=require(baselinePath);
const get=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,' ').trim();
const names=new Set(['ali','fatima','hassan','sara','khan','hope','rose','victoria','smith','jordan','paris','london','pakistan','amherst','massachusetts','europe','helsinki','dubai','national gallery','the national gallery','victoria park','the savoy','savoy','trafalgar square','smith college','lahore','karachi','islamabad','johar town','garden town','model town','barkat market','liberty market','lahore high court','mall road','hyderabad','supreme court','supreme court lahore registry','the','a','an','gallery','market','street','road','home','garden','college','park','school','court','love','liberty']);
const readData=id=>zlib.gunzipSync(Buffer.from(html.match(new RegExp('id="'+id+'">\\s*([\\s\\S]*?)\\s*</script>'))[1],'base64')).toString('utf8');
const geonames=readData('embeddedPakistanGeoNames').split(/\r?\n/).filter(line=>{const f=line.split('\t');return f.length>=19&&(f[7]==='ADM2'||[f[1],f[2],...f[3].split(',')].some(a=>names.has(norm(a))));}).join('\n');
const hot=JSON.parse(readData('embeddedHOT')).filter(r=>[r[0],...r[5]].some(a=>names.has(norm(a))));
const ctx=vm.createContext({console,setTimeout,clearTimeout,Map,Set,structuredClone,performance,importedGeo:new Map(),pkKey:norm,located:p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)});
vm.runInContext(engine,ctx);
// Exact production functions plus the original application records. The test keeps only relevant imported rows.
vm.runInContext(get('function preciseGeoCategory(', '\nfunction ') /* replaced below if function boundary is ambiguous */,ctx);
const snippets=get('const geoNorm=','async function loadEmbeddedPakistan('); // only the importer, not unrelated functions below it
const importer=snippets.slice(0,snippets.indexOf('const priorFindPlaces='));
const hotCategory=get('function hotCategory(','\nasync function loadHOT(');
const pk=JSON.parse(html.match(/const pkDetailed=(\[.*?\]);/)[1]);
const legacy=html.match(/const inheritedGeo=(\[.*?\]);/)[1];
const world=html.match(/const gazetteer=(\[.*?\]);/)[1];
async function setup(engineCode,adapterCode){const c=vm.createContext({console,setTimeout,clearTimeout,Map,Set,structuredClone,performance,pkKey:norm,located:p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng),geonames,hot,pk});vm.runInContext(engineCode,c);vm.runInContext(get('function preciseGeoCategory(', '\nfunction '),c);vm.runInContext(importer,c);vm.runInContext(hotCategory,c);vm.runInContext('const pkDetailed=pk;const pkDetailByName=new Map(pk.map(p=>[pkKey(p.name),p]));const pkAliasIndex=new Map();for(const p of pk)for(const a of [p.name,...p.aliases]){const k=pkKey(a);if(!pkAliasIndex.has(k))pkAliasIndex.set(k,[]);pkAliasIndex.get(k).push(p)};const inheritedGeo='+legacy+';const gazetteer='+world+';',c);await vm.runInContext('importGeoNames(geonames)',c);vm.runInContext("for(const [name,lat,lng,id,cat,aliases,district,province] of hot)addGeoRecord(name,lat,lng,'hot:'+id,'OpenStreetMap / HOT · '+cat.replaceAll('_',' ')+' · '+id,aliases,district,hotCategory(cat),province)",c);vm.runInContext(adapterCode.slice(0,adapterCode.indexOf('// The old functions remain')),c);const ix=await vm.runInContext('buildLitGeoIndex()',c);const api=vm.runInContext('LitGeo',c);return {ix,api};}
function spans(text,annotations){const out=[];for(const [phrase,label,score=.98,occurrence=0] of annotations){let at=-1;for(let i=0;i<=occurrence;i++)at=text.indexOf(phrase,at+1);if(at<0)throw Error('Bad annotation '+phrase+' in '+text);out.push({start:at,end:at+phrase.length,label,score});}return out;}
// Test cases intentionally include incorrect NER predictions, as well as correct predictions.
// Expected array lists mapped mention surface forms; the identity test separately inspects coordinates/source.
const cases=[
 ['The boy walked home.',[['The','LOC'],['home','LOC']],[]],
 ['Hope filled her heart. Liberty was important to him.',[['Hope','LOC'],['Liberty','LOC']],[]],
 ['Ali smiled at Fatima. Hassan opened the door. Sara spoke to Khan.',[['Ali','LOC'],['Fatima','PER'],['Hassan','LOC'],['Sara','LOC'],['Khan','LOC']],[]],
 ['Rose was her friend.',[['Rose','LOC']],[]],
 ['She spoke to Ali.',[['Ali','LOC']],[]],
 ['She was waiting for Fatima.',[['Fatima','PER']],[]],
 ['She walked to Ali.',[['Ali','PER']],[]],
 ['He met Jordan. Jordan smiled at her.',[['Jordan','LOC',.98,0],['Jordan','PER',.99,1]],[]],
 ['She travelled to Jordan.',[['Jordan','LOC']],['Jordan']],
 ['Paris was her daughter’s name.',[['Paris','LOC']],[]],
 ['They travelled to Paris, France.',[['Paris','LOC']],['Paris']],
 ['They travelled to Paris, Texas.',[['Paris','LOC']],['Paris']],
 ['They travelled to Paris.',[['Paris','LOC']],[]], // geographical meaning supported, identity ambiguous
 ['She entered the garden. They went to the market.',[['garden','LOC'],['market','LOC']],[]],
 ['She lived in Garden Town, Lahore.',[['Garden Town','LOC'],['Lahore','LOC']],['Garden Town','Lahore']],
 ['She visited Barkat Market in Lahore.',[['Barkat Market','ORG'],['Lahore','LOC']],['Barkat Market','Lahore']],
 ['They gathered outside Lahore High Court.',[['Lahore High Court','ORG']],['Lahore High Court']],
 ['The National Gallery acquired a painting.',[['National Gallery','ORG']],[]],
 ['She visited National Gallery in London. She walked through Victoria Park. They stayed at the Savoy. She walked down to Trafalgar Square.',[['London','LOC'],['National Gallery','ORG'],['Victoria Park','ORG'],['the Savoy','ORG'],['Trafalgar Square','LOC']],['National Gallery','London','Victoria Park','the Savoy','Trafalgar Square']],
 ['They drove to Hyderabad, India.',[['Hyderabad','LOC']],['Hyderabad']],
 ['They drove to Hyderabad, Pakistan.',[['Hyderabad','LOC'],['Pakistan','LOC']],['Pakistan']],
 ['They drove to the city of Hyderabad, Pakistan.',[['Hyderabad','LOC'],['Pakistan','LOC']],['Hyderabad','Pakistan']],
 ['They travelled to London. They arrived to stay at the Savoy. She walked down to Trafalgar Square to see the National Gallery, and they set off for Victoria Park.',[['London','LOC'],['the Savoy','ORG'],['Trafalgar Square','LOC'],['National Gallery','ORG'],['Victoria Park','LOC']],['London','the Savoy','Trafalgar Square','the National Gallery','Victoria Park']],
 ['Victoria opened the door. Smith was her friend. They visited Smith College in Massachusetts.',[['Victoria','PER'],['Smith','PER'],['Smith College','ORG'],['Massachusetts','LOC']],['Smith College','Massachusetts']],
 ['The traveller imagined an unknown fictional place called Neverland.',[['Neverland','LOC']],[]],
 ['She travelled to Jordan. Jordan spoke to her. She travelled to Jordan.',[['Jordan','LOC',.98,0],['Jordan','PER',.98,1],['Jordan','LOC',.98,2]],['Jordan','Jordan']],
 ['She gazed at Rose.',[['Rose','LOC']],[]], // semantic veto injected below
 ['They walked through a place called Rose.',[['Rose','PER']],[]], // conflicting PERSON remains unmapped
];
const namesOf=(result,api,text)=>Array.from(result.places).filter(p=>api.eligibleRow?api.eligibleRow(p,text):api.valid(p)).flatMap(p=>p.mentions.map(m=>m.raw)).sort();
const sem=async items=>items.map(i=>({label:/\b(?:gazed at Rose|spoke to|smiled|was her friend)\b/i.test(i.sentence)?'nonplace':'place',score:.99}));
const stats=(p,e)=>{let a=p.slice(),tp=0;for(const x of e){const i=a.indexOf(x);if(i>=0){tp++;a.splice(i,1);}}return {tp,fp:a.length,fn:e.length-tp};};
(async()=>{const base=await setup(fs.readFileSync(baselinePath,'utf8'),fs.readFileSync(path.join(root,'tests','v24-adapter-baseline.js'),'utf8'));const v=await setup(engine,adapter);const log=[];const sums={v24:{tp:0,fp:0,fn:0},v25:{tp:0,fp:0,fn:0}};let failures=0;let start=performance.now();for(const [text,labels,expected] of cases){const ss=spans(text,labels),r=await v.api.analyse(text,v.ix,ss,()=>{},sem),prior=await base.api.analyse(text,base.ix,ss,()=>{},sem);const actual=namesOf(r,v.api,text),previous=namesOf(prior,base.api,text),pass=JSON.stringify(actual)===JSON.stringify(expected.slice().sort());if(!pass)failures++;for(const [key,arr] of [['v24',previous],['v25',actual]]){const q=stats(arr,expected);for(const k in q)sums[key][k]+=q[k];}let line=`${pass?'PASS':'FAIL'} ${text}\n  expected: ${JSON.stringify(expected)}\n  V24: ${JSON.stringify(previous)}\n  V26: ${JSON.stringify(actual)}\n  unresolved: ${r.places.filter(p=>!v.api.eligibleRow(p,text)).map(p=>p.name+' ('+p.source+')').join('; ')}`;log.push(line);console.log(line);if(/Trafalgar Square/.test(text)){for(const name of ['Trafalgar Square','National Gallery','Victoria Park','The Savoy']){const p=r.places.find(x=>x.name===name&&v.api.eligibleRow(x,text));assert.ok(p&&p.country==='United Kingdom'&&p.lat>51&&p.lat<52, name+' must map to London');}}if(/Paris, France/.test(text)){const p=r.places.find(x=>x.name==='Paris'&&v.api.eligibleRow(x,text));assert.equal(p?.sourceId,'geonames:2988507');}if(/Paris, Texas/.test(text)){const p=r.places.find(x=>x.name==='Paris'&&v.api.eligibleRow(x,text));assert.equal(p?.sourceId,'geonames:4717560');}if(/Hyderabad, India/.test(text)){const p=r.places.find(x=>x.name==='Hyderabad'&&v.api.eligibleRow(x,text));assert.equal(p?.sourceId,'geonames:1269843');}for(const p of r.places.filter(p=>v.api.eligibleRow(p,text)))assert.ok(p.mentions.every(m=>m.gates.text&&m.gates.meaning&&m.gates.record&&m.gates.identity&&m.gates.coordinates&&m.gates.noContradiction));}
 // Negative semantic decision cannot be overridden by a LOC prediction or matching source.
 const text='Rose was visible in the distance.';const r=await v.api.analyse(text,v.ix,spans(text,[['Rose','LOC']]),()=>{},async batch=>batch.map(()=>({label:'nonplace',score:.99})));assert.deepEqual(namesOf(r,v.api,text),[]);log.push('PASS secondary neural non-place verdict vetoes a source match and LOC annotation.');
 // The render/cache guard removes old rows and prevents coordinates altered after validation.
 const t='She travelled to Jordan.',r2=await v.api.analyse(t,v.ix,spans(t,[['Jordan','LOC']]),()=>{},sem),p=r2.places.find(x=>v.api.eligibleRow(x,t));assert.ok(p);assert.equal(v.api.eligibleRow({...p,lat:p.lat+1},t),false);assert.equal(v.api.safeRows([{...p,validationVersion:'old'}],t).length,0);assert.equal(v.api.safeRows([{...p,lat:p.lat+1}],t)[0].lat,null);log.push('PASS render/cache guard blocks changed coordinates and old version rows.');
 // Do not invent coordinates when a legacy reference is present but lacks a traceable source.
 const t2='She travelled to a city called Neverland.',x={name:'Neverland',category:'City',lat:1,lng:2,source:'Original application reference'};const noSourceIx=v.api.index([['Neverland',x]]),a=await v.api.analyse(t2,noSourceIx,spans(t2,[['Neverland','LOC']]),()=>{},sem);assert.deepEqual(namesOf(a,v.api,t2),[]);log.push('PASS coordinate-bearing unsourced legacy record cannot enter map.');
 const offsetFn=vm.runInNewContext(get('function nerSpans(results)','\nfunction applyNerEvidence')+';nerSpans');const badOffsets=offsetFn([{base:0,text:'The boy saw Ali. Ali smiled.',entities:[{word:'Ali',start:0,end:3,score:.99,entity_group:'LOC'},{word:'##li',start:13,end:15,score:.99,entity_group:'LOC'},{word:'boy',start:4,end:7,score:.99,entity_group:'O'}]}]);assert.equal(badOffsets.length,0);const duplicateOffsets=offsetFn([{base:0,text:'Ali smiled.',entities:[{word:'Ali',start:0,end:3,score:.99,entity_group:'PER'}]},{base:0,text:'Ali smiled.',entities:[{word:'Ali',start:0,end:3,score:.95,entity_group:'PER'}]}]);assert.equal(duplicateOffsets.length,1);log.push('PASS production NER offset parser rejects wrong/repeated-span guesses, standalone WordPiece fragments, O tags, and duplicate windows.');
 const t3='They stayed at The Savoy in London.',r3=await v.api.analyse(t3,v.ix,spans(t3,[['The Savoy','ORG'],['London','LOC']]),()=>{},sem);assert.ok(r3.places.some(p=>p.name==='The Savoy'&&v.api.eligibleRow(p,t3)));log.push('PASS full facility name preserves leading article.');
 for(const key of ['v24','v25']){const {tp,fp,fn}=sums[key];const precision=tp/(tp+fp),recall=tp/(tp+fn);log.push(`${key==='v25'?'V26':key.toUpperCase()} controlled target-mention map decisions (NOT corpus-wide extraction accuracy): TP=${tp}, FP=${fp}, FN=${fn}; precision=${(100*precision).toFixed(1)}%, recall=${(100*recall).toFixed(1)}%, F1=${(200*precision*recall/(precision+recall)).toFixed(1)}%.`);}
 log.push(`${cases.length-failures}/${cases.length} annotated integration examples matched their expected map outputs. Controlled engine execution elapsed ${(performance.now()-start).toFixed(0)} ms including both versions; NOT live inference or real-book timing.`);
 log.push(`Imported fixture: ${geonames.split('\n').length} GeoNames rows (includes administrative district records), ${hot.length} OSM/HOT rows from application's actual embedded data. Test used supplied annotations and simulated semantic decisions. Targets are selected test mentions; the expected set is not an exhaustive annotation of every geographic word in each sentence. No live neural inference, full book, coordinate accuracy benchmark, or real browser/Leaflet rendering tested.`);fs.writeFileSync(path.join(root,'TEST-RESULTS-V25.txt'),log.join('\n')+'\n');console.log(log.slice(-7).join('\n'));if(failures)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1;});
