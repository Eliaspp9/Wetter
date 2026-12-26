/* ---------- Die Umgebung schräg von oben (WebGL 2): echte Häuser, Straßen, Flächen und Gelände, gezeichnet ----------
   Koordinaten in Metern: x Ost, y Nord, z hoch, Mitte = der Ort */
const W3S=330,W3G=1088;
/* Entpacken von Hand (deflate) für Browser, die es nicht selbst können (iPhone und iPad vor iOS 16.4) */
const entpacke=u=>{let o=new Uint8Array(u.length*4+1024),n=0,p=0,h=0,c=0;const bit=k=>{while(c<k){h|=u[p++]<<c;c+=8}const v=h&((1<<k)-1);h>>>=k;c-=k;return v},platz=k=>{if(n+k>o.length){const q=new Uint8Array(Math.max(o.length*2,n+k));q.set(o);o=q}},
 baum=L=>{const z=new Uint16Array(16),q=new Uint16Array(16),S=new Uint16Array(L.length);for(const l of L)z[l]++;z[0]=0;for(let i=1;i<16;i++)q[i]=q[i-1]+z[i-1];for(let i=0;i<L.length;i++)if(L[i])S[q[L[i]]++]=i;return[z,S]},
 lies=([z,S])=>{let k=0,f=0,i=0;for(let l=1;l<16;l++){k|=bit(1);const m=z[l];if(k-m<f)return S[i+k-f];i+=m;f=f+m<<1;k<<=1}throw new Error("Daten beschädigt")},
 LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 let ende=0;while(!ende){ende=bit(1);const t=bit(2);if(t===0){h=c=0;const l=u[p]|u[p+1]<<8;p+=4;platz(l);o.set(u.subarray(p,p+l),n);p+=l;n+=l;continue}if(t===3)throw new Error("Daten beschädigt");let A,B;
  if(t===1){const l=new Uint8Array(288);l.fill(8,0,144);l.fill(9,144,256);l.fill(7,256,280);l.fill(8,280);A=baum(l);B=baum(new Uint8Array(30).fill(5))}else{const a=bit(5)+257,b=bit(5)+1,m=bit(4)+4,l=new Uint8Array(19);for(let i=0;i<m;i++)l[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bit(3);const q=baum(l),L=new Uint8Array(a+b);let i=0;while(i<a+b){const x=lies(q);if(x<16)L[i++]=x;else{const v=x===16?L[i-1]:0;let k=x===16?3+bit(2):x===17?3+bit(3):11+bit(7);while(k--)L[i++]=v}}A=baum(L.subarray(0,a));B=baum(L.subarray(a))}
  for(;;){const x=lies(A);if(x<256){platz(1);o[n++]=x}else if(x===256)break;else{const l=LB[x-257]+bit(LX[x-257]),d=lies(B),w=DB[d]+bit(DX[d]);platz(l);for(let i=0;i<l;i++,n++)o[n]=o[n-w]}}}return o.slice(0,n)};
const inflate3=async s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<u.length;i++)u[i]=b.charCodeAt(i);if(typeof DecompressionStream==="undefined")return entpacke(u);return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer())};
const ladeWelt=async D=>{if(D.da)return D;const j=async s=>JSON.parse(new TextDecoder().decode(await inflate3(s))),[hg,fh,fk,H,S,F]=await Promise.all([inflate3(D.hg),inflate3(D.fh),inflate3(D.fk),j(D.H),j(D.S),j(D.F)]);D.hg=new Int16Array(hg.buffer);D.fh=new Int16Array(fh.buffer);D.fk=fk;D.H=H;D.S=S.filter(s=>s[3]!==2);D.TU=S.filter(s=>s[3]===2&&s[0]<=4);D.F=F[0];D.W=F[1];D.da=1;return D};
/* Netz aus Dreiecken: Ort, Richtung, uv, Farbe+Art, Zusatz; 32 Byte je Ecke */
class Netz{constructor(n=4096){this.n=0;this.gr(n)}gr(n){const b=new ArrayBuffer(n*32);if(this.b)new Uint8Array(b).set(new Uint8Array(this.b));this.b=b;this.c=n;this.f=new Float32Array(b);this.i=new Int8Array(b);this.u=new Uint8Array(b)}
 e(x,y,z,nx,ny,nz,u,v,c,art,k){if(this.n===this.c)this.gr(this.c*2);const o=this.n++,f=o*8,q=o*32,F=this.f,U=this.u,I=this.i;F[f]=x;F[f+1]=y;F[f+2]=z;I[q+12]=nx*127;I[q+13]=ny*127;I[q+14]=nz*127;F[f+4]=u;F[f+5]=v;U[q+24]=c[0];U[q+25]=c[1];U[q+26]=c[2];U[q+27]=art;if(k){U[q+28]=k[0];U[q+29]=k[1];U[q+30]=k[2];U[q+31]=k[3]}}
 /* Dreieck und Viereck, Richtung aus den Ecken (gegen den Uhrzeigersinn von außen) */
 d(a,b,c,F,art=0,k,U){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;const u=U||[[0,0],[0,0],[0,0]];this.e(a[0],a[1],a[2],x,y,z,u[0][0],u[0][1],F,art,k);this.e(b[0],b[1],b[2],x,y,z,u[1][0],u[1][1],F,art,k);this.e(c[0],c[1],c[2],x,y,z,u[2][0],u[2][1],F,art,k)}
 v(a,b,c,d,F,art=0,k,U){this.d(a,b,c,F,art,k,U&&[U[0],U[1],U[2]]);this.d(a,c,d,F,art,k,U&&[U[0],U[2],U[3]])}
 /* Kasten, oben eingezogen (vorne +x): x0..x1, y0..y1, z0..z1, e = Einzug [hinten, vorne, seitlich] */
 k(x0,x1,y0,y1,z0,z1,F,art=0,e){const[h,o,s]=e||[0,0,0],A=[x0,y0,z0],B=[x1,y0,z0],C=[x1,y1,z0],D=[x0,y1,z0],a=[x0+h,y0+s,z1],b=[x1-o,y0+s,z1],c=[x1-o,y1-s,z1],d=[x0+h,y1-s,z1];this.v(A,B,b,a,F,art);this.v(B,C,c,b,F,art);this.v(C,D,d,c,F,art);this.v(D,A,a,d,F,art);this.v(a,b,c,d,F,art)}
 /* Säule oder Kegel entlang z */
 s(x,y,z0,z1,r0,r1,n,F,art=0){for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,A=[x+Math.cos(a)*r0,y+Math.sin(a)*r0,z0],B=[x+Math.cos(b)*r0,y+Math.sin(b)*r0,z0],C=[x+Math.cos(b)*r1,y+Math.sin(b)*r1,z1],D=[x+Math.cos(a)*r1,y+Math.sin(a)*r1,z1];if(r1>.001)this.v(A,B,C,D,F,art);else this.d(A,B,[x,y,z1],F,art);if(r1>.001)this.d(D,C,[x,y,z1],F,art)}}
 /* Kugel, grob */
 o(x,y,z,rx,ry,rz,n,m,F,art=0){const P=(i,j)=>{const a=i/n*6.2832,b=j/m*3.1416-1.5708;return[x+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(a)*Math.cos(b)*ry,z+Math.sin(b)*rz]};for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);if(j>0)this.d(a,b,c,F,art);if(j<m-1)this.d(a,c,d,F,art)}}}
