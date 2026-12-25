/* Labor 5: das fertige Modul site/lernen.js an denselben Daten (jeder Tag nur mit den Tagen davor) */
const V="sunshine_duration";
/* Sonne: P wie in sonne.js (% der Stunde). nb: null (am Ort) oder Liste der Nachbarn je Station [[Station, Gewicht]…] */
export function sonne(D,N,G,SM,CM,t0,{days=28,L=1,l2=2,nb=null}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],AN=[],K=N.SUNK,Z=[],OK=[];
 for(let s=0;s<ns;s++){const z=new Float64Array(n*K),ok=new Uint8Array(n);for(let i=0;i<n;i++){const d=Math.floor(i/24),t=t0+i*3600;ok[i]=N.sunF(z,i*K,SM[s][i]/100,CM[s][i]/100,G[s].c[d]/100,G[s].r[d],N.sunH(D.S[s].la,D.S[s].lo,t),t,D.S[s].lo)?1:0}Z.push(z);OK.push(ok)}
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),an=[];
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),Q=nb?nb[s]:[[s,1]],mx=(e-a)*24*Q.length,R={n:0,f:new Float64Array(mx*K),y:new Float64Array(mx),d:new Int32Array(mx),g:new Int32Array(mx),w:new Float64Array(mx)};
   for(const [u,w] of Q)for(let i=a*24;i<e*24;i++){const y=D.SO[u][i];if(!OK[u][i]||y!==y)continue;const r=R.n++;for(let x=0;x<K;x++)R.f[r*K+x]=Z[u][i*K+x];R.y[r]=y/100;R.d[r]=Math.floor(i/24);R.g[r]=u;R.w[r]=w}
   const m=N.sunFit(R,l2);if(m)an.push(m.a);
   for(let i=d*24;i<d*24+24;i++){if(OK[s][i])p[i]=100*N.sunVal(m,Z[s],i*K);else if(SM[s][i]===SM[s][i])p[i]=0}}
  P.push(p);AN.push(an.reduce((x,y)=>x+y,0)/an.length)}
 return{P,AN};
}
/* Temperatur: jeden `step`-ten Tag */
export function temp(D,N,CM,{days=45,L=1,step=3,von=30}={}){
 const {n,ns}=D,M=D.M.temperature_2m,nd=Math.floor(n/24),P=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN);
  for(let d=von+(s%step);d<nd;d+=step){const a=Math.max(0,d-L+1-days-1),o=a*24,e=(d-L)*24+11-o,len=(d-L+1)*24-o,T=D.T[s].subarray(o,o+len),C=CM[s].subarray(o,o+len),X={};
   M.forEach((m,k)=>{const x=D.F.temperature_2m[s][k];let c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i])c++;if(c>=24)X[m]=x.subarray(o,o+len)});
   const hh=Array.from({length:len},(_,i)=>i%24),DY=Array.from({length:len/24},(_,q)=>Array.from({length:24},(_,h)=>q*24+h));
   const tgt=q=>{const ix=Array.from({length:24},(_,h)=>q*24+h);return N.dayOf(Object.keys(X).map(m=>D.F.temperature_2m[s][M.indexOf(m)]),CM[s],ix)},z=tgt(d),v1=tgt(d-1),v2=tgt(d-2);z.v=(v1.m+v2.m)/2;z.C=Array.from(CM[s].subarray(d*24,d*24+24));
   const r=N.tempFit(T,X,C,hh,DY,e,[z])[0],B=Object.keys(r.m).slice(0,5);
   for(let h=0;h<24;h++){let sw=0,sv=0;for(const m of B){const x=D.F.temperature_2m[s][M.indexOf(m)][d*24+h],w=1/r.m[m][1]**2;if(x!==x)continue;sw+=w;sv+=w*(x-r.m[m][0][h])}if(sw)p[d*24+h]=sv/sw+r.g[h]}}
  P.push(p)}
 return P;
}
/* Regen */
export function regen(D,N,{days=28}={}){
 const {n,ns,nm,O,X,M}=D,nd=Math.floor(n/24),W=[],Q=[],TH=[];
 for(let s=0;s<ns;s++){const w=new Int8Array(n).fill(-1),q=new Float32Array(n);
  for(let d=3;d<nd;d++){const e=(d-1)*24+12,a=Math.max(0,e-days*24),y=Array.from(O[s].subarray(a,e),v=>v<0?null:v),XX={};for(let m=0;m<nm;m++){const x=X[s][m];let c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]>=0)c++;if(c)XX[M[m]]=Array.from(x.subarray(a,e),v=>v<0?null:v)}
   const r=N.rainFit([{w:1,y,X:XX}]),ms=Object.keys(XX),mx=Math.max(0,...Object.values(r.r)),g=ms.map(m=>r.r[m]==null?1:Math.exp((r.r[m]-mx)*N.RF));TH.push(r.t);
   const PP=[];for(let i=d*24-2;i<d*24+26;i++){let sw=0,sp=0,sv=0;ms.forEach((m,k)=>{const v=i<n?X[s][M.indexOf(m)][i]:-1;if(!(v>=0))return;sw+=g[k];sv+=g[k]*v;if(v>=.1)sp+=g[k]});PP.push(sw?sp/sw:null);if(i>=d*24&&i<d*24+24&&sw)q[i]=sv/sw}
   const S=N.rainSmooth(PP);for(let h=0;h<24;h++)w[d*24+h]=S[h+2]==null?-1:S[h+2]>=(r.t==null?.46:r.t)-1e-9?1:0}
  W.push(w);Q.push(q)}
 return{W,Q,TH};
}
/* Sonne mit Varianten: hw (Halbwertszeit der Tage), l2, zusätzlich Mischung mit der bisherigen Rechnung (Anteil des Neuen: fest oder nach den letzten Tagen) */
export function sonneV(D,N,G,SM,CM,t0,{days=28,L=1,l2=2,hw=0}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],K=N.SUNK,Z=[],OK=[];
 for(let s=0;s<ns;s++){const z=new Float64Array(n*K),ok=new Uint8Array(n);for(let i=0;i<n;i++){const d=Math.floor(i/24),t=t0+i*3600;ok[i]=N.sunF(z,i*K,SM[s][i]/100,CM[s][i]/100,G[s].c[d]/100,G[s].r[d],N.sunH(D.S[s].la,D.S[s].lo,t),t,D.S[s].lo)?1:0}Z.push(z);OK.push(ok)}
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN);
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),R=N.sunNeu();
   for(let i=a*24;i<e*24;i++){const y=D.SO[s][i];if(!OK[s][i]||y!==y)continue;for(let x=0;x<K;x++)R.f.push(Z[s][i*K+x]);R.y.push(y/100);R.d.push(Math.floor(i/24));R.g.push(0);R.w.push(hw?Math.pow(.5,(e-1-Math.floor(i/24))/hw):1);R.n++}
   const m=R.n?N.sunFit(R,l2):null;
   for(let i=d*24;i<d*24+24;i++){if(OK[s][i])p[i]=100*N.sunVal(m,Z[s],i*K);else if(SM[s][i]===SM[s][i])p[i]=0}}
  P.push(p)}
 return P;
}
/* A (bisher) und B (neu) mischen: Anteil von B je Tag aus den Fehlern der Tagessumme der letzten m Tage: eA^q/(eA^q+eB^q), vorsichtig (+k Stunden) */
export function misch(D,A,B,{fest=null,m=14,q=2,k=.3,L=1}={}){
 const nd=Math.floor(D.n/24),sum=(x,d)=>{let a=0,c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i]){a+=x[i];c++}return c>=22?a/100:NaN};
 return D.S.map((_,s)=>{const p=new Float32Array(D.n).fill(NaN),ea=[],eb=[];for(let d=0;d<nd;d++){const o=sum(D.SO[s],d);ea.push(Math.abs(sum(A[s],d)-o));eb.push(Math.abs(sum(B[s],d)-o))}
  for(let d=0;d<nd;d++){let w=fest;if(w==null){let x=0,y=0,c=0;for(let j=Math.max(0,d-L-m);j<d-L+0;j++)if(ea[j]===ea[j]&&eb[j]===eb[j]){x+=ea[j];y+=eb[j];c++}if(c<5)w=.7;else{const u=(x/c+k)**q,v=(y/c+k)**q;w=u/(u+v)}}
   for(let i=d*24;i<d*24+24;i++){const a=A[s][i],b=B[s][i];p[i]=a!==a?b:b!==b?a:w*b+(1-w)*a}}return p});
}
/* Temperatur an einem Ort OHNE eigene Station: gelernt an den Stationen rundherum (umkreis.js, die eigene ausgelassen), geprüft an der eigenen.
   Q[s]: Float32Array der Messung aus dem Umkreis je Stunde (nur Teil n), SH[s]: Anteil 0,6 bis 0,8 */
