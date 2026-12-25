/* Labor 4: Sonnenschein für morgen (Hochnebel). D aus temp.js/laden mit sunshine_duration, cloud_cover, dazu D.SO (gemessen, % der Stunde) */
const V="sunshine_duration";
/* Tageslicht je Station und Tag (Stunden, UTC-Tag) */
export function licht(D,t0s){return D.S.map(s=>t0s.map(t=>{const n=Math.floor((t-Date.UTC(new Date(t*1000).getUTCFullYear(),0,0)/1000)/86400),de=-23.44*Math.cos(2*Math.PI*(n+10)/365.25)*Math.PI/180,x=-Math.tan(s.la*Math.PI/180)*Math.tan(de);return 24/Math.PI*Math.acos(Math.max(-1,Math.min(1,x)))}))}
const tag=(x,d)=>{let a=0,c=0;for(let i=d*24;i<d*24+24;i++)if(x[i]===x[i]){a+=x[i];c++}return c>=22?a/100:NaN};
/* wie die App: je Modell Faktor (Messung + 1)/(Vorhersage + 1) über `days` Tage, 0,15 bis 1,5; die `top` mit dem kleinsten Fehler danach */
export function jetzt(D,{days=21,top=3,wt=null,k=1,lo=.15,hi=1.5,L=1}={}){
 const {n,ns}=D,M=D.M[V],nm=M.length,nd=Math.floor(n/24),P=[],Y=[];
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),o=[],f=M.map(()=>[]);for(let d=0;d<nd;d++){o.push(tag(D.SO[s],d));M.forEach((_,m)=>f[m].push(tag(D.F[V][s][m],d)))}Y.push(o);
  for(let d=L+1;d<nd;d++){const e=d-L,a=Math.max(0,e-days),C=[],w=wt?wt(s,d):null;
   for(let m=0;m<nm;m++){if(f[m][d]!==f[m][d])continue;let so=0,sf=0,sw=0,c=0;for(let j=a;j<e;j++){const x=o[j],y=f[m][j];if(x!==x||y!==y)continue;const q=w?w[j]:1;so+=q*x;sf+=q*y;sw+=q;c++}if(c<5)continue;
    const fa=Math.max(lo,Math.min(hi,(so+k)/(sf+k)));let er=0;for(let j=a;j<e;j++){const x=o[j],y=f[m][j];if(x!==x||y!==y)continue;er+=(w?w[j]:1)*Math.abs(y*fa-x)}C.push({m,fa,e:er/sw})}
   if(!C.length)continue;C.sort((x,y)=>x.e-y.e);const B=C.slice(0,top);for(let i=d*24;i<d*24+24;i++){let q=0,c=0;for(const b of B){const v=D.F[V][s][b.m][i];if(v===v){q+=v*b.fa;c++}}if(c)p[i]=Math.max(0,Math.min(100,q/c))}}
  P.push(p)}
 return{P,Y};
}
/* Kennzahlen: Tagessumme (h), Stunde (Anteil), erste Stunde mit mindestens halber Sonne, ganz ohne Sonne/sonnig verwechselt */
export function werte(D,P,von,bis,nur=null){
 let a=0,n=0,b=0,h=0,hn=0,du=0,dn=0,q=0,fa=0,tr=0;
 for(let s=0;s<D.ns;s++){if(nur&&!nur(s))continue;for(let d=von;d<bis;d++){const o=tag(D.SO[s],d),p=tag(P[s],d);if(o!==o||p!==p)continue;a+=Math.abs(p-o);b+=p-o;q+=(p-o)**2;n++;
  let of=-1,pf=-1;for(let i=d*24;i<d*24+24;i++){const x=D.SO[s][i],y=P[s][i];if(x!==x||y!==y)continue;if(x>0||y>0){h+=Math.abs(x-y);hn++}if(of<0&&x>=50)of=i%24;if(pf<0&&y>=50)pf=i%24}
  if(of>=0&&pf>=0){du+=Math.abs(of-pf);dn++}if((of>=0)!==(pf>=0))fa++;tr++}}
 const r=x=>Math.round(x*1000)/1000;return{tag:r(a/n),bias:r(b/n),rmse:r(Math.sqrt(q/n)),std:r(h/hn),durch:r(du/dn),falsch:r(fa/tr),n};
}
export{tag};
/* Ridge-Regression je Station aus den letzten Tagen, je Stunde: Anteil Sonne der Stunde. feat(s,i,f) → true; Ziel 0..1 */
function loes(H,g,k){const L=new Float64Array(k*k),u=new Float64Array(k),b=new Float64Array(k);for(let i=0;i<k;i++)for(let j=0;j<=i;j++){let s=H[i*k+j];for(let l=0;l<j;l++)s-=L[i*k+l]*L[j*k+l];L[i*k+j]=i===j?Math.sqrt(Math.max(1e-9,s)):s/L[j*k+j]}for(let i=0;i<k;i++){let s=g[i];for(let l=0;l<i;l++)s-=L[i*k+l]*u[l];u[i]=s/L[i*k+i]}for(let i=k-1;i>=0;i--){let s=u[i];for(let l=i+1;l<k;l++)s-=L[l*k+i]*b[l];b[i]=s/L[i*k+i]}return b}
export function regr(D,feat,k,{days=45,l2=5,basis=null,wt=null,nach=null,L=1}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],f=new Float64Array(k),Z=[];
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(feat(s,i,f)){ok[i]=1;z.set(f,i*k)}}Z.push({z,ok})}
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN);
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),H=new Float64Array(k*k),g=new Float64Array(k),w=wt?wt(s,d):null;let c=0;
   for(const u of nach?nach[s]:[s])for(let j=a;j<e;j++){const q=w?w[j]:1;for(let i=j*24;i<j*24+24;i++){const y=D.SO[u][i];if(!Z[u].ok[i]||y!==y)continue;const b=basis?basis[u][i]:0;if(b!==b)continue;const r=(y-b)/100;c++;const o=i*k;for(let x=0;x<k;x++){const v=Z[u].z[o+x];if(!v)continue;g[x]+=q*v*r;const qv=q*v;for(let l=0;l<=x;l++)H[x*k+l]+=qv*Z[u].z[o+l]}}}
   if(c<60)continue;for(let x=0;x<k;x++)H[x*k+x]+=l2;const b=loes(H,g,k);
   for(let i=d*24;i<d*24+24;i++){if(!Z[s].ok[i]){if(D.F[V][s].some(x=>x[i]===x[i]))p[i]=0;continue}let v=0;for(let x=0;x<k;x++)v+=b[x]*Z[s].z[i*k+x];p[i]=Math.max(0,Math.min(100,100*v+(basis?basis[s][i]:0)))}}
  P.push(p)}
 return P;
}
/* Hilfswerte: Mittel aller Modelle je Stunde */
export function mittel(X){return X.map(A=>{const n=A[0].length,r=new Float32Array(n).fill(NaN);for(let i=0;i<n;i++){let a=0,c=0;for(const x of A)if(x[i]===x[i]){a+=x[i];c++}if(c)r[i]=a/c}return r})}
/* Sonnenstand (Sinus der Höhe) je Station und Stunde, Mitte der Stunde davor */
export function hoehe(D,ts){return D.S.map(s=>{const r=new Float32Array(D.n);for(let i=0;i<D.n;i++){const t=new Date((ts(i)-1800)*1000),n=(t-Date.UTC(t.getUTCFullYear(),0,0))/864e5,de=-23.44*Math.cos(2*Math.PI*(n+10)/365.25)*Math.PI/180,h=(t.getUTCHours()+t.getUTCMinutes()/60+s.lo/15-12)*15*Math.PI/180,la=s.la*Math.PI/180;r[i]=Math.sin(la)*Math.sin(de)+Math.cos(la)*Math.cos(de)*Math.cos(h)}return r})}
/* Tagessymbol nach Anteil Sonne am Tageslicht (wie honest() in der App): Treffer und mittlerer Abstand der Stufen */
export function symbol(D,P,von,bis,L,nur=null){const k=f=>f>=.75?0:f>=.5?1:f>=.2?2:3;let t=0,n=0,a=0,g=0;for(let s=0;s<D.ns;s++){if(nur&&!nur(s))continue;for(let d=von;d<bis;d++){const o=tag(D.SO[s],d),p=tag(P[s],d);if(o!==o||p!==p)continue;const l=L[s][d],x=k(o/l),y=k(p/l);n++;if(x===y)t++;a+=Math.abs(x-y);if(Math.abs(x-y)>=2)g++}}const r=x=>Math.round(x*1000)/1000;return[r(t/n),r(a/n),r(g/n)]}
/* gemeinsame Koeffizienten: je Hälfte der Stationen aus der anderen Hälfte (ganzer Zeitraum oder Fenster), dann am Ort angepasst (Ridge zu den gemeinsamen hin) */
export function gemeinsam(D,feat,k,{days=28,l2=10,L=1,teile=2,nurFest=false,von=0,bis=1e9,koef=null}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],f=new Float64Array(k),HB=[],GB=[],CB=[],ZZ=[];
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(feat(s,i,f)){ok[i]=1;z.set(f,i*k)}}ZZ.push({z,ok});const hb=[],gb=[],cb=[];
  for(let d=0;d<nd;d++){const H=new Float64Array(k*k),g=new Float64Array(k);let c=0;for(let i=d*24;i<d*24+24;i++){const y=D.SO[s][i]/100;if(!ok[i]||y!==y)continue;c++;const o=i*k;for(let x=0;x<k;x++){const v=z[o+x];if(!v)continue;g[x]+=v*y;for(let l=0;l<k;l++)H[x*k+l]+=v*z[o+l]}}hb.push(H);gb.push(g);cb.push(c)}HB.push(hb);GB.push(gb);CB.push(cb)}
 const K=[];for(let q=0;q<teile;q++){if(koef){K.push(koef);continue}const H=new Float64Array(k*k),g=new Float64Array(k);for(let s=0;s<ns;s++)if(teile===1||s%teile!==q)for(let d=von;d<Math.min(nd,bis);d++){for(let x=0;x<k*k;x++)H[x]+=HB[s][d][x];for(let x=0;x<k;x++)g[x]+=GB[s][d][x]}for(let x=0;x<k;x++)H[x*k+x]+=3;K.push(loes(H,g,k))}
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),b0=K[teile===1?0:s%teile];
  for(let d=L+2;d<nd;d++){let b=b0;if(!nurFest){const e=d-L,a=Math.max(0,e-days),H=new Float64Array(k*k),g=new Float64Array(k);let c=0;for(let j=a;j<e;j++){c+=CB[s][j];for(let x=0;x<k*k;x++)H[x]+=HB[s][j][x];for(let x=0;x<k;x++)g[x]+=GB[s][j][x]}
    if(c>=30){for(let x=0;x<k;x++)for(let l=0;l<k;l++)g[x]-=H[x*k+l]*b0[l];for(let x=0;x<k;x++)H[x*k+x]+=l2;const u=loes(H,g,k);b=b0.map((v,x)=>v+u[x])}}
   for(let i=d*24;i<d*24+24;i++){if(!ZZ[s].ok[i]){if(D.F[V][s].some(x=>x[i]===x[i]))p[i]=0;continue}let v=0;for(let x=0;x<k;x++)v+=b[x]*ZZ[s].z[i*k+x];p[i]=Math.max(0,Math.min(100,100*v))}}
  P.push(p)}
 return{P,K};
}
/* ohne Lernen: Mittel aller Modelle */
export function roh(D){return mittel(D.F[V])}
/* Endfassung zum Prüfen: Ridge zum einfachen Mittel aller Modelle hin; Anteil a des Gelernten nach Kreuzprobe über die letzten Tage (4 Teile) */
export function endfassung(D,feat,k,{days=28,l2=5,L=1,q0=.9,q1=1.05,probe=true,teile=4}={}){
 const {n,ns}=D,nd=Math.floor(n/24),P=[],f=new Float64Array(k),SM=mittel(D.F[V]),b0=new Float64Array(k),AN=[];b0[1]=1;
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(feat(s,i,f)){ok[i]=1;z.set(f,i*k)}}
  const HB=[],GB=[],CB=[];for(let d=0;d<nd;d++){const H=new Float64Array(k*k),g=new Float64Array(k);let c=0;for(let i=d*24;i<d*24+24;i++){const y=D.SO[s][i]/100;if(!ok[i]||y!==y)continue;c++;const o=i*k,r=y-z[o+1];for(let x=0;x<k;x++){const v=z[o+x];if(!v)continue;g[x]+=v*r;for(let l=0;l<=x;l++)H[x*k+l]+=v*z[o+l]}}HB.push(H);GB.push(g);CB.push(c)}
  const p=new Float32Array(n).fill(NaN),vor=(b,i)=>{let v=z[i*k+1];if(b)for(let x=0;x<k;x++)v+=b[x]*z[i*k+x];return Math.max(0,Math.min(1,v))},an=[];
  const lern=(A)=>{const H=new Float64Array(k*k),g=new Float64Array(k);for(const j of A){for(let x=0;x<k*k;x++)H[x]+=HB[j][x];for(let x=0;x<k;x++)g[x]+=GB[j][x]}for(let x=0;x<k;x++)H[x*k+x]+=l2;return loes(H,g,k)};
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),A=[];for(let j=a;j<e;j++)if(CB[j]>=5)A.push(j);let b=null,al=0;
   if(A.length>=7){b=lern(A);al=1;if(probe){let er=0,el=0;for(let t=0;t<teile;t++){const T=A.filter((_,q)=>q%teile!==t),bt=lern(T);A.forEach((j,q)=>{if(q%teile!==t)return;let o=0,r=0,l=0;for(let i=j*24;i<j*24+24;i++){const y=D.SO[s][i]/100;if(!ok[i]||y!==y)continue;o+=y;r+=vor(null,i);l+=vor(bt,i)}er+=Math.abs(r-o);el+=Math.abs(l-o)})}const q=el/(er+.3);al=Math.max(0,Math.min(1,(q1-q)/(q1-q0)))}}
   an.push(al);for(let i=d*24;i<d*24+24;i++){if(!ok[i]){if(SM[s][i]===SM[s][i])p[i]=0;continue}p[i]=100*(al*(b?vor(b,i):0)+(1-al)*vor(null,i))}}
  P.push(p);AN.push(an.reduce((x,y)=>x+y,0)/an.length)}
 return{P,AN};
}
/* Übertragung: gelernt nur an den nächsten anderen Stationen (Gewicht nach Entfernung), angewandt am Ort. art "neu" (Ridge) oder "alt" (Faktor, 3 beste) */
export function nachbar(D,feat,k,{days=28,l2=5,L=1,nn=3,q0=.8,q1=1.1,maxd=1e9,feld=null}={}){
 const {n,ns}=D,nd=Math.floor(n/24),f=new Float64Array(k),SM=mittel(D.F[V]),X=[];
 for(let s=0;s<ns;s++){const z=new Float32Array(n*k),ok=new Uint8Array(n);for(let i=0;i<n;i++){f.fill(0);if(feat(s,i,f)){ok[i]=1;z.set(f,i*k)}}
  const HB=[],GB=[],CB=[];for(let d=0;d<nd;d++){const H=new Float64Array(k*k),g=new Float64Array(k);let c=0;for(let i=d*24;i<d*24+24;i++){const y=D.SO[s][i]/100;if(!ok[i]||y!==y)continue;c++;const o=i*k,r=y-z[o+1];for(let x=0;x<k;x++){const v=z[o+x];if(!v)continue;g[x]+=v*r;for(let l=0;l<=x;l++)H[x*k+l]+=v*z[o+l]}}HB.push(H);GB.push(g);CB.push(c)}X.push({z,ok,HB,GB,CB})}
 const dist=(a,b)=>Math.hypot((a.la-b.la)*111,(a.lo-b.lo)*74)+Math.abs(a.h-b.h)/10,NB=D.S.map((a,s)=>D.S.map((b,u)=>[u,dist(a,b)]).filter(x=>x[0]!==s).sort((x,y)=>x[1]-y[1]).slice(0,nn));
 const neu=[],alt=[],je=[];
 const M=D.M[V],nm=M.length,T=D.S.map((_,s)=>({o:Array.from({length:nd},(_,d)=>tag(D.SO[s],d)),f:M.map((_,m)=>Array.from({length:nd},(_,d)=>tag(D.F[V][s][m],d)))}));
 for(let s=0;s<ns;s++){const p=new Float32Array(n).fill(NaN),q=new Float32Array(n).fill(NaN),N=NB[s],d0=N[0][1],W=N.map(x=>1/(1+(x[1]/4)**2)),wm=Math.max(...W),w=W.map(x=>x/wm);je.push(d0);
  const vor=(b,i)=>{const z=X[s].z;let v=z[i*k+1];if(b)for(let x=0;x<k;x++)v+=b[x]*z[i*k+x];return Math.max(0,Math.min(1,v))};
  for(let d=L+2;d<nd;d++){const e=d-L,a=Math.max(0,e-days),H=new Float64Array(k*k),g=new Float64Array(k);let c=0;N.forEach(([u],j)=>{const Y=X[u];for(let t=a;t<e;t++){c+=Y.CB[t];for(let x=0;x<k*k;x++)H[x]+=w[j]*Y.HB[t][x];for(let x=0;x<k;x++)g[x]+=w[j]*Y.GB[t][x]}});
   let b=null;if(c>=60){for(let x=0;x<k;x++)H[x*k+x]+=l2;b=loes(H,g,k)}
   for(let i=d*24;i<d*24+24;i++){if(!X[s].ok[i]){if(SM[s][i]===SM[s][i])p[i]=0;continue}p[i]=100*vor(b,i)}
   const C=[];for(let m=0;m<nm;m++){if(T[s].f[m][d]!==T[s].f[m][d])continue;let so=0,sf=0,sw=0,cc=0;const R=[];N.forEach(([u],j)=>{for(let t=Math.max(0,e-21);t<e;t++){const x=T[u].o[t],y=T[u].f[m][t];if(x!==x||y!==y)continue;so+=w[j]*x;sf+=w[j]*y;sw+=w[j];cc++;R.push([x,y,w[j]])}});if(cc<5)continue;const v=w.reduce((x,y)=>x+y,0),fa=Math.max(.15,Math.min(1.5,(so+v)/(sf+v)));C.push({m,fa,e:R.reduce((x,[o,y,g])=>x+g*Math.abs(y*fa-o),0)/sw})}
   if(C.length){C.sort((x,y)=>x.e-y.e);const B=C.slice(0,3);for(let i=d*24;i<d*24+24;i++){let v=0,c2=0;for(const b of B){const y=D.F[V][s][b.m][i];if(y===y){v+=y*b.fa;c2++}}if(c2)q[i]=Math.max(0,Math.min(100,v/c2))}}}
  neu.push(p);alt.push(q)}
 return{neu,alt,je};
}