const VS3=`#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 uv;layout(location=3)in vec4 c;layout(location=4)in vec4 k;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 VP,LP;uniform mat4 M;uniform vec3 lack,aug;uniform float nahD;uniform vec4 ziel;out vec3 P,N;out vec2 U;flat out vec4 K;out vec3 C;flat out float art;out vec4 S;out float zl;
void main(){vec3 q=p,m=n;C=c.rgb;art=floor(c.a*255.+.5);K=floor(k*255.+.5);
#ifdef INST
{vec3 mi=i0.xyz+vec3(0.,0.,4.*i0.w);float gr=smoothstep(.34,.60,distance(aug,mi)/nahD);if(ziel.w>.02){vec3 zv=ziel.xyz-aug,zq=mi-aug;float zd=length(zv),zt=dot(zq,zv)/zd;if(zt/zd<.97)gr*=1.-(1.-smoothstep(.12,.20,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w;}q*=gr;}
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);m.xy=vec2(m.x*o-m.y*s,m.x*s+m.y*o);q+=i0.xyz;C*=i1.yzw;
#endif
#ifdef MOD
q=(M*vec4(p,1.)).xyz;m=mat3(M)*n;if(art==20.)C=lack;
#endif
P=q;N=m;U=uv;gl_Position=VP*vec4(q,1.);zl=q.z;S=LP*vec4(q,1.);}`;
const FS3=`#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 P,N;in vec2 U;flat in vec4 K;in vec3 C;flat in float art;in vec4 S;in float zl;out vec4 aus;
uniform sampler2D tB,tM,tB2,tM2,tN,tF;uniform sampler2DShadow tS;uniform vec3 aug,sonne,sonL,p3,p10,licht,dst,himmel,warm;uniform float saum,V,tag,nacht,schnee,nass,t,an,schatten,wolk,nebT,dunkel,modell,blau,scheinw,innen,blitz,sgr,la,nahD;uniform vec2 zug;uniform vec4 ziel;uniform float deck;uniform sampler2D tR,tW;const float stil=1.;
float h1(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
float ns(vec2 p){return texture(tN,p).r;}
float vn(vec2 p){return texture(tR,p*(1./512.)).r;}
vec3 umw(vec3 r){vec3 hi=mix(p3*1.02,himmel*1.05,smoothstep(.04,.75,r.z));vec3 bo=vec3(.27,.30,.24)*(.35+.65*tag);float w=ns(vec2(atan(r.y,r.x)*.9,.3))*.16+.02;vec3 c=mix(bo,hi,smoothstep(w-.02,w+.03,r.z));c=mix(c,bo*.55,smoothstep(w+.02,w-.01,r.z)*smoothstep(-.06,.02,r.z)*.8);return c;}
vec3 satt(vec3 c,float k){float m=dot(c,vec3(.3,.55,.15));return mix(vec3(m),c,k);}
float bay(vec2 p){ivec2 q=ivec2(p)&3;int i=q.x+q.y*4;int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i])+.5)/16.;}
void main(){
vec3 n=normalize(N),b=C;
#ifdef INST
if(art==30.&&distance(aug,P)<90.){float ra=abs(dot(n,normalize(aug-P)));float bl=ns(P.xy*.23+P.z*.17)*.6+ns(P.yz*.61+P.x*.2)*.4;if(ra<.62&&bl<.62-ra*.75)discard;}
#endif
float str=0.,lam=0.,was=0.,glut=0.,glanz=0.;vec3 gl=vec3(0.);
#ifdef BODEN
float r=length(P.xy);
#ifdef NAH
if(r>1010.)discard;
#endif
vec2 a=(P.xy+${W3S}.)/${2*W3S}.,a2=(P.xy+${W3G}.)/${2*W3G}.;a.y=1.-a.y;a2.y=1.-a2.y;
#ifdef NAH
vec3 g2=texture(tB2,a2).rgb;vec4 m2=texture(tM2,a2);vec2 q=abs(P.xy)/${W3S}.;float f=1.-smoothstep(.90,.985,max(q.x,q.y));if(f>0.){vec4 m1=texture(tM,a);b=mix(g2,texture(tB,a).rgb,f);m2=mix(m2,m1,f);}else b=g2;str=m2.r;lam=m2.g;was=m2.b;
float fr=texture(tF,a).r*f;vec4 W=texture(tW,vec2(a.x,1.-a.y));float dR=(W.r-.5)*8.,dP=(W.g-.5)*8.,fa=max(fwidth(P.x),fwidth(P.y)),aa=.5*fa+.015,road=(1.-smoothstep(-aa,aa,dR))*f,weg=(1.-smoothstep(-aa-.05,aa+.05,dP))*f*(1.-road),geh=(1.-smoothstep(-aa,aa,dR-mix(.55,1.45,W.b)))*f*(1.-road),bord=(1.-smoothstep(-aa,aa,dR-.17))*f*(1.-road)*step(.5,W.b),mit=(1.-smoothstep(.075,.075+fa*.8+.01,abs(W.a-.5)*8.))*road;str=max(str*(1.-f),max(road,weg*.75));
#else
float fr=0.;if(art==4.)was=1.;b*=.90+.22*texture(tN,P.xy/900.).r+.10*texture(tN,P.xy/190.).r;
#endif
if(stil==1.){float gs=smoothstep(.02,.10,b.g-max(b.r,b.b)*.98)*(1.-str),d0=distance(aug,P);vec2 X=P.xy;float a1=1.-smoothstep(25.,110.,d0),a2=1.-smoothstep(110.,480.,d0),a3=1.-smoothstep(500.,2200.,d0);
float g1=vn(X*7.)*.5+vn(X*17.)*.5,g2=vn(X*1.3)*.6+vn(X*3.1)*.4,g3=vn(X*.11)*.55+vn(X*.31)*.45,g4=vn(X*.035+7.);
vec3 gr2=satt(b,.66)*vec3(.93,.90,.74);float hb=vn(vec2(X.x*31.+X.y*6.,X.y*13.-X.x*5.))*.55+vn(vec2(X.x*11.-X.y*4.,X.y*27.+X.x*3.))*.45,a0=1.-smoothstep(18.,75.,d0);gr2*=1.+a0*(hb-.5)*1.15;gr2=mix(gr2,gr2*vec3(1.16,1.07,.72),a0*smoothstep(.58,.8,hb)*.6);gr2*=1.+a1*(g1-.5)*1.0+a2*(g2-.5)*.55+a3*(g3-.5)*.34;gr2=mix(gr2,gr2*vec3(1.22,1.08,.80),smoothstep(.45,.8,g3)*.5*a3);gr2=mix(gr2,gr2*vec3(.72,.86,.66),smoothstep(.5,.85,g4)*.6*a3);
vec3 as=vec3(dot(b,vec3(.33)))*vec3(.98,.97,.95)*.78;as*=1.+a1*(vn(X*23.)-.5)*.42+a2*(g2-.5)*.14;as*=1.-.22*smoothstep(.55,.75,g3)*a3;float ri=smoothstep(.035,.0,abs(vn(X*.45)-.5))*smoothstep(.45,.6,vn(X*.09+3.));as*=1.-.13*ri*a1;
vec3 so2=b*vec3(.80,.785,.75)*(1.+a1*(g1-.5)*.30+a2*(g2-.5)*.30+a3*(g3-.5)*.18);b=mix(so2,gr2,gs);
#ifdef NAH
vec3 aw=vec3(.355,.355,.352);aw*=1.+a1*(vn(X*23.)-.5)*.42+a2*(g2-.5)*.16;aw*=1.-.20*smoothstep(.55,.75,g3);aw*=1.-.13*ri*a1;aw*=1.-.10*smoothstep(-.7,-.05,dR);vec3 gw=mix(vec3(.50,.47,.40),vec3(.56,.555,.54),W.b)*(1.+a1*(g1-.5)*.30+a2*(g2-.5)*.22);vec3 pw=vec3(.50,.485,.455)*(1.+a1*(g1-.5)*.34+a2*(g2-.5)*.26);
b=mix(b,pw,weg);b=mix(b,gw,geh*mix(.55,1.,W.b));b=mix(b,vec3(.70,.69,.67)*(1.+(g1-.5)*.2*a1),bord);b=mix(b,mix(aw,vec3(.86),mit*.9),road);b=mix(b,as,smoothstep(.2,.7,m2.r)*(1.-f));
#else
b=mix(b,as,smoothstep(.2,.7,str));
#endif
}
#else
float fr=0.;
if(art>=1.&&art<=4.){float s=K.z,cw=K.w*.1;vec2 q=vec2(fract(U.x),fract(U.y)),z=floor(U),fw=fwidth(U)+1e-5;float ww=art==1.?1.15:art==2.?1.55:art==3.?cw*.80:cw*.62,hw=min(.42,.5*ww/cw),hh=art==1.?.23:art==2.?.25:art==3.?.38:.12,my=art==4.?.74:.55;vec2 d=abs(q-vec2(.5,my))-vec2(hw,hh);float m=clamp(.5-d.x/fw.x,0.,1.)*clamp(.5-d.y/fw.y,0.,1.),ra=clamp(.5-(d.x-.13/cw)/fw.x,0.,1.)*clamp(.5-(d.y-.045)/fw.y,0.,1.),av=4.*hw*hh,l=clamp(max(fw.x,fw.y)*1.7-.35,0.,1.);float ok=step(0.,U.y)*step(U.y,s);if(art==4.)ok*=step(s-1.,U.y);m=mix(m,av,l)*ok;ra=mix(ra,av,l)*ok;
b=mix(b,art==3.?b:mix(b,vec3(1.),.45),ra*(1.-m)*.8);vec3 gg=mix(vec3(.20,.25,.35),himmel,art==3.?.50:.26);b=mix(b,gg,m*(art==3.?.92:.86));float e=h1(vec3(z,K.y+K.x*7.));float an1=art==3.?.40:art==4.?.16:art==2.?.44:.50;float lit=step(e,an1*an);lit=mix(lit,an1*an,l);vec3 lf=e*31.-floor(e*31.)>.86?vec3(.86,.92,1.):vec3(1.,.80,.47);gl=lf*m*lit*(.62+.38*fract(e*97.));glut=1.;
if(art==1.&&K.x>.5&&U.y<1.&&z.x==floor(K.y/100.*max(1.,floor(K.x)))){vec2 e2=abs(vec2(q.x-.5,U.y-.36))-vec2(.5/cw,.36);float tu=step(e2.x,0.)*step(e2.y,0.)*(1.-l);b=mix(b,vec3(.42,.27,.19),tu);gl*=1.-tu;if(stil==1.&&tu>.5){float t2=step(.86,fract(q.x*cw*2.2))+step(.9,fract(U.y*3.4));b*=1.-.22*min(1.,t2);}}
if(stil==1.){vec3 wp=C;float g0=1.-l;/* Putz: Körnung, Flecken, Schmutz unten und unter dem Dach */
float ko=ns(vec2(U.x*cw,P.z)*.11+K.y)*.6+ns(vec2(U.x*cw,P.z)*.027+K.y*.3)*.4;float un=smoothstep(.45,0.,U.y),ob=smoothstep(s-.30,s,U.y);
vec3 wb=satt(C,.62);float he=max(wb.r,max(wb.g,wb.b));wb*=min(1.,.80/he)*mix(.86,1.04,fract(K.y*.0713));wb=mix(wb,wb*(fract(K.y*.029)<.33?vec3(1.,.94,.82):fract(K.y*.029)<.6?vec3(.93,.95,.97):vec3(1.,.98,.94)),.8);vec3 wa=wb*(.88+.24*ko);wa=mix(wa,wa*vec3(.70,.68,.64),un*.55*(.5+ko));wa*=1.-.30*ob;if(U.y<.10)wa=mix(wa,vec3(.52,.51,.50)*(.9+.2*ko),.85);
float lad=step(.74,fract(K.y*.017+.3))*(art==1.?1.:0.);float rol=(1.-lad)*step(.35,fract(K.y*.053));vec3 lf2=mix(vec3(.24,.36,.27),vec3(.42,.27,.18),step(.5,fract(K.y*.037)));
vec2 p2=vec2((q.x-.5)*cw,(q.y-my)*3.);vec2 hf=vec2(hw*cw,hh*3.);
float gx=max(g0,.0);
if(art<4.&&ok>.5){vec2 a2=abs(p2);vec2 px=fw*vec2(cw,3.)*.6+.002;
#define KA(w,e,p) clamp(.5+((e)-(w))/(p),0.,1.)
float ra2=KA(a2.x,hf.x+.12,px.x)*KA(a2.y,hf.y+.12,px.y),gl2=KA(a2.x,hf.x-.03,px.x)*KA(a2.y,hf.y-.03,px.y);
 float bank=KA(a2.x,hf.x+.20,px.x)*KA(-p2.y,hf.y+.22,px.y)*KA(p2.y,-hf.y-.08,px.y);
 float la2=lad*KA(-a2.x,-hf.x-.13,px.x)*KA(a2.x,hf.x+.13+hf.x*.92,px.x)*KA(a2.y,hf.y+.06,px.y);
 float spr=max(KA(a2.x,.045,px.x),KA(abs(p2.y-hf.y*.25),.04,px.y));
 vec3 rv=reflect(-normalize(aug-P),normalize(N));vec3 spg=umw(normalize(rv+vec3(0.,0.,.22)+.05*(h1(vec3(z,K.y+9.))-.5)));float fr2=.22+.6*pow(1.-max(0.,dot(normalize(aug-P),normalize(N))),3.);
 vec3 gg2=mix(vec3(.09,.11,.15),spg,fr2);float e3=h1(vec3(z.yx,K.y+3.));float vor=step(.45,e3)*step(hf.x*(.34+.4*fract(e3*7.)),a2.x);gg2=mix(gg2,vec3(.80,.77,.70)*.72,vor*.75);gg2*=mix(1.,.62,smoothstep(hf.y-.28,hf.y,p2.y));gg2=mix(gg2,vec3(.93,.92,.88),spr);
 {/* Rollläden: meist offen, manche halb, manche zu */float rf=e3>.62?(e3>.90?1.:.28+.5*fract(e3*13.)):.10;float ru=step(hf.y-2.*hf.y*rf,p2.y)*rol*(art==1.?1.:0.);gg2=mix(gg2,vec3(.70,.70,.68)*(.78+.24*step(.28,fract(p2.y*17.))),ru);vor*=1.-ru;spr=max(spr,ru);}
 if(art==3.){wa=C*.95;gg2=mix(vec3(.10,.14,.20),spg,.35+.5*fr2);ra2=0.;bank=0.;la2=0.;}
 vec3 f2=wa;f2=mix(f2,f2*.72,step(a2.x,hf.x+.26)*step(-hf.y-.42,p2.y)*step(p2.y,-hf.y-.22)*.6);f2=mix(f2,lf2*(.82+.25*step(.5,fract(p2.y*7.))),la2);f2=mix(f2,vec3(.95,.94,.90),ra2);f2=mix(f2,vec3(.78,.77,.75),bank);f2=mix(f2,gg2,gl2);b=mix(b,f2,gx);gl*=mix(1.,gl2*(1.-spr*.8)*(1.18-vor*.30),gx);b=mix(b,wb*(.93+.14*ko),1.-gx);
}else b=mix(wb*(.93+.14*ko),wa,gx);}}
else if(art==10.){float f=fwidth(U.y),l=clamp(1.-f*2.6,0.,1.);b*=1.-.13*l*smoothstep(.72,.95,fract(U.y/.42));b*=.95+.10*h1(vec3(floor(U.x/.9),floor(U.y/.42),1.))*l;
if(stil==1.){vec2 zi=vec2(U.x/.36,U.y/.40);zi.x+=.5*mod(floor(zi.y),2.);vec2 zf=fract(zi),zn=floor(zi);float l2=clamp(1.-max(fwidth(zi.x),fwidth(zi.y))*1.5,0.,1.);float hz2=h1(vec3(zn,2.));b=satt(C,.92)*(.74+.12*ns(P.xy*.011)+.16*ns(P.xy*.06));vec3 zz=b*(.84+.32*hz2);zz*=.66+.50*smoothstep(0.,.55,zf.y)*(1.-.35*smoothstep(.8,1.,zf.y));zz*=.78+.32*sin(zf.x*3.1416);b=mix(b*.96,zz,l2);b=mix(b,vec3(.34,.38,.24),smoothstep(.62,.86,ns(P.xy*.021+.4)*.7+ns(P.xy*.13)*.3)*.30);}}
else if(stil==1.&&(art==30.||art==31.||art==32.)){b*=.62+.70*(vn(P.xy*2.2+P.z*1.7)*.5+vn(P.yx*6.+P.z*5.)*.5);if(art==31.)b*=vec3(.56,.53,.50);if(art==32.){float q=vn(P.xy*3.1+P.z*2.3)*.55+vn(P.yx*8.+P.z*9.)*.45;b*=.45+1.0*q;}if(art==30.)b*=C.g>C.r*1.45?vec3(.80,.62,.52):vec3(.92,.88,.70);}
else if(art==12.){vec2 q=fract(U/vec2(1.05,1.7));float l=clamp(1.-fwidth(U.x)*2.,0.,1.);b=mix(vec3(.10,.16,.32),himmel,.18);vec2 lf=fwidth(U/vec2(1.05,1.7));float li=max(smoothstep(.045+lf.x,.045,min(q.x,1.-q.x)),smoothstep(.03+lf.y,.03,min(q.y,1.-q.y)));b=mix(b,vec3(.55,.62,.72),li*clamp(1.4-max(lf.x,lf.y)*5.,.0,1.)*.8+.12*(1.-clamp(1.4-max(lf.x,lf.y)*5.,0.,1.)));glanz=.5;}
else if(art==21.){b=mix(vec3(.13,.17,.24),himmel,.30);gl=vec3(1.,.86,.62)*innen;glut=1.;glanz=.6;}
#ifdef MOD
if(art==22.){gl=vec3(1.,.95,.80)*max(scheinw,.25);glut=1.;b=vec3(.95);}else if(art==23.){gl=vec3(1.,.10,.06)*max(scheinw*.8,.10)*(1.+K.x);glut=1.;b=vec3(.62,.08,.08);}else if(art==25.){float q=step(.5,fract(t*2.4+K.x*.5));gl=vec3(.12,.34,1.)*blau*q*1.6;b=vec3(.12,.24,.72);glut=1.;}else if(art==26.){float q=step(.5,fract(t*1.5+K.x*.5));gl=vec3(1.,.56,.08)*blau*q*1.4;b=vec3(.92,.52,.10);glut=1.;}else if(art==20.)glanz=.25;
#endif
#endif
float s1=1.;
#ifndef FERN
if(schatten>0.){vec3 q=S.xyz/S.w*.5+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){float e=1./float(textureSize(tS,0).x),z=q.z-.0009;s1=(texture(tS,vec3(q.xy,z))*2.+texture(tS,vec3(q.xy+vec2(1.3,.5)*e,z))+texture(tS,vec3(q.xy+vec2(-.5,1.3)*e,z))+texture(tS,vec3(q.xy+vec2(-1.3,-.5)*e,z))+texture(tS,vec3(q.xy+vec2(.5,-1.3)*e,z)))/6.;float ra=smoothstep(.42,.5,max(abs(q.x-.5),abs(q.y-.5)));s1=mix(s1,1.,ra);}}
#ifdef BODEN
if(ziel.w>.02&&schatten>0.){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;s1=mix(s1,1.,(1.-smoothstep(.10,.24,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w*.55);}
#endif
#endif
float lam1=max(0.,dot(n,sonL)),cs=wolk>0.?smoothstep(1.-wolk*.95,1.25-wolk*.85,texture(tN,(P.xy+zug)/1500.).r*1.35):0.;float l=mix(.42+.30*n.z,mix(.13+.10*n.z,.20+lam1*1.02,s1*(1.-cs*.72)),schatten);
vec3 v=normalize(aug-P);float oben=smoothstep(.30,.75,n.z);
#ifdef BODEN
float hs=smoothstep(sgr-160.,sgr+330.,P.z+r*r*6.83e-8+(texture(tN,P.xy/2600.).r-.5)*900.-(1.-n.z)*420.)*.94;float sn=max(schnee*oben*(1.-str*.42),hs*smoothstep(.15,.5,n.z))*(1.-fr*.95)*(1.-was);
#else
float sn=schnee*oben*(art==21.||art==22.||art==23.||art==25.||modell>.5?0.18:1.);if(art==30.)sn=schnee*smoothstep(.12,.55,n.z)*.85;
#endif
if(sn>0.)b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));
if(nass>0.&&str>.05)b*=1.-.38*nass*str*(1.-sn);
vec3 T=mix(mix(p10,p3,.30),b*licht*mix(.56,1.20,clamp(l,0.,1.2)),.86);vec3 X=mix(mix(p10,p3,.40),b*vec3(.62,.64,.90)*(.72+.42*n.z),.30);vec3 c=mix(T,X,nacht);c*=1.-.34*dunkel*(1.-nacht);
if(stil==1.){float sl=schatten>.01?clamp(s1*(1.-cs*.72),0.,1.)*schatten:0.;float dl=max(0.,dot(n,sonL));
#ifdef INST
dl=mix(dl,.55+.45*dl,.5);
#endif
vec3 hem=mix(vec3(.40,.40,.33),mix(himmel,vec3(.86,.90,1.),.55),.5+.5*n.z);vec3 so=b*licht*(sl*dl*1.42+(1.-schatten)*(.40+.34*n.z))*mix(vec3(1.),vec3(1.06,1.,.90),sl)+b*hem*mix(.70,.74,1.-schatten);
so*=1.02;so=(so*(2.35*so+.06))/(so*(2.12*so+.55)+.155);so=mix(vec3(dot(so,vec3(.3,.55,.15))),so,1.12);c=mix(so,c,nacht*.85);c*=1.-.18*dunkel*(1.-nacht);
float fr3=pow(1.-max(0.,dot(n,v)),4.);vec3 r3=reflect(-v,n);
if(art==21.){
#ifdef MOD
c=mix(vec3(.035,.045,.055)+gl*.0,umw(normalize(r3+vec3(0.,0.,-.12)))*mix(1.,.35,nacht),.26+.66*fr3);
#else
c=mix(c*.35,umw(r3)*mix(1.,.35,nacht),.30+.60*fr3);
#endif
c+=vec3(1.,.95,.86)*pow(max(0.,dot(r3,sonne)),220.)*sl*1.6;}
#ifdef MOD
else if(art==20.||art<.5){float gl3=art==20.?1.:.22;c=mix(c,umw(r3)*mix(1.,.3,nacht),(.07+.55*fr3)*gl3);c+=vec3(1.,.95,.86)*(pow(max(0.,dot(r3,sonne)),160.)*1.3+pow(max(0.,dot(r3,sonne)),18.)*.12)*sl*gl3;}
#endif
}
#ifdef BODEN
if(was>.01){vec2 w=P.xy;float q=sin(w.x*.55+w.y*.23+t*1.1)+sin(w.x*-.31+w.y*.62-t*.9)+sin(w.x*.12-w.y*.17+t*.5);vec3 nn=normalize(vec3(q*.020,cos(q*1.7+w.x*.2)*.020,1.));float fz=pow(1.-max(0.,dot(nn,v)),3.);vec3 tief=mix(vec3(.07,.27,.36),p10,.35+.4*nacht);vec3 wc=mix(tief,mix(p3,himmel,.45),.22+.62*fz);wc+=vec3(1.,.93,.78)*pow(max(0.,dot(reflect(-v,nn),sonne)),90.)*.9*schatten*s1;c=mix(c,wc,was);}
if(nass>0.&&str>.05){float fz=pow(1.-max(0.,v.z),2.);c=mix(c,mix(p3,himmel,.4),(.10+.55*fz)*nass*str*(1.-sn));}
c+=warm*lam*nacht*la*(b*1.1+.14)*1.10;
#else
if(glanz>0.){float g=pow(max(0.,dot(reflect(-v,n),sonne)),40.)*schatten*s1;c+=vec3(1.,.95,.85)*g*glanz;}
c+=warm*nacht*an*.10*(1.-smoothstep(0.,7.,P.z-0.))*0.;
#endif
if(glut>0.)c=mix(c,gl*1.02,clamp(max(gl.r,max(gl.g,gl.b))*max(nacht,.10+.75*dunkel+step(.5,modell)*.75),0.,1.));
c=mix(c,vec3(.86,.90,1.),blitz*.30*(.5+.5*n.z));
float d=distance(aug,P);float hz=nebT>0.?mix(1.-exp(-d/330.),1.-exp(-d/60000.),smoothstep(nebT-120.,nebT+160.,P.z)):1.-exp(-d/V);c=mix(c,dst,hz*(stil>1.5?.8:1.));aus=vec4(c,1.);
#ifdef GLAS
aus=vec4(c*deck,deck);
#endif
if(saum>0.)aus*=smoothstep(0.,1.,gl_FragCoord.y/saum);}`;
const VSS=`#version 300 es
precision highp float;layout(location=0)in vec3 p;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 LP;void main(){vec3 q=p;
#ifdef INST
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);q+=i0.xyz;
#endif
gl_Position=LP*vec4(q,1.);}`,FSS=`#version 300 es
precision lowp float;void main(){}`;
const VSN=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
/* Nachbearbeitung: gang 1 = Verdeckung (halbe Auflösung), 2 = glätten, 0 = fertiges Bild mit Nachschärfen. gi = gezeichnete Größe, ga = Größe der Fläche */
const FSN=`#version 300 es
precision highp float;precision highp sampler2D;out vec4 aus;uniform sampler2D f,z,ao;uniform vec2 gi,ga,gz;uniform float gang,nacht;uniform vec4 pr;uniform vec2 nf;
float wt(ivec2 p){float d=texelFetch(z,clamp(p,ivec2(0),ivec2(gi)-1),0).r*2.-1.;return 2.*nf.x*nf.y/((nf.y+nf.x)-d*(nf.y-nf.x));}
vec3 po(ivec2 p){float q=wt(p);vec2 n=(vec2(p)+.5)/gi*2.-1.;return vec3((n.x+pr.z)*q/pr.x,(n.y+pr.w)*q/pr.y,-q);}
vec2 pk(float d){float x=clamp(log2(d+1.)/12.,0.,1.)*255.;return vec2(floor(x)/255.,fract(x));}
float up(vec2 v){return exp2((floor(v.x*255.+.5)+v.y)/255.*12.)-1.;}
void main(){
if(gang==1.){ivec2 ip=ivec2(gl_FragCoord.xy),c=ip*2;float d=wt(c),o=0.;if(d<1600.){vec3 p=po(c),a=po(c+ivec2(1,0))-p,b=p-po(c-ivec2(1,0)),g=po(c+ivec2(0,1))-p,h=p-po(c-ivec2(0,1));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(g.z)<abs(h.z)?g:h));float ro=2.6;ip&=3;float ph=float((ip.x*5+ip.y*3+ip.x*ip.y*7)&15)/16.*6.28;vec2 rp=min(ro*pr.xy*.5/d*gi,gi*.12);
 for(int i=0;i<9;i++){float r=(float(i)+.5)/9.,k=float(i)*2.4+ph;vec3 q=po(c+ivec2(vec2(cos(k),sin(k))*r*rp))-p;float l=dot(q,q),dn=dot(n,q);o+=smoothstep(.14,.62,dn/sqrt(l+.01))*step(.07+d*.0016,dn)*smoothstep(ro*ro*3.,ro*ro*.8,l);}o/=9.;}
 aus=vec4(clamp(1.-o*1.75,0.,1.),pk(d),1.);return;}
if(gang==2.){ivec2 c=ivec2(gl_FragCoord.xy);vec3 m=texelFetch(ao,c,0).rgb;float d=up(m.gb),o=0.,g=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec3 q=texelFetch(ao,clamp(c+ivec2(x,y),ivec2(0),ivec2(gi*.5)-1),0).rgb;float ge=1./(1.+abs(up(q.gb)-d)*6./(.3+d*.012));o+=q.r*ge;g+=ge;}aus=vec4(o/g,m.gb,1.);return;}
vec2 u=gl_FragCoord.xy/gz,uv=u*gi/ga,e=1./ga,mx=(gi-.5)/ga;vec4 c=texture(f,min(uv,mx));
vec3 l=texture(f,min(uv-vec2(e.x,0.),mx)).rgb,r=texture(f,min(uv+vec2(e.x,0.),mx)).rgb,b=texture(f,min(uv-vec2(0.,e.y),mx)).rgb,t=texture(f,min(uv+vec2(0.,e.y),mx)).rgb;
float d=wt(ivec2(u*gi));if(d<1600.){vec2 q=u*gi*.5-.5;ivec2 i=ivec2(floor(q));vec2 w=q-vec2(i);float o=0.,g=0.;for(int k=0;k<4;k++){ivec2 v=ivec2(k&1,k>>1);vec3 m=texelFetch(ao,clamp(i+v,ivec2(0),ivec2(gi*.5)-1),0).rgb;float ge=(v.x==1?w.x:1.-w.x)*(v.y==1?w.y:1.-w.y)/(.02+abs(up(m.gb)-d)/(.4+d*.015))+1e-5;o+=m.r*ge;g+=ge;}o/=g;c.rgb*=mix(mix(vec3(.38,.40,.47),vec3(.5),nacht),vec3(1.),mix(o,1.,smoothstep(400.,1500.,d)));}
vec3 mi=min(min(l,r),min(b,t)),ma=max(max(l,r),max(b,t));vec3 s=c.rgb+(c.rgb-(l+r+b+t)*.25)*.42*c.a;c.rgb=clamp(s,min(mi,c.rgb)*.94,max(ma,c.rgb)*1.05+.004);c.rgb=min(c.rgb,vec3(c.a));aus=c;}`;
/* ---------- Leichte Fassung für langsame Geräte ----------
   Licht, Schnee und Nebel werden je Ecke statt je Bildpunkt gerechnet, ohne Schattenwurf; dazu einfachere Bäume und nur, was im Blickfeld liegt */
