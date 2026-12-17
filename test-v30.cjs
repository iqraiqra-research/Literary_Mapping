// Offline integration test: reads real embedded GeoNames/HOT rows and the production adapter.
// The supplied NER annotations and contextual classifier outputs are test inputs, NOT measured model output.
const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib'),assert=require('assert/strict'),{performance}=require('perf_hooks');
const root=__dirname,html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const engine=fs.readFileSync(path.join(root,'litgeo-engine.js'),'utf8'),adapter=fs.readFileSync(path.join(root,'litgeo-adapter.js'),'utf8');
const baselinePath=path.join(root,'tests','v24-engine-baseline.js');
const old=require(baselinePath);
const get=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,' ').trim();
const names=new Set(['badshahi mosque','lahore fort','ravi','ravi river','river ravi','lawrence gardens','bagh e jinnah','jinnah garden','mumbai','bombay','kolkata','calcutta','sindh','sind','florida','lahore high court','national gallery','victoria park','ali','fatima','hassan','sara','khan','hope','rose','victoria','smith','jordan','paris','london','pakistan','amherst','massachusetts','europe','helsinki','dubai','national gallery','the national gallery','victoria park','the savoy','savoy','trafalgar square','smith college','lahore','karachi','islamabad','johar town','garden town','model town','barkat market','liberty market','lahore high court','mall road','hyderabad','supreme court','supreme court lahore registry','the','a','an','gallery','market','street','road','home','garden','college','park','school','court','love','liberty']);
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



