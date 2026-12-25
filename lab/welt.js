/* Labor: Momentaufnahme der ganzen Welt: alle Flughafen-Meldungen der letzten Stunden und das weltweite Radar an diesen Stellen */
import {get} from "./holen.js";
import {code,zip} from "./niesel.js";
const isoZ=t=>new Date(t*1000).toISOString().slice(0,16)+"Z";
export async function meldungen(von,bis){
 const t=await(await get("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?data=wxcodes&data=tmpc&data=dwpc&data=skyl1&tz=Etc%2FUTC&format=onlycomma&latlon=yes&elev=yes&missing=empty&trace=0.0001&direct=no&report_type=3&report_type=4&sts="+isoZ(von)+"&ets="+isoZ(bis),50000)).text(),S=new Map();
 for(const l of t.split("\n").slice(1)){const c=l.split(",");if(c.length<9)continue;const la=+c[3],lo=+c[2];if(!isFinite(la)||!isFinite(lo)||Math.abs(la)>75)continue;let s=S.get(c[0]);if(!s)S.set(c[0],s={id:c[0],la:+la.toFixed(3),lo:+lo.toFixed(3),h:c[4]===""?null:Math.round(+c[4]),m:[]});
  s.m.push([Math.round(Date.parse(c[1].replace(" ","T")+":00Z")/60000),code(c[5]),c[6]===""?null:+(+c[6]).toFixed(1),c[7]===""?null:+(+c[7]).toFixed(1),c[5].slice(0,14)])}
 return[...S.values()];
}
/* Radar (Graustufen: dBZ+32) an allen Stellen, Zoom 5 (Bildpunkt rund 3 bis 5 km); je Bild [Mitte, größter Wert 3×3] in dBZ, −99: nichts, null: nicht geladen */
export async function radar(host,pfade,S,z=5,par=14){
 const n=1<<z,T=new Map();
 S.forEach((s,i)=>{const xf=(s.lo+180)/360*n,sl=Math.sin(s.la*Math.PI/180),yf=(.5-Math.log((1+sl)/(1-sl))/(4*Math.PI))*n,tx=Math.floor(xf),ty=Math.floor(yf),k=tx+"/"+ty;if(!T.has(k))T.set(k,[]);T.get(k).push([i,Math.min(254,Math.max(1,Math.floor((xf-tx)*256))),Math.min(254,Math.max(1,Math.floor((yf-ty)*256)))])});
 const out=pfade.map(()=>S.map(()=>null)),J=[];pfade.forEach((p,f)=>{for(const k of T.keys())J.push([p,f,k])});let q=0,err=0;
 const cv=new OffscreenCanvas(256,256),g=cv.getContext("2d",{willReadFrequently:true});
 const w=async()=>{while(q<J.length){const[p,f,k]=J[q++];try{const r=await fetch(host+p+"/256/"+z+"/"+k+"/0/1_0.png");if(!r.ok)throw 0;const b=await createImageBitmap(await r.blob());g.clearRect(0,0,256,256);g.drawImage(b,0,0);const d=g.getImageData(0,0,256,256).data;
  for(const[i,x,y]of T.get(k)){let mx=-99,c=-99;for(let a=-1;a<=1;a++)for(let e=-1;e<=1;e++){const o=((y+a)*256+x+e)*4;if(d[o+3]<90)continue;const v=d[o]-32;if(v>mx)mx=v;if(!a&&!e)c=v}out[f][i]=[c,mx]}}catch(e){err++}}};
 await Promise.all(Array.from({length:par},w));return{out,kacheln:T.size,err};
}
export async function aufnahme(std=4){
 const j=await(await get("https://api.librewxr.net/public/weather-maps.json",15000)).json(),P=j.radar.past,N=j.radar.nowcast||[],l=P[P.length-1],t0=l.time;
 const S=await meldungen(t0-std*3600,t0+1200),F=[P.find(f=>f.time===t0-3600),P.find(f=>f.time===t0-1800),l,N.find(f=>f.time===t0+1800),N.find(f=>f.time===t0+3600)].filter(Boolean);
 const R=await radar(j.host,F.map(f=>f.path),S);
 return{t0,F:F.map(f=>f.time),S,R:R.out,kacheln:R.kacheln,err:R.err};
}
export const MW=["ecmwf_ifs","gfs_global","icon_global","gem_global","ukmo_global_deterministic_10km","meteofrance_arpege_world","jma_gsm","ecmwf_aifs025_single"];
/* welche Flughäfen: alle, die in den letzten Stunden Niederschlag gemeldet haben, dazu jeder k-te andere; Stellen in S */
export const wahl=(S,k=5)=>{const o=[];let c=0;S.forEach((s,i)=>{if(s.m.some(m=>m[1]>=1&&m[1]<=6))o.push(i);else if(c++%k===0)o.push(i)});return o};
/* Niederschlag der Modelle je Stunde (0,05 mm), h0: erste Stunde (s), n Stunden */
export async function modelleWelt(P,h0,n){
 const o=new Uint8Array(P.length*MW.length*n).fill(255),iso=t=>new Date(t*1000).toISOString().slice(0,13)+":00";let kost=0;
 for(let q=0;q<P.length;q+=100){const L=P.slice(q,q+100),r=await get("https://api.open-meteo.com/v1/forecast?latitude="+L.map(s=>s.la).join()+"&longitude="+L.map(s=>s.lo).join()+"&hourly=precipitation&models="+MW.join()+"&start_hour="+iso(h0)+"&end_hour="+iso(h0+(n-1)*3600)+"&timezone=GMT&timeformat=unixtime",40000);kost+=+r.headers.get("x-ratelimit-cost")||0;let A=await r.json();if(!Array.isArray(A))A=[A];
  A.forEach((a,i)=>{const T=a.hourly.time;MW.forEach((m,k)=>{const x=a.hourly["precipitation_"+m];if(x)x.forEach((v,j)=>{const z=Math.round((T[j]-h0)/3600);if(z>=0&&z<n&&v!=null)o[((q+i)*MW.length+k)*n+z]=Math.max(0,Math.min(250,Math.round(v*20)))})})})}
 return{o,kost};
}
/* Radar-Abdeckung (LibreWXR) an allen Stellen: 0 bis 255 */
export async function abdeckung(host,S,z=5){const n=1<<z,T=new Map(),o=S.map(()=>null);S.forEach((s,i)=>{const xf=(s.lo+180)/360*n,sl=Math.sin(s.la*Math.PI/180),yf=(.5-Math.log((1+sl)/(1-sl))/(4*Math.PI))*n,k=Math.floor(xf)+"/"+Math.floor(yf);if(!T.has(k))T.set(k,[]);T.get(k).push([i,Math.min(255,Math.floor((xf%1)*256)),Math.min(255,Math.floor((yf%1)*256))])});
 const K=[...T.keys()],cv=new OffscreenCanvas(256,256),g=cv.getContext("2d",{willReadFrequently:true});let q=0;await Promise.all(Array.from({length:14},async()=>{while(q<K.length){const k=K[q++];try{const r=await fetch(host+"/v2/coverage/0/256/"+z+"/"+k+"/0/0_0.png");if(!r.ok)continue;const b=await createImageBitmap(await r.blob());g.clearRect(0,0,256,256);g.drawImage(b,0,0);const d=g.getImageData(0,0,256,256).data;for(const[i,x,y]of T.get(k))o[i]=d[(y*256+x)*4+3]}catch(e){}}}));return o}
