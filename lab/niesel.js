/* Labor: fällt gerade etwas? Niederschlagsmelder (rrm, Minuten mit Niederschlag je 10 Minuten) aller Stationen in Österreich */
import {get,pack,unpack} from "./holen.js";
const KL="https://dataset.api.hub.geosphere.at/v1/station/historical/klima-v2-10min",iso=t=>new Date(t*1000).toISOString().slice(0,16);
/* aktive Stationen, die den Niederschlagsmelder haben (Probe: 3 Tage im November und 3 im Dezember) */
export async function stationen(){
 const M=((await(await get(KL+"/metadata",25000)).json()).stations||[]).filter(x=>x.is_active!==false&&x.altitude!=null);
 const B=M.map(x=>({id:String(x.id),n:x.name,la:+(+x.lat).toFixed(3),lo:+(+x.lon).toFixed(3),h:Math.round(+x.altitude)})),ok=new Map();
 const P=[];for(let i=0;i<B.length;i+=120)P.push(B.slice(i,i+120));
 await Promise.all(P.map(async L=>{for(const t of [1763942400+365*86400,1766188800+365*86400]){try{const j=await(await get(KL+"?parameters=rr,rrm&station_ids="+L.map(x=>x.id).join()+"&start="+iso(t)+"&end="+iso(t+2*86400),50000)).json();
  for(const f of j.features){const p=f.properties.parameters,id=String(f.properties.station),a=(p.rrm&&p.rrm.data||[]),b=(p.rr&&p.rr.data||[]);const o=ok.get(id)||[0,0,0];o[0]+=a.filter(x=>x!=null).length;o[1]+=a.filter(x=>x>0).length;o[2]+=b.filter(x=>x!=null).length;ok.set(id,o)}}catch(e){console.warn(e)}}}));
 return B.map(s=>Object.assign(s,{c:ok.get(s.id)||[0,0,0]}));
}
/* 10-Minuten-Werte: Uint8-Reihen je Station: M (Minuten mit Niederschlag 0 bis 10, 255 fehlt), R (Zehntel mm, 255 fehlt), dazu Feuchte je Stunde */
export async function laden(ids,t0,n){
 const j=await(await get(KL+"?parameters=rr,rrm&station_ids="+ids.join()+"&start="+iso(t0)+"&end="+iso(t0+(n-1)*600),55000)).json(),ts=j.timestamps.map(t=>Math.round((Date.parse(t)/1000-t0)/600)),out={};
 for(const f of j.features){const p=f.properties.parameters,a=p.rrm&&p.rrm.data||[],b=p.rr&&p.rr.data||[],M=new Uint8Array(n).fill(255),R=new Uint8Array(n).fill(255);ts.forEach((k,i)=>{if(k<0||k>=n)return;if(a[i]!=null)M[k]=Math.max(0,Math.min(10,Math.round(a[i])));if(b[i]!=null)R[k]=Math.max(0,Math.min(250,Math.round(b[i]*10)))});out[String(f.properties.station)]={M,R}}
 return out;
}
export async function zip(u){const z=new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());let s="";for(let i=0;i<z.length;i+=32768)s+=String.fromCharCode.apply(null,z.subarray(i,i+32768));return btoa(s)}
export async function unzip(b){const s=atob(b),z=new Uint8Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i);return new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())}
const INC="https://dataset.api.hub.geosphere.at/v1/timeseries/historical/inca-v1-1h-1km";
/* Stationen ohne Doppelte (näher als 1,5 km) */
export const einzeln=L=>{const o=[];for(const s of L){if(o.some(q=>Math.hypot((q[2]-s[2])*111,(q[3]-s[3])*75)<1.5))continue;o.push(s)}return o};
/* Zeitraum: M und R (S×n, je 10 Minuten), I: INCA-Niederschlag je Stunde (S×h, in 0,02 mm, 255: fehlt oder mehr als 5 mm → 254) */
export async function zeitraum(ST,t0,weeks){
 const S=ST.length,n=weeks*1008,h=weeks*168,M=new Uint8Array(S*n).fill(255),R=new Uint8Array(S*n).fill(255),I=new Uint8Array(S*h).fill(255),ix=new Map(ST.map((s,i)=>[s[0],i])),err=[];
 const jobs=[];
 for(let w=0;w<weeks;w++){
  for(let q=0;q<S;q+=170)jobs.push(async()=>{const P=ST.slice(q,q+170),D=await laden(P.map(s=>s[0]),t0+w*604800,1008);for(const id in D){const i=ix.get(id);M.set(D[id].M,i*n+w*1008);R.set(D[id].R,i*n+w*1008)}});
  for(let q=0;q<S;q+=110)jobs.push(async()=>{const P=ST.slice(q,q+110),j=await(await get(INC+"?parameters=RR&start="+iso(t0+w*604800)+"&end="+iso(t0+w*604800+167*3600)+P.map(s=>"&lat_lon="+s[2]+","+s[3]).join(""),55000)).json(),ts=j.timestamps.map(t=>Math.round((Date.parse(t)/1000-t0)/3600));
   j.features.forEach((f,a)=>{const d=f.properties.parameters.RR.data;ts.forEach((k,b)=>{if(k>=0&&k<h&&d[b]!=null)I[(q+a)*h+k]=Math.max(0,Math.min(254,Math.round(d[b]*50)))})})});
 }
 let p=0;await Promise.all([0,1,2,3,4,5].map(async()=>{while(p<jobs.length){const k=p++;for(let a=0;a<2;a++)try{await jobs[k]();break}catch(e){if(a)err.push(String(e).slice(0,120))}}}));
 return{M,R,I,n,h,S,err};
}
/* Zielstationen: k möglichst verschiedene (Lage, Höhe), nur solche mit genug Melder-Werten; gibt die Stellen in ST */
export function ziele(ST,Z,k){
 const ok=ST.map((s,i)=>{let c=0,w=0;for(const z of Z){const n=z.n;for(let t=0;t<n;t++){const v=z.M[i*n+t];if(v!==255){c++;if(v>=5)w++}}}return c>Z.reduce((a,z)=>a+z.n,0)*.8&&w>c*.02}),I=ST.map((_,i)=>i).filter(i=>ok[i]),d=(a,b)=>Math.hypot((ST[a][2]-ST[b][2])*111,(ST[a][3]-ST[b][3])*75,(ST[a][4]-ST[b][4])/15);
 const lo=I.filter(i=>ST[i][4]<1000),hi=I.filter(i=>ST[i][4]>=1000),pick=(C,m,s0)=>{const P=[s0];while(P.length<m&&P.length<C.length){let b=-1,bd=-1;for(const c of C){const q=Math.min(...P.map(p=>d(p,c)));if(q>bd){bd=q;b=c}}P.push(b)}return P};
 const s0=lo.slice().sort((a,b)=>Math.hypot(ST[a][2]-48.2,ST[a][3]-14.2)-Math.hypot(ST[b][2]-48.2,ST[b][3]-14.2))[0];
 return pick(lo,Math.round(k*.8),s0).concat(pick(hi,k-Math.round(k*.8),hi[0]));
}
const HF="https://historical-forecast-api.open-meteo.com/v1/forecast";
export const MA=["dwd_icon_d2","meteoswiss_icon_ch1","meteoswiss_icon_ch2","chmi_aladin_central_europe_2km","italia_meteo_arpae_icon_2i","geosphere_claef_austria","icon_eu","icon_global","ecmwf_ifs","gfs_global","meteofrance_arpege_world","ukmo_global_deterministic_10km","gem_global","ecmwf_aifs025_single"];
/* Niederschlag je Stunde (Ende der Stunde) der Modelle, wie er kurz vorher vorhergesagt war: Uint8 in 0,05 mm (255 fehlt, höchstens 12,5 mm) */
export async function modelle(P,t0,h,M=MA){
 const d=t=>new Date(t*1000).toISOString().slice(0,10);
 const r=await get(HF+"?latitude="+P.map(s=>s[2]).join()+"&longitude="+P.map(s=>s[3]).join()+"&elevation="+P.map(s=>s[4]).join()+"&hourly=precipitation&models="+M.join()+"&start_date="+d(t0)+"&end_date="+d(t0+(h-1)*3600)+"&timezone=GMT&timeformat=unixtime",55000),kost=r.headers.get("x-ratelimit-cost");let A=await r.json();if(!Array.isArray(A))A=[A];
 const o=new Uint8Array(P.length*M.length*h).fill(255);
 A.forEach((a,s)=>{const T=a.hourly.time,off=Math.round((T[0]-t0)/3600);M.forEach((m,k)=>{const x=a.hourly["precipitation_"+m];if(!x)return;for(let i=0;i<x.length;i++){const q=i+off;if(q>=0&&q<h&&x[i]!=null)o[(s*M.length+k)*h+q]=Math.max(0,Math.min(250,Math.round(x[i]*20)))}})});
 return{o,kost,da:M.map((m,k)=>{let c=0;for(let s=0;s<P.length;s++)for(let i=0;i<h;i++)if(o[(s*M.length+k)*h+i]!==255)c++;return m+" "+Math.round(100*c/(P.length*h))}).join(" ")};
}
/* Wettercodes der Flughäfen (IEM-Archiv) je halbe Stunde (Meldung in den 30 Minuten bis zum Ende des Abschnitts):
   0 trocken, 1 Niesel, 2 Regen, 3 Schnee, 4 Schneeregen, 5 gefrierend, 6 Gewitter mit Regen, 7 nur „in der Nähe“, 255 fehlt */