const VSL=`#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 uv;layout(location=3)in vec4 c;layout(location=4)in vec4 k;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 VP;uniform mat4 M;uniform vec3 lack,aug,sonL,p3,p10,licht,dst,himmel;uniform float V,nacht,schnee,schatten,nebT,dunkel,blitz,sgr,nahD,wolk,modell,blau,scheinw,innen,t;
#ifdef BODEN
out vec2 X;out vec3 Mu;out vec4 Ad;out vec2 sf;
#elif defined(HAUS)
out vec2 U;flat out vec4 K;flat out float art;out vec3 C,Mu,P;out vec4 Ad;out float sn;
#else
out vec3 F;
#endif
void main(){vec3 q=p,m=n,b=c.rgb;float ar=floor(c.a*255.+.5);
#ifdef INST
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);m.xy=vec2(m.x*o-m.y*s,m.x*s+m.y*o);q+=i0.xyz;b*=i1.yzw;
#endif
#ifdef MOD
q=(M*vec4(p,1.)).xyz;m=mat3(M)*n;if(ar==20.)b=lack;
#endif
gl_Position=VP*vec4(q,1.);
#ifdef INST
/* Bäume direkt vor der Kamera weglassen */
if(distance(aug,i0.xyz)<nahD*.95)gl_Position=vec4(0.,0.,-2.,1.);
#endif
vec3 N=normalize(m);float l=mix(.42+.30*N.z,(.20+max(0.,dot(N,sonL))*1.02)*(1.-.30*wolk),schatten),du=1.-.34*dunkel*(1.-nacht),bl=blitz*.30*(.5+.5*N.z),d=distance(aug,q);
vec3 mu=mix(.86*licht*mix(.56,1.20,clamp(l,0.,1.2)),.30*vec3(.62,.64,.90)*(.72+.42*N.z),nacht)*du,ad=mix(.14*mix(p10,p3,.30),.70*mix(p10,p3,.40),nacht)*du;
float hz=nebT>0.?mix(1.-exp(-d/330.),1.-exp(-d/60000.),smoothstep(nebT-120.,nebT+160.,q.z)):1.-exp(-d/V),kl=1.-hz,oben=smoothstep(.30,.75,N.z);
#ifdef BODEN
X=q.xy;Mu=mu*(1.-bl)*kl;Ad=vec4((ad*(1.-bl)+vec3(.86,.90,1.)*bl)*kl+dst*hz,kl);
sf=vec2(smoothstep(sgr-160.,sgr+330.,q.z-(1.-N.z)*420.)*.94*smoothstep(.15,.5,N.z),normalize(aug-q).z);
#elif defined(HAUS)
U=uv;K=floor(k*255.+.5);art=ar;C=b;P=q;sn=ar==21.?schnee*oben*.18:schnee*oben;Mu=mu*(1.-bl)*kl;Ad=vec4((ad*(1.-bl)+vec3(.86,.90,1.)*bl)*kl+dst*hz,kl);
#else
float sn=schnee*oben*(modell>.5?.18:1.);if(ar==30.)sn=schnee*smoothstep(.12,.55,N.z)*.85;
#ifdef FERN
float r=length(q.xy);b*=1.06;sn=max(sn,smoothstep(sgr-160.,sgr+330.,q.z+r*r*6.83e-8-(1.-N.z)*420.)*.94*smoothstep(.15,.5,N.z));
#endif
vec3 gl=vec3(0.);float gt=0.;
#ifdef MOD
if(ar==21.){b=mix(vec3(.13,.17,.24),himmel,.30);gl=vec3(1.,.86,.62)*innen;gt=1.;}else if(ar==22.){gl=vec3(1.,.95,.80)*max(scheinw,.25);gt=1.;b=vec3(.95);}else if(ar==23.){gl=vec3(1.,.10,.06)*max(scheinw*.8,.10)*(1.+floor(k.x*255.+.5));gt=1.;b=vec3(.62,.08,.08);}else if(ar==25.){gl=vec3(.12,.34,1.)*blau*step(.5,fract(t*2.4+floor(k.x*255.+.5)*.5))*1.6;b=vec3(.12,.24,.72);gt=1.;}else if(ar==26.){gl=vec3(1.,.56,.08)*blau*step(.5,fract(t*1.5+floor(k.x*255.+.5)*.5))*1.4;b=vec3(.92,.52,.10);gt=1.;}
#endif
b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));vec3 f=b*mu+ad;if(gt>0.)f=mix(f,gl*1.02,clamp(max(gl.r,max(gl.g,gl.b))*max(nacht,.85+.75*dunkel),0.,1.));F=mix(mix(f,vec3(.86,.90,1.),bl),dst,hz);
#endif
}`;
const FSL=`#version 300 es
precision highp float;out vec4 aus;uniform float saum;
#ifdef BODEN
in vec2 X;in vec3 Mu;in vec4 Ad;in vec2 sf;uniform sampler2D tB,tM,tB2,tM2,tF;uniform vec3 p3,p10,dst,himmel,warm;uniform float nacht,schnee,nass,t,la;
void main(){if(dot(X,X)>1020100.)discard;vec2 a=(X+${W3S}.)/${2*W3S}.,a2=(X+${W3G}.)/${2*W3G}.,q=abs(X)/${W3S}.;a.y=1.-a.y;a2.y=1.-a2.y;float f=1.-smoothstep(.90,.985,max(q.x,q.y));vec3 b=mix(texture(tB2,a2).rgb,texture(tB,a).rgb,f),m=mix(texture(tM2,a2).rgb,texture(tM,a).rgb,f);
float fr=0.;if(schnee>.2)fr=texture(tF,a).r*f;float s=max(schnee*(1.-m.r*.42),sf.x)*(1.-fr*.95)*(1.-m.b);b=mix(b,vec3(.93,.95,1.),s*(.80+.20*step(.35,s)));if(nass>0.)b*=1.-.38*nass*m.r*(1.-s);
vec3 c=b*Mu+Ad.rgb,gr=dst*(1.-Ad.a);float v=1.-max(0.,sf.y);
if(m.b>.01){float w=sin(X.x*.55+X.y*.23+t*1.1)+sin(X.x*-.31+X.y*.62-t*.9),fz=clamp(v*v*v+w*.025,0.,1.);c=mix(c,mix(mix(vec3(.07,.27,.36),p10,.35+.4*nacht),mix(p3,himmel,.45),.22+.62*fz)*Ad.a+gr,m.b);}
if(nass>0.)c=mix(c,mix(p3,himmel,.4)*Ad.a+gr,(.10+.55*v*v)*nass*m.r*(1.-s));
c+=warm*m.g*nacht*la*(b*1.1+.14)*1.10*Ad.a;aus=vec4(c,1.);
#elif defined(HAUS)
in vec2 U;flat in vec4 K;flat in float art;in vec3 C,Mu,P;in vec4 Ad;in float sn;uniform vec3 aug,himmel;uniform vec4 ziel;uniform float an,nacht,dunkel,nahD;
float h1(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec2 fc=floor(gl_FragCoord.xy);float mu=fract((fc.x+fc.y*2.)*.25)+.125,na=distance(aug,P)/nahD;if(na<1.&&smoothstep(.50,1.,na)<mu)discard;
if(ziel.w>.02){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;if(zt/zd<.94&&(1.-smoothstep(.13,.23,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w>mu)discard;}
vec3 b=C,gl=vec3(0.);
if(art>=1.&&art<=4.){float s=K.z,cw=K.w*.1;vec2 q=fract(U),z=floor(U),fw=fwidth(U)+1e-5;float ww=art==1.?1.15:art==2.?1.55:art==3.?cw*.80:cw*.62,hw=min(.42,.5*ww/cw),hh=art==1.?.23:art==2.?.25:art==3.?.38:.12;vec2 d=abs(q-vec2(.5,art==4.?.74:.55))-vec2(hw,hh);float m=clamp(.5-d.x/fw.x,0.,1.)*clamp(.5-d.y/fw.y,0.,1.),l=clamp(max(fw.x,fw.y)*1.7-.35,0.,1.),ok=step(0.,U.y)*step(U.y,s);if(art==4.)ok*=step(s-1.,U.y);m=mix(m,4.*hw*hh,l)*ok;
b=mix(b,mix(vec3(.20,.25,.35),himmel,art==3.?.50:.26),m*(art==3.?.92:.86));float an1=art==3.?.40:art==4.?.16:art==2.?.44:.50,e=h1(vec3(z,K.y+K.x*7.)),lit=mix(step(e,an1*an),an1*an,l);gl=(fract(e*31.)>.86?vec3(.86,.92,1.):vec3(1.,.80,.47))*m*lit*(.62+.38*fract(e*97.));}
else if(art==12.)b=mix(vec3(.10,.16,.32),himmel,.18);
b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));vec3 c=b*Mu+Ad.rgb;float g=max(gl.r,max(gl.g,gl.b));if(g>0.)c=mix(c,gl*1.02*Ad.a+Ad.rgb*(1.-Ad.a),clamp(g*max(nacht,.10+.75*dunkel),0.,1.));aus=vec4(c,1.);
#else
in vec3 F;
void main(){aus=vec4(F,1.);
#endif
if(saum>0.)aus*=smoothstep(0.,1.,gl_FragCoord.y/saum);}`;
/* Lichtscheine, Rauch, Wasser: Quadrate zum Betrachter; Art 0 leuchtet, 1 Rauch, 2 dunkler Fleck am Boden, 3 Lichtkegel am Boden */
const VSP=`#version 300 es
precision highp float;layout(location=0)in vec2 e;layout(location=1)in vec4 a;layout(location=2)in vec4 b;layout(location=3)in vec4 f;uniform mat4 VP;uniform vec3 re,ho;out vec2 q;out vec4 F;flat out float ar;void main(){q=e;F=f;ar=b.w;vec3 p=a.xyz;if(b.w<1.5)p+=(re*e.x+ho*e.y)*a.w;else{float s=sin(b.x),o=cos(b.x);vec2 r=e*vec2(a.w,b.y);p.xy+=vec2(r.x*o-r.y*s,r.x*s+r.y*o);p.z+=b.z*e.x*a.w;}gl_Position=VP*vec4(p,1.);}`,FSP=`#version 300 es
precision highp float;in vec2 q;in vec4 F;flat in float ar;uniform float saum;out vec4 aus;void main(){float r=length(q),a;if(ar<.5)a=exp(-r*r*5.)-.0067;else if(ar<1.5)a=smoothstep(1.,.25,r);else if(ar<2.5)a=smoothstep(1.,.45,max(abs(q.x),abs(q.y)))*.9;else{float x=q.x*.5+.5;a=smoothstep(0.,.12,x)*pow(1.-x,1.3)*smoothstep(1.,.2,abs(q.y)/(.25+.75*x))*1.2;}a=clamp(a*F.a,0.,1.);if(saum>0.)a*=smoothstep(0.,1.,gl_FragCoord.y/saum);aus=vec4(F.rgb*a,ar<.5||ar>2.5?0.:a);}`;
const mal4=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o};
/* Zufall je Zelle */
const z3=(a,b,s=0)=>{let h=Math.imul(Math.round(a*10)|0,374761393)^Math.imul(Math.round(b*10)|0,668265263)^Math.imul(s+11,1442695041);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return(h>>>0)/4294967296};
/* Vieleck in Dreiecke (Ohren abschneiden), P: [[x,y],…] gegen den Uhrzeigersinn */
const ohren=P=>{const I=P.map((_,i)=>i),T=[],kr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let w=0;while(I.length>3&&w++<400){let gut=false;for(let i=0;i<I.length;i++){const a=P[I[(i+I.length-1)%I.length]],b=P[I[i]],c=P[I[(i+1)%I.length]];if(kr(a,b,c)<=1e-6)continue;let frei=true;for(const j of I){const p=P[j];if(p===a||p===b||p===c)continue;if(kr(a,b,p)>=0&&kr(b,c,p)>=0&&kr(c,a,p)>=0){frei=false;break}}if(!frei)continue;T.push([a,b,c]);I.splice(i,1);gut=true;break}if(!gut)break}if(I.length>=3)for(let i=1;i+1<I.length;i++)T.push([P[I[0]],P[I[i]],P[I[i+1]]]);return T};
const inP=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
/* Umriss (in der Achse des Hauses) in höchstens vier Rechtecke teilen, das größte zuerst: daraus werden Haupthaus und Anbauten mit eigenem Dach */
const rechtecke=(P,A)=>{const eins=v=>{v=v.slice().sort((a,b)=>a-b);const o=[];for(const x of v)if(!o.length||x-o[o.length-1]>.9)o.push(x);return o},X=eins(P.map(p=>p[0])),Y=eins(P.map(p=>p[1])),nx=X.length-1,ny=Y.length-1;if(nx<1||ny<1||nx*ny>220)return null;const B=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)B.push(inP(P,(X[i]+X[i+1])/2,(Y[j]+Y[j+1])/2)?1:0);const R=[];let s=0;for(let q=0;q<4;q++){let b=null;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){if(B[j*nx+i]!==1)continue;let br=nx;for(let l=j;l<ny;l++){let k=i;while(k<br&&B[l*nx+k]===1)k++;br=k;if(br<=i)break;const w=X[br]-X[i],h=Y[l+1]-Y[j],a=w*h*(Math.min(w,h)<2.2?.3:1);if(!b||a>b[4])b=[X[i],X[br],Y[j],Y[l+1],a,i,br,j,l]}}if(!b||(b[1]-b[0])*(b[3]-b[2])<(q?9:4)||Math.min(b[1]-b[0],b[3]-b[2])<1.6)break;for(let l=b[7];l<=b[8];l++)for(let k=b[5];k<b[6];k++)B[l*nx+k]=2;s+=(b[1]-b[0])*(b[3]-b[2]);R.push(b.slice(0,4))}return R.length&&s>A*.80&&s<A*1.25?R:null};
/* Blickfeld der leichten Fassung: was näher als SEKNAH Meter am Ort liegt, wird immer gezeichnet, alles andere nach Zwölfteln des Kreises */
const SEKNAH=170,sektor=(x,y)=>Math.floor(((Math.atan2(x,y)/6.283185+1)%1)*12)%12;
class Welt3{
 constructor(D,klima,leicht){this.D=D;this.leicht=!!leicht;this.kl=klima;this.sai=klima.sai;this.w=klima.sai<0?Math.min(1,-klima.sai*1.4):0;this.lampen=[];this.rauch=[];this.rot=[];this.hoehen();this.tunnel()}
 /* in Schritten bauen (Generator): dazwischen kann die App auf Berührungen reagieren */
 *bauen(){yield*this.male();yield;yield*this.haeuser();yield;this.baeume();yield;yield*this.gelaende()}
 hoehen(){const D=this.D,n=D.NG,d=D.DG,g=D.hg,m=(n-1)/2,R=D.ringe,S=D.NS,f=D.fh;this.H=(x,y)=>{const r=Math.hypot(x,y);if(r<W3G-40&&Math.abs(x)<m*d-1&&Math.abs(y)<m*d-1){const a=x/d+m,b=y/d+m,i=a|0,j=b|0,u=a-i,v=b-j,o=j*n+i;return((g[o]*(1-u)+g[o+1]*u)*(1-v)+(g[o+n]*(1-u)+g[o+n+1]*u)*v)/10}let k=0;while(k<R.length-2&&r>R[k+1])k++;const t=Math.max(0,Math.min(1,(r-R[k])/(R[k+1]-R[k]))),w=((Math.atan2(x,y)/6.283185+1)%1)*S,i=w|0,u=w-i,j=(i+1)%S;return(f[k*S+i]*(1-u)+f[k*S+j]*u)*(1-t)+(f[(k+1)*S+i]*(1-u)+f[(k+1)*S+j]*u)*t}}
 /* Tunnelmünder: Ende eines Tunnels, das an eine oberirdische Straße anschließt. x, y, Richtung in den Tunnel, halbe Breite, Länge der Rampe */
 tunnel(){const D=this.D,K=new Map(),key=(x,y)=>Math.round(x/8)+"/"+Math.round(y/8),A=new Map();this.portale=[];if(!D.TU||!D.TU.length)return;for(const s of D.S)if(s[0]<=4)for(let i=0;i<s[5].length;i+=2){const k=key(s[5][i],s[5][i+1]),e=i===0||i===s[5].length-2;K.set(k,(K.get(k)||0)+1);if(e)(A.get(k)||A.set(k,[]).get(k)).push([s,i===0])}
  /* Ende einer Linie: Richtung über die ersten 14 m, und ob das Stück gerade ist und keine Kreuzung hat */
  const stueck=(p,vor)=>{const n=p.length,o=vor?0:n-2,x=p[o]/10,y=p[o+1]/10;let r=0,a=x,b=y,frei=1;const Z=[];for(let i=vor?2:n-4;i>=0&&i<n&&r<14;i+=vor?2:-2){const u=p[i]/10,v=p[i+1]/10,l=Math.hypot(u-a,v-b);if(r+l>14){const f=(14-r)/l;a+=(u-a)*f;b+=(v-b)*f;r=14;break}r+=l;a=u;b=v;Z.push([u,v]);if(r<13.5&&(K.get(key(p[i],p[i+1]))||0)>1)frei=0}const w=Math.atan2(b-y,a-x);for(const z of Z)if(Math.abs(-(z[0]-x)*Math.sin(w)+(z[1]-y)*Math.cos(w))>1.1)frei=0;return{x,y,w,r,frei}};
  for(const s of D.TU){const p=s[5],n=p.length;for(const vor of[true,false]){const o=vor?0:n-2,k=key(p[o],p[o+1]);if(Math.hypot(p[o],p[o+1])>9500||!K.has(k))continue;const t=stueck(p,vor),V=(A.get(k)||[]).filter(q=>q[0][0]===s[0]||Math.abs(q[0][1]-s[1])<30);let w=t.w,aus=0;if(K.get(k)===1&&V.length===1){const u=stueck(V[0][0][5],V[0][1]);if(u.r>13.9&&u.frei&&Math.cos(u.w-t.w)<-.7){aus=1;w=u.w+3.141593}}if(!aus&&t.r<5)continue;
   const b=s[1]/20+.7,q=this.portale.find(q=>q.aus===aus&&Math.hypot(q.x-t.x,q.y-t.y)<9&&Math.cos(q.w-w)>.9);if(q){const d=(t.x-q.x)*-Math.sin(q.w)+(t.y-q.y)*Math.cos(q.w);q.li=Math.max(q.li,d+b);q.re=Math.max(q.re,-d+b);q.O.push([t.x,t.y]);continue}this.portale.push({x:t.x,y:t.y,w,li:b,re:b,l:14,aus,O:[[t.x,t.y]]})}}
  /* a0: Anfang der Rampe entlang der Richtung */for(const p of this.portale)p.a0=p.aus?-p.l:0}
 farbe(k,h=0){const w=this.w,A=k===2?ACKER[h%7]:k===16?[[112,160,86],[108,136,86]]:BODEN[k]||BODEN[0];let c=mix(A[0],A[1],w);if(this.kl.trok&&k!==4&&k!==9&&k!==10)c=mix(c,k===1?[128,122,76]:[214,184,134],this.kl.trok*(k===1?.5:.80));return c}
 /* Karte von oben malen: Farbe, dazu Maske (Rot Straße, Grün Laternenlicht, Blau Wasser) in zwei Auflösungen */
 *male(){const D=this.D,mk=n=>{const c=document.createElement("canvas");c.width=c.height=n;return c},T=this;this.dicht=0;let fl=0;for(const h of D.H)if(Math.hypot(h[5],h[6])<3000)fl+=h[8]*h[9]/100;this.dicht=fl/(Math.PI*9e4);
  const eine=(S,n,fein)=>{const cv=mk(n),c=cv.getContext("2d"),k=n/(2*S),X=x=>(x+S)*k,Y=y=>(S-y)*k,weg=(p,q=1)=>{c.beginPath();for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]/q),Y(p[i+1]/q)):c.moveTo(X(p[i]/q),Y(p[i+1]/q))};
   c.fillStyle=css(T.farbe(T.dicht>.12?8:0));c.fillRect(0,0,n,n);
   for(const f of D.F){const q=f[1],h=Math.floor(z3(q[0],q[1])*97);c.beginPath();for(let r=1;r<f.length;r++){const p=f[r];for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]),Y(p[i+1])):c.moveTo(X(p[i]),Y(p[i+1]));c.closePath()}let F=T.farbe(f[0],h);if(f[0]===3)F=mix(F,[150,168,88],(h%5)/14);c.fillStyle=css(F);c.fill("evenodd");
    if((f[0]===2||f[0]===15||f[0]===16)&&q.length>5){let b=0,w=0;for(let i=0;i+3<q.length;i+=2){const l=Math.hypot(q[i+2]-q[i],q[i+3]-q[i+1]);if(l>b){b=l;w=Math.atan2(q[i+3]-q[i+1],q[i+2]-q[i])}}let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i<q.length;i+=2){x0=Math.min(x0,q[i]);x1=Math.max(x1,q[i]);y0=Math.min(y0,q[i+1]);y1=Math.max(y1,q[i+1])}if(x1>-S&&x0<S&&y1>-S&&y0<S){c.save();c.clip("evenodd");c.translate(X((x0+x1)/2),Y((y0+y1)/2));c.rotate(-w);const l=Math.hypot(x1-x0,y1-y0)*k*.6,s=(f[0]===16?5:f[0]===15?4:7)*k;c.strokeStyle=f[0]===16?"rgba(255,255,255,.10)":"rgba(60,44,20,.13)";c.lineWidth=s*.42;c.beginPath();for(let y=-l;y<l;y+=s){c.moveTo(-l,y);c.lineTo(l,y)}c.stroke();c.restore()}}}
   /* leichte Flecken, damit Wiesen nicht wie Plastik aussehen */
   const no=T.nop||(T.nop=(()=>{const q=mk(256),g=q.getContext("2d"),im=g.createImageData(256,256);for(let i=0;i<65536;i++){const v=NOI[i];im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v>.5?255:0;im.data[i*4+3]=Math.abs(v-.5)*250}g.putImageData(im,0,0);return q})());c.save();c.globalAlpha=.30;c.fillStyle=c.createPattern(no,"repeat");c.scale(fein?2.2:1,fein?2.2:1);c.fillRect(0,0,n,n);c.restore();
   for(const w of D.W){c.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]),Y(p[i+1])):c.moveTo(X(p[i]),Y(p[i+1]));c.closePath()}c.fillStyle=w[0]?"rgb(96,190,214)":css(mix([92,136,158],[84,120,142],T.w));c.fill("evenodd");if(!w[0]&&fein){c.strokeStyle="rgba(190,178,140,.45)";c.lineWidth=1.6*k;c.stroke()}}
   /* Höfe und Vorplätze neben den Häusern */
   if(fein)for(const h of D.H){if(!h[10])continue;const x=h[5]/10,y=h[6]/10;if(Math.abs(x)>S+20||Math.abs(y)>S+20)continue;const a=h[0],w=h[8]/10,d=h[9]/10,q=h[2]/100;if(a>2&&a!==10||T.dicht>.32)continue;c.save();c.translate(X(x),Y(y));c.rotate(-h[7]/1000);const s=q<.5?1:-1;c.fillStyle=a===2?"rgba(158,154,146,.85)":q%.2<.12?"rgba(190,176,152,.80)":"rgba(168,164,156,.7)";c.fillRect(-w*.32*k,s>0?d*.42*k:-(d*.42+4.5)*k,w*(.38+q*.3)*k,4.5*k);c.restore()}
   c.lineCap="round";c.lineJoin="round";const ST=D.S.slice().sort((a,b)=>b[0]-a[0]),stadt=T.dicht>.10;const zieh=(s,b,f,dash)=>{weg(s[5],10);c.lineWidth=Math.max(b*k,.7);c.strokeStyle=f;c.setLineDash(dash||[]);c.stroke()};
   for(const s of ST)if(s[0]>=5&&s[0]<7)zieh(s,s[1]/10,s[0]===5?"rgba(172,150,116,.85)":"rgba(196,182,152,.9)");
   for(const s of ST)if(s[0]===7){zieh(s,s[1]/10+.6,"rgb(126,116,106)");if(fein){for(const d of[.75,-.75]){c.save();c.beginPath();const p=s[5];for(let i=0;i<p.length;i+=2){const a=Math.max(0,i-2),b=Math.min(p.length-2,i+2),l=Math.hypot(p[b]-p[a],p[b+1]-p[a+1])||1,x=p[i]/10-(p[b+1]-p[a+1])/l*d,y=p[i+1]/10+(p[b]-p[a])/l*d;i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y))}c.lineWidth=.28*k;c.strokeStyle="rgb(74,72,76)";c.stroke();c.restore()}}}
   if(!(fein&&!T.leicht)){for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10+(s[0]===4?.5:s[0]<=0?1.4:stadt||s[0]===3?2.6:1),s[0]===0||!stadt&&s[0]<3?"rgb(150,152,140)":s[0]===4?"rgb(150,150,146)":window.__stil===1?"rgb(150,148,143)":"rgb(182,180,172)");
   for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10+.42,s[0]===4?"rgb(150,148,142)":"rgb(206,204,198)");for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10,s[0]===4?"rgb(132,133,134)":s[0]===3?"rgb(112,115,120)":"rgb(98,102,109)");
   }if(fein&&T.leicht){c.lineCap="butt";for(const s of ST)if(s[0]<=2&&!s[2])zieh(s,s[0]<2?.20:.15,"rgba(240,240,236,.92)",[3*k,s[0]<2?4.5*k:5*k]);for(const s of ST)if(s[0]===0)zieh(s,.2,"rgba(240,240,236,.9)",[5*k,7*k]);c.setLineDash([]);c.lineCap="round"}
   for(const p of this.portale){if(Math.abs(p.x)>S+20||Math.abs(p.y)>S+20)continue;c.save();c.translate(X(p.x),Y(p.y));c.rotate(-p.w);c.translate(p.a0*k,0);const g=c.createLinearGradient(0,0,p.l*k,0);g.addColorStop(0,"rgba(84,88,96,.0)");g.addColorStop(.18,"rgba(70,74,82,.9)");g.addColorStop(.62,"rgb(20,22,28)");g.addColorStop(1,"rgb(5,6,9)");c.fillStyle=g;c.fillRect(0,-p.li*k,p.l*k,(p.li+p.re)*k);c.restore()}
   /* weicher Schatten am Fuß der Häuser */
   c.save();c.shadowColor="rgba(16,20,34,.62)";c.shadowBlur=(fein?3.4:4)*k;c.fillStyle="rgb(96,94,92)";for(const h of D.H){const p=h[11],x=h[5]/10,y=h[6]/10;if(Math.abs(x)>S+30||Math.abs(y)>S+30)continue;c.beginPath();for(let i=0;i<p.length;i+=2)i?c.lineTo(X(x+p[i]/10),Y(y+p[i+1]/10)):c.moveTo(X(x+p[i]/10),Y(y+p[i+1]/10));c.closePath();c.fill();c.save();c.shadowColor="transparent";c.fillStyle="rgb(172,168,158)";c.fill();c.restore()}c.restore();
   /* Maske */
   const mv=mk(n>>1),m=mv.getContext("2d"),q=k/2,X2=x=>(x+S)*q,Y2=y=>(S-y)*q;m.fillStyle="#000";m.fillRect(0,0,n,n);m.globalCompositeOperation="lighter";m.lineCap=m.lineJoin="round";
   m.fillStyle="rgb(0,0,255)";for(const w of D.W){m.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?m.lineTo(X2(p[i]),Y2(p[i+1])):m.moveTo(X2(p[i]),Y2(p[i+1]));m.closePath()}m.fill("evenodd")}
   for(const s of ST)if(s[0]<=4){m.beginPath();const p=s[5];for(let i=0;i<p.length;i+=2)i?m.lineTo(X2(p[i]/10),Y2(p[i+1]/10)):m.moveTo(X2(p[i]/10),Y2(p[i+1]/10));m.lineWidth=s[1]/10*q;m.globalCompositeOperation="source-over";m.strokeStyle="rgb(255,0,0)";m.stroke();m.globalCompositeOperation="lighter"}
   return{cv,mv,X2,Y2,q,m}};
  /* Laternen entlang der Straßen, wo Häuser stehen */
  const HG={};for(const h of D.H)for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)HG[(Math.round(h[5]/450)+a)+","+(Math.round(h[6]/450)+b)]=1;this.beimHaus=(x,y)=>HG[Math.round(x/45)+","+Math.round(y/45)];
  D.S.forEach((s,nr)=>{if(s[0]>3)return;const p=s[5];let r=12+(nr*13)%17,sd=nr%2?1:-1;for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);while(r<l){const x=ax+dx*r/l,y=ay+dy*r/l,o=s[1]/20+1;r+=34;sd=-sd;if(Math.hypot(x,y)<900&&this.beimHaus(x,y))this.lampen.push([x-dy/l*o*sd,y+dx/l*o*sd,Math.atan2(dy*0+ -dx*sd,dy*sd)+0,x,y])}r-=l}});
  yield;this.g1=eine(W3S,this.leicht?1536:2560,1);yield;this.g2=eine(W3G,this.leicht?1024:2048,0);yield;for(const G of[this.g1,this.g2]){const m=G.m;for(const l of this.lampen){const x=G.X2(l[0]*.7+l[3]*.3),y=G.Y2(l[1]*.7+l[4]*.3),r=13*G.q;if(x<-r||y<-r||x>1024+r||y>1024+r)continue;const g=m.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"rgb(0,210,0)");g.addColorStop(.4,"rgb(0,88,0)");g.addColorStop(1,"rgb(0,0,0)");m.fillStyle=g;m.fillRect(x-r,y-r,2*r,2*r)}}
  if(!this.leicht){/* Abstand zum Straßenrand (R), zum Wegrand (G), Gehsteig ja/nein (B) und zur Mittellinie (A): daraus werden im Bild scharfe Kanten */
   const n=this.wegN=1536,k=n/(2*W3S),Z=new Uint8Array(n*n*4),stadt=this.dicht>.10,DR=new Float32Array(n*n).fill(4),DM=new Float32Array(n*n).fill(9);for(let i=0;i<n*n;i++){Z[i*4]=Z[i*4+1]=255;Z[i*4+3]=255}let z=0;
   for(const s of D.S){if(s[0]>4||s[3]===2)continue;if(!(++z%60))yield;const p=s[5],hw=s[1]/20,ge=stadt||s[0]===3?s[0]===0?0:255:0,mit=s[0]<=2&&!s[2],R=hw+4;let lang=0;for(let i=0;i+3<p.length;i+=2)lang+=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1])/10;let l0=0;
    for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);if(l<.01)continue;const x0=Math.max(0,Math.floor((Math.min(ax,ax+dx)-R+W3S)*k)),x1=Math.min(n-1,Math.ceil((Math.max(ax,ax+dx)+R+W3S)*k)),y0=Math.max(0,Math.floor((Math.min(ay,ay+dy)-R+W3S)*k)),y1=Math.min(n-1,Math.ceil((Math.max(ay,ay+dy)+R+W3S)*k));
     for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=(x+.5)/k-W3S-ax,py=(y+.5)/k-W3S-ay,t0=(px*dx+py*dy)/(l*l),t=t0<0?0:t0>1?1:t0,q=Math.hypot(px-dx*t,py-dy*t)-hw;if(q>=4)continue;const o=y*n+x;if(s[0]===4){const v=Math.max(0,Math.round((q/8+.5)*255));if(v<Z[o*4+1])Z[o*4+1]=v}else{if(q<DR[o]){DR[o]=q;Z[o*4]=Math.max(0,Math.round((q/8+.5)*255));Z[o*4+2]=ge}
       if(mit){const c=(px*dy-py*dx)/l,a=l0+t0*l,an=t0>-.02&&t0<1.02&&a>7&&a<lang-7&&a%9<3.6;if(Math.abs(c)<2&&Math.abs(c)<DM[o]){DM[o]=Math.abs(c);Z[o*4+3]=an?Math.round((c/8+.5)*255):255}}}}l0+=l}}this.wege=Z}
  /* Klassenraster für Bäume: 4,25 m je Punkt */
  const N=512,kv=mk(N),g=kv.getContext("2d",{willReadFrequently:true}),k=N/(2*W3G),X=x=>(x+W3G)*k,Y=y=>(W3G-y)*k;g.fillStyle="rgb("+(this.dicht>.12?80:0)+",0,0)";g.fillRect(0,0,N,N);for(const f of D.F){g.beginPath();for(let r=1;r<f.length;r++){const p=f[r];for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]),Y(p[i+1])):g.moveTo(X(p[i]),Y(p[i+1]));g.closePath()}g.fillStyle="rgb("+f[0]*10+",0,0)";g.fill("evenodd")}g.fillStyle="rgb(40,0,0)";for(const w of D.W){g.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]),Y(p[i+1])):g.moveTo(X(p[i]),Y(p[i+1]));g.closePath()}g.fill("evenodd")}g.lineCap="round";for(const s of D.S){const p=s[5];g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]/10),Y(p[i+1]/10)):g.moveTo(X(p[i]/10),Y(p[i+1]/10));g.lineWidth=Math.max(1,(s[1]/10+3)*k);g.strokeStyle="rgb(210,0,0)";g.stroke()}
  g.fillStyle="rgb(220,0,0)";for(const h of D.H){const p=h[11],x=h[5]/10,y=h[6]/10;g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(X(x+p[i]/10),Y(y+p[i+1]/10)):g.moveTo(X(x+p[i]/10),Y(y+p[i+1]/10));g.closePath();g.fill()}
  const kd=g.getImageData(0,0,N,N).data;this.klasse=(x,y)=>{const a=X(x)|0,b=Y(y)|0;return a<0||b<0||a>=N||b>=N?0:kd[(b*N+a)*4]}}
}
const NEIG={mittel:.78,frank:.72,brit:.72,nord:.80,island:.62,ost:.70,medi:.40,latein:.38,afrika:.34,austral:.42,amerika:.55,japan:.48,china:.45,tropen:.55,orient:.34,indien:.34};
Welt3.prototype.haeuser=function*(){const D=this.D,S=STIL[D.r]||STIL.mittel,n=this.nh=new Netz(90000),nei=NEIG[D.r]||.6,T=this,sued=D.la<0?1:-1;this.tueren=[];/* Grundrisse genau so, wie die Häuser gezeichnet werden: damit hält der Verkehr Abstand */this.fuss=[];const fu=(P,z0,t)=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of P){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1])}if(z0<T.H((a+c)/2,(b+d)/2)+3.4)T.fuss.push({P,a,b,c,d,t});else T.hoch3.push({P,a,b,c,d,t})};this.hoch3=[];
 const dreh=(cx,cy,r)=>{const c=Math.cos(r),s=Math.sin(r);return(x,y,z)=>[cx+x*c-y*s,cy+x*s+y*c,z]};
 const wand=(A,B,zb,z0,z1,F,art,seed,cw,tuer)=>{const l=Math.hypot(B[0]-A[0],B[1]-A[1]);if(l<.3)return;const H=z1-zb,st=Math.max(1,Math.round(H/3)),nf=Math.max(1,Math.floor(l/cw)),un=zb-3,vu=(un-zb)/H*st;if(z0>zb){n.v([A[0],A[1],z0],[B[0],B[1],z0],[B[0],B[1],z1],[A[0],A[1],z1],F,l<2.4?0:art,[0,seed,st,Math.min(255,l/nf*10)],[[0,(z0-zb)/H*st],[nf,(z0-zb)/H*st],[nf,st],[0,st]]);return}n.v([A[0],A[1],un],[B[0],B[1],un],[B[0],B[1],z1],[A[0],A[1],z1],F,l<2.4?0:art,[tuer?nf:0,seed,st,Math.min(255,l/nf*10)],[[0,vu],[nf,vu],[nf,st],[0,st]])};
 /* Haus auf einem Rechteck (halbe Länge X, halbe Breite Y, First entlang x) */
 const giebel=(Q,X,Y,zb,H,F,G,walm,seed,art,o)=>{const rh=Math.min(Y*nei,o.max||6.5),z1=zb+H,e=o.klein?.25:.55,he=z1-e*rh/Y,C=[Q(-X,-Y),Q(X,-Y),Q(X,Y),Q(-X,Y)];fu(C,zb,z1+rh);for(let i=0;i<4;i++)wand(C[i],C[(i+1)%4],zb,zb,z1,F,art,seed,3.1,i===o.tuer);
  const wi=walm?Math.min(X*.9,Y):0,g=walm?e:e*.7,E=[Q(-X-g,-Y-e,he),Q(X+g,-Y-e,he),Q(X+g,Y+e,he),Q(-X-g,Y+e,he)],zf=z1+rh,R1=Q(-X-(walm?0:g)+wi,0,zf),R2=Q(X+(walm?0:g)-wi,0,zf),sl=Math.hypot(Y+e,rh+e*rh/Y),L=2*X;n.v(E[0],E[1],R2,R1,G,10,0,[[0,0],[L,0],[L,sl],[0,sl]]);n.v(E[2],E[3],R1,R2,G,10,0,[[0,0],[L,0],[L,sl],[0,sl]]);
  if(window.__stil===1&&!o.klein){const Rn=[150,152,156],ri=(A,B)=>{const l=Math.hypot(B[0]-A[0],B[1]-A[1])||1,e=[(B[0]-A[0])/l,(B[1]-A[1])/l],o2=[e[1]*.16,-e[0]*.16],z=he+.03,a=[A[0],A[1]],b=[B[0],B[1]],c=[b[0]+o2[0],b[1]+o2[1]],d=[a[0]+o2[0],a[1]+o2[1]];n.v([...a,z-.14],[...b,z-.14],[...c,z-.10],[...d,z-.10],Rn);n.v([...d,z-.12],[...c,z-.12],[...c,z+.02],[...d,z+.02],Rn);n.v([...d,z+.02],[...c,z+.02],[...b,z-.02],[...a,z-.02],[96,98,102]);};ri(E[0],E[1]);ri(E[2],E[3]);if(walm){ri(E[1],E[2]);ri(E[3],E[0])}for(const q of[[X-.12,-Y],[-X+.12,Y]]){const p=Q(q[0],q[1]+Math.sign(q[1])*.07);n.s(p[0],p[1],zb-1,z1-.05,.05,.05,5,Rn)}const f1=[G[0]*.86,G[1]*.86,G[2]*.86],a=[R1[0],R1[1],R1[2]+.10],b=[R2[0],R2[1],R2[2]+.10],w=Q(0,.16,0),w0=Q(0,0,0),q=[w[0]-w0[0],w[1]-w0[1]];n.v([a[0]-q[0],a[1]-q[1],zf-.06],[b[0]-q[0],b[1]-q[1],zf-.06],b,a,f1);n.v([b[0]+q[0],b[1]+q[1],zf-.06],[a[0]+q[0],a[1]+q[1],zf-.06],a,b,f1)}
  if(walm){n.d(E[1],E[2],R2,G,10,0,[[0,0],[2*Y,0],[Y,sl]]);n.d(E[3],E[0],R1,G,10,0,[[0,0],[2*Y,0],[Y,sl]])}else{n.d(Q(X,-Y,z1),Q(X,Y,z1),Q(X,0,zf),F);n.d(Q(-X,Y,z1),Q(-X,-Y,z1),Q(-X,0,zf),F);/* Unterseite am Rand */const f2=[G[0]*.7,G[1]*.7,G[2]*.7],dz=.22;for(const[a,b]of[[E[0],E[1]],[E[2],E[3]]])n.v([a[0],a[1],a[2]-dz],[b[0],b[1],b[2]-dz],b,a,f2)}return{zf,rh,z1}};
 /* leichte Fassung: die nächsten Häuser, nach Himmelsrichtung geordnet (this.hs: ab welcher Ecke welches Zwölftel anfängt) */
 let HH=D.H,sek=-1;if(this.leicht){const R=h=>Math.hypot(h[5],h[6]);HH=D.H.slice().sort((a,b)=>R(a)-R(b)).slice(0,2200);this.hs=[];const Z=h=>R(h)<SEKNAH*10?-1:sektor(h[5],h[6]);HH=HH.map((h,i)=>[Z(h),i,h]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>{q[2].sk=q[0];return q[2]})}
 let hnr=0;this.hr=[];const hzu=()=>{const q=this.hr[this.hr.length-1];if(q&&q.e<0)q.e=n.n};for(const h of HH){if(!(++hnr%350))yield;hzu();if(!this.leicht)this.hr.push({a:n.n,e:-1,x:h[5]/10,y:h[6]/10,r:Math.hypot(h[8],h[9])/20,h:h[3]/10+4,al:1});if(this.leicht)while(sek<h.sk){sek++;this.hs.push(n.n)}const[a,dach,z100,H10,h010,u,v,r1,w10,d10,nah]=h,x=u/10,y=v/10,ro=r1/1000,w=w10/10,d=d10/10,z=z100/100,rn=k=>{const q=Math.sin((z100+1)*12.9898+k*78.233+u*.013)*43758.5453;return q-Math.floor(q)},H0=h010/10,Ho=H10/10,seed=(()=>{let q=Math.floor(rn(3)*255);if(window.__stil===1&&Math.max(w,d)>19)while((q*.017+.3)%1>=.74)q=(q+7)%255;return q})();let P=[];for(let i=0;i<h[11].length;i+=2)P.push([x+h[11][i]/10,y+h[11][i+1]/10]);let ar=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];ar+=p[0]*q[1]-q[0]*p[1]}if(ar<0){P.reverse();ar=-ar}ar/=2;let zb=1e9,zt=-1e9;for(const p of P){const q=T.H(p[0],p[1]);zb=Math.min(zb,q);zt=Math.max(zt,q)}zb+=Math.min(1.2,(zt-zb)*.35);
  let F=a===5?TURM[Math.floor(z*7.99)]:a===6?HALLE[Math.floor(z*4.99)]:S[0][Math.floor((a===4?rn(3):z)*.999*S[0].length)],G=dach?S[1][Math.floor(rn(1)*.999*S[1].length)]:FLACHD[Math.floor(rn(2)*2.99)];const hl=.94+rn(8)*.1;F=[Math.min(255,F[0]*hl),Math.min(255,F[1]*hl),Math.min(255,F[2]*hl)];G=[G[0]*(.92+rn(9)*.16),G[1]*(.92+rn(9)*.16),G[2]*(.92+rn(9)*.16)];const hochteil=H0>24,art=a===5||hochteil?3:a===6?4:a===4?2:a===2||a===9||a===12||a===11?0:1,Q=dreh(x,y,ro);if(hochteil)F=TURM[Math.floor(z*7.99)];
  if(a===12){const r=Math.max(1.2,Math.min(w,d)/2);fu([[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]],zb,zb+Ho+2);n.s(x,y,zb-2,zb+Ho,r*1.1,r*.8,10,[206,202,196]);n.s(x,y,zb+Ho*.8,zb+Ho*.87,r*.92,r*.88,10,[186,62,52]);n.s(x,y,zb+Ho*.94,zb+Ho*1.005,r*.86,r*.84,10,[186,62,52]);T.rot.push([x,y,zb+Ho+1,z]);T.rauch.push([x,y,zb+Ho,2.2,1]);continue}
  if(a===3){const t=Math.min(11,d*.3);for(const[ax,ay,l,q]of[[0,d/2-t/2,w,0],[0,-d/2+t/2,w,0],[w/2-t/2,0,d-t,1],[-w/2+t/2,0,d-t,1]]){const c=Q(ax,ay);giebel(dreh(c[0],c[1],ro+(q?1.5708:0)),l/2,t/2,zb,Ho,F,S[1][Math.floor(rn(1)*2.99)],0,seed,1,{tuer:q?-1:0})}continue}
  if(a===11||a===7){const kl=ar<75,tw=a===11?Math.max(3.4,Math.min(8,d)):kl?2:Math.max(4,Math.min(7,d*.42)),th=a===11?Ho:kl?Ho+4:Math.max(15,Math.min(46,Ho*1.9+w*.34)),wf=mix(F,[255,252,244],.55),G2=S[1][0];let c=[x,y];if(a===7){giebel(Q,w/2,Math.max(2,d/2*(ar/(w*d)<.8?.72:1)),zb,Ho,wf,G2,0,seed,1,{tuer:3,max:9});c=Q(-w/2+tw*.35,0)}
   const q=dreh(c[0],c[1],ro),B=[[-tw/2,-tw/2],[tw/2,-tw/2],[tw/2,tw/2],[-tw/2,tw/2]].map(p=>q(p[0],p[1]));fu(B,zb,zb+th*1.4+4);for(let i=0;i<4;i++)n.v([B[i][0],B[i][1],zb-3],[B[(i+1)%4][0],B[(i+1)%4][1],zb-3],[B[(i+1)%4][0],B[(i+1)%4][1],zb+th],[B[i][0],B[i][1],zb+th],wf);for(let i=0;i<4;i++){const m=[(B[i][0]+B[(i+1)%4][0])/2,(B[i][1]+B[(i+1)%4][1])/2],e=[(B[(i+1)%4][0]-B[i][0])/tw,(B[(i+1)%4][1]-B[i][1])/tw],o=[e[1]*.06,-e[0]*.06];n.v([m[0]-e[0]*tw*.14+o[0],m[1]-e[1]*tw*.14+o[1],zb+th-tw*.75],[m[0]+e[0]*tw*.14+o[0],m[1]+e[1]*tw*.14+o[1],zb+th-tw*.75],[m[0]+e[0]*tw*.14+o[0],m[1]+e[1]*tw*.14+o[1],zb+th-tw*.2],[m[0]-e[0]*tw*.14+o[0],m[1]-e[1]*tw*.14+o[1],zb+th-tw*.2],[92,80,70])}
   const zw=D.r==="mittel"&&z100<55&&!kl,zz=zb+th;if(zw){const K=[84,142,128];let r0=tw*.72,zq=zz;for(const[r,dz]of[[.92,tw*.28],[.80,tw*.36],[.34,tw*.42],[.24,tw*.30]]){n.s(c[0],c[1],zq,zq+dz,r0,tw*r*.72,8,K);r0=tw*r*.72;zq+=dz}n.s(c[0],c[1],zq,zq+tw*1.1,r0,.01,8,K)}else{const f=D.r==="medi"||D.r==="latein"?.55:D.r==="brit"?.3:1.9;for(let i=0;i<4;i++){const A=B[i],C=B[(i+1)%4],s=1.12,m=p=>[c[0]+(p[0]-c[0])*s,c[1]+(p[1]-c[1])*s,zz];n.d(m(A),m(C),[c[0],c[1],zz+tw*f],G2,10,0,[[0,0],[tw,0],[tw/2,tw*f]])}}continue}
  if(a===8){fu(P,zb,zb+Ho*2.4+15);for(let i=0;i<P.length;i++)wand(P[i],P[(i+1)%P.length],zb,zb,zb+Ho,mix(F,[255,250,235],.4),1,seed,3.4,0);for(const t of ohren(P))n.d([...t[0],zb+Ho],[...t[1],zb+Ho],[...t[2],zb+Ho],[214,208,194]);const r=Math.max(3,Math.min(w,d)*.30);n.s(x,y,zb+Ho,zb+Ho+r*.3,r,r,12,[226,222,210]);for(let j=0;j<4;j++){const b=j/4*1.5708,b2=(j+1)/4*1.5708;n.s(x,y,zb+Ho+r*.3+Math.sin(b)*r,zb+Ho+r*.3+Math.sin(b2)*r,Math.cos(b)*r,Math.max(.01,Math.cos(b2)*r),12,[196,206,202])}for(const s of[-1,1]){const c=Q(s*w/2,d*.4),hh=Ho*2.4+10;n.s(c[0],c[1],zb-2,zb+hh,1.2,1,8,[238,232,216]);n.s(c[0],c[1],zb+hh*.78,zb+hh*.80,1.8,1.8,8,[220,212,194]);n.s(c[0],c[1],zb+hh,zb+hh+4.5,1.25,.01,8,[150,176,170])}continue}
  if(a===9){for(let k=0;k<2;k++){const s=1-k*.36,hh=Math.min(5,Ho*.55),z0=zb+k*hh*1.35;giebel(Q,w/2*s*.82,d/2*s*.82,z0,hh,[188,120,84],[88,60,58],1,seed,0,{max:3.4})}continue}
  if(H0>0||!dach||!nah&&dach===0){/* flach, mit niedriger Brüstung */const zo=zb+Ho,cw=a===5?(D.r==="amerika"&&z<.5?2.4:3.2):a===6?6.5:3,br=a===2?0:.5;fu(P,zb+H0,zo+(a===5&&Ho>70?Ho*.09:0)+2);for(let i=0;i<P.length;i++){wand(P[i],P[(i+1)%P.length],zb,H0>0?zb+H0:zb,zo+br,F,art,seed,cw,i===0&&a<3)}for(const t of ohren(P))n.d([...t[0],zo],[...t[1],zo],[...t[2],zo],G,11);
   if(ar>220&&nah){const m=Math.min(4,1+Math.floor(ar/700));for(let k=0;k<m;k++){const c=Q((rn(20+k)-.5)*w*.5,(rn(30+k)-.5)*d*.4),s=1.2+rn(40+k)*2;if(inP(P,c[0],c[1])){const q=dreh(c[0],c[1],ro),b=new Netz(36);b.k(-s,s,-s*.7,s*.7,0,1.3+rn(50+k)*1.2,[176,178,180]);for(let i=0;i<b.n;i+=3){const g=j=>{const o=(i+j)*8;return q(b.f[o],b.f[o+1],zo+b.f[o+2])};n.d(g(0),g(1),g(2),[182,184,186])}}}}
   if(a===5&&Ho>70){T.rot.push([x,y,zo+(Ho>150?Ho*.09:4),z]);if(Ho>150)n.s(x,y,zo,zo+Ho*.09,1.1,.3,5,[200,204,210])}if(a===2&&nah){/* Garagentor */const A=P[0],B=P[1],l=Math.hypot(B[0]-A[0],B[1]-A[1]),e=[(B[0]-A[0])/l,(B[1]-A[1])/l],o=[e[1]*.05,-e[0]*.05];if(l>2.8&&l<9){const g=s=>[A[0]+e[0]*l*s+o[0],A[1]+e[1]*l*s+o[1]],p=g(.5-1.25/l),q=g(.5+1.25/l);n.v([...p,zb],[...q,zb],[...q,zb+2.1],[...p,zb+2.1],[212,214,214])}}continue}
  /* Haus mit Dach: Umriss in Rechtecke, jedes mit eigenem First */
  let R=null;if(nah&&P.length>=4&&P.length<26){const c=Math.cos(-ro),s=Math.sin(-ro),L=P.map(p=>[(p[0]-x)*c-(p[1]-y)*s,(p[0]-x)*s+(p[1]-y)*c]);R=rechtecke(L,ar)}if(!R)R=[[-w/2,w/2,-d/2,d/2]];const M=R[0],mw=M[1]-M[0],md=M[3]-M[2],quer=mw<md;let gr=null;
  R.forEach((q,i)=>{let[x0,x1,y0,y1]=q,laengs=x1-x0>=y1-y0,hh=Ho,fl=false;if(i){const A=(x1-x0)*(y1-y0);if(A<34){hh=Math.min(Ho,2.8);fl=rn(60+i)<.45}const ti=Math.min(5,(quer?mw:md)/2);if(Math.abs(y1-M[2])<1){y1+=ti;laengs=quer?laengs:false}else if(Math.abs(y0-M[3])<1){y0-=ti;laengs=quer?laengs:false}else if(Math.abs(x1-M[0])<1){x1+=ti;laengs=quer?true:laengs}else if(Math.abs(x0-M[1])<1){x0-=ti;laengs=quer?true:laengs}}
   const c=Q((x0+x1)/2,(y0+y1)/2),X=(laengs?x1-x0:y1-y0)/2,Y=(laengs?y1-y0:x1-x0)/2,q2=dreh(c[0],c[1],ro+(laengs?0:1.5708));if(fl){const C=[q2(-X,-Y),q2(X,-Y),q2(X,Y),q2(-X,Y)];fu(C,zb,zb+hh);for(let k=0;k<4;k++)wand(C[k],C[(k+1)%4],zb,zb,zb+hh+.2,F,1,seed,3.1,0);n.v([...C[0].slice(0,2),zb+hh],[...C[1].slice(0,2),zb+hh],[...C[2].slice(0,2),zb+hh],[...C[3].slice(0,2),zb+hh],FLACHD[1],11);return}
   const g=giebel(q2,X,Y,zb,hh,F,G,dach===2,seed,a===2?0:a===4?2:1,{tuer:i?-1:seed%4,klein:a===2,max:a===4||a===6?4.5:6.2});if(!i)gr={q2,X,Y,g,rr:ro+(laengs?0:1.5708)}});
  if(!nah||a===2)continue;const{q2,X,Y,g,rr}=gr,kx=X*(.25+rn(12)*.3);if(a<2||a===10){const k=[[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]].map(p=>q2(kx+p[0],Y*.18+p[1])),z0=g.z1+g.rh*.5,z1=g.zf+.8;for(let i=0;i<4;i++)n.v([...k[i].slice(0,2),z0],[...k[(i+1)%4].slice(0,2),z0],[...k[(i+1)%4].slice(0,2),z1],[...k[i].slice(0,2),z1],[158,120,104]);n.v([...k[0].slice(0,2),z1],[...k[1].slice(0,2),z1],[...k[2].slice(0,2),z1],[...k[3].slice(0,2),z1],[70,64,62]);if(rn(14)<.45&&Math.hypot(x,y)<330)T.rauch.push([...q2(kx,Y*.18,z1),.9,0])}
  if(window.__stil===1&&(a<2||a===10)&&Math.hypot(x,y)<420){const FR=[232,230,224],HO=[[122,84,54],[96,64,42],[150,146,140]][Math.floor(rn(71)*2.99)],B=(x0,x1,y0,y1,z0,z1,F2,A2=0,K2)=>{const p=[q2(x0,y0),q2(x1,y0),q2(x1,y1),q2(x0,y1)].map(q=>[q[0],q[1]]);for(let i=0;i<4;i++)n.v([...p[i],z0],[...p[(i+1)%4],z0],[...p[(i+1)%4],z1],[...p[i],z1],F2,A2,K2);n.v([...p[0],z1],[...p[1],z1],[...p[2],z1],[...p[3],z1],F2);n.v([...p[3],z0],[...p[2],z0],[...p[1],z0],[...p[0],z0],F2)};
   const dz=q=>g.z1+g.rh*(1-Math.abs(q)/Y);
   /* Balkon mit Holzgeländer an der Längsseite */if(rn(72)<.36&&Ho>4.8&&X>4){const s=rn(73)<.5?1:-1,l=Math.min(X*.7,2.2+rn(74)*1.6),c0=(rn(75)-.5)*(X-l),z0=zb+Math.max(2.75,Ho/Math.max(2,Math.round(Ho/3))-.15),y0=s>0?Y:-Y-1.25,y1=s>0?Y+1.25:-Y,ya=s>0?y1:y0;B(c0-l,c0+l,y0,y1,z0,z0+.18,[176,172,164]);for(const zz of[.35,.62,.89])B(c0-l,c0+l,ya-.03,ya+.03,z0+zz,z0+zz+.19,HO);for(const e of[-l,l])for(const zz of[.35,.62,.89])B(c0+e-.03,c0+e+.03,y0,y1,z0+zz,z0+zz+.19,HO);B(c0-l,c0+l,ya-.05,ya+.05,z0+1.12,z0+1.19,HO)}
   /* Gauben */if(dach===1&&rn(76)<.34&&Y>3.6&&g.rh>2.4&&X>4.5){const m=X>9?2:1,s=rn(77)<.5?1:-1;for(let i=0;i<m;i++){const cx2=m>1?(i?1:-1)*X*.45:(rn(78)-.5)*X*.6,yf=s*Y*.66,zf2=dz(yf),h2=1.35,b2=.95,top=zf2+h2,yb=s*Y*Math.max(.04,1-(top-g.z1)/g.rh),yr=s*Y*Math.max(.02,1-(top+.55-g.z1)/g.rh),P=(u,v,zz)=>q2(cx2+u,v,zz),fl=(A,B2,C,D,F2,A2,K2,U2)=>s>0?n.v(B2,A,D,C,F2,A2,K2,U2&&[U2[1],U2[0],U2[3],U2[2]]):n.v(A,B2,C,D,F2,A2,K2,U2);fl(P(-b2,yf,zf2-.1),P(b2,yf,zf2-.1),P(b2,yf,top),P(-b2,yf,top),F,1,[0,seed,1,19],[[0,0],[1,0],[1,1],[0,1]]);s>0?n.d(P(b2,yf,top),P(-b2,yf,top),P(0,yf,top+.55),F):n.d(P(-b2,yf,top),P(b2,yf,top),P(0,yf,top+.55),F);for(const e of[-1,1]){const A=P(e*b2,yf,zf2-.1),C=P(e*b2,yf,top),D=P(e*b2,yb,top);e*s>0?n.d(C,A,D,F):n.d(A,C,D,F);const o1=P(e*(b2+.22),yf+s*.2,top-.13),o2=P(0,yf+s*.2,top+.58),o3=P(0,yr,top+.58),o4=P(e*(b2+.22),yb,top-.13);e*s>0?n.v(o1,o4,o3,o2,G,10,0,[[0,0],[2,0],[2,1.3],[0,1.3]]):n.v(o4,o1,o2,o3,G,10,0,[[0,0],[2,0],[2,1.3],[0,1.3]])}}}
   else if(dach===1&&rn(79)<.55&&Y>3&&g.rh>1.8){/* Dachfenster */const m=1+Math.floor(rn(80)*2.6),s=rn(81)<.5?1:-1;for(let i=0;i<m;i++){const u=(i-(m-1)/2)*2.1+(rn(82)-.5)*X*.5;if(Math.abs(u)>X-1)continue;const f=(e,k,o)=>q2(u+e,s*Y*(1-k),g.z1+g.rh*k+o);for(const[e,k0,k1,o,F2,A2]of[[.50,.40,.40+1.45/Math.hypot(Y,g.rh),.07,[70,74,80],0],[.40,.42,.38+1.45/Math.hypot(Y,g.rh),.10,GL3,21]]){const A=[f(-e,k0,o),f(e,k0,o),f(e,k1,o),f(-e,k1,o)];s>0?n.v(A[1],A[0],A[3],A[2],F2,A2):n.v(A[0],A[1],A[2],A[3],F2,A2)}}}
   /* Kaminkopf */B(kx-.52,kx+.52,Y*.18-.52,Y*.18+.52,g.zf+.78,g.zf+.90,[150,146,140]);B(kx-.2,kx+.2,Y*.18-.2,Y*.18+.2,g.zf+.9,g.zf+1.25,[120,96,84])}
  /* Sonnenkollektoren auf der Sonnenseite */
  if(rn(15)<.24&&dach===1&&X>3.5&&Y>2.6&&/mittel|frank|brit|austral|amerika|japan|medi|nord/.test(D.r)){const ny=-Math.cos(rr)*1,sd=ny*sued>=0?-1:1,seite=(Math.cos(rr)*sd)*sued>0?sd:-sd,f=(e,k)=>q2(e,seite*Y*(1-k),g.z1+g.rh*k+.12),l=Math.min(X*.8,5.5),A=[f(-l*seite*-1*-1,.18),f(l*seite*-1*-1,.18),f(l*seite*-1*-1,.86),f(-l*seite*-1*-1,.86)],le=Math.hypot(Y,g.rh)*.68;if(seite<0)n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]]);else n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]])}}
 hzu();for(const q of this.hr){q.z=T.H(q.x,q.y);q.o=q.z+q.h}
 if(this.leicht){while(sek<11){sek++;this.hs.push(n.n)}this.hs.push(n.n)}
 for(const p of this.portale){const Q=dreh(p.x,p.y,p.w),z=q=>{const o=Q(q[0],q[1]);return[o[0],o[1],T.H(p.x,p.y)+q[2]]},kasten=(x0,x1,y0,y1,z0,z1,F)=>{const b=new Netz(36);b.k(x0,x1,y0,y1,z0,z1,F);for(let i=0;i<b.n;i+=3){const g=j=>{const o=(i+j)*8;return z([b.f[o],b.f[o+1],b.f[o+2]])};n.d(g(0),g(1),g(2),[b.u[i*32+24],b.u[i*32+25],b.u[i*32+26]])}},M=[176,174,168];const a=p.a0;kasten(a+1.5,a+p.l+.9,p.li,p.li+.45,-1,1.0,M);kasten(a+1.5,a+p.l+.9,-p.re-.45,-p.re,-1,1.0,M);kasten(a+p.l,a+p.l+.9,-p.re-.45,p.li+.45,-1,1.35,[160,158,152])}
 yield;yield*this.felder();yield;this.lampen=this.lampen.filter(l=>Math.hypot(l[0],l[1])>470||this.hausab(l[0],l[1])>.35&&this.bahn(l[0],l[1])<2);
 /* Laternenmasten */
 for(const l of this.lampen){if(Math.hypot(l[0],l[1])>420)continue;const z=T.H(l[0],l[1]);n.s(l[0],l[1],z-.5,z+6,.11,.08,4,[92,98,108]);const dx=l[3]-l[0],dy=l[4]-l[1],e=Math.hypot(dx,dy)||1;l[5]=[l[0]+dx/e*1.3,l[1]+dy/e*1.3,z+6];n.v([l[0]-dy/e*.08,l[1]+dx/e*.08,z+6],[l[0]+dy/e*.08,l[1]-dx/e*.08,z+6],[l[5][0]+dy/e*.16,l[5][1]-dx/e*.16,z+6.05],[l[5][0]-dy/e*.16,l[5][1]+dx/e*.16,z+6.05],[92,98,108])}};