/* Flughafen-Gruppen auf allen Kontinenten (Kennungen wie im IEM-Archiv, USA ohne K) */
export const GRUPPEN=("JFK LGA EWR TEB HPN ISP FRG|ORD MDW PWK DPA|DFW DAL ADS AFW|SFO OAK SJC HWD|LAX LGB SNA BUR VNY|SEA BFI PAE RNT|BOS BED OWD BVY|DCA IAD BWI ADW|MIA FLL OPF TMB|ATL PDK FTY|DEN BJC APA|MSP STP FCM|HOU IAH SGR|DTW YIP PTK|CLE BKL CGF|PDX TTD HIO|ANC MRI PAQ|"+
"CYYZ CYTZ CYHM CYKF|CYUL CYHU CYMX|CYVR CYXX CYPK|CYYC CYBW|EGLL EGKK EGSS EGGW EGLC EGLF|EGCC EGGP EGNM|EGPF EGPK EGPH|EIDW EIME|LFPG LFPO LFPB LFOB|EHAM EHRD EHVB|EBBR EBAW EBCI|EDDK EDDL EDLN|EDDF ETOU EDFH|EDDH EDHI EDHL|EDDM EDMO|LSZH LSMD LSZR|EKCH ESMS EKRK|ESSA ESSB|ENGM ENBR ENZV|EFHK EFTP|EPWA EPMO|LIML LIMC LIME|LIRF LIRA LIRU|LEMD LETO LEGT LEVS|LEBL LELL LERS|"+
"LTFM LTFJ LTBA|UUEE UUDD UUWW|RJTT RJAA RJTF|RJOO RJBB RJBE|RJGG RJNA|RKSI RKSS RKSM|ZSPD ZSSS|ZBAA ZBAD|ZGGG ZGSZ VHHH VMMC|RCTP RCSS|VTBS VTBD|WSSS WSSL|WMKK WMSA|WIII WIHH|VIDP VIDD|YSSY YSBK YSRI|YMML YMEN YMMB|YBBN YBAF|YPPH YPJT|YPAD YPPF|NZAA NZWP|"+
"SBGR SBSP SBMT SBKP|SBRJ SBGL SBJR|SAEZ SABE SADF|MMMX MMTO|FAOR FALA FAWB|OMDB OMSJ OMDW|HKJK HKNW|SKBO SKED|LLBG LLSD").split("|").map(g=>g.split(" "));
