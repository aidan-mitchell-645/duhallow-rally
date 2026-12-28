#!/usr/bin/env python3
"""Compile real Duhallow map data into the compact world the game loads.
Input : data/raw (OpenStreetMap extracts, Copernicus GLO-30 elevation)
Output: game/data/world.js  (1 unit = 1 metre, x = east, z = south, Irish Transverse Mercator)
Usage : python3 tools/build_world.py
"""
import json, glob, gzip, base64, math, os, heapq, sys
import numpy as np, tifffile
from collections import defaultdict
from pyproj import Transformer
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve
from shapely.geometry import Polygon, LineString, Point, box
from shapely.prepared import prep
from shapely.strtree import STRtree
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS=None
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW=ROOT+'/data/raw/'
T=Transformer.from_crs(4326,2157,always_xy=True); TI=Transformer.from_crs(2157,4326,always_xy=True)
def els(f): return json.load(open(RAW+f))['elements']
def log(*a): print(*a,flush=True)

# ---------- barony boundary and local frame ----------
nom=[e for e in json.load(open(RAW+'nomi.json')) if e['osm_id']==6406761][0]
ring=np.array(nom['geojson']['coordinates'][0]); E,N=T.transform(ring[:,0],ring[:,1])
E0,N0=round((E.min()+E.max())/2),round((N.min()+N.max())/2)
def proj(lon,lat):
    e,n=T.transform(np.asarray(lon,float),np.asarray(lat,float)); return np.stack([e-E0,-(n-N0)],-1)
barony=Polygon(proj(ring[:,0],ring[:,1])).buffer(0); area=barony.buffer(1000).union(Point(proj(-9.0637,52.0602)).buffer(1500)).simplify(30); parea=prep(area)  # all of Millstreet, which straddles the edge
log('barony km2 %.0f'%(barony.area/1e6),'origin ITM',E0,N0)
CELL=32; b=barony.bounds; M=5000
X0=math.floor((b[0]-M)/512)*512; Z0=math.floor((b[1]-M)/512)*512
NX=(math.ceil((b[2]+M)/512)*512-X0)//CELL+1; NZ=(math.ceil((b[3]+M)/512)*512-Z0)//CELL+1
log('grid',NX,NZ)

# ---------- elevation ----------
tiles={(la,lo):tifffile.imread(RAW+f'dem_{la}_{lo:02d}.tif') for la in(51,52) for lo in(9,10)}
top=np.hstack([tiles[52,10],tiles[52,9]]); bot=np.hstack([tiles[51,10],tiles[51,9]]); dem=np.vstack([top,bot]).astype(np.float32)
H,W=dem.shape
gx,gz=np.meshgrid(X0+np.arange(NX)*CELL,Z0+np.arange(NZ)*CELL)
lon,lat=TI.transform(gx+E0,N0-gz)
r0,r1=int((53-lat.max())*H/2)-20,int((53-lat.min())*H/2)+20; c0,c1=int((lon.min()+10)*W/2)-20,int((lon.max()+10)*W/2)+20
sub=dem[r0:r1,c0:c1]
# DSM -> ground: low percentile strips trees/buildings, then smooth
sub=ndimage.percentile_filter(sub,30,size=3); sub=ndimage.gaussian_filter(sub,1.0)
ht=ndimage.map_coordinates(sub,[(53-lat)*H/2-.5-r0,(lon+10)*W/2-.5-c0],order=1).astype(np.float64)
log('height',ht.min().round(1),ht.max().round(1))
def hAt(p): return ndimage.map_coordinates(ht,[(p[:,1]-Z0)/CELL,(p[:,0]-X0)/CELL],order=1,mode='nearest')

# ---------- roads ----------
CLS={'motorway':0,'trunk':0,'primary':0,'secondary':1,'tertiary':2,'unclassified':3,'residential':3,'living_street':3,'service':4,'track':5}
WID=[8.4,6.4,5.4,4.0,3.0,2.8]
seen={}
for f in('roads.json','roads_e.json'):
    if os.path.exists(RAW+f):
        for e in els(f): seen[e['id']]=e
