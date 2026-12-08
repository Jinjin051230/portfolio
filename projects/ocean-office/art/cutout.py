import cv2, numpy as np, json, sys, os
S=sys.argv[1]; OUT='/Users/eldorado/ocean-office/public/ocean'
os.makedirs(OUT,exist_ok=True)
img=cv2.imread('/Users/eldorado/ocean-office/art/original.webp')
H,W=img.shape[:2]
I=img.astype(int); B,G,R=I[...,0],I[...,1],I[...,2]
lum=(R*3+G*6+B)/10

def grab(rect,keep=1,pad=12):
    x0,y0,x1,y1=rect
    X0,Y0,X1,Y1=max(0,x0-pad),max(0,y0-pad),min(W,x1+pad),min(H,y1+pad)
    sub=img[Y0:Y1,X0:X1]
    m=np.zeros(sub.shape[:2],np.uint8); b=np.zeros((1,65)); f=np.zeros((1,65))
    cv2.grabCut(sub,m,(x0-X0,y0-Y0,x1-x0,y1-y0),b,f,10,cv2.GC_INIT_WITH_RECT)
    mm=np.where((m==1)|(m==3),255,0).astype(np.uint8)
    mm=cv2.morphologyEx(mm,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    mm=cv2.morphologyEx(mm,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    full=np.zeros((H,W),np.uint8); full[Y0:Y1,X0:X1]=mm
    return largest(full,keep)

def largest(mm,keep=1):
    n,lab,st,_=cv2.connectedComponentsWithStats(mm)
    order=sorted(range(1,n),key=lambda i:-st[i,cv2.CC_STAT_AREA])[:keep]
    mm=np.isin(lab,order).astype(np.uint8)*255
    cnts,_=cv2.findContours(mm,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    out=np.zeros_like(mm); cv2.drawContours(out,cnts,-1,255,-1); return out

def region(x0,y0,x1,y1):
    r=np.zeros((H,W),bool); r[y0:y1,x0:x1]=True; return r

def attach(base,extra,grow=3):
    n,lab=cv2.connectedComponents(extra.astype(np.uint8))
    near=cv2.dilate(base,np.ones((grow*2+1,)*2,np.uint8))>0
    keep=np.unique(lab[near&(lab>0)]); keep=keep[keep>0]
    return base|(np.isin(lab,keep)*255).astype(np.uint8)

M={}
M['orca']=grab((328,52,650,240),keep=1)
m=grab((1055,62,1290,198))
M['manta']=attach(m, region(1215,55,1295,140)&(G<105)&(B>R+40))
m=grab((1028,215,1203,300))
M['turtle']=largest(attach(m, region(1150,240,1205,279)&(R>65)&(G>150)))
M['seal']=grab((1362,232,1550,330))
M['otter']=grab((818,410,965,500))
M['octopus']=grab((648,404,720,464))
M['fish']=grab((358,238,414,280))
def grow_into(base,cand,times=3):
    cand=cv2.morphologyEx(cand.astype(np.uint8)*255,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))>0
    for _ in range(times): base=attach(base,cand,3)
    return largest(base,1)
# 빠진 조각 붙이기: 범고래 가슴지느러미, 거북이 다리, 해달 꼬리
M['orca']=grow_into(M['orca'], region(540,165,600,215)&(lum<120)&(B>R+30))
M['turtle']=grow_into(M['turtle'], (region(1068,248,1125,304)|region(1160,232,1210,272))&((R>75)|(lum<75)))
M['otter']=grow_into(M['otter'], region(895,485,970,518)&((R>B)|(lum<70)))
light=(region(825,20,1068,222)&(R>150)&(G>175)&(B>205)).astype(np.uint8)*255
light=cv2.morphologyEx(light,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
M['jelly']=largest(light,1)

# 1) 동물 잘라내기 (투명 배경 PNG)
meta={}
for k,m in M.items():
    ys,xs=np.where(m>0); x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
    rgba=cv2.cvtColor(img[y0:y1,x0:x1],cv2.COLOR_BGR2BGRA)
    rgba[...,3]=m[y0:y1,x0:x1]
    cv2.imwrite(f'{OUT}/{k}.png',rgba)
    meta[k]=dict(x=int(x0),y=int(y0),w=int(x1-x0),h=int(y1-y0))

# 2) 동물이 있던 자리 메우기
hole=np.zeros((H,W),np.uint8)
for m in M.values(): hole|=m
hole=cv2.dilate(hole,np.ones((7,7),np.uint8))
# 동물 둘레(외곽선·그림자)까지 넉넉히 빼고, 남은 배경만으로 메우기
hole=cv2.dilate(hole,np.ones((5,5),np.uint8))
valid=(cv2.dilate(hole,np.ones((15,15),np.uint8))==0).astype(np.float32)
f=4; sw,sh=W//f,H//f
num=cv2.resize(img.astype(np.float32)*valid[...,None],(sw,sh),interpolation=cv2.INTER_AREA)
den=cv2.resize(valid,(sw,sh),interpolation=cv2.INTER_AREA)
ok=den>0.98
small=np.zeros((sh,sw,3),np.uint8); small[ok]=np.clip(num[ok]/den[ok][:,None],0,255).astype(np.uint8)
fs=cv2.inpaint(small,(~ok).astype(np.uint8)*255,6,cv2.INPAINT_TELEA)
coarse=cv2.GaussianBlur(cv2.resize(fs,(W,H),interpolation=cv2.INTER_CUBIC),(9,9),0)
# 경계는 부드럽게 섞기
band=cv2.dilate(hole,np.ones((15,15),np.uint8))
wgt=cv2.GaussianBlur((hole>0).astype(np.float32),(0,0),3)
wgt=np.maximum(wgt,(hole>0).astype(np.float32))[...,None]*(band>0)[...,None]
fine=(img*(1-wgt)+coarse*wgt).astype(np.uint8)
# 메운 곳에 아주 약한 결 (밋밋함 줄이기)
rng=np.random.default_rng(1)
noise=rng.normal(0,2.2,(H,W,1))
fill=np.clip(fine.astype(float)+noise*(hole[...,None]>0),0,255).astype(np.uint8)
cv2.imwrite(f'{OUT}/background.webp',fill,[cv2.IMWRITE_WEBP_QUALITY,92])
cv2.imwrite(f'{S}/crops/bg_full.png',fill)
import pickle; np.savez_compressed(f'{S}/final_masks.npz',**M)
json.dump(dict(width=W,height=H,animals=meta),open(f'{OUT}/layout.json','w'),indent=1)
print(meta)
