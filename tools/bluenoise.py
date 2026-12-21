# Void-and-cluster blue noise, 64x64, 4 independent layers -> src/core/blue64.js
import numpy as np, base64
N=64
def layer(seed):
    rng=np.random.default_rng(seed); s=1.9
    d=np.minimum(np.arange(N),N-np.arange(N)); g=np.exp(-(d[:,None]**2+d[None,:]**2)/(2*s*s)); G=np.fft.rfft2(g)
    blur=lambda p: np.fft.irfft2(np.fft.rfft2(p)*G,(N,N))
    roll=lambda y,x: np.roll(np.roll(g,y,0),x,1)
    ones=N*N//10; pat=np.zeros(N*N); pat[rng.permutation(N*N)[:ones]]=1; pat=pat.reshape(N,N); e=blur(pat)
    while True:
        c=np.unravel_index(np.argmax(np.where(pat>0,e,-1e9)),(N,N)); pat[c]=0; e-=roll(*c); v=np.unravel_index(np.argmin(np.where(pat>0,1e9,e)),(N,N))
        pat[v]=1; e+=roll(*v)
        if v==c: break
    rank=np.zeros((N,N)); p=pat.copy(); E=e.copy()
    for r in range(ones-1,-1,-1):
        c=np.unravel_index(np.argmax(np.where(p>0,E,-1e9)),(N,N)); p[c]=0; E-=roll(*c); rank[c]=r
    p=pat.copy(); E=e.copy()
    for r in range(ones,N*N):
        v=np.unravel_index(np.argmin(np.where(p>0,1e9,E)),(N,N)); p[v]=1; E+=roll(*v); rank[v]=r
    return np.floor(rank*256/(N*N)).astype(np.uint8)
a=np.stack([layer(i+1) for i in range(4)],-1)
open('src/core/blue64.js','w').write("export const BLUE64 = '"+base64.b64encode(a.tobytes()).decode()+"';\n"); print(a.shape,a.mean())