require('./litgeo-openai.js');
const AI=require('./litgeo-v30.js');
const c={provider:'openai',mode:'enhanced',endpoint:'http://127.0.0.1:8765/api/litgeo',model:'gpt-5-mini',consent:true};
let passed=0;const pass=x=>{console.log('PASS '+x);passed++};
const ann=(raw,category,evidence,occurrence=0)=>({raw,category,evidence,occurrence});
(async()=>{
 assert.equal(AI.configOf({...c,consent:false}),null);assert.equal(AI.configOf({...c,endpoint:'http://evil.example/api/litgeo'}),null);assert.ok(AI.configOf(c));pass('Consent and HTTPS/loopback endpoint restrictions.');
 const long=('Lahore and Karachi. 🧭\n\n').repeat(2000),wins=AI.windows(long);assert.equal(wins[0].base,0);assert.equal(wins.at(-1).base+wins.at(-1).text.length,long.length);assert.ok(wins.every((w,i)=>!i||wins[i-1].base+wins[i-1].text.length>=w.base));pass('All text covered, including final window and Unicode.');
 const phrase='Jordan smiled. She travelled to Jordan.';const w={base:20,text:phrase};
 const payload={mentions:[ann('Jordan','PERSON','Jordan smiled.',0),ann('Jordan','COUNTRY','She travelled to Jordan.',1)]};
 const rows=AI.validated(w,payload);assert.equal(rows[1].start,20+phrase.lastIndexOf('Jordan'));assert.throws(()=>AI.validated(w,{mentions:[ann('Jordan','COUNTRY','Jordan smiled.',1)]}));assert.throws(()=>AI.validated(w,{mentions:[ann('Paris','CITY',phrase)]}));assert.throws(()=>AI.validated(w,{mentions:[ann('Jor','CITY',phrase)]}));pass('Exact mention, occurrence, evidence and word boundaries enforced.');
 let count=0;const cacheMap=new Map(),cache=async(k,v)=>v===undefined?cacheMap.get(k):cacheMap.set(k,v);const mock=async(url,req)=>{count++;const b=JSON.parse(req.body);assert.equal(b.kind,'discover');assert.equal(b.data.passage,phrase);return {ok:true,json:async()=>({result:payload,usage:{input_tokens:50,output_tokens:20}})}};
 let r=await AI.discover(phrase,c,{fetcher:mock,cache,cacheKey:'test'});assert.equal(r.stats.completed,1);assert.equal(r.stats.inputTokens,50);r=await AI.discover(phrase,c,{fetcher:mock,cache,cacheKey:'test'});assert.equal(count,1);assert.equal(r.stats.cacheHits,1);pass('Structured OpenAI request and cache reuse, usage from response.');
 const failure=await AI.discover(long,c,{fetcher:async()=>({ok:false,status:429})});assert.ok(failure.stats.error);assert.equal(failure.stats.completed,0);pass('Rate limit stops incomplete discovery without a successful result.');
 const {ix,api}=await setup(engine,adapter);
 const source='She travelled to Jordan. Jordan smiled at her.';const discovery=AI.validated({base:0,text:source},{mentions:[ann('Jordan','COUNTRY','She travelled to Jordan.',0),ann('Jordan','PERSON','Jordan smiled at her.',1)]});
 const found=await api.analyse(source,ix,AI.toSpans(discovery),()=>{},sem);assert.deepEqual(namesOf(found,api,source),['Jordan']);pass('Independent discovery recovers a place with zero primary NER spans and rejects same-name person.');
 const negative='They travelled to Jordan.';const neg=AI.validated({base:0,text:negative},{mentions:[ann('Jordan','NON_LOCATION',negative)]});const rejected=await api.analyse(negative,ix,[...spans(negative,[['Jordan','LOC']]),...AI.toSpans(neg)],()=>{},sem);assert.deepEqual(namesOf(rejected,api,negative),[]);pass('Explicit negative annotation blocks same-occurrence marker.');
 const whole=Array.from({length:105},()=> 'The streets of Jordan were unfamiliar to her.').join(' '),ss=[...whole.matchAll(/Jordan/g)].map(m=>({start:m.index,end:m.index+6,label:'LOC',score:.98}));let reviewed=0;const review=async items=>{reviewed+=items.length;return items.map(i=>({id:i.id,raw:i.raw,start:i.start,end:i.end,decision:'uncertain',recordId:null,evidence:''}));};review.full=true;
 const checked=await api.analyse(whole,ix,ss,()=>{},async items=>items.map(()=>({label:'place',score:.51})),review);assert.equal(checked.audit.advancedSkipped,0);assert.ok(reviewed>96);pass('V30 review does not silently impose V29 96-candidate budget.');
 const synthetic='They went to London. They stayed at the Savoy. She walked down to Trafalgar Square to see the National Gallery and continued to Victoria Park.';
 const sr=await api.analyse(synthetic,ix,AI.toSpans(AI.validated({base:0,text:synthetic},{mentions:[ann('London','CITY',synthetic),ann('the Savoy','HOTEL',synthetic),ann('Trafalgar Square','SQUARE',synthetic),ann('the National Gallery','ART_GALLERY',synthetic),ann('Victoria Park','PARK',synthetic)]})),()=>{},sem);
 assert.deepEqual(namesOf(sr,api,synthetic),['London','Trafalgar Square','Victoria Park','the National Gallery','the Savoy'].sort());pass('London facilities mapped through verified sources with supplied annotations and no primary NER.');
 if(process.argv[2]){
  const txt=fs.readFileSync(process.argv[2],'utf8').replace(/([\p{L}])-\s*\n\s*([\p{Ll}])/gu,'$1$2').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n');
  const start=txt.indexOf('Terry Lone, née'),end=txt.indexOf('a country she’d never heard of',start)+36;
  const passage=txt.slice(start,end);assert.ok(passage.includes('Victoria Park')&&passage.includes('Pakistan'));
  const targets=['Amherst','Massachusetts','Europe','Helsinki','Dubai','London','Smith College','the Savoy','Trafalgar Square','the National Gallery','Victoria Park','Pakistan'];
  const targetSpans=targets.filter(n=>passage.includes(n)).map(n=>[n,'LOC']);const actual=await api.analyse(passage,ix,spans(passage,targetSpans),()=>{},sem);
  const mapped=namesOf(actual,api,passage);console.log('Actual Home Fire passage (supplied target NER labels / simulated semantic classifications; not live inference):');
  for(const n of targets)console.log(n+': '+(mapped.includes(n)?'mapped':actual.places.some(p=>p.mentions.some(m=>m.raw===n))?'unresolved':'not mapped'));
 }
 console.log(passed+' targeted V30 test groups passed. No real model calls.');
})().catch(e=>{console.error(e);process.exitCode=1});