export const code=w=>{const b=String(w||"").trim();if(!b||b==="M")return 0;const r=/(^|\s)[-+]?(SH|TS|FZ|BL|DR|PR|MI)*(RA|DZ|SN|SG|PL|GR|GS|UP|IC)/;
 const T=b.split(/\s+/).filter(x=>!/^(VC|RE|BL|DR)/.test(x)).join(" ");if(!r.test(T))return /VC(SH|TS)/.test(b)?7:0;
 if(/FZ(RA|DZ|UP)/.test(T))return 5;const s=/SN|SG|PL|GS/.test(T),n=/RA|DZ|UP|GR/.test(T);if(/TS/.test(T)&&n)return 6;if(s&&n)return 4;if(s)return 3;return /RA|UP|GR/.test(T)?2:1};
export async function wxCodes(icao,t0,n){
 const id=k=>/^K[A-Z0-9]{3}$/.test(k)?k.slice(1):k,back=new Map(icao.map((k,i)=>[id(k),i])),a=new Date(t0*1000),b=new Date((t0+n*1800+86400)*1000),p=(x,q)=>"&year"+q+"="+x.getUTCFullYear()+"&month"+q+"="+(x.getUTCMonth()+1)+"&day"+q+"="+x.getUTCDate(),o=new Uint8Array(icao.length*n).fill(255);
 const u="https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?"+[...back.keys()].map(k=>"station="+k).join("&")+"&data=wxcodes&data=metar"+p(a,1)+p(b,2)+"&tz=Etc%2FUTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=0.0001&direct=no&report_type=3&report_type=4";
 let r=null;for(const w of [0,4000,9000]){if(w)await new Promise(z=>setTimeout(z,w));try{r=await get(u,50000);break}catch(e){r=null;if(!/429|503/.test(String(e)))throw e}}
 if(!r)throw new Error("IEM");
 for(const l of (await r.text()).split("\n")){const c=l.split(",");if(c.length<4||!back.has(c[0]))continue;const t=Date.parse(c[1].replace(" ","T")+":00Z")/1000;if(!isFinite(t))continue;const k=Math.ceil((t-t0)/1800);if(k<0||k>=n)continue;const v=code(c[2]);const q=back.get(c[0])*n+k;o[q]=v}
 return o;
}
/* INCA-Niederschlag je Stunde an Punkten [[la, lo], …]: Uint8 (P×h) in 0,02 mm */
export async function incaAn(P,t0,h){const I=new Uint8Array(P.length*h).fill(255);
 for(let w=0;w*168<h;w++){const j=await(await get(INC+"?parameters=RR&start="+iso(t0+w*604800)+"&end="+iso(t0+w*604800+167*3600)+P.map(s=>"&lat_lon="+s[0]+","+s[1]).join(""),55000)).json(),ts=j.timestamps.map(t=>Math.round((Date.parse(t)/1000-t0)/3600));
  j.features.forEach((f,a)=>{const d=f.properties.parameters.RR.data;ts.forEach((k,b)=>{if(k>=0&&k<h&&d[b]!=null)I[a*h+k]=Math.max(0,Math.min(254,Math.round(d[b]*50)))})})}
 return I}
