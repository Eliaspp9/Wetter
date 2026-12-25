/* Labor 1: Regenstunden für morgen – jetzt gegen neu, nur mit früheren Tagen gelernt */
const NA=-32000;
export function daten(ob,fc,welt){
 const S=ob.head.S,n=ob.head.n,nf=ob.head.F.length,ns=S.length,fi=k=>ob.head.F.indexOf(k),O=[],A=[];
 for(let s=0;s<ns;s++){const y=new Int8Array(n).fill(-1),a=new Float32Array(n).fill(-1);
  if(welt){const N=ob.R[s*nf+fi("N")],P=ob.R[s*nf+fi("P")];for(let i=0;i<n;i++){if(N[i]>NA)y[i]=N[i]>0?1:0;if(P[i]>NA)a[i]=P[i]/100}}
  else{const P=ob.R[s*nf+fi("P")];for(let i=0;i<n;i++)if(P[i]>NA){a[i]=P[i]/100;y[i]=P[i]>=10?1:0}}
  O.push(y);A.push(a)}
 const M=fc.head.K.map(k=>k.split("|")[2]),nm=M.length,X=[];
 for(let s=0;s<ns;s++){const r=[];for(let m=0;m<nm;m++){const v=fc.R[s*nm+m],f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=v[i]>NA?v[i]/100:-1;r.push(f)}X.push(r)}
 return{S,n,ns,M,nm,O,A,X};
}
const D0=28;
/* jetzt: Gewicht exp((Trefferquote − beste) × 25), nass ab der Hälfte des Gewichts, Menge gemittelt */
export function jetzt(D,opt={}){
 const {n,ns,nm,O,X}=D,days=opt.days||28,f=opt.f==null?25:opt.f,P=[],Q=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(-1),q=new Float32Array(n).fill(0);
  for(let d=0;d*24<n;d++){const e=Math.max(0,(d-1)*24+12),a=Math.max(0,e-days*24),hr=new Array(nm).fill(null);
   for(let m=0;m<nm;m++){let h=0,c=0;const x=X[s][m],y=O[s];for(let i=a;i<e;i++){if(y[i]<0||x[i]<0)continue;c++;if((x[i]>=.1)===(y[i]===1))h++}if(c>=120)hr[m]=h/c}
   const mx=Math.max(0,...hr.map(v=>v==null?0:v)),w=hr.map(v=>v==null?1:Math.exp((v-mx)*f));
   for(let i=d*24;i<d*24+24&&i<n;i++){let sw=0,sv=0,sp=0;for(let m=0;m<nm;m++){const v=X[s][m][i];if(v<0)continue;sw+=w[m];sv+=w[m]*v;if(v>=.1)sp+=w[m]}if(sw){p[i]=sp/sw;q[i]=sv/sw}}}
  P.push(p);Q.push(q)}
 return{P,Q};
}
/* Kennzahlen: Trefferwert der Regenstunden (CSI), ETS, Fehlstunden je Tag, Beginn und Ende je Tag, Tage mit/ohne Regen, Menge je Tag */
export function werte(D,W,Q,von=D0){
 const {n,ns,O,A}=D;let a=0,b=0,c=0,d0=0,N=0,sb=0,sn=0,se=0,mis=0,tage=0,ja=0,am=0,an=0,b1=0,tol=0,tn=0;
 for(let s=0;s<ns;s++)for(let d=von;d*24+24<=n;d++){let ok=0,of=-1,ol=-1,ff=-1,fl=-1,os=0,fs=0,oa=0;
  for(let h=0;h<24;h++){const i=d*24+h,y=O[s][i],w=W[s][i];if(y<0||w<0)continue;ok++;N++;if(w&&y)a++;else if(w)b++;else if(y)c++;else d0++;
   if(y){if(of<0)of=h;ol=h}if(w){if(ff<0)ff=h;fl=h}if(A[s][i]>=0){oa++;os+=A[s][i]}if(Q)fs+=w?Math.max(.1,Q[s][i]):0}
  if(ok<20)continue;tage++;if((of<0)!==(ff<0))mis++;if(of>=0&&ff>=0){ja++;sb+=Math.abs(of-ff);se+=Math.abs(ol-fl);if(Math.abs(of-ff)<=1)b1++;if(Math.abs(ol-fl)<=1)tol++}
  if(Q&&oa>=20){am+=Math.abs(fs-os);an++}}
 const ar=(a+b)*(a+c)/N,r=x=>Math.round(x*1000)/1000;
 return{csi:r(a/(a+b+c)),ets:r((a-ar)/(a+b+c-ar)),falsch:r((b+c)/N*24),bias:r((a+b)/(a+c)),beginn:r(sb/ja),ende:r(se/ja),b1:r(b1/ja),e1:r(tol/ja),tagfalsch:r(mis/tage),mm:an?r(am/an):null,N,nass:a+c,tage,ja};
}
export const schwelle=(P,t)=>P.map(p=>{const w=new Int8Array(p.length);for(let i=0;i<p.length;i++)w[i]=p[i]<0?-1:p[i]>=t?1:0;return w});
/* logistische Regression mit Ridge (Newton) */
export function logit(F,y,k,l2=3,it=7,w0=null){
 const n=y.length,b=w0?w0.slice():new Float64Array(k);
 for(let q=0;q<it;q++){const H=new Float64Array(k*k),g=new Float64Array(k);
  for(let r=0;r<n;r++){const o=r*k;let z=0;for(let j=0;j<k;j++)z+=b[j]*F[o+j];const p=1/(1+Math.exp(-z)),e=y[r]-p,v=Math.max(1e-4,p*(1-p));for(let j=0;j<k;j++){const x=F[o+j];if(x===0)continue;g[j]+=e*x;const vx=v*x;for(let l=0;l<=j;l++)H[j*k+l]+=vx*F[o+l]}}
  for(let j=1;j<k;j++){g[j]-=l2*b[j];H[j*k+j]+=l2}H[0]+=1e-6;
  /* Cholesky */
  const L=new Float64Array(k*k);for(let i=0;i<k;i++)for(let j=0;j<=i;j++){let s=H[i*k+j];for(let l=0;l<j;l++)s-=L[i*k+l]*L[j*k+l];L[i*k+j]=i===j?Math.sqrt(Math.max(1e-9,s)):s/L[j*k+j]}
  const u=new Float64Array(k);for(let i=0;i<k;i++){let s=g[i];for(let l=0;l<i;l++)s-=L[i*k+l]*u[l];u[i]=s/L[i*k+i]}
  let mx=0;for(let i=k-1;i>=0;i--){let s=u[i];for(let l=i+1;l<k;l++)s-=L[l*k+i]*u[l];u[i]=s/L[i*k+i]}
  for(let j=0;j<k;j++){b[j]+=u[j];mx=Math.max(mx,Math.abs(u[j]))}if(mx<1e-4)break}
 return b;
}
/* Merkmale bauen und lernen: geteilte Stationen (gerade/ungerade), nur frühere Tage, alle 7 Tage neu */
export function lernen(D,merk,k,opt={}){
 const {n,ns,O}=D,P=[];for(let s=0;s<ns;s++)P.push(new Float32Array(n).fill(-1));
 const T=opt.teile||2,step=(opt.step||7)*24,f=new Float64Array(k);let koef=null;
 /* alle Merkmale einmal */
 const Z=[];for(let s=0;s<ns;s++){const z=new Float64Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(merk(s,i,f)){ok[i]=1;z.set(f,i*k)}}Z.push({z,ok})}
 for(let q=0;q<T;q++){let w0=null;for(let a=D0*24;a<n;a+=step){const e=a-12,R=[];
   for(let s=0;s<ns;s++)if(T===1||s%T!==q)for(let i=0;i<e;i++)if(O[s][i]>=0&&Z[s].ok[i])R.push(s*n+i);
   const F=new Float64Array(R.length*k),y=new Uint8Array(R.length);R.forEach((u,r)=>{const s=Math.floor(u/n),i=u-s*n;F.set(Z[s].z.subarray(i*k,i*k+k),r*k);y[r]=O[s][i]});
   const b=logit(F,y,k,opt.l2||3,w0?4:8,w0);w0=b;koef=b;
   for(let s=0;s<ns;s++)if(T===1||s%T===q)for(let i=a;i<Math.min(n,a+step);i++)if(Z[s].ok[i]){let z=0;for(let j=0;j<k;j++)z+=b[j]*Z[s].z[i*k+j];P[s][i]=1/(1+Math.exp(-z))}}}
 return{P,koef};
}
/* beste Schwelle nur aus früheren Tagen: hier ehrlich über die andere Hälfte der Stationen */
export function mitSchwelle(D,P,von=D0){
 const T=[];for(let t=.2;t<.71;t+=.02)T.push(t);const best=[0,1].map(q=>{let b=.5,bv=-1;for(const t of T){let a=0,c=0;for(let s=0;s<D.ns;s++)if(s%2!==q)for(let i=von*24;i<D.n;i++){const y=D.O[s][i],p=P[s][i];if(y<0||p<0)continue;const w=p>=t;if(w&&y)a++;else if(w||y)c++}const v=a/(a+c);if(v>bv){bv=v;b=t}}return b});
 return{W:P.map((p,s)=>{const w=new Int8Array(p.length);for(let i=0;i<p.length;i++)w[i]=p[i]<0?-1:p[i]>=best[s%2]?1:0;return w}),t:best.map(x=>Math.round(x*100)/100)};
}

