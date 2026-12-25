/* Labor: weltweit „fällt gerade etwas?“ – Radar, Meldungen rundherum und Modelle gegen die Flughafen-Meldung am Ort */
import {logit,sig} from "./nieseltest.js";
import {MW} from "./welt.js";
const W=c=>c>=1&&c<=6?1:0,km=(a,b)=>Math.hypot((a.la-b.la)*111.2,(((a.lo-b.lo+540)%360)-180)*111.2*Math.cos(a.la*Math.PI/180));
/* A: Aufnahme, Q: gewählte Flughäfen (Stellen), MO: Modelle (Q×NM×n ab h0), C: Abdeckung, fi: Bild; vor: Minuten, die die Meldung danach liegt (Vorhersage) */
export function zeilenW(A,Q,MO,n,h0,C,fi,{r=70,s=22,hs=350,tau=45,wahr=0,R2=null}={}){
 const f=A.F[fi]/60,ft=f+wahr,out=[],G=new Map();A.S.forEach((x,i)=>{const k=Math.floor(x.la)+":"+Math.floor(x.lo);if(!G.has(k))G.set(k,[]);G.get(k).push(i)});const NM=MW.length;
 Q.forEach((i,qi)=>{const x=A.S[i];let y=null,bd=1e9;for(const m of x.m){const d=m[0]-ft;if(d<-9||d>16)continue;if(Math.abs(d)<bd){bd=Math.abs(d);y=m}}if(!y)return;const R=(R2||A.R[fi])[i];if(!R)return;
  let sw=0,sv=0,n15=0,nw15=0,dmin=999,sd=0;const dl=Math.ceil(r/(111*Math.cos(x.la*Math.PI/180)));for(let a=-1;a<=1;a++)for(let b=-dl;b<=dl;b++){const g=G.get((Math.floor(x.la)+a)+":"+(Math.floor(x.lo)+b));if(!g)continue;for(const k of g){if(k===i)continue;const z=A.S[k],d=km(x,z);if(d>r||d<1.5)continue;let m=null;for(const u of z.m)if(u[0]<=f-3&&u[0]>=f-75&&(!m||u[0]>m[0]))m=u;if(!m)continue;const dh=x.h!=null&&z.h!=null?x.h-z.h:0,w=Math.exp(-d/s)*Math.exp(-((dh/hs)**2))*Math.exp(-Math.max(0,f-m[0]-10)/tau);sw+=w;sv+=w*W(m[1]);if(m[1]===1)sd+=w;dmin=Math.min(dmin,d);if(d<=15){n15++;if(W(m[1]))nw15++}}}
  const hr=Math.floor((ft*60-h0)/3600)+1,mo=q=>{let c=0,u=0,t=0;for(let m=0;m<NM;m++){const v=MO[(qi*NM+m)*n+q];if(v===undefined||v===255)continue;c++;if(v>=2)u++;t+=v/20}return c?[u/c,t/c]:[0,0]};
  out.push({i,la:x.la,lo:x.lo,h:x.h,y:W(y[1]),c:y[1],t:y[2],td:y[3],R:R[0],RX:R[1],cov:C?C[i]:null,sw,E:sw?sv/sw:0,n15,nw15,dmin,m:mo(hr),m1:mo(hr+1),m2:mo(hr+2),gew:x.gew||1,fold:Math.abs((Math.floor(x.la/8)*7+Math.floor(x.lo/8)*13)%5)})});
 return out;
}
export function guete(R,f,sel){let a=0,b=0,c=0,d=0;for(const r of R){if(sel&&!sel(r))continue;const w=r.gew,p=f(r);if(p&&r.y)a+=w;else if(p)b+=w;else if(r.y)c+=w;else d+=w}return"Treffer "+(100*a/(a+c)).toFixed(0)+" falsch "+(100*b/Math.max(1e-9,a+b)).toFixed(0)+" CSI "+(100*a/(a+b+c)).toFixed(0)}
/* über 5 Teile der Erde geprüft: gelernt auf vier, geprüft am fünften */
export function kreuz(R,F,l2=2){const P=new Map();let Bv=null;for(let k=0;k<5;k++){const T=R.filter(r=>r.fold!==k),b=logit(T.map(F),T.map(r=>r.y),T.map(r=>r.gew),l2);if(!k)Bv=b;for(const r of R)if(r.fold===k){const x=F(r);let z=0;for(let i=0;i<x.length;i++)z+=x[i]*b[i];P.set(r,sig(z))}}const b=logit(R.map(F),R.map(r=>r.y),R.map(r=>r.gew),l2);return{p:r=>P.get(r),b:Array.from(b,x=>+x.toFixed(2)),brier:+(R.reduce((a,r)=>a+r.gew*(P.get(r)-r.y)**2,0)/R.reduce((a,r)=>a+r.gew,0)).toFixed(4)}}
/* ---------- lange Reihen: Flughäfen in Gruppen, 12 Wochen, ohne Radar ---------- */
/* Zeilen: L Flughäfen, X Codes (A×2h), S Taupunktabstand, MO Modelle (A×NM×h). Nachbarn: Stand von vor einer halben Stunde (so alt ist er meist, wenn die App fragt) */
export function zeilenL(L,X,S,MO,NM,h,{r=70,s=22,hs=350,schritt=1,vor=[0,1,2,4],w0=.3}={}){
 const n=h*2,out=[];L.forEach((A,a)=>{const N=[];L.forEach((B,b)=>{if(a===b)return;const d=Math.hypot((A[1]-B[1])*111.2,(A[2]-B[2])*111.2*Math.cos(A[1]*Math.PI/180));if(d<=r&&d>1.5)N.push([b,d,Math.exp(-d/s)*Math.exp(-(((A[3]-B[3])/hs)**2))])});if(!N.length)return;N.sort((x,y)=>x[1]-y[1]);
  for(let t=4;t<n-6;t+=schritt){const y=vor.map(q=>X[a*n+t+q]);if(y.some(v=>v===255))continue;let sw=0,sv=0;for(const x of N){let v=X[x[0]*n+t-1],al=1;if(v===255){v=X[x[0]*n+t-2];al=.6}const u=X[x[0]*n+t];if(v===255)continue;sw+=x[2]*al;sv+=x[2]*al*W(v)}
   if(!sw)continue;const k=Math.floor((t*30-15)/60)+1,mo=q=>{let c=0,u=0,z=0;for(let m=0;m<NM;m++){const v=MO[(a*NM+m)*h+q];if(v===255||v===undefined)continue;c++;if(v>=2)u++;z+=v/20}return c?[u/c,z/c]:[0,0]};
   const sp=S[a*n+t-1]!==255?S[a*n+t-1]/10:S[a*n+t]!==255?S[a*n+t]/10:4;out.push({a,t,c:y[0],y:W(y[0]),yy:y.map(W),sw,E:sv/sw,A:sv/(sw+w0),B:(sw-sv)/(sw+w0),m:mo(k),m1:mo(k+1),m2:mo(k+2),mm:Array.from({length:NM},(_,m)=>{const v=MO[(a*NM+m)*h+k];return v===255?null:v/20}),sp,gew:1,la:A[1],fold:a%5,dmin:N[0][1]})}});
 return out}
