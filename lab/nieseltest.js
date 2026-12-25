/* Labor: „fällt gerade etwas?“ – Merkmale, logistische Regression, Vergleich mit der bisherigen Regel */
export const sig=z=>1/(1+Math.exp(-z));
export function logit(X,y,w,l2=1,it=12){const n=X.length,k=X[0].length;let b=new Float64Array(k);
 for(let q=0;q<it;q++){const H=Array.from({length:k},()=>new Float64Array(k)),g=new Float64Array(k);
  for(let i=0;i<n;i++){const x=X[i];let z=0;for(let a=0;a<k;a++)z+=b[a]*x[a];const p=sig(z),W=(w?w[i]:1)*Math.max(1e-6,p*(1-p)),e=(w?w[i]:1)*(y[i]-p);for(let a=0;a<k;a++){g[a]+=e*x[a];const u=W*x[a];for(let c=0;c<=a;c++)H[a][c]+=u*x[c]}}
  for(let a=0;a<k;a++){if(a)g[a]-=l2*b[a];H[a][a]+=a?l2:1e-6;for(let c=0;c<a;c++)H[c][a]=H[a][c]}
  const d=sol(H,g);let m=0;for(let a=0;a<k;a++){b[a]+=d[a];m=Math.max(m,Math.abs(d[a]))}if(m<1e-5)break}
 return b}
function sol(H,g){const k=g.length,A=H.map((r,i)=>[...r,g[i]]);for(let i=0;i<k;i++){let p=i;for(let r=i+1;r<k;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];const q=A[i][i]||1e-9;for(let r=0;r<k;r++)if(r!==i){const f=A[r][i]/q;if(f)for(let c=i;c<=k;c++)A[r][c]-=f*A[i][c]}}return A.map((r,i)=>r[k]/(r[i]||1e-9))}
/* Zeilen für einen Zeitraum. Z: {M,R,I (S×n bzw. S×h), n, h}, ST, P: Zielstellen, WX: Wettercodes (A×halbe Stunden), AP: Flughäfen, MO: Modelle (P×NM×h) */
export function zeilen(Z,ST,P,WX,AP,MO,NM,{r=60,s=20,hs=400,schritt=1,lat=1}={}){
 const n=Z.n,h=Z.h,nw=h*2,out=[];
 P.forEach((i,pi)=>{const A=ST[i],N=[];ST.forEach((B,k)=>{if(k===i)return;const d=Math.hypot((A[2]-B[2])*111.2,(A[3]-B[3])*111.2*Math.cos(A[2]*Math.PI/180));if(d<=r)N.push([k,d,A[4]-B[4],Math.exp(-d/s)*Math.exp(-(((A[4]-B[4])/hs)**2))])});N.sort((a,b)=>a[1]-b[1]);
  const F=AP.map((B,k)=>({k,d:Math.hypot((A[2]-B[1])*111.2,(A[3]-B[2])*111.2*Math.cos(A[2]*Math.PI/180)),dh:A[4]-B[3]})).filter(x=>x.d<=r&&x.d>2).map(x=>[x.k,x.d,x.dh,Math.exp(-x.d/s)*Math.exp(-((x.dh/hs)**2))]);
  const near=N.filter(x=>x[1]<=15)[0];
  for(let k=2;k<h-3;k+=schritt){const j=6*k,y=[0,3,6,9,12].map(q=>Z.M[i*n+j+1+q]);if(y.some(v=>v===255))continue;
   let sw=0,sv=0,sR=0;for(const x of N){const a=Z.M[x[0]*n+j-lat],b=Z.M[x[0]*n+j-lat-1];if(a===255&&b===255)continue;const v=a===255?b:b===255?a:(2*a+b)/3;sw+=x[3];sv+=x[3]*v/10}
   let fw=0,fv=0,fd=0;for(const x of F){const a=WX[x[0]*nw+2*k];if(a===255)continue;const v=a>=1&&a<=6?1:0;fw+=x[3];fv+=x[3]*v;if(a===1)fd+=x[3]}
   const I=Z.I[i*h+k];if(I===255)continue;const mo=[],mm=[];for(let m=0;m<NM;m++){const o=pi*NM*h+m*h,a=MO[o+k+1],b=MO[o+k+2],c=MO[o+k+3];mo.push(a);mm.push([a,b,c])}
   const sh=q=>{let c=0,u=0,t=0;for(const x of mm){if(x[q]===255)continue;c++;if(x[q]>=1)u++;t+=x[q]/20}return c?[u/c,t/c]:[0,0]};
   const rr=near?Math.max(Z.R[near[0]*n+j-lat]===255?0:Z.R[near[0]*n+j-lat],Z.R[near[0]*n+j-lat-1]===255?0:Z.R[near[0]*n+j-lat-1]):0;
   out.push({i,k,y,I:I/50,sw,E:sw?sv/sw:0,fw,F:fw?fv/fw:0,m0:sh(0),m1:sh(1),m2:sh(2),rr:rr/10,near:near?near[1]:99,h:A[4],eig:Z.M[i*n+j-lat]===255?null:Z.M[i*n+j-lat]/10})}});
 return out;
}
/* Güte: ja/nein gegen Wahrheit (nass ab 5 von 10 Minuten) */
export function guete(R,f,q=0,sel=null){let a=0,b=0,c=0,d=0;for(const r of R){if(sel&&!sel(r))continue;const y=r.y[q]>=5,p=f(r);if(p&&y)a++;else if(p)b++;else if(y)c++;else d++}
 return{n:a+b+c+d,nass:+(100*(a+c)/(a+b+c+d)).toFixed(1),treffer:+(100*a/(a+c)).toFixed(1),falsch:+(100*b/Math.max(1,a+b)).toFixed(1),csi:+(100*a/(a+b+c)).toFixed(1),richtig:+(100*(a+d)/(a+b+c+d)).toFixed(1)}}