ways=[]; pos={}
allids=[]; allco=[]
for e in seen.values():
    for i,g in zip(e['nodes'],e['geometry']): allids.append(i); allco.append((g['lon'],g['lat']))
xy=proj(*np.array(allco).T)
for i,p in zip(allids,xy): pos[i]=p
for e in seen.values():
    t=e['tags']; h=t['highway'].replace('_link',''); c=CLS[h]
    if t.get('service') in('parking_aisle','emergency_access') or t.get('area')=='yes': continue
    P=[pos[i] for i in e['nodes']]
    inside=[parea.contains(Point(p)) for p in P]
    if not any(inside): continue
    a=max(0,inside.index(True)-1); z=len(P)-inside[::-1].index(True)+1
    ns=e['nodes'][a:z]
    if len(ns)<2: continue
    L=sum(np.hypot(*(pos[u]-pos[v])) for u,v in zip(ns,ns[1:]))
    if c>=4 and L<25: continue
    try: w=float(t.get('width','x'))
    except ValueError: w=WID[c]+(1.4 if h=='residential' else 0)+(1.2 if c==3 and t.get('lanes')=='2' else 0)
    ways.append(dict(n=list(ns),c=c,w=w,name=t.get('name',''),ref=t.get('ref','') if c<=1 else '',br=[('bridge' in t)]*(len(ns)-1),res=h in('residential','living_street')))
log('ways',len(ways))
# join ways into continuous strokes so a road is one smooth ribbon
ends=defaultdict(list)
for k,w in enumerate(ways): ends[w['n'][0]].append((k,0)); ends[w['n'][-1]].append((k,1))
link={}
def direc(k,s):
    n=ways[k]['n']; a,b=(n[0],n[1]) if s==0 else (n[-1],n[-2]); d=pos[b]-pos[a]; return d/(np.hypot(*d)+1e-9)
for nd,l in ends.items():
    c=[]
    for i in range(len(l)):
        for j in range(i+1,len(l)):
            A,B=ways[l[i][0]],ways[l[j][0]]
            if l[i][0]==l[j][0] or A['c']!=B['c'] or abs(A['w']-B['w'])>.1 or A['ref']!=B['ref']: continue
            dot=-float(direc(*l[i])@direc(*l[j]))
            if dot>.6: c.append((-dot-(A['name']==B['name'])*.2,l[i],l[j]))
    for _,p,q in sorted(c):
        if p not in link and q not in link: link[p]=q; link[q]=p
used=set(); strokes=[]
def walk(k,s):
    out=[]; 
    while True:
        used.add(k); out.append((k,s)); q=link.get((k,1-s))
        if q is None or q[0] in used: return out
        k,s=q
for pas in(0,1):
    for k in range(len(ways)):
        if k in used: continue
        if pas==0 and (k,0) in link and (k,1) in link: continue
        s=0 if (k,0) not in link else 1
        ch=walk(k,s if pas==0 else 0); n=[];br=[];nm=[]
        for kk,ss in ch:
            w=ways[kk]; a=w['n'] if ss==0 else w['n'][::-1]; bb=w['br'] if ss==0 else w['br'][::-1]
            n+=a if not n else a[1:]; br+=bb; nm+=[w['name']]*len(bb)
        w=ways[k]; strokes.append(dict(n=n,br=br,nm=nm,c=w['c'],w=w['w'],ref=w['ref'],res=w['res']))
log('strokes',len(strokes))
# densify with centripetal Catmull-Rom through the surveyed OSM points
PX=[]; nid={}; src=[]
def getp(i):
    if i not in nid: nid[i]=len(PX); PX.append(pos[i])
    return nid[i]