/* Abstände für alles, was sich bewegt: wie weit ist es zum nächsten Haus (0,5-m-Raster, 480 m rundum), wo ist Fahrbahn oder ein Baum (1 m), wie hoch sind die Dächer (10 m) */
Welt3.prototype.felder=function*(){const T=this,D=this.D,R=480,N=1920,d=new Uint8Array(N*N).fill(255);
 for(const f of this.fuss){if(f.c<-R||f.a>R||f.d<-R||f.b>R)continue;const P=f.P,n=P.length;for(let j=Math.max(0,Math.floor((f.b+R)*2));j<=Math.min(N-1,(f.d+R)*2);j++){const y=(j+.5)/2-R,X=[];for(let i=0,k=n-1;i<n;k=i++){const p=P[k],q=P[i];if((p[1]>y)!==(q[1]>y))X.push((q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])}X.sort((a,b)=>a-b);for(let i=0;i+1<X.length;i+=2){const a=Math.max(0,Math.ceil((X[i]+R)*2-.5)),b=Math.min(N-1,Math.floor((X[i+1]+R)*2-.5));if(b>=a)d.fill(0,j*N+a,j*N+b+1)}}}
 yield;for(let j=0,o=0;j<N;j++){if(!((j+1)%240))yield;for(let i=0;i<N;i++,o++){let v=d[o],q;if(!v)continue;if(i&&(q=d[o-1]+5)<v)v=q;if(j){if((q=d[o-N]+5)<v)v=q;if(i&&(q=d[o-N-1]+7)<v)v=q;if(i<N-1&&(q=d[o-N+1]+7)<v)v=q}d[o]=v}}yield;
 for(let j=N-1,o=N*N-1;j>=0;j--){if(!((j+1)%240))yield;for(let i=N-1;i>=0;i--,o--){let v=d[o],q;if(!v)continue;if(i<N-1&&(q=d[o+1]+5)<v)v=q;if(j<N-1){if((q=d[o+N]+5)<v)v=q;if(i<N-1&&(q=d[o+N+1]+7)<v)v=q;if(i&&(q=d[o+N-1]+7)<v)v=q}d[o]=v}}yield;
 this.hausab=(x,y)=>{const u=(x+R)*2-.5,v=(y+R)*2-.5;if(!(u>0&&v>0&&u<N-1&&v<N-1))return 25;const i=u|0,j=v|0,f=u-i,g=v-j,o=j*N+i;return((d[o]*(1-f)+d[o+1]*f)*(1-g)+(d[o+N]*(1-f)+d[o+N+1]*f)*g)*.1-.25};
 const M=960,b=new Uint8Array(M*M),rund=(x,y,r,w)=>{const a=x+R,c=y+R;for(let j=Math.max(0,Math.floor(c-r));j<=Math.min(M-1,c+r);j++)for(let i=Math.max(0,Math.floor(a-r));i<=Math.min(M-1,a+r);i++)if(b[j*M+i]<w&&Math.hypot(i+.5-a,j+.5-c)<=r)b[j*M+i]=w};
 for(const s of D.S){if(s[0]>4&&s[0]!==7)continue;const p=s[5],w=s[0]===7?1.9:s[1]/20;for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);if(Math.min(Math.abs(ax),Math.abs(ax+dx))>R+20&&Math.sign(ax)===Math.sign(ax+dx)||Math.min(Math.abs(ay),Math.abs(ay+dy))>R+20&&Math.sign(ay)===Math.sign(ay+dy))continue;for(let r=0;r<=l;r+=.8){const x=ax+dx*r/l,y=ay+dy*r/l;if(Math.abs(x)>R+8||Math.abs(y)>R+8)continue;rund(x,y,w+1.4,1);rund(x,y,w+.1,2)}}}for(const p of this.portale)for(let r=p.a0;r<p.a0+p.l+1;r+=1)for(let q=-p.re;q<=p.li;q+=1)rund(p.x+Math.cos(p.w)*r-Math.sin(p.w)*q,p.y+Math.sin(p.w)*r+Math.cos(p.w)*q,1.2,2);
 this.bahn=(x,y)=>{const i=Math.floor(x+R),j=Math.floor(y+R);return i<0||j<0||i>=M||j>=M?0:b[j*M+i]&3};const bm=new Uint8Array(M*M);this.baumda=(x,y)=>{for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const a=Math.floor(x+R)+i,c=Math.floor(y+R)+j;if(a>=0&&c>=0&&a<M&&c<M)bm[c*M+a]=1}};this.baum=(x,y)=>{const i=Math.floor(x+R),j=Math.floor(y+R);return i<0||j<0||i>=M||j>=M?0:bm[j*M+i]};
 const K=140,h=new Float32Array(K*K).fill(-1e9);this.dachMax=-1e9;for(const f of this.fuss.concat(this.hoch3)){if(Math.hypot((f.a+f.c)/2,(f.b+f.d)/2)<700)this.dachMax=Math.max(this.dachMax,f.t);const P=f.P,g=7;for(let j=Math.max(0,Math.floor((f.b-g)/10+70));j<=Math.min(K-1,(f.d+g)/10+70);j++)for(let i=Math.max(0,Math.floor((f.a-g)/10+70));i<=Math.min(K-1,(f.c+g)/10+70);i++){if(h[j*K+i]>=f.t)continue;const x=(i-69.5)*10,y=(j-69.5)*10;let nah=inP(P,x,y);for(let q=0,l=P.length-1;q<P.length&&!nah;l=q++){const a=P[l],b=P[q],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y)<9.5)nah=true}if(nah)h[j*K+i]=f.t}}
 this.dach=(x,y)=>{const i=Math.floor(x/10+70),j=Math.floor(y/10+70);return i<0||j<0||i>=K||j>=K?T.H(x,y):Math.max(T.H(x,y),h[j*K+i])}};