export const alt=r=>r.I/4>=.1||(r.near<=15&&r.rr>=.1&&r.I/4>.01);
/* Zeilen mit der Flughafen-Meldung als Wahrheit (nass: Code 1 bis 6). t: halbe Stunden. Nachbarn erst ab min km (am Ort steht sonst nie eine Station).
   ZI: INCA je Flughafen (A×h, 0,02 mm), MO: Modelle (A×NM×h) */
export function zeilenF(Z,ST,AP,WX,ZI,MO,NM,{r=60,s=20,hs=400,min=3,nur=null}={}){
 const n=Z.n,h=Z.h,nw=h*2,out=[],W=c=>c>=1&&c<=6?1:0;
 AP.forEach((A,a)=>{if(nur&&!nur.includes(a))return;const N=[];ST.forEach((B,k)=>{const d=Math.hypot((A[1]-B[2])*111.2,(A[2]-B[3])*111.2*Math.cos(A[1]*Math.PI/180));if(d<=r&&d>=min)N.push([k,d,Math.exp(-d/s)*Math.exp(-(((A[3]-B[4])/hs)**2))])});N.sort((x,y)=>x[1]-y[1]);
  const F=AP.map((B,k)=>({k,d:Math.hypot((A[1]-B[1])*111.2,(A[2]-B[2])*111.2*Math.cos(A[1]*Math.PI/180)),dh:A[3]-B[3]})).filter(x=>x.k!==a&&x.d<=r&&x.d>=min).map(x=>[x.k,x.d,Math.exp(-x.d/s)*Math.exp(-((x.dh/hs)**2))]);
  const near=N.filter(x=>x[1]<=15)[0];
  for(let t=4;t<nw-6;t++){const c=[0,1,2,3,4].map(q=>WX[a*nw+t+q]);if(c.some(v=>v===255))continue;const k=t>>1,hf=t&1,j=3*t;
   /* Meldung t: abgegeben in den 30 Minuten bis t0+t*1800 (meist 10 Minuten davor). Melder: die 10 Minuten bis 20 bzw. 30 Minuten vor dem Ende */
   let sw=0,sv=0,s1=0;for(const x of N){const p=Z.M[x[0]*n+j-1],q=Z.M[x[0]*n+j-2];if(p===255&&q===255)continue;const v=p===255?q:q===255?p:Math.max(p,q);sw+=x[2];if(v>=1)sv+=x[2];s1+=x[2]*v/10}
   let fw=0,fv=0;for(const x of F){const v=WX[x[0]*nw+t-1],u=WX[x[0]*nw+t];const e=u!==255?u:v;if(e===255)continue;fw+=x[2];fv+=x[2]*W(e)}
   /* INCA: Stunde, in der die Meldung liegt, bzw. die davor (was man dann schon weiß) */
   const I=ZI[a*h+(hf?k:k)];if(I===255)continue;const mm=[];for(let m=0;m<NM;m++){const o=a*NM*h+m*h;mm.push([MO[o+k+(hf?1:0)],MO[o+k+1+(hf?1:0)],MO[o+k+2+(hf?1:0)]])}
   const sh=q=>{let c2=0,u=0,z=0;for(const x of mm){if(x[q]===255)continue;c2++;if(x[q]>=1)u++;z+=x[q]/20}return c2?[u/c2,z/c2]:[0,0]};
   const rr=near?Math.max(Z.R[near[0]*n+j-1]===255?0:Z.R[near[0]*n+j-1],Z.R[near[0]*n+j-2]===255?0:Z.R[near[0]*n+j-2]):0;
   out.push({a,t,c:c[0],y:c.map(v=>W(v)?10:0),I:I/50,sw,E:sw?sv/sw:0,E10:sw?s1/sw:0,fw,F:fw?fv/fw:0,m0:sh(0),m1:sh(1),m2:sh(2),rr:rr/10,near:near?near[1]:99,h:A[3],n:N.length,letzte:W(WX[a*nw+t-1])})}});
 return out;
}

