/* Labor 3: Temperatur für morgen */
const NA=-32000;
/* teile: [[ob, {var: fc}]…] → D mit T (Messung), F.var[s][m] (Float32, NaN = fehlt) */
export function laden(teile,vars,welt){
 const S=teile[0][0].head.S,ns=S.length,n=teile.reduce((a,t)=>a+t[0].head.n,0),D={S,ns,n,M:{},F:{},T:[],W:[],R:[],SO:[],C:[]};
 const nf=teile.map(t=>t[0].head.F);
 for(let s=0;s<ns;s++){for(const [k,f,q] of [["T","T",10],["W","W",10],["R","R",1],["SO","S",1],["C","C",10]]){const x=new Float32Array(n).fill(NaN);let o=0;teile.forEach((t,j)=>{const fi=nf[j].indexOf(f);if(fi>=0){const v=t[0].R[s*nf[j].length+fi];for(let i=0;i<v.length;i++)if(v[i]>NA)x[o+i]=v[i]/q}o+=t[0].head.n});D[k].push(x)}}
 const q={temperature_2m:10,cloud_cover:1,sunshine_duration:1,relative_humidity_2m:1,wind_speed_10m:10,shortwave_radiation:1};
 for(const v of vars){const M=[...new Set(teile.flatMap(t=>t[1][v]?t[1][v].head.K.map(k=>k.split("|")[2]):[]))];D.M[v]=M;D.F[v]=[];
  for(let s=0;s<ns;s++){const X=M.map(()=>new Float32Array(n).fill(NaN));let o=0;for(const t of teile){const f=t[1][v];if(f){const K=f.head.K.map(k=>k.split("|")[2]);K.forEach((m,k)=>{const a=f.R[s*K.length+k],x=X[M.indexOf(m)];for(let i=0;i<a.length;i++)if(a[i]>NA)x[o+i]=a[i]/q[v]})}o+=t[0].head.n}D.F[v].push(X)}}
 return D;
}
/* wie die App: je Modell typischer Fehler je Stunde (28 Tage) + Anteil des Rests der letzten 2 Tage; die besten top, 1/Fehler² */
export function mix(D,{days=28,top=5,rest=.4,rh=48,pot=2,n0=6,gew=null,wt=null}={}){
 const {n,ns}=D,M=D.M.temperature_2m,nm=M.length,nd=Math.floor(n/24),P=[],SP=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),sp=new Float32Array(n).fill(NaN),T=D.T[s];
  for(let d=1;d<nd;d++){const e=(d-1)*24+12,a=Math.max(0,e-days*24),C=[],dw=wt?wt(s,d):null;
   for(let m=0;m<nm;m++){const x=D.F.temperature_2m[s][m];let ok=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i])ok++;if(ok<24)continue;
    const S=new Float64Array(24),K=new Float64Array(24);let N=0;
    for(let i=a;i<e;i++){const z=x[i]-T[i];if(z!==z)continue;const w=dw?dw[Math.floor(i/24)]:1;S[i%24]+=w*z;K[i%24]+=w;N++}
    if(N<72)continue;const b=new Float64Array(24);for(let h=0;h<24;h++){let q=0,c=0;for(const j of [h+23,h,h+1]){q+=S[j%24];c+=K[j%24]}b[h]=q/(c+n0)}
    let e2=0,ew=0,r=0,rn=0;for(let i=a;i<e;i++){const z=x[i]-T[i]-b[i%24];if(z!==z)continue;const w=dw?dw[Math.floor(i/24)]:1;e2+=w*z*z;ew+=w;if(i>=e-rh){r+=z;rn++}}
    C.push({m,b,R:rn>=12?rest*r/rn:0,e:Math.sqrt(e2/ew)})}
   if(C.length<2)continue;C.sort((q,w)=>q.e-w.e);const B=C.slice(0,top);
   for(let i=d*24;i<d*24+24;i++){let sw=0,sv=0,s2=0;for(const c of B){const v=D.F.temperature_2m[s][c.m][i];if(v!==v)continue;const w=1/Math.pow(c.e,pot),y=v-Math.max(-6,Math.min(6,c.b[i%24]+c.R));sw+=w;sv+=w*y;s2+=w*y*y}if(sw>0){p[i]=sv/sw;sp[i]=Math.sqrt(Math.max(0,s2/sw-p[i]*p[i]))}}}
  P.push(p);SP.push(sp)}
 return{P,SP};
}
/* Tage nach Wetterwechsel: gemessener Unterschied des Tagesmittels zum Vortag */
export function wechsel(D){const nd=Math.floor(D.n/24);return D.T.map(T=>{const m=[];for(let d=0;d<nd;d++){let a=0,c=0;for(let i=d*24;i<d*24+24;i++)if(T[i]===T[i]){a+=T[i];c++}m.push(c>=20?a/c:NaN)}return m.map((v,d)=>d?v-m[d-1]:NaN)})}
export function fehler(D,P,von,bis,W,gr=4){
 let a=0,q=0,n=0,wa=0,wn=0,ra=0,rn=0,hi=0,hn=0,lo=0,b=0,wb=0;
 for(let s=0;s<D.ns;s++)for(let d=von;d<bis;d++){let mo=-99,mp=-99,no=99,np=99,c=0;const w=W[s][d];
  for(let i=d*24;i<d*24+24;i++){const o=D.T[s][i],p=P[s][i];if(o!==o||p!==p)continue;const z=Math.abs(p-o);a+=z;b+=p-o;q+=z*z;n++;c++;if(Math.abs(w)>=gr){wa+=z;wb+=(p-o)*Math.sign(w);wn++}else if(w===w){ra+=z;rn++}if(o>mo)mo=o;if(p>mp)mp=p;if(o<no)no=o;if(p<np)np=p}
  if(c===24){hi+=Math.abs(mo-mp);lo+=Math.abs(no-np);hn++}}
 const r=x=>Math.round(x*1000)/1000;return{mae:r(a/n),rmse:r(Math.sqrt(q/n)),bias:r(b/n),wechsel:r(wa/wn),wbias:r(wb/wn),wAnteil:r(wn/n),ruhig:r(ra/rn),max:r(hi/hn),min:r(lo/hn)};
}
/* Tageswerte der Vorhersage (Mittel aller Modelle): Mittel, Spanne, Wolken, dazu gemessenes Mittel */
export function tage(D){
 const nd=Math.floor(D.n/24),out=[];
 for(let s=0;s<D.ns;s++){const X=D.F.temperature_2m[s],C=D.F.cloud_cover?D.F.cloud_cover[s]:null,W=D.F.wind_speed_10m?D.F.wind_speed_10m[s]:null,o={m:[],r:[],c:[],w:[],t:[]};
  for(let d=0;d<nd;d++){const mw=A=>{if(!A)return NaN;let a=0,k=0;for(const x of A)for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i]){a+=x[i];k++}return k?a/k:NaN};
   let hi=0,lo=0,k=0;for(const x of X){let a=-99,b=99,c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i]){c++;if(x[i]>a)a=x[i];if(x[i]<b)b=x[i]}if(c===24){hi+=a;lo+=b;k++}}
   let a=0,q=0;for(let i=d*24;i<d*24+24;i++)if(D.T[s][i]===D.T[s][i]){a+=D.T[s][i];q++}
   o.m.push(mw(X));o.r.push(k?(hi-lo)/k:NaN);o.c.push(mw(C));o.w.push(mw(W));o.t.push(q>=18?a/q:NaN)}
  out.push(o)}
 return out;
}
/* Gewicht vergangener Tage nach Ähnlichkeit der Vorhersage; bo: Mindestgewicht */
export function aehnlich(D,G,{sc=30,sr=4,sm=0,sd=0,sw=0,bo=.1}={}){const z=(a,b,s)=>s>0&&a===a&&b===b?((a-b)/s)**2:0;
 return(s,d)=>{const g=G[s],r=new Float64Array(g.m.length);for(let j=0;j<d;j++)r[j]=bo+(1-bo)*Math.exp(-.5*(z(g.c[j],g.c[d],sc)+z(g.r[j],g.r[d],sr)+z(g.m[j],g.m[d],sm)+z(g.w[j],g.w[d],sw)+z(g.m[j]-g.m[j-1],g.m[d]-g.m[d-1],sd)));return r}}
