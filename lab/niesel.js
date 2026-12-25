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
