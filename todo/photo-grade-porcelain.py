import os, numpy as np, glob
from PIL import Image
REF=sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public/read/porcelain-and-tea/*.jpg')))
REF=[p for p in REF if 'share' not in p]
def lum(a): return 0.299*a[...,0]+0.587*a[...,1]+0.114*a[...,2]
def ref_cdf():
    h=np.zeros(256)
    for p in REF:
        im=Image.open(p).convert('RGB'); im.thumbnail((500,500)); L=lum(np.asarray(im).astype(float))
        hh,_=np.histogram(L,256,(0,256)); h+=hh/hh.sum()
    c=np.cumsum(h); return c/c[-1]
RC=ref_cdf()
def porcelain(im, strength=0.55, shoulder=0.82):
    a=np.asarray(im.convert('RGB')).astype(float); L=lum(a)
    h,_=np.histogram(L,256,(0,256)); c=np.cumsum(h)/h.sum()
    mapped=np.interp(c, RC, np.arange(256))            # level -> ref level at same percentile
    lut=(1-strength)*np.arange(256)+strength*mapped
    # soft shoulder so no white goes past ~232
    x=lut/255; k=shoulder; x=np.where(x>k, k+(1-k)*np.tanh((x-k)/(1-k))*0.62, x); lut=x*255
    Ln=np.interp(L, np.arange(256), lut)
    r=np.where(L>1, Ln/np.maximum(L,1), 1)[...,None]
    out=a*r
    # richer colour in the darks, a little: sat 1.08
    g=lum(out)[...,None]; out=g+(out-g)*1.08
    return Image.fromarray(np.clip(out,0,255).astype('uint8'))