/* mix() mit: Rest der letzten 2 Tage weniger, wenn das Wetter wechselt (Unterschied der Vorhersage zum gemessenen Mittel der letzten Tage) */
export function mix2(D,G,{days=28,top=5,rest=.4,dt0=4,n0=6,wt=null,pot=2,eAll=false,L=1}={}){
 const {n,ns}=D,M=D.M.temperature_2m,nm=M.length,nd=Math.floor(n/24),P=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),T=D.T[s],g=G[s];
  for(let d=L;d<nd;d++){const e=(d-L)*24+12,a=Math.max(0,e-days*24),C=[],dw=wt?wt(s,d):null;
   /* Wechsel: Vorhersage für morgen gegen Vorhersage für gestern und heute (gleiche Modelle, so fällt ihr Fehler heraus) */
   let pr=0,pc=0;for(const j of [d-1,d-2])if(j>=0&&g.m[j]===g.m[j]){pr+=g.m[j];pc++}const ch=pc?g.m[d]-pr/pc:0,fr=dt0>0?rest*Math.exp(-((ch/dt0)**2)):rest;
   for(let m=0;m<nm;m++){const x=D.F.temperature_2m[s][m];let ok=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i])ok++;if(ok<24)continue;
    const S=new Float64Array(24),K=new Float64Array(24);let N=0;
    for(let i=a;i<e;i++){const z=x[i]-T[i];if(z!==z)continue;const w=dw?dw[Math.floor(i/24)]:1;S[i%24]+=w*z;K[i%24]+=w;N++}
    if(N<72)continue;const b=new Float64Array(24);for(let h=0;h<24;h++){let q=0,c=0;for(const j of [h+23,h,h+1]){q+=S[j%24];c+=K[j%24]}b[h]=q/(c+n0)}
    let e2=0,ew=0,r=0,rn=0;for(let i=a;i<e;i++){const z=x[i]-T[i]-b[i%24];if(z!==z)continue;const w=dw&&!eAll?dw[Math.floor(i/24)]:1;e2+=w*z*z;ew+=w;if(i>=e-48){r+=z;rn++}}
    C.push({m,b,R:rn>=12?fr*r/rn:0,e:Math.sqrt(e2/ew)})}
   if(C.length<2)continue;C.sort((q,w)=>q.e-w.e);const B=C.slice(0,top);
   for(let i=d*24;i<d*24+24;i++){let sw=0,sv=0;for(const c of B){const v=D.F.temperature_2m[s][c.m][i];if(v!==v)continue;const w=1/Math.pow(c.e,pot);sw+=w;sv+=w*(v-Math.max(-6,Math.min(6,c.b[i%24]+c.R)))}if(sw>0)p[i]=sv/sw}}
  P.push(p)}
 return P;
}
/* Wechsel laut Vorhersage (für ehrliche Auswertung: Auswahl nur mit dem, was man vorher weiß) */
export function wechselV(D,G){return G.map(g=>g.m.map((v,d)=>d>=2?v-(g.m[d-1]+g.m[d-2])/2:NaN))}
/* Ridge-Regression auf den Rest der Mischung, je Station aus den letzten Tagen. basis[s][i] muss auch für vergangene Tage ehrlich sein (Vorhersage vom Vortag) */
function loes(H,g,k){const L=new Float64Array(k*k),u=new Float64Array(k),b=new Float64Array(k);for(let i=0;i<k;i++)for(let j=0;j<=i;j++){let s=H[i*k+j];for(let l=0;l<j;l++)s-=L[i*k+l]*L[j*k+l];L[i*k+j]=i===j?Math.sqrt(Math.max(1e-9,s)):s/L[j*k+j]}for(let i=0;i<k;i++){let s=g[i];for(let l=0;l<i;l++)s-=L[i*k+l]*u[l];u[i]=s/L[i*k+i]}for(let i=k-1;i>=0;i--){let s=u[i];for(let l=i+1;l<k;l++)s-=L[l*k+i]*b[l];b[i]=s/L[i*k+i]}return b}
export function regrT(D,feat,k,basis,{days=45,l2=5,wt=null,max=4,teil=1,l0=null,L=1}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],f=new Float64Array(k);
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(basis[s][i]===basis[s][i]&&feat(s,i,f)){ok[i]=1;z.set(f,i*k)}}
  const p=new Float32Array(n).fill(NaN);
  /* Tagesblöcke der Normalgleichung vorrechnen */
  const HB=[],GB=[],CB=[];for(let d=0;d<nd;d++){const H=new Float64Array(k*k),g=new Float64Array(k);let c=0;for(let i=d*24;i<d*24+24;i++){const y=D.T[s][i]-basis[s][i];if(!ok[i]||y!==y)continue;c++;const o=i*k;for(let x=0;x<k;x++){const v=z[o+x];if(!v)continue;g[x]+=v*y;for(let l=0;l<=x;l++)H[x*k+l]+=v*z[o+l]}}HB.push(H);GB.push(g);CB.push(c)}
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),H=new Float64Array(k*k),g=new Float64Array(k),w=wt?wt(s,d):null;let c=0;for(let j=a;j<e;j++){const q=w?w[j]:1;c+=CB[j];for(let x=0;x<k*k;x++)H[x]+=q*HB[j][x];for(let x=0;x<k;x++)g[x]+=q*GB[j][x]}
   let b=null;if(c>=240){for(let x=0;x<k;x++)H[x*k+x]+=l0?l0[x]*l2:l2;b=loes(H,g,k)}
   for(let i=d*24;i<d*24+24;i++){if(basis[s][i]!==basis[s][i])continue;let v=0;if(b&&ok[i])for(let x=0;x<k;x++)v+=b[x]*z[i*k+x];p[i]=basis[s][i]+teil*Math.max(-max,Math.min(max,v))}}
  P.push(p)}
 return P;
}