/* ---------- Bäume ---------- */
const baumFein=(t,s,mittel)=>{const n=new Netz(900),G=[92,74,58],W=[255,255,255];let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647};
 if(t==="tanne"){n.s(0,0,-.3,8,.20,.05,6,G,31);const L=mittel?6:9;for(let k=0;k<L;k++){const z=.9+k*(mittel?1.45:.98),r=2.45*(1-k/L*.86),h=2.0-k*.07,m=(mittel?7:11)-Math.floor(k*.5);for(let i=0;i<m;i++){const w=(i+R()*.5)/m*6.2832+k*.7,d=6.2832/m*.62,rr=r*(.82+R()*.34),c=Math.cos(w),y=Math.sin(w),a=[0,0,z+h],b=[Math.cos(w-d)*rr*.72,Math.sin(w-d)*rr*.72,z+.28],e=[c*rr,y*rr,z-.18-R()*.25],f=[Math.cos(w+d)*rr*.72,Math.sin(w+d)*rr*.72,z+.28];n.d(a,b,e,W,30);n.d(a,e,f,W,30)}}n.s(0,0,9.2,10,.16,.001,5,W,30)}
 else if(t==="kahl"){n.s(0,0,-.4,2.6,.30,.22,7,W,31);n.s(0,0,2.6,5,.22,.12,6,W,31);const ast=(a,l,r,w,st,d)=>{const e=[a[0]+Math.cos(w)*Math.cos(st)*l,a[1]+Math.sin(w)*Math.cos(st)*l,a[2]+Math.sin(st)*l],p=[-Math.sin(w)*r,Math.cos(w)*r,0],o=[-Math.cos(w)*Math.sin(st)*r,-Math.sin(w)*Math.sin(st)*r,Math.cos(st)*r],k=.34,P=(c,f,m)=>[c[0]+(p[0]*Math.cos(f)+o[0]*Math.sin(f))*m,c[1]+(p[1]*Math.cos(f)+o[1]*Math.sin(f))*m,c[2]+(p[2]*Math.cos(f)+o[2]*Math.sin(f))*m];for(let i=0;i<3;i++){const f=i*2.0944,g=f+2.0944;n.v(P(a,g,1),P(a,f,1),P(e,f,k),P(e,g,k),W,31)}if(d)for(let i=0;i<(d>1?4:5);i++){const f=.35+.17*i+R()*.08;ast([a[0]+(e[0]-a[0])*Math.min(1,f),a[1]+(e[1]-a[1])*Math.min(1,f),a[2]+(e[2]-a[2])*Math.min(1,f)],l*(.62-.07*i)*(.8+R()*.4),r*(.62-.06*i),w+(i%2?1:-1)*(.5+R()*.7),Math.min(1.45,st+(R()-.35)*.6),d-1)}};for(let i=0;i<7;i++)ast([0,0,1.9+i*.42],3.3-i*.18+R()*.5,.125-.008*i,i*2.4+R()*.6,.62+R()*.45,mittel?1:2);ast([0,0,4.6],3.4,.12,1,1.4,mittel?1:2)}
 else if(t==="laub"){n.s(0,0,-.3,3.2,.24,.15,7,G,31);for(let i=0;i<13;i++){const w=i*2.4,h=i/12,r=1.75*Math.sin(.5+h*2.1);n.o(Math.cos(w)*r,Math.sin(w)*r,3+h*4.1,1.15+R()*.55,1.15+R()*.55,1.05+R()*.4,8,6,W,30)}}else return null;return n};