/* ---------- eine Rechnung für alle Meldungen ---------- */
/* Belege rundherum: nasse Melder zählen voll, trockene nur zu δ (feinen Niesel sehen sie oft nicht), Flughäfen voll.
   art 0: Ziel ist eine Station (Wahrheit: Melder ab 1 von 10 Minuten), art 1: Ziel ist ein Flughafen (Wahrheit: seine Meldung) */
export function belege(Z,ST,AP,WX,ziel,art,{r=60,s=18,hs=350,dl=.5,min=3,fg=1.3,w0=.3}={}){
 const n=Z.n,nw=Z.h*2,la=art?AP[ziel][1]:ST[ziel][2],lo=art?AP[ziel][2]:ST[ziel][3],h=art?AP[ziel][3]:ST[ziel][4],km=(a,b)=>Math.hypot((la-a)*111.2,(lo-b)*111.2*Math.cos(la*Math.PI/180)),N=[],F=[];
 ST.forEach((B,k)=>{if(!art&&k===ziel)return;const d=km(B[2],B[3]);if(d<=r&&d>=(art?min:.5))N.push([k,Math.exp(-d/s)*Math.exp(-(((h-B[4])/hs)**2)),d])});
 AP.forEach((B,k)=>{if(art&&k===ziel)return;const d=km(B[1],B[2]);if(d<=r&&d>=min)F.push([k,fg*Math.exp(-d/s)*Math.exp(-(((h-B[3])/hs)**2)),d])});
 return j=>{let w=0,v=0;for(const x of N){const a=Z.M[x[0]*n+j-1],b=Z.M[x[0]*n+j-2];if(a===255&&b===255)continue;const m=Math.max(a===255?0:a,b===255?0:b);if(m>=1){const g=x[1]*(m>=5?1:.8);w+=g;v+=g}else w+=x[1]*dl}
  const t=Math.floor(j/3);for(const x of F){let c=WX[x[0]*nw+t];if(c===255)c=WX[x[0]*nw+t-1];if(c===255)continue;w+=x[1];if(c>=1&&c<=6)v+=x[1]}return[w,w?v/w:0,N.length+F.length,v/(w+w0),(w-v)/(w+w0)]};
}
export function zeilenE(Z,ST,P,AP,WX,ZI,MOs,MOa,NM,o={}){const n=Z.n,h=Z.h,nw=h*2,out=[],W=c=>c>=1&&c<=6?1:0,mod=(MO,b,k)=>{let c=0,u=0,z=0;for(let m=0;m<NM;m++){const v=MO[b+m*h+k];if(v===255||v===undefined)continue;c++;if(v>=2)u++;z+=v/20}return c?[u/c,z/c]:[0,0]};
 if(MOs)P.forEach((i,pi)=>{const B=belege(Z,ST,AP,WX,i,0,o);for(let k=2;k<h-3;k++){const j=6*k,y=[1,4,7,13].map(q=>Z.M[i*n+j+q]);if(y.some(v=>v===255))continue;const I=Z.I[i*h+k];if(I===255)continue;const e=B(j);if(!e[0])continue;out.push({a:0,i,k,y:y.map(v=>v>=1?1:0),y5:y.map(v=>v>=5?1:0),I:I/50,sw:e[0],E:e[1],A:e[3],B:e[4],m:[0,0,1,2].map(q=>mod(MOs,pi*NM*h,k+1+q)),h:ST[i][4]})}});
 if(MOa)AP.forEach((A,a)=>{const B=belege(Z,ST,AP,WX,a,1,o);for(let t=4;t<nw-6;t++){const c=[0,1,2,4].map(q=>WX[a*nw+t+q]);if(c.some(v=>v===255))continue;const k=t>>1,I=ZI[a*h+k];if(I===255)continue;const e=B(3*t);if(!e[0]||e[2]<3)continue;const g=t&1;out.push({a:1,i:a,k:t,c:c[0],y:c.map(W),I:I/50,sw:e[0],E:e[1],A:e[3],B:e[4],m:[0,0,1,2].map(q=>mod(MOa,a*NM*h,k+g+q)),h:A[3]})}});
 return out}
export function csi(R,f,q=0,sel=null){let a=0,b=0,c=0,d=0;for(const r of R){if(sel&&!sel(r))continue;const y=r.y[q],p=f(r);if(p&&y)a++;else if(p)b++;else if(y)c++;else d++}return[+(100*a/(a+c)).toFixed(0),+(100*b/Math.max(1,a+b)).toFixed(0),+(100*a/(a+b+c)).toFixed(1)]}
