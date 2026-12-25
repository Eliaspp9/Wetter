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
