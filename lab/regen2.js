/* Labor 2: wie regen.js, aber über den ganzen Zeitraum 1.6. bis 23.12. (drei Teile hintereinander) */
import {daten,werte,schwelle,logit,brier} from "./regen.js";
export {werte,schwelle,brier,logit};
export function zusammen(P,welt){
 const T=P.map(([ob,fc])=>daten(ob,fc,welt)),M=[...new Set(T.flatMap(t=>t.M))],n=T.reduce((a,t)=>a+t.n,0),ns=T[0].ns,nm=M.length,O=[],A=[],X=[];
 for(let s=0;s<ns;s++){const y=new Int8Array(n).fill(-1),a=new Float32Array(n).fill(-1),x=M.map(()=>new Float32Array(n).fill(-1));let o=0;
  for(const t of T){y.set(t.O[s],o);a.set(t.A[s],o);t.M.forEach((m,k)=>x[M.indexOf(m)].set(t.X[s][k],o));o+=t.n}O.push(y);A.push(a);X.push(x)}
 return{S:T[0].S,n,ns,M,nm,O,A,X};
}
/* Gewichte je Station und Tag aus den letzten `days` Tagen (wie site/skprev.js), nur Stunden bis Mittag des Vortags */
export function gewichte(D,days=28,f=25){
 const {n,ns,nm,O,X}=D,nd=Math.floor(n/24),W=[];
 for(let s=0;s<ns;s++){const h=new Float64Array((n+1)*nm),c=new Float64Array((n+1)*nm);
  for(let i=0;i<n;i++)for(let m=0;m<nm;m++){const o=i*nm+m,y=O[s][i],v=X[s][m][i],ok=y>=0&&v>=0;h[o+nm]=h[o]+(ok&&(v>=.1)===(y===1)?1:0);c[o+nm]=c[o]+(ok?1:0)}
  const w=new Float32Array(nd*nm);
  for(let d=0;d<nd;d++){const e=Math.max(0,(d-1)*24+12),a=Math.max(0,e-days*24);let mx=0;const r=[];for(let m=0;m<nm;m++){const k=c[e*nm+m]-c[a*nm+m];r.push(k>=120?(h[e*nm+m]-h[a*nm+m])/k:null);if(r[m]>mx)mx=r[m]}
   for(let m=0;m<nm;m++)w[d*nm+m]=r[m]==null?1:Math.exp((r[m]-mx)*f)}
  W.push(w)}
 return W;
}
/* Anteil des Gewichts mit Regen (P) und gemittelte Menge (Q); wt: Gewichte vom Tag `d` auch rückwirkend? nein: je Tag eigene */
export function stimmen(D,W){
 const {n,ns,nm,X}=D,P=[],Q=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(-1),q=new Float32Array(n);
  for(let i=0;i<n;i++){const d=Math.floor(i/24)*nm;let sw=0,sv=0,sp=0;for(let m=0;m<nm;m++){const v=X[s][m][i];if(v<0)continue;const w=W[s][d+m];sw+=w;sv+=w*v;if(v>=.1)sp+=w}if(sw>0){p[i]=sp/sw;q[i]=sv/sw}}
  P.push(p);Q.push(q)}
 return{P,Q};
}
/* zeitlich geglättet: k0 selbst, k1 je Nachbarstunde, k2 je übernächste */
export function glatt(P,k1,k2=0){return P.map(p=>{const n=p.length,r=new Float32Array(n).fill(-1);for(let i=0;i<n;i++){if(p[i]<0)continue;let s=p[i],w=1;for(const [d,k] of [[1,k1],[2,k2]])if(k)for(const j of [i-d,i+d])if(j>=0&&j<n&&p[j]>=0){s+=k*p[j];w+=k}r[i]=s/w}return r})}
/* Schwelle je Station und Tag aus den letzten Tagen: die beste CSI, mit Vorsicht (N0 gedachte Stunden mit der Kurve aller Stationen) */
export function lokal(D,P,days=28,N0=60,alle=false){
 const {n,ns,O}=D,nd=Math.floor(n/24),T=[];for(let t=.24;t<.785;t+=.04)T.push(t);const nt=T.length,W=[];
 /* je Station und Tag: Treffer und Fehler je Schwelle */
 const H=[],F=[];for(let s=0;s<ns;s++){const h=new Float64Array((nd+1)*nt),f=new Float64Array((nd+1)*nt);for(let d=0;d<nd;d++)for(let k=0;k<nt;k++){let a=0,b=0;for(let i=d*24;i<d*24+24;i++){const y=O[s][i],p=P[s][i];if(y<0||p<0)continue;const w=p>=T[k];if(w&&y)a++;else if(w||y)b++}h[(d+1)*nt+k]=h[d*nt+k]+a;f[(d+1)*nt+k]=f[d*nt+k]+b}H.push(h);F.push(f)}
 const hist=[];
 for(let s=0;s<ns;s++){const w=new Int8Array(n).fill(-1),th=[];for(let d=0;d<nd;d++){const e=Math.max(0,d-1),a=Math.max(0,e-days);let b=.5,bv=-1;
   for(let k=0;k<nt;k++){let ga=0,gb=0;for(let u=0;u<ns;u++)if(u!==s){ga+=H[u][e*nt+k]-H[u][a*nt+k];gb+=F[u][e*nt+k]-F[u][a*nt+k]}const ha=H[s][e*nt+k]-H[s][a*nt+k],hb=F[s][e*nt+k]-F[s][a*nt+k],gc=ga+gb>0?ga/(ga+gb):0;
    const v=alle?gc:(ha+N0*gc)/(ha+hb+N0);if(v>bv+1e-9){bv=v;b=T[k]}}
   if(e-a<5)b=.5;th.push(b);for(let i=d*24;i<d*24+24;i++)w[i]=P[s][i]<0?-1:P[s][i]>=b-1e-6?1:0}W.push(w);hist.push(th)}
 return{W,hist};
}
/* Kennzahlen für Tage von..bis */
export function teil(D,W,Q,von,bis){const n=bis*24,cut=a=>a.map(x=>x.subarray(0,n));return werte({n,ns:D.ns,O:cut(D.O),A:cut(D.A)},cut(W),Q&&cut(Q),von)}
/* gemeinsam gelernt: merk(s,i,f)→true, k Merkmale; gerade Stationen aus ungeraden und umgekehrt, letzte `fen` Tage, alle `step` Tage neu */
export function lernen2(D,merk,k,{l2=10,fen=60,step=14,teile=2,ab=28}={}){
 const {n,ns,O}=D,P=[];for(let s=0;s<ns;s++)P.push(new Float32Array(n).fill(-1));const Z=[],f=new Float64Array(k);
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(merk(s,i,f)){ok[i]=1;z.set(f,i*k)}}Z.push({z,ok})}
 let koef=null;const alle=[];
 for(let q=0;q<teile;q++){let w0=null;for(let a=ab*24;a<n;a+=step*24){const e=a-12,b0=Math.max(0,a-fen*24),R=[];
   for(let s=0;s<ns;s++)if(teile===1||s%teile!==q)for(let i=b0;i<e;i++)if(O[s][i]>=0&&Z[s].ok[i])R.push(s*n+i);
   const F=new Float64Array(R.length*k),y=new Uint8Array(R.length);R.forEach((u,r)=>{const s=Math.floor(u/n),i=u-s*n;F.set(Z[s].z.subarray(i*k,i*k+k),r*k);y[r]=O[s][i]});
   const b=logit(F,y,k,l2,w0?4:8,w0);w0=b;koef=b;if(q===0)alle.push([a/24,Array.from(b.slice(0,8)).map(x=>Math.round(x*100)/100)]);
   for(let s=0;s<ns;s++)if(teile===1||s%teile===q)for(let i=a;i<Math.min(n,a+step*24);i++)if(Z[s].ok[i]){let z=0;for(let j=0;j<k;j++)z+=b[j]*Z[s].z[i*k+j];P[s][i]=1/(1+Math.exp(-z))}}}
 return{P,koef,alle};
}
/* Gewichte nach CSI statt Trefferquote (vorsichtig: N0 gedachte Stunden mit dem Mittel aller Modelle) */
export function gewichteC(D,days=28,f=6,N0=40){
 const {n,ns,nm,O,X}=D,nd=Math.floor(n/24),W=[];
 for(let s=0;s<ns;s++){const h=new Float64Array((n+1)*nm),c=new Float64Array((n+1)*nm);
  for(let i=0;i<n;i++)for(let m=0;m<nm;m++){const o=i*nm+m,y=O[s][i],v=X[s][m][i],ok=y>=0&&v>=0,w=v>=.1;h[o+nm]=h[o]+(ok&&w&&y===1?1:0);c[o+nm]=c[o]+(ok&&(w||y===1)?1:0)}
  const w=new Float32Array(nd*nm);
  for(let d=0;d<nd;d++){const e=Math.max(0,(d-1)*24+12),a=Math.max(0,e-days*24);let H=0,C=0;for(let m=0;m<nm;m++){H+=h[e*nm+m]-h[a*nm+m];C+=c[e*nm+m]-c[a*nm+m]}const g=C>0?H/C:.4;
   const r=[];for(let m=0;m<nm;m++)r.push((h[e*nm+m]-h[a*nm+m]+N0*g)/(c[e*nm+m]-c[a*nm+m]+N0));const mx=Math.max(...r);for(let m=0;m<nm;m++)w[d*nm+m]=Math.exp((r[m]-mx)*f)}
  W.push(w)}
 return W;
}
/* wie lokal(), aber die Vorsicht kommt aus einer festen Kurve (so kann es der Server für jeden Ort rechnen) */
export function lokalFest(D,P,{days=28,N0=200,t0=.46,br=.35,c0=.4,nach=null}={}){
 const {n,ns,O}=D,nd=Math.floor(n/24),T=[];for(let t=.24;t<.785;t+=.04)T.push(t);const nt=T.length,W=[],hist=[];
 const pr=T.map(t=>c0*(1-((t-t0)/br)**2*.25));
 for(let s=0;s<ns;s++){const U=nach?nach[s]:[s],h=new Float64Array((nd+1)*nt),f=new Float64Array((nd+1)*nt);
  for(let d=0;d<nd;d++)for(let k=0;k<nt;k++){let a=0,b=0;for(const u of U)for(let i=d*24;i<d*24+24;i++){const y=O[u][i],p=P[u][i];if(y<0||p<0)continue;const w=p>=T[k];if(w&&y)a++;else if(w||y)b++}h[(d+1)*nt+k]=h[d*nt+k]+a;f[(d+1)*nt+k]=f[d*nt+k]+b}
  const w=new Int8Array(n).fill(-1),th=[];for(let d=0;d<nd;d++){const e=Math.max(0,d-1),a=Math.max(0,e-days);let b=t0,bv=-1;
   for(let k=0;k<nt;k++){const ha=h[e*nt+k]-h[a*nt+k],hb=f[e*nt+k]-f[a*nt+k],v=(ha+N0*pr[k])/(ha+hb+N0);if(v>bv+1e-9){bv=v;b=T[k]}}
   th.push(b);for(let i=d*24;i<d*24+24;i++)w[i]=P[s][i]<0?-1:P[s][i]>=b-1e-6?1:0}W.push(w);hist.push(th)}
 return{W,hist};
}
/* je Modell eigene Grenze für „nass“ (mm/h): so, dass es in den letzten Tagen gleich oft nass war wie gemessen (vorsichtig) */
export function grenzen(D,days=28,N0=30){
 const {n,ns,nm,O,X}=D,nd=Math.floor(n/24),G=[.05,.1,.15,.2,.3,.4,.6,.8],ng=G.length,out=[];
 for(let s=0;s<ns;s++){const c=new Float64Array((nd+1)*nm*ng),o=new Float64Array((nd+1)*nm);
  for(let d=0;d<nd;d++)for(let m=0;m<nm;m++){let ob=0;const w=new Float64Array(ng);for(let i=d*24;i<d*24+24;i++){const y=O[s][i],v=X[s][m][i];if(y<0||v<0)continue;ob+=y;for(let g=0;g<ng;g++)if(v>=G[g]-1e-6)w[g]++}
   o[(d+1)*nm+m]=o[d*nm+m]+ob;for(let g=0;g<ng;g++)c[((d+1)*nm+m)*ng+g]=c[(d*nm+m)*ng+g]+w[g]}
  const r=new Float32Array(nd*nm);
  for(let d=0;d<nd;d++){const e=Math.max(0,d-1),a=Math.max(0,e-days);for(let m=0;m<nm;m++){const ob=o[e*nm+m]-o[a*nm+m];const w1=c[(e*nm+m)*ng+1]-c[(a*nm+m)*ng+1];let b=1,bv=1e9;for(let g=0;g<ng;g++){const w=c[(e*nm+m)*ng+g]-c[(a*nm+m)*ng+g],v=Math.abs(Math.log((w+N0)/(ob+N0)))+.02*Math.abs(g-1);if(v<bv-1e-9){bv=v;b=g}}r[d*nm+m]=G[b]}}
  out.push(r)}
 return out;
}
/* stimmen() mit eigener Grenze je Modell */
export function stimmenG(D,W,Gr){
 const {n,ns,nm,X}=D,P=[],Q=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(-1),q=new Float32Array(n);
  for(let i=0;i<n;i++){const d=Math.floor(i/24)*nm;let sw=0,sv=0,sp=0;for(let m=0;m<nm;m++){const v=X[s][m][i];if(v<0)continue;const w=W[s][d+m];sw+=w;sv+=w*v;if(v>=Gr[s][d+m]-1e-6)sp+=w}if(sw>0){p[i]=sp/sw;q[i]=sv/sw}}
  P.push(p);Q.push(q)}
 return{P,Q};
}
/* bliebe ein Tag ganz trocken, obwohl die einfache Abstimmung Regen sieht: dann gelten deren Stunden */
export function tagRegel(D,W,P,t=.5){return W.map((w,s)=>{const r=w.slice();for(let d=0;d*24+24<=D.n;d++){let j=0;for(let i=d*24;i<d*24+24;i++)if(w[i]===1)j++;if(!j)for(let i=d*24;i<d*24+24;i++)if(w[i]===0&&P[s][i]>=t)r[i]=1}return r})}
