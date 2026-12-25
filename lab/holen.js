/* Labor: Messungen und Vorhersagen vom Vortag sammeln (nur zum Testen, gehört nicht zur App) */
const OMP="https://previous-runs-api.open-meteo.com/v1/forecast",TW="https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min";
export const AT17=["geosphere_claef_austria","dwd_icon_d2_native","meteoswiss_icon_ch1","meteoswiss_icon_ch2","chmi_aladin_central_europe_2km","italia_meteo_arpae_icon_2i","icon_global","icon_eu","gfs_global","meteofrance_arpege_world","ukmo_global_deterministic_10km","gem_global","jma_gsm","ecmwf_aifs025_single","dwd_aicon_global_native","cma_grapes_global","ecmwf_ifs"];
export const W10=["icon_global","gfs_global","meteofrance_arpege_world","ukmo_global_deterministic_10km","gem_global","jma_gsm","ecmwf_aifs025_single","dwd_aicon_global_native","cma_grapes_global","ecmwf_ifs"];
export const DET=["ecmwf_ifs","ecmwf_aifs025_single","icon_seamless","gfs_seamless","meteofrance_seamless","ukmo_seamless","gem_seamless","jma_seamless","dwd_aicon_global_native","icon_eu","meteoswiss_icon_ch2","chmi_aladin_central_europe_2km","italia_meteo_arpae_icon_2i"];
const NA=-32768,SC={temperature_2m:10,precipitation:100,sunshine_duration:1/36,cloud_cover_low:1,cloud_cover:1,relative_humidity_2m:1,wind_speed_10m:10,snowfall:100,dew_point_2m:10,surface_pressure:10,shortwave_radiation:1};
export const get=async(u,ms=45000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status+" "+(await r.text()).slice(0,160));return r}finally{clearTimeout(t)}};
/* Vorhersagen: {t0, n, K: Schlüssel "Wert|Vorlauf|Modell", D: [Station][Schlüssel] Int16Array} */
export async function prev(ST,V,M,L,days,fc=1,von=null,bis=null){
 const hv=[];for(const v of V)for(const l of L)hv.push(l?v+"_previous_day"+l:v);
 const r=await get(OMP+"?latitude="+ST.map(s=>s.la).join()+"&longitude="+ST.map(s=>s.lo).join()+"&elevation="+ST.map(s=>Math.round(s.h)).join()+"&hourly="+hv.join()+"&models="+M.join()+(von?"&start_date="+von+"&end_date="+bis:"&past_days="+days+"&forecast_days="+fc)+"&timezone=GMT&timeformat=unixtime");
 const kost=+r.headers.get("x-ratelimit-cost")||0;let A=await r.json();if(!Array.isArray(A))A=[A];
 const K=[],t0=A[0].hourly.time[0],n=A[0].hourly.time.length,D=A.map(()=>[]);
 for(const v of V)for(const l of L)for(const m of M){const k=(l?v+"_previous_day"+l:v)+"_"+m;if(!A.some(a=>a.hourly[k]&&a.hourly[k].some(x=>x!=null)))continue;K.push(v+"|"+l+"|"+m);
  A.forEach((a,s)=>{const x=a.hourly[k]||[],o=new Int16Array(n);for(let i=0;i<n;i++)o[i]=x[i]==null?NA:Math.max(-32000,Math.min(32000,Math.round(x[i]*SC[v])));D[s].push(o)})}
 return{t0,n,K,D,kost};
}
/* Messungen Österreich, je Stunde (endet bei t): T (Zehntelgrad), P (Hundertstel mm), S (Sonne in % der Stunde), R (Feuchte), W (Wind, Zehntel km/h) */
export async function tawes(ids,t0,n){
 const iso=t=>new Date(t*1000).toISOString().slice(0,16),out={};
 const r=await get(TW+"?parameters=TL,RR,SO,RF,FF&station_ids="+ids.join()+"&start="+iso(t0-3600)+"&end="+iso(t0+(n-1)*3600),55000),j=await r.json(),ts=j.timestamps.map(t=>Date.parse(t)/1000);
 for(const f of j.features){const p=f.properties.parameters,g=k=>p[k]&&p[k].data||[],TL=g("TL"),RR=g("RR"),SO=g("SO"),RF=g("RF"),FF=g("FF");
  const mk=()=>new Int16Array(n).fill(NA),o={T:mk(),P:mk(),S:mk(),R:mk(),W:mk()},c={};
  for(const k of ["P","S","W"])c[k]=new Float64Array(n*2);
  ts.forEach((t,i)=>{const h=Math.ceil((t-t0)/3600);if(h<0||h>=n)return;if(t%3600===0){if(TL[i]!=null)o.T[h]=Math.round(TL[i]*10);if(RF[i]!=null)o.R[h]=Math.round(RF[i])}
   if(RR[i]!=null){c.P[h*2]++;c.P[h*2+1]+=Math.max(0,RR[i])}if(SO[i]!=null){c.S[h*2]++;c.S[h*2+1]+=SO[i]}if(FF[i]!=null){c.W[h*2]++;c.W[h*2+1]+=FF[i]}});
  for(let h=0;h<n;h++){if(c.P[h*2]>=5)o.P[h]=Math.round(c.P[h*2+1]*100);if(c.S[h*2]>=5)o.S[h]=Math.round(c.S[h*2+1]/c.S[h*2]/6);if(c.W[h*2]>=4)o.W[h]=Math.round(c.W[h*2+1]/c.W[h*2]*36)}
  out[f.properties.station]=o}
 return out;
}
/* einpacken: Kopf (JSON) + Int16-Reihen, gzip, base64 */
export async function pack(head,arrs){
 const h=new TextEncoder().encode(JSON.stringify(head)),pad=(4-(h.length%4))%4,N=arrs.reduce((a,x)=>a+x.length*2,0),u=new Uint8Array(4+h.length+pad+N);new DataView(u.buffer).setUint32(0,h.length+pad,true);u.set(h,4);u.fill(32,4+h.length,4+h.length+pad);
 let o=4+h.length+pad;for(const a of arrs){u.set(new Uint8Array(a.buffer,a.byteOffset,a.length*2),o);o+=a.length*2}
 const z=new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());let s="";for(let i=0;i<z.length;i+=32768)s+=String.fromCharCode.apply(null,z.subarray(i,i+32768));return btoa(s);
}
export async function unpack(b64){
 const s=atob(b64),z=new Uint8Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i);
 const u=new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),hl=new DataView(u.buffer).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(u.subarray(4,4+hl))),R=[];
 let o=4+hl;const n=head.n;while(o+n*2<=u.length){R.push(new Int16Array(u.buffer.slice(o,o+n*2)));o+=n*2}return{head,R};
}
/* Stationen in Österreich mit Sonnenscheindauer, möglichst verschieden: 22 bis 1000 m, 4 Berge */
export async function stAT(k1=22,k2=4){
 const m=await(await get(TW+"/metadata",25000)).json(),B=(m.stations||[]).filter(x=>x.is_active!==false&&x.altitude!=null).map(x=>({id:String(x.id),n:x.name,la:+(+x.lat).toFixed(3),lo:+(+x.lon).toFixed(3),h:+x.altitude}));
 /* wer misst Sonnenschein, Regen und Temperatur? ein Tag zur Probe */
 const e=Math.floor(Date.now()/86400000)*86400-3*86400,iso=t=>new Date(t*1000).toISOString().slice(0,16),ok=new Set();
 for(let i=0;i<B.length;i+=100){const j=await(await get(TW+"?parameters=TL,RR,SO&station_ids="+B.slice(i,i+100).map(x=>x.id).join()+"&start="+iso(e+36000)+"&end="+iso(e+50000),40000)).json();for(const f of j.features){const p=f.properties.parameters,c=k=>p[k]&&p[k].data?p[k].data.filter(x=>x!=null).length:0;if(c("TL")>20&&c("RR")>20&&c("SO")>20)ok.add(String(f.properties.station))}}
 const A=B.filter(x=>ok.has(x.id));
 const d=(a,b)=>Math.hypot((a.la-b.la)*111,(a.lo-b.lo)*74,(a.h-b.h)/12),pick=(C,k,s0)=>{const P=[s0||C[0]];while(P.length<k&&P.length<C.length){let b=null,bd=-1;for(const c of C){const q=Math.min(...P.map(p=>d(p,c)));if(q>bd){bd=q;b=c}}P.push(b)}return P};
 const lo=A.filter(x=>x.h<=1000),hi=A.filter(x=>x.h>1500),s0=lo.slice().sort((a,b)=>d(a,{la:48.3,lo:14.3,h:260})-d(b,{la:48.3,lo:14.3,h:260}))[0];
 return pick(lo,k1,s0).concat(pick(hi,k2));
}