const nachAbstand=L=>{const n=L.length/8,O=Array.from({length:n},(_,i)=>i),D=O.map(i=>Math.hypot(L[i*8],L[i*8+1]));O.sort((a,b)=>D[a]-D[b]);const F=new Float32Array(L.length);O.forEach((i,k)=>{for(let j=0;j<8;j++)F[k*8+j]=L[i*8+j]});return{L:F,z:n,ab:Float32Array.from(O,i=>D[i])}};
const baumNetz=(t,s)=>{if(t==="hecke"){const n=new Netz(200),W=[255,255,255];const Q=[[-.38,-.1],[-.43,.55],[-.36,1.08],[-.18,1.24],[.18,1.24],[.36,1.08],[.43,.55],[.38,-.1]];for(let i=0;i<7;i++){const[a,b]=Q[i],[c,d]=Q[i+1],l=Math.hypot(c-a,d-b),ny=-(d-b)/l*-1,nz=(c-a)/l,P=(x,y,z)=>n.e(x,y,z,0,-Math.abs(ny)*(a+c<0?1:-1),Math.max(.05,nz),0,0,W,32);P(1.02,a,b);P(1.02,c,d);P(-1.02,c,d);P(1.02,a,b);P(-1.02,c,d);P(-1.02,a,b)}for(const s of[-1,1])for(let i=1;i<7;i++)n.d([s*1.02,Q[0][0],Q[0][1]],[s*1.02,Q[i+(s>0?1:0)][0],Q[i+(s>0?1:0)][1]],[s*1.02,Q[i+(s>0?0:1)][0],Q[i+(s>0?0:1)][1]],W,32);return n}if(t==="zaun"){const n=new Netz(300),W=[255,255,255];n.k(.95,1.05,-.05,.05,-.2,1.12,W,31);const q=(x0,x1,z0,z1,y)=>{n.v([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],W,31);n.v([x1,y+.03,z0],[x0,y+.03,z0],[x0,y+.03,z1],[x1,y+.03,z1],W,31)};for(const z of[.28,.86])q(-1,1,z,z+.08,-.02);for(let i=0;i<11;i++)q(-.97+i*.185,-.86+i*.185,.08,1.05,.015);return n}const n=new Netz(300),G=[96,78,62],W=[255,255,255];if(t==="tanne"){n.s(0,0,-.3,1.5,.22,.18,4,[84,64,50]);for(const[z,r,h]of[[.9,2.5,4.2],[3.4,2.0,4.0],[6.2,1.4,3.8]])n.s(0,0,z,z+h,r,.001,7,W,30)}
 else if(t==="kahl"){n.s(0,0,-.4,4,.30,.18,4,W,31);let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647},ast=(a,l,r,w,st,d)=>{const e=[a[0]+Math.cos(w)*Math.cos(st)*l,a[1]+Math.sin(w)*Math.cos(st)*l,a[2]+Math.sin(st)*l],p=[-Math.sin(w)*r,Math.cos(w)*r,0];n.d([a[0]+p[0],a[1]+p[1],a[2]],[a[0]-p[0],a[1]-p[1],a[2]],e,W,31);n.d([a[0],a[1],a[2]+r],[a[0],a[1],a[2]-r],e,W,31);if(d)for(let i=0;i<3;i++){const f=.45+.25*i;ast([a[0]+(e[0]-a[0])*f,a[1]+(e[1]-a[1])*f,a[2]+(e[2]-a[2])*f],l*(.62-.1*i),r*.6,w+(R()-.5)*2.2,st+(R()-.4)*.8,d-1)}};for(let i=0;i<7;i++)ast([0,0,2.6+i*.32],3.8-i*.14,.13,i*2.4+R(),.75+R()*.45,1);ast([0,0,3.6],4.4,.15,1,1.45,1)}
 else if(t==="palme"){for(let i=0;i<4;i++)n.s(i*.12,0,i*2.1-.3,i*2.1+2.1,.24-.02*i,.22-.02*i,5,[134,110,84]);for(let i=0;i<9;i++){const w=i/9*6.2832,c=Math.cos(w),s=Math.sin(w),z=8.2,a=[.4,0,z],b=[.4+c*1.7-s*.42,s*1.7+c*.42,z+.7],d=[.4+c*1.7+s*.42,s*1.7-c*.42,z+.7],e=[.4+c*3.3,s*3.3,z-.6];n.d(a,d,b,W,30);n.d(b,d,e,W,30)}}
 else if(t==="zypresse"){n.o(0,0,4.6,.95,.95,4.7,6,5,W,30)}else if(t==="busch"){n.o(0,0,.6,1.3,1.2,.9,6,4,W,30)}
 else if(t==="akazie"){n.s(0,0,-.3,3.6,.2,.14,4,G);for(let i=0;i<4;i++){const w=i*1.57;n.d([0,.08,2.6],[0,-.08,2.6],[Math.cos(w)*2,Math.sin(w)*2,4.6],G)}n.o(0,0,5,3.4,3.2,.9,8,4,W,30)}
 else{n.s(0,0,-.3,2.6,.24,.18,4,G);n.o(-.9,.3,4.2,1.9,1.8,1.8,6,4,W,30);n.o(1,-.3,4.4,1.8,1.9,1.7,6,4,W,30);n.o(.1,.2,6.1,2.0,2.0,1.9,6,4,W,30)}return n};
/* dieselben Bäume mit wenigen Dreiecken */
const baumLeicht=(t,s)=>{const n=new Netz(120),G=[96,78,62],W=[255,255,255],st=(h,r,F,a=0)=>{n.d([-r,0,-.4],[r,0,-.4],[0,0,h],F,a);n.d([0,r,-.4],[0,-r,-.4],[0,0,h],F,a)};if(t==="tanne"){for(const[z,r,h]of[[.8,2.4,5.2],[4.2,1.7,5.8]])n.s(0,0,z,z+h,r,.001,5,W,30)}
 else if(t==="kahl"){st(8.6,.30,W,31);let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647};for(let i=0;i<11;i++){const w=i*2.4+R(),e=.55+R()*.6,l=3.6-i*.12,z=2.4+i*.34,x=Math.cos(w)*Math.cos(e)*l,y=Math.sin(w)*Math.cos(e)*l,p=[-Math.sin(w)*.17,Math.cos(w)*.17];n.d([p[0],p[1],z],[-p[0],-p[1],z],[x,y,z+Math.sin(e)*l],W,31)}}
 else if(t==="palme"){st(8.4,.34,[134,110,84]);for(let i=0;i<9;i++){const w=i/9*6.2832,c=Math.cos(w),q=Math.sin(w),z=8.2,b=[c*1.7-q*.42,q*1.7+c*.42,z+.7],d=[c*1.7+q*.42,q*1.7-c*.42,z+.7],e=[c*3.3,q*3.3,z-.6];n.d([0,0,z],d,b,W,30);n.d(b,d,e,W,30)}}
 else if(t==="zypresse")n.o(0,0,4.6,.95,.95,4.7,5,4,W,30);else if(t==="busch")n.o(0,0,.6,1.3,1.2,.9,5,3,W,30);
 else if(t==="akazie"){st(5,.3,G);n.o(0,0,5,3.4,3.2,.9,7,3,W,30)}
 else{st(5,.34,G);n.o(-.7,.3,4.5,2.1,2.0,2.0,5,3,W,30);n.o(.7,-.2,5.6,2.1,2.1,2.2,5,3,W,30)}return n};
Welt3.prototype.baeume=function(){const T=this,D=this.D,art=this.kl.art,A={},R=rng(31),hoch=this.kl.hoch||20,setz=(x,y,h,k)=>{if(Math.abs(x)<470&&Math.abs(y)<470){if(T.hausab(x,y)<1.5||T.bahn(x,y))return;T.baumda(x,y)}const s=R(),t=art(s,k),v=R();let n=t;if(t==="kahl")n="kahl"+Math.floor(v*3);if(window.__stil===1&&(t==="kahl"||t==="tanne"||t==="laub")&&Math.hypot(x,y)<250)n=n+(Math.hypot(x,y)<105?"+":"-");const L=A[n]=A[n]||[],z=T.H(x,y);const f=t==="tanne"?[(38+v*16)*1.25/255,(76+v*20)*1.25/255,(52+v*8)*1.25/255]:t==="kahl"?[(112+v*18)/255,(96+v*14)/255,(84+v*10)/255]:t==="palme"?[.40,.58,.31]:t==="zypresse"?[.20,.34,.22]:t==="busch"?[(98+v*20)/255,(112+v*16)/255,.27]:t==="akazie"?[(108+v*20)/255,(128+v*14)/255,.27]:k?[(62+v*24)/255,(106+v*22)/255,(52+v*10)/255]:[(86+v*40)/255,(130+v*26)/255,(60+v*12)/255];const mass={tanne:10,palme:9,zypresse:9.3,busch:1.6,akazie:6,laub:8}[t]||7.4;L.push(x,y,z,Math.min(k?h:h,t==="busch"?2.2:h)/mass,R()*6.28,f[0],f[1],f[2])};
 /* Wald */
 const st=[[0,420,8],[420,1060,14]];for(const[r0,r1,d]of st)for(let y=-r1;y<r1;y+=d)for(let x=-r1;x<r1;x+=d){const a=x+(R()-.5)*d*.9,b=y+(R()-.5)*d*.9,r=Math.hypot(a,b);if(r<r0||r>=r1)continue;const k=T.klasse(a,b);if(k===10)setz(a,b,hoch*(.62+R()*.5)*(d>10?1.15:1),1);else if(k===150&&R()<.35)setz(a,b,4+R()*2,0);else if((k===120||k===140)&&R()<(k===120?.10:.05))setz(a,b,6+R()*8,0);else if((k===30||k===0)&&R()<.004)setz(a,b,8+R()*7,0);else if((k===80)&&R()<.012)setz(a,b,6+R()*6,0)}
 /* Gärten und Alleen */
 for(const h of D.H){if(!h[10])continue;const x=h[5]/10,y=h[6]/10;if(Math.hypot(x,y)>560||h[0]===5||h[0]===6)continue;const k=h[0]===4||h[0]===10?1:3;for(let j=0;j<k;j++){if(R()>this.kl.garten*.85)continue;const w=R()*6.28,q=h[8]/20+3+R()*9,a=x+Math.cos(w)*q,b=y+Math.sin(w)*q,c=T.klasse(a,b);if(c===210||c===220||c===40)continue;setz(a,b,R()<.35?2.2+R()*1.6:4+R()*6,0)}}
 if(window.__stil===1&&this.dicht<.3){const HE=A.hecke=[],ZA=A.zaun=[];for(const h of D.H){if(!h[10]||h[0]>1&&h[0]!==10)continue;const x=h[5]/10,y=h[6]/10;if(Math.hypot(x,y)>300||h[8]*h[9]>42000)continue;const q=R();if(q<.22)continue;const ro=h[7]/1000,c=Math.cos(ro),s=Math.sin(ro),a=h[8]/20+3.5+R()*4,b=h[9]/20+3.5+R()*5,li=q<.66?HE:ZA,tor=Math.floor(R()*4),f=.86+R()*.28;for(let k=0;k<4;k++){const l=k%2?b:a,o=k%2?a:b,m=Math.floor(l*2/2);for(let i=0;i<m;i++){if(k===tor&&Math.abs(i-m/2)<1.6)continue;const u=(i+.5)*2-m,e=k<2?1:-1,px=k%2?e*o:u,py=k%2?u:e*o,X=x+px*c-py*s,Y=y+px*s+py*c;if(T.hausab(X,Y)<1.5||T.bahn(X,Y)||T.bahn(X+1,Y)||T.bahn(X,Y+1)||T.bahn(X-1,Y)||T.bahn(X,Y-1))continue;const kl=T.klasse(X,Y);if(kl===210||kl===220||kl===40||kl===20)continue;T.baumda(X,Y);li.push(X,Y,T.H(X,Y),li===HE?.9+R()*.16:1,ro+(k%2?1.5708:0),...(li===HE?[.20*f,.29*f,.15*f]:f<1?[.44,.33,.24]:[.60,.60,.58]))}}}}
 if(this.dicht>.12)for(const l of this.lampen){const x=l[0]+(l[0]-l[3])*.25,y=l[1]+(l[1]-l[4])*.25;if(R()<.45*this.kl.garten*1.6&&Math.hypot(x,y)<600&&T.klasse(x+3,y+3)!==220)setz(x+2,y+2,6+R()*4,0)}
 if(this.leicht){/* höchstens 3600 Bäume, die nächsten; geordnet wie die Häuser */let B=[];for(const[t,L]of Object.entries(A))for(let i=0;i<L.length;i+=8)B.push([Math.hypot(L[i],L[i+1]),t,L.slice(i,i+8)]);B.sort((a,b)=>a[0]-b[0]);B=B.slice(0,3600);
  this.bn=Object.keys(A).map(t=>{const Q=B.filter(b=>b[1]===t).map(b=>[b[0]<SEKNAH?-1:sektor(b[2][0],b[2][1]),b[2]]).sort((a,b)=>a[0]-b[0]),L=new Float32Array(Q.length*8),hs=[];let k=-1;Q.forEach((q,i)=>{while(k<q[0]){k++;hs.push(i)}L.set(q[1],i*8)});while(k<11){k++;hs.push(Q.length)}hs.push(Q.length);return{n:baumLeicht(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0]),L,z:Q.length,hs}}).filter(b=>b.z);return}
 this.bn=Object.entries(A).map(([t,L])=>({n:(/[+-]$/.test(t)?baumFein(t.replace(/\d?[+-]$/,""),+(/\d/.exec(t)||[1])[0]+1,/-$/.test(t)):baumNetz(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0])),...nachAbstand(L)}))};