export function tempOrt(D,N,CM,Q,SH,{days=28,von=30,step=1,shb=null,shg=null,top=5}={}){
 const {n,ns}=D,M=D.M.temperature_2m,nd=Math.floor(n/24),neu=[],alt=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),q0=new Float32Array(n).fill(NaN);if(!Q[s]){neu.push(p);alt.push(q0);continue}
  for(let d=von;d<nd;d+=step){const a=Math.max(0,d-days-1),o=a*24,e=(d-1)*24+11-o,len=d*24-o,T=Q[s].subarray(o,o+len),C=CM[s].subarray(o,o+len),X={};
   M.forEach((m,k)=>{const x=D.F.temperature_2m[s][k];let c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i])c++;if(c>=24)X[m]=x.subarray(o,o+len)});
   const hh=Array.from({length:len},(_,i)=>i%24),DY=Array.from({length:len/24},(_,q)=>Array.from({length:24},(_,h)=>q*24+h)),names=Object.keys(X);
   const tgt=q=>N.dayOf(names.map(m=>D.F.temperature_2m[s][M.indexOf(m)]),CM[s],Array.from({length:24},(_,h)=>q*24+h)),z=tgt(d),v1=tgt(d-1),v2=tgt(d-2);z.v=(v1.m+v2.m)/2;z.C=Array.from(CM[s].subarray(d*24,d*24+24));
   const r=N.tempFit(T,X,C,hh,DY,e,[z])[0],B=Object.keys(r.m).slice(0,top),sh=SH[s],s1=shb==null?sh:shb,s2=shg==null?sh:shg;
   for(let h=0;h<24;h++){let sw=0,sv=0;for(const m of B){const x=D.F.temperature_2m[s][M.indexOf(m)][d*24+h],w=1/r.m[m][1]**2;if(x!==x)continue;sw+=w;sv+=w*(x-s1*r.m[m][0][h])}if(sw)p[d*24+h]=sv/sw+s2*r.g[h]}
   /* bisher: alle Tage gleich, dazu 40 % vom Rest der letzten 2 Tage */
   const R=[];for(const m of names){const x=X[m],S=new Float64Array(24),K=new Float64Array(24);let c=0;for(let i=Math.max(0,e-days*24);i<=e;i++){const y=x[i]-T[i];if(y!==y)continue;S[i%24]+=y;K[i%24]++;c++}if(c<72)continue;const b=new Float64Array(24);for(let h=0;h<24;h++){let q=0,k=0;for(const j of[h+23,h,h+1]){q+=S[j%24];k+=K[j%24]}b[h]=q/(k+6)}let e2=0,rr=0,rn=0;for(let i=Math.max(0,e-days*24);i<=e;i++){const y=x[i]-T[i]-b[i%24];if(y!==y)continue;e2+=y*y;if(i>e-48){rr+=y;rn++}}R.push({m,b,R:rn>=12?.4*rr/rn:0,e:Math.sqrt(e2/c)})}
   R.sort((x,y)=>x.e-y.e);for(let h=0;h<24;h++){let sw=0,sv=0;for(const x of R.slice(0,5)){const v=D.F.temperature_2m[s][M.indexOf(x.m)][d*24+h],w=1/x.e**2;if(v!==v)continue;sw+=w;sv+=w*(v-sh*(x.b[h]+x.R))}if(sw)q0[d*24+h]=sv/sw}}
  neu.push(p);alt.push(q0)}
 return{neu,alt};
}