/* Merkmalssätze */
export function merkA(D,B){const {n}=D,k=5,g=(s,i)=>i<0||i>=n||B.P[s][i]<0?0:B.P[s][i];return[(s,i,f)=>{if(B.P[s][i]<0)return false;f[0]=1;f[1]=B.P[s][i];f[2]=(g(s,i-1)+g(s,i+1))/2;f[3]=(g(s,i-2)+g(s,i+2))/2;f[4]=Math.log(1+10*B.Q[s][i]);return true},k]}
/* je Modell: nass ja/nein (Stunde), Mittel davor/danach, Menge */
export function merkB(D,B,nb=true){const {n,nm,X}=D,k=5+nm*(nb?3:2);const [fa]=merkA(D,B);
 return[(s,i,f)=>{if(!fa(s,i,f))return false;for(let m=0;m<nm;m++){const x=X[s][m],v=x[i];if(v<0){f[5+m]=B.P[s][i];f[5+nm+m]=Math.log(1+10*B.Q[s][i]);if(nb)f[5+2*nm+m]=f[2];continue}f[5+m]=v>=.1?1:0;f[5+nm+m]=Math.log(1+10*v);if(nb){const a=i>0?x[i-1]:v,b=i<n-1?x[i+1]:v;f[5+2*nm+m]=((a>=.1?1:0)+(b>=.1?1:0))/2}}return true},k]}
/* Wahrscheinlichkeit gegen Wirklichkeit: Brier und Trennschärfe */
export function brier(D,P,von=D0){let b=0,n=0,c=0;for(let s=0;s<D.ns;s++)for(let i=von*24;i<D.n;i++){const y=D.O[s][i],p=P[s][i];if(y<0||p<0)continue;b+=(p-y)**2;n++;c+=y}const q=c/n;return Math.round((1-b/n/(q*(1-q)))*1000)/1000}
