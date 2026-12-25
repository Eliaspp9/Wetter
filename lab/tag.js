/* Labor: ein Tag Österreich mit Radarbildern alle 15 Minuten (vom eigenen Server), Melder der TAWES-Stationen und Flughäfen */
import {get} from "./holen.js";
const TW="https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min",iso=t=>new Date(t*1000).toISOString().slice(0,16);
export async function stTawes(){const M=(await(await get(TW+"/metadata",25000)).json()).stations.filter(x=>x.is_active!==false&&x.altitude!=null);return M.map(x=>[String(x.id),x.name,+(+x.lat).toFixed(4),+(+x.lon).toFixed(4),Math.round(+x.altitude)])}
/* M: Minuten mit Niederschlag je 10 Minuten (0 bis 10), R: Zehntel mm, T: Zehntelgrad+500 ; k: Abschnitt, der bei t0+k*600 endet */
export async function melder(ST,t0,n){
 const S=ST.length,M=new Uint8Array(S*n).fill(255),R=new Uint8Array(S*n).fill(255),T=new Int16Array(S*n).fill(-9999),ix=new Map(ST.map((s,i)=>[s[0],i])),err=[];
 await Promise.all([0,1].map(async q=>{const P=ST.slice(q*Math.ceil(S/2),(q+1)*Math.ceil(S/2));try{const j=await(await get(TW+"?parameters=RR,RRM,TL&station_ids="+P.map(s=>s[0]).join()+"&start="+iso(t0)+"&end="+iso(t0+(n-1)*600),50000)).json(),ts=j.timestamps.map(t=>Math.round((Date.parse(t)/1000-t0)/600));
  for(const f of j.features){const i=ix.get(String(f.properties.station));if(i==null)continue;const p=f.properties.parameters,a=p.RRM&&p.RRM.data||[],b=p.RR&&p.RR.data||[],c=p.TL&&p.TL.data||[];ts.forEach((k,x)=>{if(k<0||k>=n)return;if(a[x]!=null&&a[x]>=0)M[i*n+k]=Math.min(10,Math.round(a[x]));if(b[x]!=null&&b[x]>=0)R[i*n+k]=Math.min(250,Math.round(b[x]*10));if(c[x]!=null)T[i*n+k]=Math.round(c[x]*10)})}}catch(e){err.push(String(e).slice(0,120))}}));
 return{M,R,T,n,S,err};
}