def cr(p0,p1,p2,p3,u):
    d=lambda a,b:max(np.hypot(*(b-a))**.5,1e-3)
    t1=d(p0,p1);t2=t1+d(p1,p2);t3=t2+d(p2,p3);t=t1+(t2-t1)*u[:,None]
    A1=(t1-t)/t1*p0+t/t1*p1;A2=(t2-t)/(t2-t1)*p1+(t-t1)/(t2-t1)*p2;A3=(t3-t)/(t3-t2)*p2+(t-t2)/(t3-t2)*p3
    B1=(t2-t)/t2*A1+t/t2*A2;B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3
    return (t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2
for s in strokes:
    n=[s['n'][0]];br=[];nm=[]
    for k in range(1,len(s['n'])):
        if np.hypot(*(pos[s['n'][k]]-pos[n[-1]]))>.4: n.append(s['n'][k]);br.append(s['br'][k-1]);nm.append(s['nm'][k-1])
    P=[pos[i] for i in n]; idx=[getp(n[0])]; B=[]; NM=[]
    step=11 if s['c']<4 else 20
    for k in range(len(P)-1):
        p1,p2=P[k],P[k+1]; L=np.hypot(*(p2-p1)); m=max(1,int(math.ceil(L/step)))
        if m>1:
            p0=P[k-1] if k else p1*2-p2; p3=P[k+2] if k+2<len(P) else p2*2-p1
            for q in cr(p0,p1,p2,p3,np.arange(1,m)/m): idx.append(len(PX)); PX.append(q); B.append(br[k]); NM.append(nm[k])
        idx.append(getp(n[k+1])); B.append(br[k]); NM.append(nm[k])
    s['i']=idx; s['b']=B; s['names']=NM
strokes=[s for s in strokes if len(s['i'])>1]
P=np.array(PX); log('road points',len(P))
I=[];J=[];LEN=[]
for s in strokes:
    a=np.array(s['i']); I+=list(a[:-1]);J+=list(a[1:]);LEN+=list(np.maximum(np.hypot(*(P[a[1:]]-P[a[:-1]]).T),.5))
I=np.array(I);J=np.array(J);LEN=np.array(LEN); n=len(P)
log('road km %.0f'%(LEN.sum()/1000))
# smoothing-spline fit of the road profile over the whole network at once: junctions always meet
wgt=1/LEN; Lp=sparse.coo_matrix((np.r_[wgt,wgt,-wgt,-wgt],(np.r_[I,J,I,J],np.r_[I,J,J,I])),shape=(n,n)).tocsc()
m=np.bincount(np.r_[I,J],np.r_[LEN,LEN]/2,n); m=np.maximum(m,.5); Mi=sparse.diags(1/m); Mm=sparse.diags(m)
RH=spsolve((Mm+32.**4*(Lp@Mi@Lp)+60*Lp).tocsc(),m*hAt(P))
gr=np.abs(RH[I]-RH[J])/LEN; log('grades p50/p95/p99.9 %.3f %.3f %.3f'%tuple(np.percentile(gr,[50,95,99.9])))

# ---------- routes on the real network ----------
places=els('places.json')
def pxy(e):
    c=e.get('center',e); return proj(c['lon'],c['lat'])
town={e['tags']['name']:pxy(e) for e in places if e['tags'].get('place') in('town','village','hamlet') and 'name' in e['tags']}
adj=defaultdict(list)
for s in strokes:
    if s['c']>3: continue
    a=s['i']
    for u,v in zip(a,a[1:]):
        L=float(np.hypot(*(P[u]-P[v]))); adj[u].append((v,L,s)); adj[v].append((u,L,s))
main=np.array(sorted(u for u in adj)); 
comp={}; stack=[int(main[np.argmin(np.hypot(*(P[main]-town['Kanturk']).T))])]; comp[stack[0]]=1
while stack:
    u=stack.pop()
    for v,_,_ in adj[u]:
        if v not in comp: comp[v]=1; stack.append(v)
main=np.array([u for u in main if u in comp])
def nearest(p): return int(main[np.argmin(np.hypot(*(P[main]-p).T))])
def path(a,b,pref):
    D={a:0};pr={};q=[(0,a)]
    while q:
        d,u=heapq.heappop(q)
        if u==b: break
        if d>D[u]: continue
        for v,L,s in adj[u]:
            f=1.6 if s['res'] else pref[s['c']]
            if d+L*f<D.get(v,1e18): D[v]=d+L*f;pr[v]=(u,s);heapq.heappush(q,(d+L*f,v))
    out=[b];st=[]
    while out[-1]!=a: u,s=pr[out[-1]];st.append(s);out.append(u)
    return out[::-1],st[::-1]
R=[1.2,1,1.15,1.35]; BO=[2,1.35,1.1,1]
LL=lambda la,lo:proj(lo,la)
peaks={e['tags']['name']:pxy(e) for e in places if e['tags'].get('natural')=='peak' and 'name' in e['tags']}
summit=np.array([4496,13179])   # highest public road in the barony that the network reaches, above Lyre
spec=[('kanturk-newmarket','Kanturk to Newmarket','Kanturk','Newmarket',[],R),
('banteer-kanturk','Banteer Blast','Banteer','Kanturk',[],R),
('meelin','Up to Meelin','Newmarket','Meelin',[],R),
('rockchapel','Meelin to Rockchapel','Meelin','Rockchapel',[],R),
('boggeragh','Boggeragh Hillclimb','Banteer',summit,[],R),
('nad','Down from Nad','Nad','Banteer',[],R),
('boherbue','Boherbue Backroads','Kiskeam','Boherbue',[],BO),
('sliabh','Sliabh Luachra Sprint','Ballydesmond','Knocknagree',[],R),
('castlemagner','Castlemagner Boreens','Kanturk','Castlemagner',['Kilbrin'],BO),
('tour','The Grand Tour of Duhallow','Kanturk','Kanturk',['Newmarket','Kiskeam','Ballydesmond','Knocknagree','Millstreet','Banteer'],R)]
routes=[]
for rid,title,a,bb,via,pf in spec:
    pts=[a]+via+[bb]; nd=[nearest(town[p] if isinstance(p,str) else p) for p in pts]; idx=[nd[0]];ss=[]
    for u,v in zip(nd,nd[1:]):
        o,st=path(u,v,pf); idx+=o[1:]; ss+=st
    k=1   # drop out-and-back spurs at via points
    while k<len(idx)-1:
        if idx[k-1]==idx[k+1]: del idx[k:k+2]; del ss[k-1:k+1]; k=max(1,k-1)
        else: k+=1
    q=P[idx]; L=np.hypot(*np.diff(q,axis=0).T).sum(); h=RH[idx]
    refs=[]
    for s in ss:
        r=s['ref'] or 'local road'
        if not refs or refs[-1]!=r: refs.append(r)
    log(f'{title}: {L/1000:.1f} km, {h.min():.0f}-{h.max():.0f} m',' > '.join(refs[:9]))
    routes.append(dict(id=rid,title=title,a=a,b=bb if isinstance(bb,str) else 'Boggeragh Mountains',via=via,km=round(L/1000,1),lo=round(h.min()),hi=round(h.max()),climb=round(float(np.maximum(np.diff(ndimage.gaussian_filter1d(h,3)),0).sum())),refs=[r for r in dict.fromkeys(refs) if r!='local road'],
      p=[[round(float(x),1),round(float(z),1),round(float(y),2),s] for (x,z),y,s in zip(q,h,[x['w'] for x in ss]+[ss[-1]['w']])]))

# ---------- land cover raster ----------
LC=16; LW=(NX-1)*CELL//LC; LH=(NZ-1)*CELL//LC; img=Image.new('L',(LW,LH),0); dr=ImageDraw.Draw(img)
def poly(g,v):
    p=proj([q['lon'] for q in g],[q['lat'] for q in g])
    if len(p)>2: dr.polygon([((x-X0)/LC,(z-Z0)/LC) for x,z in p],fill=v)
def rings(e):
    if e['type']=='way': return [e['geometry']],[]
    out={'outer':[],'inner':[]}
    for role in out:
        segs=[[q for q in m['geometry'] if q] for m in e['members'] if m['type']=='way' and (m['role'] or 'outer')==role and m.get('geometry')]
        while segs:
            r=segs.pop()
            ch=True
            while ch and r[0]!=r[-1]:
                ch=False
                for k,s in enumerate(segs):
                    if s[0]==r[-1]: r=r+s[1:]
                    elif s[-1]==r[-1]: r=r+s[::-1][1:]
                    else: continue
                    segs.pop(k);ch=True;break
            out[role].append(r)
    return out['outer'],out['inner']
def kind(t):
    if t.get('landuse')=='residential' or t.get('landuse')=='industrial': return 4
    if t.get('natural') in('heath','wetland','bog'): return 2
    if t.get('natural')=='scrub': return 5
    if t.get('landuse')=='forest' or t.get('natural')=='wood': return 1
    return None
land=els('land.json'); water=els('water.json')
for order in(4,2,5,1):
    for e in land:
        if kind(e['tags'])==order:
            o,i=rings(e)
            for g in o: poly(g,order)
            for g in i: poly(g,0)
for e in water:
    if e['tags'].get('natural')=='water':
        for g in rings(e)[0]: poly(g,3)
lc=np.array(img).ravel(); log('landcover',{k:round(float((lc==k).mean())*100,1) for k in range(6)})

# ---------- buildings: split footprints into rectangles so each part can carry a pitched roof ----------
bl={}
for f in glob.glob(RAW+'bld/*_*.json'):
    for e in json.load(open(f))['elements']: bl[e['id']]=e
log('building tiles',len(glob.glob(RAW+'bld/*_*.json')),'buildings',len(bl))
B=[]; foot=[]
PUBLIC=('retail','supermarket','commercial','school','hospital','public','civic','college','kindergarten','office','train_station','sports_hall','hotel')
def rects(pl):
    mr=np.array(pl.minimum_rotated_rectangle.exterior.coords)[:4]; e1,e2=mr[1]-mr[0],mr[2]-mr[1]
    if np.hypot(*e1)<np.hypot(*e2): e1=e2
    a=math.atan2(e1[1],e1[0]); ca,sa=math.cos(a),math.sin(a); C=np.array(pl.exterior.coords); u=C[:,0]*ca+C[:,1]*sa; v=-C[:,0]*sa+C[:,1]*ca
    def slab(u,v):
        q=Polygon(np.stack([u,v],1)).buffer(0); us=sorted(set(np.round(u,0))); us=[us[0]]+[y for x,y in zip(us,us[1:]) if y-x>1.2]; out=[]
        if len(us)<2: us=[u.min(),u.max()]
        us[0]=u.min();us[-1]=u.max()
        for x,y in zip(us,us[1:]):
            m=q.intersection(box((x+y)/2-.05,-1e7,(x+y)/2+.05,1e7))
            for g in getattr(m,'geoms',[m]):
                if g.is_empty: continue
                lo,hi=g.bounds[1],g.bounds[3]
                for o in out:
                    if abs(o[1]-x)<.01 and abs(o[2]-lo)<.8 and abs(o[3]-hi)<.8: o[1]=y;break
                else: out.append([x,y,lo,hi])
        return [o for o in out if o[1]-o[0]>1.8 and o[3]-o[2]>1.8]
    if pl.area/pl.minimum_rotated_rectangle.area>.86 or len(C)>40: R=[[u.min(),u.max(),v.min(),v.max()]]
    else:
        r1=slab(u,v); r2=[[o[2],o[3],o[0],o[1]] for o in slab(v,u)]; R=min([r for r in(r1,r2) if r] or [[[u.min(),u.max(),v.min(),v.max()]]],key=len)[:5]
    for x0,x1,y0,y1 in R:
        cu,cv=(x0+x1)/2,(y0+y1)/2; yield cu*ca-cv*sa,cu*sa+cv*ca,x1-x0,y1-y0,a
for e in bl.values():
    if len(e.get('geometry',[]))<4: continue
    pl=Polygon(proj([q['lon'] for q in e['geometry']],[q['lat'] for q in e['geometry']])).buffer(0)
    if pl.geom_type!='Polygon' or pl.area<12 or not parea.contains(pl.centroid): continue
    t=e['tags']; k=t['building']; A=pl.area; foot.append(pl)
    if k=='roof': continue   # filling-station canopies: drawn by towns.js, and you can drive under them
    kd=2 if k in('church','chapel','cathedral') or t.get('amenity')=='place_of_worship' else 3 if A>180 and (k in PUBLIC or t.get('shop') in('supermarket','convenience') or t.get('amenity') in('school','hospital','clinic','community_centre')) else 1 if k in('farm_auxiliary','barn','shed','industrial','warehouse','cowshed','stable','greenhouse','silo','hangar','garage') or A>330 else 0
    try: lv=min(6,max(1,int(float(t.get('building:levels','0')))))if 'building:levels' in t else 0
    except ValueError: lv=0
    for x,z,l,w,a in rects(pl): B.append((x,z,l,w,a%math.pi,kd,lv))
nosm=len(B)
# Houses OpenStreetMap lacks, from Microsoft's aerial-photo footprints: only where nothing is mapped, and never on a road.
tr=STRtree(foot); lines_=[]; hw_=[]
for s_ in strokes:
    if s_['c']<=5: q_=P[s_['i']]; lines_.append(LineString(q_)); hw_.append(s_['w']/2)
rt=STRtree(lines_); ms=0
lo_,la_=TI.transform(np.array([area.bounds[0],area.bounds[2]])+E0,N0-np.array([area.bounds[3],area.bounds[1]]))
for f in sorted(glob.glob(RAW+'ms/*.csv.gz')):
    for ln in gzip.open(f,'rt'):
        c=json.loads(ln)['geometry']['coordinates'][0]
        if not(lo_[0]<c[0][0]<lo_[1] and la_[0]<c[0][1]<la_[1]): continue
        a_=np.array(c); pl=Polygon(proj(a_[:,0],a_[:,1])).buffer(0)
        if pl.geom_type!='Polygon' or pl.area<28 or not parea.contains(pl.centroid): continue
        if any(foot[i].distance(pl)<.5 for i in tr.query(pl.buffer(1))): continue
        if any(lines_[i].distance(pl)<hw_[i]+1.2 for i in rt.query(pl.buffer(6))): continue
        ms+=1
        for x,z,l,w,a in rects(pl): B.append((x,z,l,w,a%math.pi,1 if pl.area>300 else 0,0))
log('building parts',len(B),'OSM',nosm,'added footprints',ms)

# ---------- rivers, rail ----------
def merge(ws):
    ws=[list(w) for w in ws]; st=defaultdict(list)
    for k,w in enumerate(ws): st[w[0]].append(k)
    ch=True
    alive=set(range(len(ws)))
    for k in list(alive):
        if k not in alive: continue
        while True:
            c=[j for j in st.get(ws[k][-1],[]) if j in alive and j!=k]
            if not c: break
            ws[k]+=ws[c[0]][1:]; alive.discard(c[0])
    return [ws[k] for k in alive]
def lines(sel,spacing,widthf):
    grp=defaultdict(list); co={}
    for e in water:
        if e['type']=='way' and sel(e['tags']):
            for i,g in zip(e['nodes'],e['geometry']): co[i]=(g['lon'],g['lat'])
            grp[e['tags'].get('name','')].append(e['nodes'])
    out=[]
    for nm,ws in grp.items():
        for w in merge(ws):
            p=proj(*np.array([co[i] for i in w]).T); ins=[parea.contains(Point(q)) for q in p]
            if not any(ins): continue
            p=p[max(0,ins.index(True)-1):len(p)-ins[::-1].index(True)+1]
            if len(p)<2: continue
            ls=LineString(p); m=max(1,int(ls.length/spacing)); q=np.array([ls.interpolate(k/m,normalized=True).coords[0] for k in range(m+1)])
            h=hAt(q); h=ndimage.gaussian_filter1d(ndimage.minimum_filter1d(h,5),4) if len(h)>5 else h
            out.append((nm,widthf(nm),q,h))
    return out
RW={'Blackwater':24,'Allow':13,'Dalua':10,'Feale':11,'Owentaraglin':8,'Glen River':8}
rivers=lines(lambda t:t.get('waterway')=='river',16,lambda n:RW.get(n,5.5))
for k,(nm,w,q,h) in enumerate(rivers):   # rivers run downhill
    if h[0]<h[-1]: h=np.maximum.accumulate(h)
    else: h=np.minimum.accumulate(h)
    rivers[k]=(nm,w,q,h)
rail=lines(lambda t:t.get('railway')=='rail',20,lambda n:4.2)
rail=[(a,w,q,ndimage.gaussian_filter1d(h,8)) for a,w,q,h in rail if len(q)>10]
log('rivers km %.0f'%(sum(len(q) for _,_,q,_ in rivers)*16/1000),'rail km %.0f'%(sum(len(q) for _,_,q,_ in rail)*.02))

# ---------- points of interest ----------
poi=[]
for e in places:
    t=e['tags']; nm=t.get('name'); 
    k='town' if t.get('place')=='town' else 'village' if t.get('place')=='village' else 'hamlet' if t.get('place')=='hamlet' else 'locality' if t.get('place')=='locality' else 'pub' if t.get('amenity')=='pub' else 'church' if t.get('amenity')=='place_of_worship' else 'school' if t.get('amenity')=='school' else 'fuel' if t.get('amenity')=='fuel' else 'peak' if t.get('natural')=='peak' else 'castle' if t.get('historic')=='castle' else None
    if not nm or not k: continue
    p=pxy(e)
    if not area.contains(Point(p)): continue
    d=dict(k=k,n=nm,x=round(float(p[0])),z=round(float(p[1])))
    if t.get('name:ga') and k in('town','village','hamlet'): d['ga']=t['name:ga']
    if t.get('ele'): d['e']=t['ele']
    poi.append(d)
turb=[[round(float(v)) for v in pxy(e)] for e in land if e['tags'].get('power')=='generator' and e['tags'].get('generator:source','wind')=='wind' and area.contains(Point(pxy(e)))]
stn=[dict(n=e['tags'].get('name'),x=round(float(pxy(e)[0])),z=round(float(pxy(e)[1]))) for e in water if e['tags'].get('railway')=='station' and area.contains(Point(pxy(e)))]
signs=[]
for d in poi:
    if d['k'] not in('town','village'): continue
    c=np.array([d['x'],d['z']]); rad=700 if d['k']=='town' else 330; got=[]
    for s in strokes:
        if s['c']>2: continue
        q=P[s['i']]; r=np.hypot(*(q-c).T)
        for k in np.nonzero((r[:-1]<rad)!=(r[1:]<rad))[0]:
            u=q[k+1]-q[k]; u=u/np.hypot(*u)*(1 if r[k]>r[k+1] else -1)   # heading into the village
            pt=q[k]
            if any(np.hypot(*(pt-g))<60 for g in got): continue
            got.append(pt); left=np.array([u[1],-u[0]]); pt2=pt+left*(s['w']/2+1.6)
            signs.append([round(float(pt2[0]),1),round(float(pt2[1]),1),round(math.atan2(u[0],u[1]),2),d['n'],d.get('ga','')])
log('poi',len(poi),'turbines',len(turb),'signs',len(signs))

# ---------- pack ----------
def vi(a):  # zigzag varint
    a=np.asarray(a,np.int64).ravel(); z=((a<<1)^(a>>63)).astype(np.uint64); out=bytearray()
    for v in z.tolist():
        while v>127: out.append(v&127|128); v>>=7
        out.append(v)
    return base64.b64encode(bytes(out)).decode()
hq=np.round(ht*5).astype(np.int64); d=hq.copy(); d[:,1:]-=hq[:,:-1]; d[1:,:]=d[1:,:]-np.pad(np.diff(hq,axis=1),((0,0),(1,0)))[:-1,:]; d[1:,0]=np.diff(hq[:,0])
ch=np.nonzero(np.diff(lc))[0]+1; st=np.r_[0,ch]; rl=np.diff(np.r_[st,len(lc)]); rle=np.stack([lc[st],rl],1).ravel()
names=['']; ni={'':0}
def nm(x):
    if x not in ni: ni[x]=len(names); names.append(x)
    return ni[x]
rd=[]; q10=np.round(P*10).astype(np.int64); h20=np.round(RH*20).astype(np.int64); last=np.array([0,0,0])
for s in strokes:
    a=s['i']; rd+=[len(a),s['c'],round(s['w']*10),nm(s['ref']),int(s['res'])]
    q=np.c_[q10[a],h20[a]]; dq=np.diff(np.vstack([last,q]),axis=0); last=q[-1]; rd+=dq.ravel().tolist()
    runs=[];prev=None
    for v in [(nm(x),int(y)) for x,y in zip(s['names'],s['b'])]:
        if v==prev: runs[-1][2]+=1
        else: runs.append([v[0],v[1],1]);prev=v
    rd.append(len(runs)); 
    for r in runs: rd+=r
def pl(ls):
    o=[];last=np.array([0,0,0])
    for n_,w,q,h in ls:
        Q=np.c_[np.round(q*10),np.round(h*20)].astype(np.int64); o+=[len(q),round(w*10),nm(n_)]; o+=np.diff(np.vstack([last,Q]),axis=0).ravel().tolist(); last=Q[-1]
    return o
bb=[];last=np.zeros(2,int)
for x,z,l,w,a,k,lv in sorted(B,key=lambda r:(int(r[0]//512),r[1])):
    q=np.array([round(x*10),round(z*10)]); bb+=[*(q-last).tolist(),round(l*10),round(w*10),round(a*100),k+lv*4]; last=q
bp=np.array(barony.simplify(12).exterior.coords)
out=dict(meta=dict(X0=X0,Z0=Z0,NX=NX,NZ=NZ,CELL=CELL,LC=LC,LW=LW,LH=LH,E0=E0,N0=N0,roadKm=round(LEN.sum()/1000),nBuild=len(B),areaKm2=round(barony.area/1e6)),
 H=vi(d),LC=vi(rle),R=vi(rd),nR=len(strokes),RV=vi(pl(rivers)),nRV=len(rivers),RL=vi(pl(rail)),nRL=len(rail),B=vi(bb),names=names,poi=poi,turb=turb,stn=stn,signs=signs,barony=np.round(bp).astype(int).tolist(),routes=routes)
os.makedirs(ROOT+'/game/data',exist_ok=True)
js='// Generated by tools/build_world.py. Map data (c) OpenStreetMap contributors, ODbL. Extra building footprints: Microsoft, ODbL. Elevation: Copernicus GLO-30 (c) DLR/Airbus, provided under Copernicus by the EU and ESA.\nexport default '+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n'
open(ROOT+'/game/data/world.js','w').write(js); log('world.js MB %.1f'%(len(js.encode())/1e6),{k:round(len(json.dumps(v))/1e3) for k,v in out.items()})