/* ---------- Gelände: feines Gitter um den Ort, dann Ringe bis zum Horizont ---------- */
Welt3.prototype.gelaende=function*(){const D=this.D,n=this.nb=new Netz(26000),g=D.NG,d=D.DG,m=(g-1)/2,T=this,hz=(i,j)=>D.hg[Math.max(0,Math.min(g-1,j))*g+Math.max(0,Math.min(g-1,i))]/10,E=(i,j)=>{const nx=-(hz(i+1,j)-hz(i-1,j))/(2*d),ny=-(hz(i,j+1)-hz(i,j-1))/(2*d),l=Math.hypot(nx,ny,1);n.e((i-m)*d,(j-m)*d,hz(i,j),nx/l,ny/l,1/l,0,0,[120,140,90],0)};for(let j=0;j<g-1;j++)for(let i=0;i<g-1;i++){E(i,j);E(i+1,j);E(i+1,j+1);E(i,j);E(i+1,j+1);E(i,j+1)}
 yield;const f=this.nf=new Netz(170000),R=D.ringe,S=D.NS,h=(k,a)=>D.fh[k*S+(a+S)%S],P=(k,a)=>{const w=a/S*6.283185;return[Math.sin(w)*R[k],Math.cos(w)*R[k],h(k,a)-R[k]*R[k]/12742000*.87]},bg=waldgrenze(D.la);const FE=[],NO=[];for(let k=0;k<R.length;k++)for(let a=0;a<S;a++){if(!a&&k%20===19)yield;const kl=D.fk[k*S+a],q=kl&15,mz=h(k,a)+D.h;let F;if(R[k]>5000){const wa=1-sst(bg-260,bg+160,mz);F=q===4?[104,130,148]:q===5||wa<.5?[150,150,152]:q===1?T.farbe(1):mix(T.farbe(q,kl>>4),[86,116,84],.35*sst(5000,20000,R[k]))}else F=q===4?[88,122,146]:T.farbe(q,kl>>4);FE.push(F);const o=P(Math.min(R.length-1,k+1),a),i=P(Math.max(0,k-1),a),l=P(k,a-1),r=P(k,a+1),ax=o[0]-i[0],ay=o[1]-i[1],az=o[2]-i[2],bx=r[0]-l[0],by=r[1]-l[1],bz=r[2]-l[2];let nx=by*az-bz*ay,ny=bz*ax-bx*az,nz=bx*ay-by*ax;const m=Math.hypot(nx,ny,nz)||1;NO.push([nx/m,ny/m,nz/m])}
 yield;const weich=(k,a)=>{const f=[0,0,0];let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const q=k+i;if(q<0||q>=R.length)continue;const w=i||j?1:3,c=FE[q*S+(a+j+S)%S];f[0]+=c[0]*w;f[1]+=c[1]*w;f[2]+=c[2]*w;n+=w}return[f[0]/n,f[1]/n,f[2]/n]},FW=FE.map((_,i)=>weich(Math.floor(i/S),i%S)),e=(k,a)=>{a=(a+S)%S;const p=P(k,a),i=k*S+a,n=NO[i];f.e(p[0],p[1],p[2],n[0],n[1],n[2],0,0,FW[i],0)};yield;if(this.leicht){/* nach Himmelsrichtung geordnet, damit nur das Blickfeld gezeichnet wird; weit draußen reicht jeder zweite Ring */this.fs=[];const V=24,RK=[];for(let k=0;k<R.length-1;){const q=Math.min(R.length-1,k+(R[k]>6000?2:1));RK.push([k,q]);k=q}for(let v=0;v<V;v++){if(v%6===5)yield;this.fs.push(f.n);for(const[k,q]of RK)for(let a=Math.floor(v*S/V);a<Math.floor((v+1)*S/V);a++){e(k,a);e(k,a+1);e(q,a+1);e(k,a);e(q,a+1);e(q,a)}}this.fs.push(f.n);return}
 for(let k=0;k<R.length-1;k++)for(let a=0;a<S;a++){if(!a&&k%20===19)yield;e(k,a);e(k,a+1);e(k+1,a+1);e(k,a);e(k+1,a+1);e(k+1,a)}};
