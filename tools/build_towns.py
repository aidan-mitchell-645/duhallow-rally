#!/usr/bin/env python3
"""Step 1 of the town data: project OpenStreetMap premises, car parks and street furniture into game metres.
Needs data/raw/pois.json and town_detail.json (tools/fetch_towns.sh). Writes data/raw/towns_xy.json for build_towns.mjs."""
import json,os,re
import numpy as np
from pyproj import Transformer
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW=ROOT+'/data/raw/'
M=json.loads(re.search(r'"?meta"?:\s*(\{[^}]*\})',open(ROOT+'/game/data/world.js').read(200000)).group(1))
T=Transformer.from_crs(4326,2157,always_xy=True)
def xy(lon,lat): e,n=T.transform(lon,lat); return [round(e-M['E0'],1),round(-(n-M['N0']),1)]
def where(e):
    if 'lat' in e: return xy(e['lon'],e['lat']),None
    g=[p for p in e.get('geometry') or [] if p]
    if len(g)>2:
        r=[xy(p['lon'],p['lat']) for p in g]; a=np.array(r[:-1]); return [round(float(v),1) for v in (a.min(0)+a.max(0))/2],r
    b=e.get('bounds'); return (xy((b['minlon']+b['maxlon'])/2,(b['minlat']+b['maxlat'])/2),None) if b else (None,None)
K=('shop','amenity','craft','office','tourism','leisure','healthcare'); out=dict(poi=[],park=[],node=[])
for e in json.load(open(RAW+'pois.json'))['elements']:
    p,ring=where(e); t=e['tags']
    if not p: continue
    if t.get('amenity')=='parking':
        if ring and t.get('access') not in('private',): out['park'].append(ring)
        continue
    k=next((t[a] for a in K if a in t),None)
    if t.get('amenity') in('post_box','fuel'): k=t['amenity']
    if k=='post_box': out['node'].append(['post',*p]); continue
    out['poi'].append(dict(k=k,n=t.get('name') or t.get('brand') or '',p=p,ring=ring,b='building' in t))
for e in json.load(open(RAW+'town_detail.json'))['elements']:
    p,ring=where(e); t=e['tags']
    if p and t.get('highway') in('crossing','street_lamp'): out['node'].append([dict(crossing='zebra',street_lamp='lamp')[t['highway']],*p])
    if ring and t.get('building') in('retail','supermarket','commercial'): out['poi'].append(dict(k='retail',n=t.get('name',''),p=p,ring=ring,b=True))
out['places']=[[e['tags'].get('name'),*where(e)[0]] for e in json.load(open(RAW+'places.json'))['elements'] if e['type']=='node' and e.get('tags',{}).get('place') in('town','village')]
json.dump(out,open(RAW+'towns_xy.json','w')); print({k:len(v) for k,v in out.items()})
