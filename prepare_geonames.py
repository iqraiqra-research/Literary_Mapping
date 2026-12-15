"""Convert a downloaded GeoNames country ZIP to auditable JSONL. Not automatically embedded."""
import argparse,zipfile,json
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument("zip");p.add_argument("output");a=p.parse_args()
with zipfile.ZipFile(a.zip) as z,open(a.output,"w",encoding="utf-8") as out:
    for name in z.namelist():
        if not name.endswith(".txt") or name.lower().startswith("readme"):continue
        for line in z.open(name):
            f=line.decode("utf-8").rstrip("\n").split("\t")
            if len(f)!=19:continue
            try:lat,lon=float(f[4]),float(f[5])
            except ValueError:continue
            if not (-90<=lat<=90 and -180<=lon<=180):continue
            r={"source_id":"geonames:"+f[0],"source":"https://www.geonames.org/"+f[0]+"/","name":f[1],"aliases":[x for x in f[3].split(",") if x],"latitude":lat,"longitude":lon,"feature_class":f[6],"feature_code":f[7],"country":f[8],"admin_codes":f[10:14]}
            out.write(json.dumps(r,ensure_ascii=False)+"\n")