/* ---------- Zeichnen ---------- */
class Bild3{
 constructor(cv,w){this.cv=cv;this.w=w;this.g=cv.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true,depth:true});if(!this.g)throw new Error("kein WebGL 2")}
 /* in Schritten bauen; „warte“ heißt: die Grafikeinheit übersetzt noch die Programme */
 *bauen(){const g=this.g,w=this.w,PX=g.getExtension("KHR_parallel_shader_compile"),AL=[];
  const pr=(v,f,D=[])=>{const d=q=>q.replace("#version 300 es\n","#version 300 es\n"+D.map(x=>"#define "+x+"\n").join("")),p=g.createProgram(),S=[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]].map(([t,q])=>{const s=g.createShader(t);g.shaderSource(s,d(q));g.compileShader(s);g.attachShader(p,s);return s});g.linkProgram(p);const o={p,u:{},S};AL.push(o);return o};
  const le=this.leicht=w.leicht;
  if(le){this.pn=pr(VSL,FSL,["BODEN"]);this.pf=pr(VSL,FSL,["FERN"]);this.ph=pr(VSL,FSL,["HAUS"]);this.pb=pr(VSL,FSL,["INST"]);this.pm=pr(VSL,FSL,["MOD"])}
  else{this.pn=pr(VS3,FS3,["BODEN","NAH"]);this.pf=pr(VS3,FS3,["BODEN","FERN"]);this.ph=pr(VS3,FS3);this.pb=pr(VS3,FS3,["INST"]);this.pm=pr(VS3,FS3,["MOD"]);this.ps=pr(VSS,FSS);this.psi=pr(VSS,FSS,["INST"])}this.pp=pr(VSP,FSP);this.pz=pr(VSN,FSN);if(!le)this.pg=pr(VS3,FS3,["GLAS"]);
  if(PX)for(let k=0;k<1500&&!g.isContextLost()&&AL.some(o=>!g.getProgramParameter(o.p,PX.COMPLETION_STATUS_KHR));k++)yield"warte";
  for(const o of AL){if(!g.getProgramParameter(o.p,g.LINK_STATUS))throw new Error("Grafik: "+(o.S.map(s=>g.getShaderInfoLog(s)).join(" ")+" "+g.getProgramInfoLog(o.p)).trim().slice(0,300));for(let i=0;i<g.getProgramParameter(o.p,g.ACTIVE_UNIFORMS);i++){const n=g.getActiveUniform(o.p,i).name;o.u[n]=g.getUniformLocation(o.p,n)}o.S.forEach(s=>g.deleteShader(s));o.S=null;yield}
  this.dreiecke=(w.nh.n+w.nb.n+w.nf.n+w.bn.reduce((s,b)=>s+b.n.n*b.z,0))/3;
  /* was in der Grafikeinheit liegt, braucht der Arbeitsspeicher nicht noch einmal */
  const leer=n=>{n.b=n.f=n.i=n.u=null},weg=c=>{c.width=c.height=0};
  this.vh=this.netz(w.nh);leer(w.nh);yield;this.vb=this.netz(w.nb);leer(w.nb);this.vf=this.netz(w.nf);leer(w.nf);yield;this.vt=w.bn.map(b=>{const v=this.netz(b.n),q=v.q=g.createBuffer();leer(b.n);v.hs=b.hs;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,q);g.bufferData(g.ARRAY_BUFFER,b.L,g.STATIC_DRAW);for(const[l,o]of[[5,0],[6,16]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,32,o);g.vertexAttribDivisor(l,1)}v.z=b.z;v.ab=b.ab;if(!this.leicht){v.L=b.L;v.M=new Float32Array(b.L.length);v.q2=g.createBuffer()}b.L=null;return v});yield;
  for(const[n,G]of[["tB",w.g1],["tB2",w.g2]]){this[n]=this.tex(G.cv);weg(G.cv);yield;this[n==="tB"?"tM":"tM2"]=this.tex(G.mv);weg(G.mv);yield}w.g1=w.g2=null;
  const N=new Uint8Array(65536);for(let i=0;i<65536;i++)N[i]=Math.max(0,Math.min(255,(NOI[i]-.5)*430+128));this.tN=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tN);g.texImage2D(g.TEXTURE_2D,0,g.R8,256,256,0,g.RED,g.UNSIGNED_BYTE,N);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  {/* feines Rauschen mit Verkleinerungen: flimmert in der Ferne nicht */const R=rng(5),Q=new Uint8Array(512*512*4);for(let i=0;i<Q.length;i++)Q[i]=R()*256;const te=(n,d,wr,mip)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,n,n,0,g.RGBA,g.UNSIGNED_BYTE,d);if(mip)g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wr);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wr);const x=g.getExtension("EXT_texture_filter_anisotropic");if(x&&mip)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,4);return t};this.tR=te(512,Q,g.REPEAT,1);yield;if(w.wege){this.tW=te(w.wegN,w.wege,g.CLAMP_TO_EDGE,0);w.wege=null}yield}
  this.fr=new Uint8Array(512*512);this.tF=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tF);g.texImage2D(g.TEXTURE_2D,0,g.R8,512,512,0,g.RED,g.UNSIGNED_BYTE,this.fr);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,b);
  if(!le){this.tS=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tS);g.texStorage2D(g.TEXTURE_2D,1,g.DEPTH_COMPONENT24,this.sN=Math.min(3072,g.getParameter(g.MAX_TEXTURE_SIZE)),this.sN);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE],[g.TEXTURE_COMPARE_FUNC,g.LEQUAL]])g.texParameteri(g.TEXTURE_2D,a,b);this.fS=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fS);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.tS,0);g.bindFramebuffer(g.FRAMEBUFFER,null)}this.sk="";
  this.mo={};this.pv=g.createVertexArray();g.bindVertexArray(this.pv);const e=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,e);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);this.pq=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.pq);for(const l of[1,2,3]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,48,(l-1)*16);g.vertexAttribDivisor(l,1)}g.bindVertexArray(null)}
 netz(n){const g=this.g,a=g.createVertexArray(),b=g.createBuffer();g.bindVertexArray(a);g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Uint8Array(n.b,0,n.n*32),g.STATIC_DRAW);for(const[l,z,t,o,nr]of[[0,3,g.FLOAT,0,0],[1,3,g.BYTE,12,1],[2,2,g.FLOAT,16,0],[3,4,g.UNSIGNED_BYTE,24,1],[4,4,g.UNSIGNED_BYTE,28,1]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,z,t,!!nr,32,o)}g.bindVertexArray(null);return{a,b,n:n.n}}
 /* Ampeln und geparkte Autos: ein festes Netz, wird wie die Häuser gezeichnet */
 zusatz(n){this.vm=n&&n.n?this.netz(n):null;this.sk=""}
 tex(c){const g=this.g,t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,c);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);const x=this.leicht?null:g.getExtension("EXT_texture_filter_anisotropic");if(x)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,g.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t}
 /* geräumte Straße: weicher Fleck in die Karte */
 raeume(x,y,r,w=255){const k=512/(2*W3S),cx=(x+W3S)*k,cy=(W3S-y)*k,q=r*k;for(let j=Math.max(0,Math.floor(cy-q-1));j<=Math.min(511,cy+q+1);j++)for(let i=Math.max(0,Math.floor(cx-q-1));i<=Math.min(511,cx+q+1);i++){const a=Math.max(0,Math.min(1,q+.5-Math.hypot(i-cx,j-cy)))*w;if(a>this.fr[j*512+i])this.fr[j*512+i]=a}this.frn=1}
 kamera(k,W,H){const ca=Math.cos(k.az),sa=Math.sin(k.az),cp=Math.cos(k.ne),sp=Math.sin(k.ne),f=[sa*cp,ca*cp,-sp],r=[ca,-sa,0],u=[sa*sp,ca*sp,cp],c=[k.x-f[0]*k.d,k.y-f[1]*k.d,k.z-f[2]*k.d],mi=this.w.H(c[0],c[1])+6;if(c[2]<mi)c[2]=mi;const F=k.F,n=Math.max(2,k.d*.02),fr=260000,V=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-(r[0]*c[0]+r[1]*c[1]+r[2]*c[2]),-(u[0]*c[0]+u[1]*c[1]+u[2]*c[2]),f[0]*c[0]+f[1]*c[1]+f[2]*c[2],1]),P=new Float32Array([2*F/W,0,0,0,0,2*F/H,0,0,-(2*k.cx/W-1),-(1-2*k.cy/H),-(fr+n)/(fr-n),-1,0,0,-2*fr*n/(fr-n),0]);this.VP=mal4(P,V);this.c=c;this.re=r;this.ho=u;this.W=W;this.Hh=H;return this.VP}
 /* Punkt der Welt im Bild: [x, y, Tiefe] oder null, wenn hinter der Kamera */
 punkt(x,y,z){const m=this.VP,w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w<=.1)return null;return[(( m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5)*this.W,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5)*this.Hh,w]}
 /* Schattenkarte: Ausschnitt in festen Stufen und auf ganze Punkte gerastet, damit beim Drehen und Zoomen nichts springt oder flimmert */
 schatten(k,s){const g=this.g,N=this.sN,W=k.d*1.05+60;let st=this.sSt??-99;const w0=70*Math.pow(1.3,st);if(W>w0||W<w0/1.45)st=Math.ceil(Math.log(W*1.08/70)/Math.log(1.3));this.sSt=st;const R=70*Math.pow(1.3,st),l=Math.hypot(s[0],s[1])||1,r=[s[1]/l,-s[0]/l,0],u=[s[1]*r[2]-s[2]*r[1],s[2]*r[0]-s[0]*r[2],s[0]*r[1]-s[1]*r[0]],Z=900,z=Math.round(this.w.H(0,0)),gr=R/4,x=Math.round(k.x/gr)*gr,y=Math.round(k.y/gr)*gr,te=2*R/N,a=Math.round((r[0]*x+r[1]*y+r[2]*z)/te)*te,b=Math.round((u[0]*x+u[1]*y+u[2]*z)/te)*te;
  const L=new Float32Array([r[0]/R,u[0]/R,-s[0]/Z,0,r[1]/R,u[1]/R,-s[1]/Z,0,r[2]/R,u[2]/R,-s[2]/Z,0,-a/R,-b/R,(s[0]*x+s[1]*y+s[2]*z)/Z,1]),key=[x,y,st,s.map(v=>v.toFixed(3))].join();if(key===this.sk)return;this.sk=key;this.LP=L;g.bindFramebuffer(g.FRAMEBUFFER,this.fS);g.viewport(0,0,N,N);g.clear(g.DEPTH_BUFFER_BIT);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.6,3);g.useProgram(this.ps.p);g.uniformMatrix4fv(this.ps.u.LP,false,L);for(const v of[this.vh,this.vm])if(v){g.bindVertexArray(v.a);g.drawArrays(g.TRIANGLES,0,v.n)}g.useProgram(this.psi.p);g.uniformMatrix4fv(this.psi.u.LP,false,L);const bis=Math.hypot(x,y)+R*1.45+12;for(const v of this.vt){let n=v.z;if(v.ab){let lo=0,hi=v.z;while(lo<hi){const m=(lo+hi)>>1;v.ab[m]<bis?lo=m+1:hi=m}n=lo}if(!n)continue;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q);this.inst(0);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n)}g.disable(g.POLYGON_OFFSET_FILL);g.bindFramebuffer(g.FRAMEBUFFER,null)}
 inst(a){const g=this.g;g.vertexAttribPointer(5,4,g.FLOAT,false,32,a);g.vertexAttribPointer(6,4,g.FLOAT,false,32,a+16)}
 /* Häuser, die im Weg stehen, werden wie Glas: ganz nah an der Kamera oder zwischen Kamera und Ereignis */
 glas(k,L){const c=this.c,jetzt=performance.now(),dt=Math.min(.1,(jetzt-(this.gt||jetzt))/1000);this.gt=jetzt;const G=[],z=L.ziel||[0,0,0,0],vx=z[0]-c[0],vy=z[1]-c[1],vz=z[2]-c[2],v2=vx*vx+vy*vy||1;for(const h of this.w.hr){const dx=h.x-c[0],dy=h.y-c[1],q=Math.hypot(dx,dy)-h.r;let soll=1;if(q<L.nahD){const a=Math.hypot(Math.max(0,q),Math.max(0,c[2]-h.o));if(a<L.nahD*(h.al<1?.60:.52))soll=.07}if(soll===1&&z[3]>.3){const t=(dx*vx+dy*vy)/v2,e=Math.abs(dx*vy-dy*vx)/Math.sqrt(v2),m=h.r/Math.sqrt(v2);if(t>.02&&t<.96&&e<h.r*.85+1.5&&c[2]+vz*Math.min(1,t+m*.8)<h.o+1)soll=.16}if(h.al!==soll){const d=dt*3.2;h.al=Math.abs(soll-h.al)<d?soll:h.al+Math.sign(soll-h.al)*d}if(h.al<.995)G.push(h)}return G}
 /* Flächen zum Zeichnen: ms-fach geglättet, danach Farbe und Tiefe für die Nachbearbeitung */
 flaechen(w,h){const g=this.g;if(this.fbw===w&&this.fbh===h)return;this.fbw=w;this.fbh=h;const weg=t=>t&&g.deleteTexture(t),te=(f,b,c,q)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,f,b,c);for(const[a,v]of[[g.TEXTURE_MIN_FILTER,q],[g.TEXTURE_MAG_FILTER,q],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,v);return t};[this.fc,this.fz,this.ta,this.tb].forEach(weg);const hw=(w>>1)+1,hh=(h>>1)+1;this.fc=te(g.RGBA8,w,h,g.LINEAR);this.fz=te(g.DEPTH_COMPONENT24,w,h,g.NEAREST);this.ta=te(g.RGBA8,hw,hh,g.NEAREST);this.tb=te(g.RGBA8,hw,hh,g.NEAREST);
  const fb=(n,L)=>{const f=this[n]||(this[n]=g.createFramebuffer());g.bindFramebuffer(g.FRAMEBUFFER,f);for(const[a,t]of L)g.framebufferTexture2D(g.FRAMEBUFFER,a,g.TEXTURE_2D,t,0)};fb("fb",[[g.COLOR_ATTACHMENT0,this.fc],[g.DEPTH_ATTACHMENT,this.fz]]);fb("fa",[[g.COLOR_ATTACHMENT0,this.ta]]);fb("fd",[[g.COLOR_ATTACHMENT0,this.tb]]);
  /* Speicher schonen: bei sehr vielen Bildpunkten reicht zweifache Glättung */const M=[...(g.getInternalformatParameter(g.RENDERBUFFER,g.RGBA8,g.SAMPLES)||[4])].sort((a,b)=>a-b),ziel=w*h>2.3e6?2:4;this.ms=M.find(m=>m>=ziel)||M[M.length-1]||0;for(const r of this.rb||[])g.deleteRenderbuffer(r);this.rb=[g.createRenderbuffer(),g.createRenderbuffer()];if(!this.fm)this.fm=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fm);[[g.RGBA8,g.COLOR_ATTACHMENT0],[g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT]].forEach(([f,a],i)=>{g.bindRenderbuffer(g.RENDERBUFFER,this.rb[i]);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.ms,f,w,h);g.framebufferRenderbuffer(g.FRAMEBUFFER,a,g.RENDERBUFFER,this.rb[i])})}
 /* L: Licht und Wetter; dy: {modelle: [[Name, Matrix, Lack, blau, licht, innen]], punkte: Float32Array, n}. this.sc = Anteil der vollen Auflösung (passt sich an, wie schnell das Gerät ist) */
 zeichne(k,L,dy){L.nahD=k.d*.44;const g=this.g,w=this.cv.width,h=this.cv.height,le=this.leicht;g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.depthMask(true);this.kamera(k,k.W,k.H);if(L.schatten>.02&&!le)this.schatten(k,L.sonne);else this.LP=this.LP||new Float32Array(16);
  if(this.frn){this.frn=0;g.bindTexture(g.TEXTURE_2D,this.tF);g.pixelStorei(g.UNPACK_ALIGNMENT,1);g.texSubImage2D(g.TEXTURE_2D,0,0,0,512,512,g.RED,g.UNSIGNED_BYTE,this.fr);g.pixelStorei(g.UNPACK_ALIGNMENT,4)}
  const S0=L.saum,sc=this.sc||1,iw=le?w:Math.max(2,Math.round(w*sc)),ih=le?h:Math.max(2,Math.round(h*sc));if(!le){this.flaechen(w,h);g.bindFramebuffer(g.FRAMEBUFFER,this.fm);L.saum=S0*ih/h}g.viewport(0,0,iw,ih);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  [this.tB,this.tM,this.tB2,this.tM2,this.tN,this.tF,this.tS,this.tR,this.tW].forEach((t,i)=>{if(!t)return;g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t)});g.activeTexture(g.TEXTURE0);
  const setz=q=>{const u=q.u;g.useProgram(q.p);if(u.VP)g.uniformMatrix4fv(u.VP,false,this.VP);if(u.LP)g.uniformMatrix4fv(u.LP,false,this.LP);["tB","tM","tB2","tM2","tN","tF","tS","tR","tW"].forEach((n,i)=>{if(u[n])g.uniform1i(u[n],i)});if(u.aug)g.uniform3fv(u.aug,this.c);for(const n of["sonne","sonL","p3","p10","licht","dst","himmel","warm"])if(u[n])g.uniform3fv(u[n],L[n]);for(const n of["V","tag","nacht","schnee","nass","t","an","schatten","wolk","nebT","dunkel","blitz","sgr","la","nahD","saum"])if(u[n])g.uniform1f(u[n],L[n]||0);if(u.zug)g.uniform2fv(u.zug,L.zug);if(u.ziel)g.uniform4fv(u.ziel,L.ziel||[0,0,0,0]);if(u.modell)g.uniform1f(u.modell,0);return u};
  const pk=(A,add)=>{if(!A.length)return;g.useProgram(this.pp.p);g.uniformMatrix4fv(this.pp.u.VP,false,this.VP);g.uniform3fv(this.pp.u.re,this.re);g.uniform3fv(this.pp.u.ho,this.ho);g.uniform1f(this.pp.u.saum,L.saum||0);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);g.bindVertexArray(this.pv);g.bindBuffer(g.ARRAY_BUFFER,this.pq);g.bufferData(g.ARRAY_BUFFER,new Float32Array(A),g.DYNAMIC_DRAW);if(add)g.enable(g.POLYGON_OFFSET_FILL),g.polygonOffset(-2,-4);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,A.length/12);g.disable(g.POLYGON_OFFSET_FILL);g.disable(g.BLEND);g.depthMask(true)};
  const modelle=()=>{if(dy.modelle.length){const u=setz(this.pm);g.uniform1f(u.modell,1);for(const m of dy.modelle){const v=this.mo[m[0]]||(this.mo[m[0]]=this.netz(modell(m[0])));g.uniformMatrix4fv(u.M,false,m[1]);g.uniform3fv(u.lack,m[2]);if(u.blau)g.uniform1f(u.blau,m[3]);if(u.scheinw)g.uniform1f(u.scheinw,m[4]);if(u.innen)g.uniform1f(u.innen,m[5]||0);g.bindVertexArray(v.a);g.drawArrays(g.TRIANGLES,0,v.n)}}};
  if(le){this.teile(k,setz);if(dy){pk(dy.boden,1);modelle();pk(dy.luft,0)}return}
  /* von vorne nach hinten: Häuser, Fahrzeuge, Bäume, dann der Boden, der meist verdeckt ist */
  const G=this.glas(k,L);setz(this.ph);g.bindVertexArray(this.vh.a);
  const V=this.VP,E=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>{const p=[0,1,2,3].map(i=>V[i*4+3]+x*V[i*4]+y*V[i*4+1]),l=Math.hypot(p[0],p[1],p[2])||1;return p.map(v=>v/l)}),im=(x,y,z,r)=>{for(let i=0;i<4;i++){const p=E[i];if(p[0]*x+p[1]*y+p[2]*z+p[3]<-r)return false}return true};
  {/* Häuser außerhalb des Bildes weglassen; kleine Lücken mitzeichnen, das ist billiger als viele Aufrufe */let a=0,e=0;const zu=()=>{if(e>a)g.drawArrays(g.TRIANGLES,a,e-a)};let vor=0;const nimm=(x,y)=>{if(y<=x)return;if(x===e)e=y;else{zu();a=x;e=y}};for(const q of this.w.hr){nimm(vor,q.a);vor=q.e;if(q.al<.995)continue;if(im(q.x,q.y,(q.z+q.o)/2,q.r+q.h/2+4))nimm(q.a,q.e)}nimm(vor,this.vh.n);zu()}
  if(this.vm){g.bindVertexArray(this.vm.a);g.drawArrays(g.TRIANGLES,0,this.vm.n)}
  if(dy)modelle();setz(this.pb);for(const v of this.vt){/* nur Bäume und Zäune, die im Bild sind */let n=0;const l=v.L,M=v.M;for(let i=0;i<l.length;i+=8){const s=l[i+3];if(im(l[i],l[i+1],l[i+2]+5*s,9*s+1)){for(let j=0;j<8;j++)M[n+j]=l[i+j];n+=8}}if(!n)continue;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q2);g.bufferData(g.ARRAY_BUFFER,M.subarray(0,n),g.STREAM_DRAW);this.inst(0);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n/8)}
  setz(this.pn);g.bindVertexArray(this.vb.a);g.drawArrays(g.TRIANGLES,0,this.vb.n);setz(this.pf);g.bindVertexArray(this.vf.a);g.drawArrays(g.TRIANGLES,0,this.vf.n);if(dy){pk(dy.boden,1);pk(dy.luft,0)}
  if(G.length){const u=setz(this.pg);g.bindVertexArray(this.vh.a);for(const q of G){if(q.al<.02)continue;g.colorMask(false,false,false,false);g.drawArrays(g.TRIANGLES,q.a,q.e-q.a);g.colorMask(true,true,true,true);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthFunc(g.LEQUAL);g.depthMask(false);g.uniform1f(u.deck,q.al);g.drawArrays(g.TRIANGLES,q.a,q.e-q.a);g.disable(g.BLEND);g.depthMask(true);g.depthFunc(g.LESS)}}
  /* Nachbearbeitung */
  L.saum=S0;g.bindFramebuffer(g.READ_FRAMEBUFFER,this.fm);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,this.fb);g.blitFramebuffer(0,0,iw,ih,0,0,iw,ih,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);g.invalidateFramebuffer(g.READ_FRAMEBUFFER,[g.COLOR_ATTACHMENT0,g.DEPTH_ATTACHMENT]);
  const u=this.pz.u;g.useProgram(this.pz.p);g.disable(g.DEPTH_TEST);g.bindVertexArray(this.pv);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.fc);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.fz);g.activeTexture(g.TEXTURE2);g.uniform1i(u.f,0);g.uniform1i(u.z,1);g.uniform1i(u.ao,2);g.uniform2f(u.gi,iw,ih);g.uniform2f(u.ga,w,h);g.uniform2f(u.gz,w,h);g.uniform4f(u.pr,2*k.F/k.W,2*k.F/k.H,-(2*k.cx/k.W-1),-(1-2*k.cy/k.H));g.uniform2f(u.nf,Math.max(2,k.d*.02),260000);g.uniform1f(u.nacht,L.nacht);
  const hw=iw>>1,hh=ih>>1;g.viewport(0,0,hw,hh);g.bindTexture(g.TEXTURE_2D,this.tb);g.bindFramebuffer(g.FRAMEBUFFER,this.fa);g.uniform1f(u.gang,1);g.drawArrays(g.TRIANGLES,0,3);g.bindFramebuffer(g.FRAMEBUFFER,this.fd);g.bindTexture(g.TEXTURE_2D,this.ta);g.uniform1f(u.gang,2);g.drawArrays(g.TRIANGLES,0,3);g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,w,h);g.bindTexture(g.TEXTURE_2D,this.tb);g.uniform1f(u.gang,0);g.drawArrays(g.TRIANGLES,0,3);g.enable(g.DEPTH_TEST);g.activeTexture(g.TEXTURE0)}
 /* leichte Fassung: von vorne nach hinten und nur die Kreisausschnitte um den Ort, die im Blickfeld liegen (geprüft an Punkten darin, mit Zugabe in Metern) */
 proben(V,R,q,z){const L=[];for(let v=0;v<V;v++){const P=[];for(let i=0;i<=360/V/5;i++){const a=(v*360/V+i*5)/57.29578;for(const r of R){const x=Math.sin(a)*r,y=Math.cos(a)*r,h=this.w.H(x,y);P.push(x,y,h,r*q+z);if(r<1100)P.push(x,y,h+22,r*q+z)}}L.push(P)}return L}
 sichtbar(L,k){const m=this.VP,a=2*k.F/k.W,b=2*k.F/k.H,O=[];L.forEach((P,v)=>{for(let i=0;i<P.length;i+=4){const x=P[i],y=P[i+1],z=P[i+2],p=P[i+3],w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w>-p&&Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<Math.max(0,w)+p*a&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<Math.max(0,w)+p*b){O.push(v);return}}});return O}
 teile(k,setz){const g=this.g,w=this.w,H=w.hs,lauf=(L,H,f)=>{/* benachbarte Stücke zusammenfassen */for(let i=0;i<L.length;i++){const a=L[i];let e=a;while(i+1<L.length&&L[i+1]===e+1){e++;i++}if(H[e+1]>H[a])f(H[a],H[e+1]-H[a])}};let z=0;const mal=(a,n)=>{if(n>0){g.drawArrays(g.TRIANGLES,a,n);z+=n}};
  if(!this.pnah){this.pnah=this.proben(12,[SEKNAH,260,380,540,740,980],.09,30);this.pfern=this.proben(24,[960,1400,2300,4000,8000,20000,50000],.05,60)}const N=this.sichtbar(this.pnah,k);
  setz(this.ph);g.bindVertexArray(this.vh.a);mal(0,H[0]);lauf(N,H,mal);mal(H[12],this.vh.n-H[12]);if(this.vm){g.bindVertexArray(this.vm.a);mal(0,this.vm.n)}
  setz(this.pb);for(const v of this.vt){g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q);const ab=(a,n)=>{g.vertexAttribPointer(5,4,g.FLOAT,false,32,a*32);g.vertexAttribPointer(6,4,g.FLOAT,false,32,a*32+16);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n);z+=v.n*n};if(v.hs[0])ab(0,v.hs[0]);lauf(N,v.hs,ab)}
  setz(this.pf);g.bindVertexArray(this.vf.a);lauf(this.sichtbar(this.pfern,k),w.fs,mal);setz(this.pn);g.bindVertexArray(this.vb.a);mal(0,this.vb.n);this.gez=z/3}
 frei(){try{const e=this.g.getExtension("WEBGL_lose_context");if(e)e.loseContext()}catch(e){}}
}

/* Blick rundherum: Abstand und Neigung je nach Höhe der Häuser; je Richtung so steil, dass kein Haus die Sicht nimmt */
/* Ist der Punkt (x,y,z) aus Richtung az, Neigung ne, Abstand d zu sehen? 0 = frei, sonst wie viel im Weg steht. Ganz nahe Häuser zählen nicht, die werden durchsichtig. */
Welt3.prototype.sicht=function(x,y,z,az,ne,d,ab=0){const w=d*Math.cos(ne),dx=-Math.sin(az)*w,dy=-Math.cos(az)*w,dz=d*Math.sin(ne),T=this;let n=0;for(let t=.06;t<=1.001;t+=.047){const o=T.H(x+dx*t,y+dy*t)-(z+dz*t);if(o>(t>.9?-12:0))n+=3}
 if(!T.kasten)T.kasten=T.D.H.map(h=>{const a=h[7]/1000,x=h[5]/10,y=h[6]/10,X=h[8]/20,Y=h[9]/20;return[x,y,Math.cos(a),Math.sin(a),X,Y,Math.hypot(X,Y),T.H(x,y)+(h[3]+(h[1]?16:0))/10,T.H(x,y)+h[4]/10]});
 for(const b of T.kasten){const px=b[0]-x,py=b[1]-y,q=(px*dx+py*dy)/(w*w);if(q<-.2||q>1||Math.abs(px*dy-py*dx)>b[6]*w)continue;const u=-(px*b[2]+py*b[3]),v=px*b[3]-py*b[2],ux=dx*b[2]+dy*b[3],vx=-dx*b[3]+dy*b[2];let a=0,e=1;for(const[p,r,g]of[[u,ux,b[4]],[v,vx,b[5]]]){if(Math.abs(r)<1e-6){if(Math.abs(p)>g)e=-1;continue}const m=(-g-p)/r,k=(g-p)/r;a=Math.max(a,Math.min(m,k));e=Math.min(e,Math.max(m,k))}if(e<=a||a>.62||e<ab)continue;if(a<ab)a=ab;if(z+dz*a<b[7]&&z+dz*e>b[8])n+=1+Math.min(1,(b[7]-z-dz*a)/12)}return n};
/* beste Richtung, um einen Punkt zu sehen: möglichst wenig drehen, möglichst flach */
Welt3.prototype.hin=function(x,y,d,az,n0){let b=null;const z=this.H(x,y)+1.6;for(let j=0;j<8;j++){const ne=n0+j*.085;for(let i=0;i<24;i++){const da=(i%2?1:-1)*Math.ceil(i/2)*.2618,k=Math.abs(da)*.20+j*.22;if(b&&k>=b.k)continue;let v=0;for(const q of[[0,0],[5,0],[-5,0],[0,5],[0,-5]])v+=Math.min(2,this.sicht(x+q[0],y+q[1],z,az+da,ne,d));const g=k+v*.30;if(!b||g<b.k)b={k:g,az:az+da,ne}}}return b};
/* n0: flachste Neigung, fd: Abstand (Weitblick: flacher und weiter weg) */
Welt3.prototype.blick=function(n0=.335,fd=1){const T=this,hh=[];for(const h of this.D.H)if(Math.hypot(h[5],h[6])<2200)hh.push([(h[3]+(h[1]?25:5))/10,h[8]*h[9]]);hh.sort((a,b)=>a[0]-b[0]);const S=hh.reduce((s,h)=>s+h[1],0);let q=0,hoch=6;for(const h of hh){q+=h[1];if(q>S*.72){hoch=h[0];break}}
 const d=Math.min(660,232+Math.max(0,hoch-8)*4.2)*fd,zh=Math.min(60,Math.max(0,hoch-8)*.35),z0=T.H(0,0)+3+zh,mx=hoch>24?.46:.86,N=[];
 for(let i=0;i<36;i++){const a=i/36*6.283185;let ne=n0;for(;ne<mx;ne+=.045){let v=0;for(const l of[-14,0,14])v+=T.sicht(Math.cos(a)*l,-Math.sin(a)*l,z0,a,ne,d,.17)>0;if(v<2)break}N.push(ne)}
 const um=(A,r)=>A.map((_,i)=>{let m=0;for(let j=-r;j<=r;j++)m=Math.max(m,A[(i+j+36)%36]);return m}),M=um(N,1),G=M.map((_,i)=>[-2,-1,0,1,2].reduce((s,j)=>s+M[(i+j+36)%36],0)/5),ne=a=>{const w=((a/6.283185%1)+1)%1*36,i=w|0,f=w-i;return G[i%36]*(1-f)+G[(i+1)%36]*f};
 /* Wo man nur steil hinunterschauen könnte (Hang, Hochhaus), pendelt die Kamera im guten Bereich, sonst dreht sie ganz herum. */
 let zone=null;const gut=G.map(v=>v<n0+.13);if(gut.some(v=>!v)){let b=null;for(let i=0;i<36;i++){if(!gut[i]||gut[(i+35)%36])continue;let l=0;while(l<36&&gut[(i+l)%36])l++;if(!b||l>b[1])b=[i,l]}if(!b||b[1]<5){const i=G.indexOf(Math.min(...G));b=[i-3,7]}zone=[b[0]/36*6.283185,(b[1]-1)/36*6.283185]}
 return{d,n0,hoch,zh,ne,zone}};

/* Richtung im Bild (für Sonne und Mond): [x, y] oder weit weg, wenn hinter der Kamera */
Bild3.prototype.richtung=function(v){const m=this.VP,w=m[3]*v[0]+m[7]*v[1]+m[11]*v[2];if(w<=.02)return[-9999,-9999];return[((m[0]*v[0]+m[4]*v[1]+m[8]*v[2])/w*.5+.5)*this.W,(.5-(m[1]*v[0]+m[5]*v[1]+m[9]*v[2])/w*.5)*this.Hh]};
