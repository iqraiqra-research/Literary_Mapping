import fitz,glob,re,json,collections,pathlib,random,numpy as np
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
P=pathlib.Path(__file__).resolve().parent; specs=[('City of Sin', ['Lahore','Mall Road','Hira Mandi','Anarkali','Ravi','Badshahi Mosque','Lahore Fort','Shalimar Gardens','Jail Road','Sheesh Mahal','Shahdara','Peshawar','Calcutta'],['Qasim','Zaitoon','Akbar','Jehangir','Nur Jehan','Parizad','Tehmina','Bapsi','Ranjit Singh']),('Written in', ['Florida','Pakistan','Lahore','Karachi','Islamabad','America'],['Naila','Saif','Carla','Eric','Imran','Mehnaz','Shaista','Roohi','Jehan']),('Home fire',['Amherst','Massachusetts','London','Northampton','Pakistan','Trafalgar Square','National Gallery','Victoria Park','The Savoy','Smith College','Dubai','Helsinki'],['Isma','Aneeka','Parvaiz','Eamonn','Hira Shah','Karamat']),('twilight',['Delhi','Chandni Chowk','Jama Masjid','Lahore','India','Karachi','Bombay','Red Fort'],['Mir Nihal','Asghar','Bilqeece','Begam Nihal','Mehro','Habibuddin']),('The Last White',[''],['Anders','Oona']),('A God',['Peshawar','Labraunda','Caria','Indus','London','Turkey','Egypt','Aegean Sea','Taxila','Qissa Khwani'],['Vivian','Viv','Tahsin Bey','Scylax','Darius','Alice','Qayyum','Najeeb']),('A Season',['Karachi','Sindh','Hyderabad','Thatta','Dubai','Jinnah Airport','Bilawal House','Keamari','Napier Mole Road','Thar Desert','Indus River'],['Ali Sikandar','Ali','Ameena','Jehangir','Sunita','Napier','Jephson','Benazir Bhutto','Haris','Sikandar'])]
# Context-only features: no candidate spelling or book identity.
def feat(l,r,n):
 a=re.findall(r'[a-z]+',l.lower())[-5:]; b=re.findall(r'[a-z]+',r.lower())[:5]; d={'bias':1,'multi':int(n>1)}
 for side,seq in [('L',a[::-1]),('R',b)]:
  for i,w in enumerate(seq): d[f'{side}{i}:{w}']=1; d[f'{side}any:{w}']=1
  for i in range(len(seq)-1):d[f'{side}pair:{seq[i]}_{seq[i+1]}']=1
 return d
rows=[]; stats=[]
for j,(prefix,places,people) in enumerate(specs):
 path=next(x for x in glob.glob('/mnt/data/*.pdf') if pathlib.Path(x).name.startswith(prefix)); doc=fitz.open(path); count=0; pages=0; chars=0; samples=[]
 for i,p in enumerate(doc):
  t=p.get_text(); chars+=len(t); pages+=bool(t.strip()); t=re.sub(r'\s+',' ',t)
  if i< (18 if j==2 else 20 if j==3 else 14 if j==5 else 8 if j==4 else 7 if j==1 else 4 if j==6 else 7):continue
  for label,names in [(1,places),(0,people)]:
   for name in names:
    if not name:continue
    for m in re.finditer(r'(?<!\w)'+re.escape(name)+r'(?!\w)',t):
     l=t[max(0,m.start()-120):m.start()];r=t[m.end():m.end()+120]
     # Anarkali and Ali can be either; skip ambiguous training seeds unless context is explicit.
     if name=='Anarkali':continue
     if name=='Ali' and not re.match(r"\s*(?:[’']s|said|asked|looked|had|was|could|would|did|thought|felt|told|went|sat|stood|returned|growled|clicked|skimmed|paused|drove|whispered)",r,re.I):continue
     samples.append((j,label,name,feat(l,r,len(name.split()))))
 # Cap each seed to reduce character dominance, deterministic random sample
 rng=random.Random(26); rng.shuffle(samples); counts=collections.Counter()
 for row in samples:
  key=(row[1],row[2]);
  if counts[key]<65: rows.append(row);counts[key]+=1
 stats.append({'book':prefix,'pages':len(doc),'pages_with_text':pages,'characters':chars,'weak_labels':sum(counts.values())})
print(stats,flush=True)
# Leave-one-book-out evaluation of weak labels, not gold annotation.
allpred=[];ally=[];folds=[]
for j in range(7):
 tr=[x for x in rows if x[0]!=j];te=[x for x in rows if x[0]==j];v=DictVectorizer(); X=v.fit_transform([x[3] for x in tr]); m=LogisticRegression(C=.5,class_weight='balanced',max_iter=500).fit(X,[x[1] for x in tr]); y=[x[1] for x in te]; pred=m.predict(v.transform([x[3] for x in te])); allpred.extend(pred.tolist());ally+=y;folds.append({'book':specs[j][0],'examples':len(y),'correct':int(sum(pred==y))})
v=DictVectorizer();X=v.fit_transform([x[3] for x in rows]);m=LogisticRegression(C=.5,class_weight='balanced',max_iter=500).fit(X,[x[1] for x in rows]); weights={k:round(float(w),7) for k,w in zip(v.get_feature_names_out(),m.coef_[0]) if abs(w)>.015}; model={'version':'pk-literary-context-1','intercept':float(m.intercept_[0]),'weights':weights,'training_examples':len(rows)}
(P/'corpus-model.json').write_text(json.dumps(model,separators=(',',':')));(P/'CORPUS-REPORT.json').write_text(json.dumps({'corpus':stats,'class_counts':dict(collections.Counter(x[1] for x in rows)),'held_out_book_results':folds,'weak_label_metrics':classification_report(ally,allpred,output_dict=True,zero_division=0)},indent=2));print(classification_report(ally,allpred,zero_division=0))
