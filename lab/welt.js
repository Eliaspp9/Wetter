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