/* Flughäfen weltweit für einen festen Zeitraum, je Stunde: T (Zehntelgrad), N (Meldungen mit Niederschlag), P (Hundertstel mm, nur USA), W (Wind, Zehntel km/h), C (Wolken in Achteln, größte Schicht) */
export async function iem(icao,t0,n){
 const id=k=>/^K[A-Z0-9]{3}$/.test(k)?k.slice(1):k,back=new Map(icao.map(k=>[id(k),k])),out={},a=new Date(t0*1000),b=new Date((t0+n*3600)*1000),p=(x,q)=>"&year"+q+"="+x.getUTCFullYear()+"&month"+q+"="+(x.getUTCMonth()+1)+"&day"+q+"="+x.getUTCDate();
 const u="https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?"+[...back.keys()].map(k=>"station="+k).join("&")+"&data=tmpc&data=sknt&data=p01m&data=skyc1&data=skyc2&data=skyc3&data=wxcodes"+p(a,1)+p(b,2)+"&tz=Etc%2FUTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=0.0001&direct=no&report_type=3&report_type=4";
 let r=null;for(const w of [0,4000,9000]){if(w)await new Promise(z=>setTimeout(z,w));try{r=await get(u,50000);break}catch(e){r=null;if(!/429|503/.test(String(e)))throw e}}
 if(!r)throw new Error("IEM");
 const best={},OK={CLR:0,SKC:0,NSC:0,NCD:0,CAV:0,FEW:1.5,SCT:3.5,BKN:6,OVC:8,VV:8};
 for(const l of (await r.text()).split("\n")){const c=l.split(",");if(c.length<9||!back.has(c[0]))continue;const k=back.get(c[0]),t=Date.parse(c[1].replace(" ","T")+":00Z")/1000;if(!isFinite(t))continue;
  const mk=()=>new Int16Array(n).fill(NA),o=out[k]||(out[k]={T:mk(),N:mk(),P:mk(),W:mk(),C:mk()}),hr=Math.round((t-t0)/3600),he=Math.ceil((t-t0)/3600),dt=Math.abs(hr*3600+t0-t);
  if(hr>=0&&hr<n&&dt<=1200&&c[2]!==""&&isFinite(+c[2])&&dt<(best[k+hr]==null?9999:best[k+hr])){best[k+hr]=dt;o.T[hr]=Math.round(+c[2]*10);if(c[3]!=="")o.W[hr]=Math.round(+c[3]*18.52);const q=[c[5],c[6],c[7]].map(x=>OK[x]).filter(x=>x!=null);if(q.length)o.C[hr]=Math.round(Math.max(...q)*10)}
  if(he<0||he>=n)continue;const wet=/(^|\s)[-+]?(SH|TS|FZ|BL|DR)*(RA|DZ|SN|SG|PL|GR|GS|UP)/.test(c.slice(8).join(" "))?1:0;o.N[he]=Math.max(0,o.N[he])+wet;if(/^(K|PA|PH|PG|TJ)/.test(k)&&c[4]!==""&&isFinite(+c[4]))o.P[he]=Math.max(o.P[he],Math.round(+c[4]*100))}
 return out;
}
/* wie tawes(), aber aus der geprüften Klima-Reihe (10 Minuten, ab 1992): für den Sommer. S: Stationen aus stAT; Ergebnis je S.id */
const KL="https://dataset.api.hub.geosphere.at/v1/station/historical/klima-v2-10min";
let KM=null;
export async function klima(S,t0,n){
 if(!KM)KM=((await(await get(KL+"/metadata",25000)).json()).stations||[]).filter(x=>x.is_active!==false);
 const iso=t=>new Date(t*1000).toISOString().slice(0,16),out={},z=new Map();
 for(const s of S){const c=KM.map(x=>({x,d:Math.hypot((x.lat-s.la)*111,(x.lon-s.lo)*74,(x.altitude-s.h)/30)})).sort((a,b)=>a.d-b.d).filter(c=>c.d<2.5).slice(0,3);for(const q of c)z.set(String(q.x.id),s.id)}
 if(!z.size)return out;
 const r=await get(KL+"?parameters=tl,rr,so,rf,ff&station_ids="+[...z.keys()].join()+"&start="+iso(t0-3600)+"&end="+iso(t0+(n-1)*3600),55000),j=await r.json(),ts=j.timestamps.map(t=>Date.parse(t)/1000);
 for(const f of j.features){const sid=z.get(String(f.properties.station));if(!sid)continue;const p=f.properties.parameters,g=k=>p[k]&&p[k].data||[],TL=g("tl"),RR=g("rr"),SO=g("so"),RF=g("rf"),FF=g("ff");if(TL.filter(x=>x!=null).length<ts.length/3||out[sid])continue;
  const mk=()=>new Int16Array(n).fill(NA),o={T:mk(),P:mk(),S:mk(),R:mk(),W:mk()},c={};
  for(const k of ["P","S","W"])c[k]=new Float64Array(n*2);
  ts.forEach((t,i)=>{const h=Math.ceil((t-t0)/3600);if(h<0||h>=n)return;if(t%3600===0){if(TL[i]!=null)o.T[h]=Math.round(TL[i]*10);if(RF[i]!=null)o.R[h]=Math.round(RF[i])}
   if(RR[i]!=null){c.P[h*2]++;c.P[h*2+1]+=Math.max(0,RR[i])}if(SO[i]!=null){c.S[h*2]++;c.S[h*2+1]+=SO[i]}if(FF[i]!=null){c.W[h*2]++;c.W[h*2+1]+=FF[i]}});
  for(let h=0;h<n;h++){if(c.P[h*2]>=5)o.P[h]=Math.round(c.P[h*2+1]*100);if(c.S[h*2]>=5)o.S[h]=Math.round(c.S[h*2+1]/c.S[h*2]/6);if(c.W[h*2]>=4)o.W[h]=Math.round(c.W[h*2+1]/c.W[h*2]*36)}
  out[sid]=o}
 return out;
}
