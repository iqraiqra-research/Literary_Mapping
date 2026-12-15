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

(async()=>{const v26=await setup(fs.readFileSync(path.join(root,'tests','v26-engine-baseline.js'),'utf8'),fs.readFileSync(path.join(root,'tests','v26-adapter-baseline.js'),'utf8'));const v27=await setup(engine,adapter);
const samples=[
 ['She visited the National\nGallery in London.',[],['the National\nGallery']],
 ['Victoria Park was filled with music in London.',[],['Victoria Park']],
 ['The National Gallery stood nearby in London.',[],['The National Gallery']],
 ['Lahore was once described as a historic city.',[],['Lahore']],
 ['She travelled to Bombay.',[['Bombay','LOC']],['Bombay']],
 ['She travelled to Calcutta.',[['Calcutta','LOC']],['Calcutta']],
 ['She travelled to Florida.',[['Florida','LOC']],['Florida']],
 ['Victoria smiled at her.',[['Victoria','LOC']],[]],
 ['The gallery displayed paintings.',[],[]],
 ['She gazed at Rose.',[['Rose','LOC']],[]],
 ['She travelled to a city called Caspatyrus.',[['Caspatyrus','LOC']],[]]
];
const log=[];const sums=[{tp:0,fp:0,fn:0},{tp:0,fp:0,fn:0}];
for(const [text,labels,expected] of samples){const results=[];for(const [j,v] of [v26,v27].entries()){const result=await v.api.analyse(text,v.ix,spans(text,labels),()=>{},sem);const raw=namesOf(result,v.api,text);const relevant=raw.filter(x=>expected.includes(x)||!['London'].includes(x));const score=stats(relevant,expected);for(const k of Object.keys(score))sums[j][k]+=score[k];results.push({mapped:raw,unresolved:result.places.filter(x=>!v.api.eligibleRow(x,text)).map(x=>x.name)});}log.push(JSON.stringify({text,expected,v26:results[0],v27:results[1]}));}
log.push('Target mention counts: '+JSON.stringify(sums));log.push('Controlled synthetic cases, selected mentions only; supplied NER annotations and simulated contextual decisions. Not a held-out full-book benchmark.');fs.writeFileSync(path.join(root,'RECOVERY-TESTS-V27.txt'),log.join('\n')+'\n');console.log(log.join('\n'));})().catch(e=>{console.error(e);process.exitCode=1;});
