// ---------- 路程模擬（真實 3D 地形・四種視角） ----------
var SIM=null;
var SIMV=[{k:'tp',n:'第三人稱',i:'<circle cx="12" cy="5.2" r="2.3"/><path d="M9.2 21l1.3-6.2-2-2.3.9-4h5.2l.9 4-2 2.3 1.3 6.2M8.5 12.5l-2 1.8M15.5 12.5l2 1.8"/>'},{k:'drone',n:'空拍',i:'<rect x="9" y="10" width="6" height="4" rx="1.4"/><path d="M9 11L5.5 8M15 11l3.5-3M9 13l-3.5 3M15 13l3.5 3"/><circle cx="5" cy="7.5" r="2.2"/><circle cx="19" cy="7.5" r="2.2"/><circle cx="5" cy="16.5" r="2.2"/><circle cx="19" cy="16.5" r="2.2"/>'},{k:'over',n:'俯瞰',i:'<path d="M3 7.5l6-2.5 6 2.5 6-2.5v11.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 5v11.5M15 7.5V19"/>'}];
// 畫質自動：先用最高，這支手機跑不動時自動降級並記住；省電固定用最低
function simAutoQ(){if(loadKV('simsave',false)===true)return 'lo';var q=loadKV('simautoq','hi');return SIMQ[q]?q:'hi'}
var SIM_SPD=[{k:3,n:'慢'},{k:8,n:'中'},{k:20,n:'快'}]; // 每秒前進的模擬步行分鐘
var SIM_DEP=['04:00','05:00','05:30','06:00','07:00','08:00'];
var SIMT={start:'登山口',hut:'山屋',camp:'營地',peak:'山頂',water:'水源',risk:'危險地形',jct:'岔路',view:'展望點',lake:'湖泊'};
var SIMC={start:'#2F5D7C',hut:'#8A5A2B',camp:'#6B7A3A',peak:'#B23A2E',water:'#2F7FA8',risk:'#D9822B',jct:'#6E6458',view:'#6E6458',lake:'#2F7FA8'};

// --- 小型矩陣工具 ---
function m4per(f,a,n,fa){var t=1/Math.tan(f/2),r=1/(n-fa);return [t/a,0,0,0,0,t,0,0,0,0,(n+fa)*r,-1,0,0,2*n*fa*r,0]}
function m4look(e,c,u){var z=v3n([e[0]-c[0],e[1]-c[1],e[2]-c[2]]),x=v3n(v3c(u,z)),y=v3c(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-v3d(x,e),-v3d(y,e),-v3d(z,e),1]}
function m4mul(a,b){var o=new Array(16);for(var c=0;c<4;c++)for(var r=0;r<4;r++){var s=0;for(var k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o}
function m4inv(m){var a=m,o=new Array(16),
 b00=a[0]*a[5]-a[1]*a[4],b01=a[0]*a[6]-a[2]*a[4],b02=a[0]*a[7]-a[3]*a[4],b03=a[1]*a[6]-a[2]*a[5],b04=a[1]*a[7]-a[3]*a[5],b05=a[2]*a[7]-a[3]*a[6],
 b06=a[8]*a[13]-a[9]*a[12],b07=a[8]*a[14]-a[10]*a[12],b08=a[8]*a[15]-a[11]*a[12],b09=a[9]*a[14]-a[10]*a[13],b10=a[9]*a[15]-a[11]*a[13],b11=a[10]*a[15]-a[11]*a[14],
 d=1/(b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
 o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d;o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d;o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d;o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;
 o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d;o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d;o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d;o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
 o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d;o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d;o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d;o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;
 o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d;o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d;o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d;o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;return o}
function v3n(v){var l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l]}
function v3c(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function v3d(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function simLerp(xs,ys,x){var n=xs.length;if(x<=xs[0])return ys[0];if(x>=xs[n-1])return ys[n-1];var lo=0,hi=n-1;while(hi-lo>1){var md=(lo+hi)>>1;if(xs[md]<=x)lo=md;else hi=md}var d=xs[hi]-xs[lo];return d?ys[lo]+(ys[hi]-ys[lo])*(x-xs[lo])/d:ys[lo]}

// --- 太陽位置（高度角、方位角，弧度；方位由北順時針） ---
function sunPos(dt,lat,lon){var rad=Math.PI/180,d=dt.getTime()/864e5+2440587.5-2451545,M=rad*(357.5291+.98560028*d),C=rad*(1.9148*Math.sin(M)+.02*Math.sin(2*M)+.0003*Math.sin(3*M)),L=M+C+rad*102.9372+Math.PI,e=rad*23.4397,
 dec=Math.asin(Math.sin(e)*Math.sin(L)),ra=Math.atan2(Math.sin(L)*Math.cos(e),Math.cos(L)),th=rad*(280.16+360.9856235*d)+lon*rad,H=th-ra,p=lat*rad,
 alt=Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(H)),az=Math.atan2(Math.sin(H),Math.cos(H)*Math.sin(p)-Math.tan(dec)*Math.cos(p))+Math.PI;
 return {alt:alt,az:az}}

// --- 光線與天色（依太陽高度） ---
function simLight(altDeg){
 var K=[[-18,[.04,.07,.14],[.09,.12,.2],.10,[.75,.8,1]],[-6,[.08,.12,.24],[.2,.22,.32],.16,[.78,.82,1]],[-2,[.22,.29,.45],[.72,.5,.42],.42,[1,.78,.66]],[3,[.36,.5,.72],[.96,.72,.52],.72,[1,.84,.7]],[12,[.42,.62,.84],[.82,.88,.9],1,[1,.97,.92]],[90,[.36,.58,.84],[.8,.88,.93],1.05,[1,1,1]]];
 if(altDeg<=K[0][0])return {top:K[0][1],hz:K[0][2],day:K[0][3],tint:K[0][4]};
 for(var i=1;i<K.length;i++)if(altDeg<=K[i][0]){var a=K[i-1],b=K[i],f=(altDeg-a[0])/(b[0]-a[0]);function mx(p,q){return p.map(function(v,j){return v+(q[j]-v)*f})}return {top:mx(a[1],b[1]),hz:mx(a[2],b[2]),day:a[3]+(b[3]-a[3])*f,tint:mx(a[4],b[4])}}
 var z=K[K.length-1];return {top:z[1],hz:z[2],day:z[3],tint:z[4]}}

// --- 著色器 ---
// 共用：雜訊、大氣散射天色、色調對應
var SIM_COM='uniform vec3 uTop,uHz,uSun,uSunC;uniform float uGlow,uHdr,uSkyOn;uniform sampler2D uSkyL;'
 +'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}'
 +'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}'
 +'vec3 skyL(vec3 r){vec2 hr=normalize(r.xz+vec2(1e-5,0.)),hs=normalize(uSun.xz+vec2(1e-5,0.));float az=acos(clamp(dot(hr,hs),-1.,1.))/3.14159;float el=asin(clamp(r.y,-1.,1.));float v=pow(clamp((el+.15)/1.7208,0.,1.),.5556);vec3 t=texture2D(uSkyL,vec2(az,v)).rgb;return t*t*6.+vec3(.004,.006,.012);}'
 +'vec3 skyc(vec3 r){if(uSkyOn>.5)return skyL(r);float y=max(r.y,0.),mu=dot(r,uSun);vec3 c=mix(uHz,uTop,pow(y,.42));float g=.8,ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);c+=uSunC*ph*.010*(1.-.6*y);c+=uSunC*uGlow*.42*pow(1.-y,4.)*pow(.5+.5*mu,5.);return c;}'
 +'vec3 tm(vec3 x){if(uHdr>.5)return x;vec3 k=step(.78,x);x=mix(x,.78+.22*(1.-exp(-(x-.78)/.22)),k);return clamp(mix(vec3(dot(x,vec3(.299,.587,.114))),x,1.06),0.,1.);}';
// 空氣透視：越遠越淡藍，低處（山谷）比高處更朦朧
var SIM_AF='float af(vec3 w,float dist){float hm=max(.5*(w.y+uCam.y)/uEx,0.);float dens=min(2.4,exp(-(hm-3000.)/2400.));return 1.-exp(-pow(dist/uFog,1.5)*dens);}'
 +'vec3 fcol(vec3 w){vec3 d=w-uCam;return skyc(normalize(vec3(d.x,.03*length(d.xz),d.z)));}';
var SIM_VS='attribute vec3 aP;attribute vec3 aN;attribute vec2 aT;attribute float aA;uniform mat4 uM;uniform float uEx;varying vec3 vW;varying vec3 vN;varying float vE;varying vec2 vT;varying float vA;void main(){vec3 p=vec3(aP.x,aP.y*uEx,aP.z);vW=p;vE=aP.y;vT=aT;vA=aA;vN=vec3(aN.x,aN.y/uEx,aN.z);gl_Position=uM*vec4(p,1.);}';
var SIM_FS='precision highp float;varying vec3 vW;varying vec3 vN;varying float vE;varying vec2 vT;varying float vA;uniform vec3 uCam,uAmb,uLd,uHd;uniform float uHasDet0;uniform vec4 uDetR0;uniform sampler2D uDet0;uniform float uEx,uDay,uFog,uHead,uSnow,uHasImg,uHasDet,uHoleOn,uShOn,uTSOn,uBump,uLkN;uniform vec4 uDetR,uHole,uShR,uTSR;uniform vec4 uLk[4];uniform float uT;uniform sampler2D uImg,uDet,uSh,uTS;'
 +SIM_COM+SIM_AF
 +'vec3 pal(float e){vec3 c=vec3(.55,.66,.70);if(e>1.5){c=mix(vec3(.55,.63,.40),vec3(.31,.46,.27),smoothstep(80.,900.,e));c=mix(c,vec3(.22,.35,.22),smoothstep(1300.,2300.,e));c=mix(c,vec3(.33,.41,.26),smoothstep(2750.,3150.,e));c=mix(c,vec3(.56,.56,.38),smoothstep(3100.,3450.,e));c=mix(c,vec3(.57,.54,.49),smoothstep(3550.,3850.,e));}return c;}'
 +'void main(){if(uHoleOn>0.&&vW.x>uHole.x&&vW.x<uHole.z&&vW.z>uHole.y&&vW.z<uHole.w)discard;vec3 n=normalize(vN);float sl=1.-n.y;float dist=length(vW-uCam);vec3 lit;'
 +'float sh=mix(1.,texture2D(uSh,(vW.xz-uShR.xy)*uShR.zw).r,uShOn),ao=vA;'
 +'if(uTSOn>0.){vec2 tq=(vW.xz-uTSR.xy)*uTSR.zw;if(tq.x>0.&&tq.y>0.&&tq.x<1.&&tq.y<1.){float ts=texture2D(uTS,tq).r;sh*=1.-ts*.72;ao*=1.-ts*.25;}}'
 +'if(uBump>0.&&dist<380.){float bk=uBump*exp(-dist/170.);vec2 p=vW.xz;float e0=n2(p*.9)*.6+n2(p*3.1)*.3+n2(p*9.)*.1,ex=n2((p+vec2(.2,0.))*.9)*.6+n2((p+vec2(.2,0.))*3.1)*.3+n2((p+vec2(.2,0.))*9.)*.1,ez=n2((p+vec2(0.,.2))*.9)*.6+n2((p+vec2(0.,.2))*3.1)*.3+n2((p+vec2(0.,.2))*9.)*.1;n=normalize(n+vec3(e0-ex,0.,e0-ez)*bk*2.2);}'
 +'float d=max(dot(n,uLd),0.)*sh;'
 +'float t=n2(vW.xz*.045)*.55+n2(vW.xz*.31)*.3+n2(vW.xz*2.1)*.15;'
 +'if(uHasImg>0.){vec3 c=texture2D(uImg,vT).rgb;vec2 dq=(vW.xz-uDetR.xy)*uDetR.zw;float e=min(min(dq.x,1.-dq.x),min(dq.y,1.-dq.y));vec3 cd=texture2D(uDet,clamp(dq,0.,1.)).rgb;c=mix(c,cd,uHasDet*smoothstep(0.,.06,e));if(uHasDet0>0.){vec2 dq0=(vW.xz-uDetR0.xy)*uDetR0.zw;float e0=min(min(dq0.x,1.-dq0.x),min(dq0.y,1.-dq0.y));if(e0>0.)c=mix(c,texture2D(uDet0,dq0).rgb,smoothstep(0.,.08,e0));}'
 +'c=pow(c,vec3(.9));{float l0=dot(c,vec3(.299,.587,.114)),bx=max(c.b-max(c.r,c.g)*.92,0.);c.b-=bx*smoothstep(.5,.08,l0)*.9;c.g+=bx*smoothstep(.5,.08,l0)*.25;}float md=n2(vW.xz*1.7)*.5+n2(vW.xz*5.3)*.3+n2(vW.xz*13.)*.2;c*=mix(1.,.90+.20*md,.12+.88*exp(-dist/240.));'
 +'float stp=smoothstep(.28,.6,sl)*exp(-dist/420.);if(stp>.01){float h=vW.y/uEx;vec2 rq=vec2(vW.x*.7+vW.z*.7,h*2.6);float rk=n2(rq*.35)*.5+n2(rq*1.3+7.)*.3+n2(vW.xz*4.+h)*.2;float lm=dot(c,vec3(.299,.587,.114));c=mix(c,vec3(lm)*vec3(1.02,.98,.93),stp*.55);c*=mix(1.,.72+.5*rk,stp*.85);}'
 +'lit=c*(uAmb*(.70+.14*n.y)*(.45+.55*ao)+uSunC*.58*d)*uDay*1.08;}'
 +'else{vec3 c=pal(vE);c=mix(c,vec3(.47,.44,.39),smoothstep(.30,.55,sl+(t-.5)*.12)*step(1.5,vE));c*=.84+.32*t;'
 +'if(uSnow>0.){float s=smoothstep(3250.,3650.,vE+90.*t)*(1.-smoothstep(.32,.58,sl));c=mix(c,vec3(.92,.93,.95),s*uSnow);}'
 +'lit=c*(uAmb*(.40+.22*n.y)*(.35+.65*ao)+uSunC*.92*d)*uDay;}'
 +'for(int li=0;li<4;li++){if(float(li)>=uLkN)break;vec4 L=uLk[li];float r=length(vW.xz-L.xy);float wm=(1.-smoothstep(L.z*.8,L.z,r))*(1.-smoothstep(.6,1.8,vE-L.w))*(1.-smoothstep(.05,.14,sl));if(wm>.01){vec3 v=normalize(uCam-vW);vec2 rp=vW.xz*.6;vec3 wn=normalize(vec3((n2(rp+vec2(uT*.3,0.))-.5)*.12,1.,(n2(rp*1.3+vec2(0.,uT*.25))-.5)*.12));float fr=.02+.98*pow(1.-max(dot(v,wn),0.),5.);vec3 rf=skyc(reflect(-v,wn));float spc=pow(max(dot(reflect(-uLd,wn),v),0.),180.)*sh;vec3 wc=mix(vec3(.03,.07,.08)*uAmb*uDay,rf*uDay,fr)+uSunC*spc*3.;lit=mix(lit,wc,wm);}}'
 +'if(uHead>0.){vec3 dv=normalize(vW-uCam);float k=exp(-dist/42.)*(.25+.75*smoothstep(.5,.93,dot(dv,uHd)));lit+=vec3(.40)*vec3(1.,.92,.76)*uHead*k;}'
 +'gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist))),1.);}';
var SIM_SKY_VS='attribute vec2 aQ;varying vec2 vQ;void main(){vQ=aQ;gl_Position=vec4(aQ,.9999,1.);}';
var SIM_SKY_FS='precision highp float;varying vec2 vQ;uniform mat4 uInv;uniform float uSunA,uStar,uCld,uT,uDay;uniform vec3 uAmb;'+SIM_COM
 +'float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.07+vec2(13.1,7.7);a*=.5;}return s;}'
 +'void main(){vec4 a=uInv*vec4(vQ,1.,1.),b=uInv*vec4(vQ,-1.,1.);vec3 r=normalize(a.xyz/a.w-b.xyz/b.w);vec3 c=skyc(r);'
 +'float s=max(dot(r,uSun),0.);float disc=smoothstep(.99988,.99994,s);c+=uSunC*(disc*(uHdr>.5?28.:6.)+pow(s,900.)*1.2+pow(s,14.)*.06)*uSunA;'
 +'if(uCld>0.&&r.y>.015){vec2 p=r.xz/(r.y+.06)*1.6+vec2(uT*.004,uT*.0016);float cv=fb(p*.9),cw=smoothstep(.50,.78,cv)*smoothstep(.015,.16,r.y);float th=fb(p*.9+uSun.xz*.06);float lit=clamp(.55+(cv-th)*5.,0.,1.);float fw=pow(s,6.);'
 +'vec3 cc=(uAmb*.62+uSunC*(.55+.9*fw)*lit)*uDay*1.05;float ci=smoothstep(.62,.9,fb(p*vec2(.35,2.4)+3.))*.35*smoothstep(.04,.3,r.y);c=mix(c,cc*max(1.,length(c)*.9),cw*uCld);c=mix(c,c+uSunC*.25*(.6+fw),ci*uCld*(1.-cw));}'
 +'if(uStar>0.&&r.y>.05){vec2 g=floor(r.xz/(r.y+.25)*260.);float h=hs(g);c+=vec3(.9,.92,1.)*step(.9975,h)*uStar*(.5+.5*hs(g+3.));}'
 +'if(r.y<0.)c=skyc(vec3(r.x,0.,r.z))*(1.-.25*min(1.,-r.y*4.));gl_FragColor=vec4(tm(c),1.);}';
var SIM_RB_VS='attribute vec3 aP;attribute vec2 aD;uniform mat4 uM;uniform float uEx;varying float vD;varying float vS;varying vec3 vW;void main(){vec3 p=vec3(aP.x,aP.y*uEx,aP.z);vD=aD.x;vS=aD.y;vW=p;gl_Position=uM*vec4(p,1.);}';
var SIM_RB_FS='precision highp float;varying float vD;varying float vS;varying vec3 vW;uniform float uS,uDay,uFog,uDash,uA,uT,uHdr;uniform vec3 uCam,uHz;'
 +'void main(){bool done=vD<uS;float e=abs(vS),edge=smoothstep(1.,.55,e),core=smoothstep(.55,0.,e);vec3 c;float a;'
 +'if(done){c=mix(vec3(.62,.16,.12),vec3(.88,.30,.22),core);a=edge*.62;}'
 +'else{c=mix(vec3(.96,.90,.78),vec3(1.,.98,.93),core);a=edge*(.38+.22*core);float ah=vD-uS;if(uDash>0.){float m=mod(vD-uT*uDash*.35,uDash);a*=mix(1.,.45,step(uDash*.55,m));}a*=mix(1.,.55,smoothstep(1500.,6000.,ah));}'
 +'float dist=length(vW-uCam);float f=1.-exp(-pow(dist/uFog,2.));a*=smoothstep(3.,10.,dist)*.6+.4*smoothstep(1.,4.,dist);c*=max(uDay,.62)*(uHdr>.5?1.08:1.);gl_FragColor=vec4(mix(c,uHz,f*.75),a*uA);}';
// 雲海：兩層流動的雲，靠山的地方自然淡出
var SIM_CL_VS='attribute vec2 aQ;uniform mat4 uM;uniform float uEx,uH;varying vec3 vW;void main(){vW=vec3(aQ.x,uH*uEx,aQ.y);gl_Position=uM*vec4(vW,1.);}';
var SIM_CL_FS='precision highp float;varying vec3 vW;uniform sampler2D uCM;uniform vec4 uCMR;uniform float uT,uDay,uFog,uEx,uA,uK;uniform vec3 uCam,uAmb,uLd;'+SIM_COM+SIM_AF
 +'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+vec2(17.1,9.3);a*=.5;}return s;}'
 +'float fb3(vec2 p){return .5*n2(p)+.25*n2(p*2.03+vec2(17.1,9.3))+.125*n2(p*4.12+vec2(51.,28.));}'
 +'void main(){float m=texture2D(uCM,(vW.xz-uCMR.xy)*uCMR.zw).r;if(m<.01)discard;vec2 q=vW.xz/1500.+vec2(uT*.006,uT*.0022)+uK*.35;float f=fbm(q);float den=smoothstep(.36+uK*.16,.72+uK*.06,f);'
 +'float a=den*m*uA;if(a<.01)discard;'
 +'float f3=fb3(q),fx=fb3(q+vec2(.015,0.)),fz=fb3(q+vec2(0.,.015));f=mix(f,f3,0.);vec3 nn=normalize(vec3((f3-fx)*30.,1.,(f3-fz)*30.));float d=max(dot(nn,uLd),0.);'
 +'vec3 col=(uAmb*.80+uSunC*.70*d)*uDay*mix(.80,1.08,den)*mix(.74,1.06,uK)+uSunC*pow(max(dot(normalize(uCam-vW),-uLd),0.),4.)*.25*(1.-den)*uDay;float dist=length(vW-uCam);'
 +'gl_FragColor=vec4(tm(mix(col,fcol(vW),af(vW,dist)*.85)),a);}';
// 立體樹木：面向相機的樹形看板（針葉、闊葉、高山矮灌叢）
var SIM_TR_VS='attribute vec3 aB;attribute vec4 aC;attribute vec3 aK;uniform mat4 uM;uniform float uEx;uniform vec3 uCam;varying vec2 vQ;varying vec3 vK;varying vec3 vW;varying vec2 vB;varying float vS;varying vec3 vRt;varying vec3 vFw;'
 +'void main(){vec3 b=vec3(aB.x,aB.y*uEx,aB.z);vec3 tc=uCam-b;vec3 fw=normalize(vec3(tc.x,0.,tc.z));vec3 rt=vec3(fw.z,0.,-fw.x);float w=aC.z*(aC.w<0.?.40:.24);'
 +'vec3 p=b+rt*aC.x*w+vec3(0.,aC.y*aC.z,0.);vQ=aC.xy;vK=aK;vW=p;vB=aB.xz;vS=aC.w;vRt=rt;vFw=fw;gl_Position=uM*vec4(p,1.);}';
var SIM_TR_FS='precision highp float;varying vec2 vQ;varying vec3 vK;varying vec3 vW;varying vec2 vB;varying float vS;varying vec3 vRt;varying vec3 vFw;uniform vec3 uCam,uAmb,uLd,uHd;uniform float uEx,uDay,uFog,uShOn,uHead,uAT;uniform vec4 uShR;uniform sampler2D uSh;'+SIM_COM+SIM_AF
 +'uniform vec3 uCe,uMe;uniform float uClr;float clrK(vec3 p){vec3 ab=uMe-uCe;float t=clamp(dot(p-uCe,ab)/max(dot(ab,ab),1e-3),0.,1.);float d=length(p-uCe-ab*t);return smoothstep(1.6,4.2,d);}void main(){if(uClr>0.){float ck=clrK(vW);if(ck<.999&&fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>ck)discard;}float x=vQ.x,y=vQ.y,sd=abs(vS),al,nx,tr=0.;'
 +'if(vS>0.){float yy=(y-.07)/.93;if(y<.07){al=smoothstep(.075,.045,abs(x));tr=1.;nx=x/.075;}else{float ti=5.+floor(sd*4.),ph=fract(yy*ti+sd*5.);float bump=.70+.30*smoothstep(0.,.8,ph)*(1.-smoothstep(.8,1.,ph));'
 +'float w=pow(max(1.-yy,0.),1.05)*bump*.96+.015;w*=.86+.28*n2(vec2(yy*20.,sd*53.));al=smoothstep(0.,.07,w-abs(x));nx=clamp(x/max(w,.05),-1.,1.);}}'
 +'else{vec2 q=vec2(x,y);float d=min(length((q-vec2(0.,.64))/vec2(.94,.36)),min(length((q-vec2(-.38,.50))/vec2(.56,.28)),length((q-vec2(.38,.52))/vec2(.56,.28))));float r=1.-.16*n2(q*8.+sd*17.);'
 +'al=smoothstep(r,r-.10,d);nx=clamp(x,-1.,1.);if(al<.5&&y<.36&&abs(x)<.07){al=1.;tr=1.;}}'
 +'if(al<uAT)discard;'
 +'vec3 col=tr>0.?vec3(.20,.15,.11):vK*(.68+.42*y)*(.74+.44*n2(vec2(x*7.,y*13.)+sd*9.));'
 +'vec3 n=normalize(vRt*nx*.9+vec3(0.,.45,0.)+vFw*sqrt(max(0.,1.-nx*nx)));float sh=mix(1.,texture2D(uSh,(vB-uShR.xy)*uShR.zw).r,uShOn);float d=max(dot(n,uLd),0.)*sh;float dist=length(vW-uCam);'
 +'vec3 lit=col*(uAmb*(.48+.32*y)*.85+uSunC*.82*d)*uDay;'
 +'if(uHead>0.){vec3 dv=normalize(vW-uCam);lit+=col*vec3(1.,.92,.76)*uHead*exp(-dist/40.)*smoothstep(.55,.92,dot(dv,uHd))*1.4;}'
 +'gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist))),al);}';

function simProg(gl,vs,fs){function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
 var p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
 var u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(var i=0;i<n;i++){var a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return {p:p,u:u}}

// --- 地形：Terrarium 高程圖塊（可離線快取），失敗時用內建簡圖並對齊路線高度 ---
function simDemTile(z,x,y){return new Promise(function(res){var im=new Image(),done=false;im.crossOrigin='anonymous';
 var to=setTimeout(function(){if(!done){done=true;res(null)}},9000);
 im.onload=function(){if(done)return;done=true;clearTimeout(to);try{var c=document.createElement('canvas');c.width=c.height=256;var x2=c.getContext('2d',{willReadFrequently:true});x2.drawImage(im,0,0);var d=x2.getImageData(0,0,256,256).data,E=new Float32Array(65536);for(var i=0;i<65536;i++)E[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;res(E)}catch(e){res(null)}};
 im.onerror=function(){if(done)return;done=true;clearTimeout(to);res(null)};im.src=simDemUrl(z,x,y)})}
function simBaseH(lat,lon){if(!BASE.E)buildBase();var fx=(lon2x(lon)-BASE.x0)/(BASE.x1-BASE.x0)*BASE.NW,fy=(lat2y(lat)-BASE.y0)/(BASE.y1-BASE.y0)*BASE.NH;
 var x=Math.max(0,Math.min(BASE.NW-1.001,fx)),y=Math.max(0,Math.min(BASE.NH-1.001,fy)),i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,W=BASE.NW,E=BASE.E;
 function g(ii,jj){return Math.max(0,E[jj*W+ii])}return g(i,j)*(1-a)*(1-b)+g(i+1,j)*a*(1-b)+g(i,j+1)*(1-a)*b+g(i+1,j+1)*a*b}

function simBuild(m,uint,prog){return simLdem().then(function(){
 var la1=90,la2=-90,lo1=180,lo2=-180;m.ll.forEach(function(p){la1=Math.min(la1,p[1]);la2=Math.max(la2,p[1]);lo1=Math.min(lo1,p[0]);lo2=Math.max(lo2,p[0])});
 var lat0=(la1+la2)/2,lon0=(lo1+lo2)/2,KX=111320*Math.cos(lat0*Math.PI/180),KY=110574;
 var ex=(lo2-lo1)*KX,ey=(la2-la1)*KY,ext=Math.max(ex,ey),mg=Math.max(2200,ext*.22);
 var W=ex+2*mg,H=ey+2*mg;if(W<H*.6)W=H*.6;if(H<W*.6)H=W*.6;
 var maxV=uint?160000:65000,cell=Math.max(12,Math.sqrt(W*H/maxV)),NX=Math.floor(W/cell)+1,NY=Math.floor(H/cell)+1;
 var x0=-W/2,z0=-H/2; // X 向東，Z 向南
 function toLL(X,Z){return [lat0-Z/KY,lon0+X/KX]}
 function toXZ(lat,lon){return [(lon-lon0)*KX,-(lat-lat0)*KY]}
 var g={lat0:lat0,lon0:lon0,KX:KX,KY:KY,x0:x0,z0:z0,cell:cell,NX:NX,NY:NY,W:W,H:H,toLL:toLL,toXZ:toXZ,h:new Float32Array(NX*NY),ext:Math.max(W,H)};
 var nw=toLL(x0,z0),se=toLL(x0+W,z0+H);
 function span(z){var n=Math.pow(2,z);return [Math.floor(lon2x(nw[1])*n),Math.floor(lat2y(nw[0])*n),Math.floor(lon2x(se[1])*n),Math.floor(lat2y(se[0])*n)]}
 // 高程：z13（約 19 公尺）優先，圖塊太多才降級
 var Z=9;for(var z=13;z>=9;z--){var q=span(z);if((q[2]-q[0]+1)*(q[3]-q[1]+1)<=64){Z=z;break}}
 var sp=span(Z),jobs=[];for(var ty=sp[1];ty<=sp[3];ty++)for(var tx=sp[0];tx<=sp[2];tx++)jobs.push([tx,ty]);
 // 航照底圖：整個範圍一張貼圖，解析度依範圍調整
 var maxT=4096,IZ=11;for(var z2=16;z2>=11;z2--){var q2=span(z2);if((q2[2]-q2[0]+1)*256<=maxT&&(q2[3]-q2[1]+1)*256<=maxT){IZ=z2;break}}
 var isp=span(IZ);g.img={z:IZ,X0:isp[0],Y0:isp[1],cols:isp[2]-isp[0]+1,rows:isp[3]-isp[1]+1};
 var done=0;
 return Promise.all(jobs.map(function(j){return (IN_PREVIEW?Promise.resolve(null):simDemTile(Z,j[0],j[1])).then(function(r){done++;prog&&prog('正在載入地形 '+done+' / '+jobs.length);return r})})).then(function(tiles){
  var T={},ok=0,loc=0;jobs.forEach(function(j,i){if(tiles[i]){T[j[0]+'/'+j[1]]=tiles[i];ok++;if(LDEM.z===Z&&LDEM.tiles[j[0]+'/'+j[1]])loc++}});
  var N=Math.pow(2,Z),miss=0;
  // 雙三次內插：地形平順、沒有一格一格的折角
  var lk='',lt=null;function at(X,Y){var tx=Math.floor(X/256),ty=Math.floor(Y/256),k=tx+'/'+ty,t;if(k===lk)t=lt;else{t=T[k];lk=k;lt=t}if(!t)return null;return t[(Y-ty*256)*256+(X-tx*256)]}
  function cr(p0,p1,p2,p3,t){return p1+.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)))}
  function demH(lat,lon){var X=lon2x(lon)*N*256-.5,Y=lat2y(lat)*N*256-.5,i=Math.floor(X),j=Math.floor(Y),a=X-i,b=Y-j,R=[];
   for(var q=-1;q<=2;q++){var r0=at(i-1,j+q),r1=at(i,j+q),r2=at(i+1,j+q),r3=at(i+2,j+q);if(r1==null||r2==null){if(q===0||q===1)return r1!=null?r1:r2;R.push(null);continue}R.push(cr(r0==null?r1:r0,r1,r2,r3==null?r2:r3,a))}
   if(R[1]==null||R[2]==null)return R[1]!=null?R[1]:R[2];return cr(R[0]==null?R[1]:R[0],R[1],R[2],R[3]==null?R[2]:R[3],b)}
  for(var j=0;j<NY;j++)for(var i=0;i<NX;i++){var ll=toLL(x0+i*cell,z0+j*cell),v=ok?demH(ll[0],ll[1]):null;if(v==null){v=simBaseH(ll[0],ll[1]);miss++}g.h[j*NX+i]=Math.max(0,v)}
  g.dem=ok>0&&miss<NX*NY*.3;g.demH=ok?demH:null;g.local=loc>0&&loc>=ok*.8;g.demZ=Z;
  return g.dem&&!IN_PREVIEW?simFar(g,uint,prog).then(function(){return g}):g})})}
// 遠景地形：方圓約 25–40 公里的低解析地形與航照，看得到遠方的山脈與山名
function simFar(g,uint,prog){var FR=Math.max(24000,Math.min(40000,g.ext*1.6)),N=uint?400:250,cell=2*FR/(N-1),x0=-FR,z0=-FR;
 var nw=g.toLL(x0,z0),se=g.toLL(x0+2*FR,z0+2*FR);function span(z){var n=Math.pow(2,z);return [Math.floor(lon2x(nw[1])*n),Math.floor(lat2y(nw[0])*n),Math.floor(lon2x(se[1])*n),Math.floor(lat2y(se[0])*n)]}
 var Z=9;for(var z=11;z>=8;z--){var q=span(z);if((q[2]-q[0]+1)*(q[3]-q[1]+1)<=25){Z=z;break}}var sp=span(Z),jobs=[];for(var ty=sp[1];ty<=sp[3];ty++)for(var tx=sp[0];tx<=sp[2];tx++)jobs.push([tx,ty]);
 var IZ=9;for(var z2=13;z2>=9;z2--){var q2=span(z2);if(q2[2]-q2[0]+1<=8&&q2[3]-q2[1]+1<=8){IZ=z2;break}}var isp=span(IZ);
 var done=0;return Promise.all(jobs.map(function(j){return simDemTile(Z,j[0],j[1]).then(function(r){done++;prog&&prog('正在載入遠景地形 '+done+' / '+jobs.length);return r})})).then(function(tiles){
  var T={},ok=0;jobs.forEach(function(j,i){if(tiles[i]){T[j[0]+'/'+j[1]]=tiles[i];ok++}});if(ok<jobs.length*.6)return;
  var NN=Math.pow(2,Z),lk='',lt=null;function at(X,Y){var tx=Math.floor(X/256),ty=Math.floor(Y/256),k=tx+'/'+ty,t;if(k===lk)t=lt;else{t=T[k];lk=k;lt=t}if(!t)return null;return t[(Y-ty*256)*256+(X-tx*256)]}
  function fh(lat,lon){var X=lon2x(lon)*NN*256-.5,Y=lat2y(lat)*NN*256-.5,i=Math.floor(X),j=Math.floor(Y),a=X-i,b=Y-j,v00=at(i,j),v10=at(i+1,j),v01=at(i,j+1),v11=at(i+1,j+1);if(v00==null||v10==null||v01==null||v11==null)return v00!=null?v00:0;return v00*(1-a)*(1-b)+v10*a*(1-b)+v01*(1-a)*b+v11*a*b}
  var h=new Float32Array(N*N),gx0=g.x0,gz0=g.z0,gx1=g.x0+(g.NX-1)*g.cell,gz1=g.z0+(g.NY-1)*g.cell;
  for(var j=0;j<N;j++)for(var i=0;i<N;i++){var X=x0+i*cell,Zz=z0+j*cell,v;if(X>gx0&&X<gx1&&Zz>gz0&&Zz<gz1)v=simHg(g.h,g.NX,g.x0,g.z0,g.cell,X,Zz,g.NY);else{var ll=g.toLL(X,Zz);v=fh(ll[0],ll[1])}h[j*N+i]=Math.max(0,v)}
  g.far={x0:x0,z0:z0,cell:cell,N:N,R:FR,h:h,img:{z:IZ,X0:isp[0],Y0:isp[1],cols:isp[2]-isp[0]+1,rows:isp[3]-isp[1]+1}}})}
// 航點座標 → 底圖貼圖座標
function simUV(g,lat,lon){return simUVi(g.img,lat,lon)}
function simUVi(I,lat,lon){var n=Math.pow(2,I.z);return [(lon2x(lon)*n-I.X0)/I.cols,(lat2y(lat)*n-I.Y0)/I.rows]}

function simH(g,X,Z){var P=SIM&&SIM.inner;if(P&&X>P.x0&&X<P.x0+P.size&&Z>P.z0&&Z<P.z0+P.size)return simHg(P.h,P.N,P.x0,P.z0,P.cell,X,Z);var F=g.far;if(F&&(X<g.x0||Z<g.z0||X>g.x0+(g.NX-1)*g.cell||Z>g.z0+(g.NY-1)*g.cell))return simHg(F.h,F.N,F.x0,F.z0,F.cell,X,Z);return simHg(g.h,g.NX,g.x0,g.z0,g.cell,X,Z,g.NY)}
function simHg(h,N,x0,z0,cell,X,Z,NY){var fx=(X-x0)/cell,fz=(Z-z0)/cell,i=Math.max(0,Math.min(N-2,Math.floor(fx))),j=Math.max(0,Math.min((NY||N)-2,Math.floor(fz))),a=Math.max(0,Math.min(1,fx-i)),b=Math.max(0,Math.min(1,fz-j));
 // 與網格三角形一致的內插（對角線 i,j → i+1,j+1）
 var h00=h[j*N+i],h10=h[j*N+i+1],h01=h[(j+1)*N+i],h11=h[(j+1)*N+i+1];return a>=b?h00+(h10-h00)*a+(h11-h10)*b:h00+(h11-h01)*a+(h01-h00)*b}

// --- 航照：載入圖塊拼成貼圖（國土測繪中心正射影像，跨網域需 CORS；失敗就保留上色地形） ---
function simImgTiles(z,X0,Y0,cols,rows,prog,tok,under){var c=document.createElement('canvas');c.width=cols*256;c.height=rows*256;var x=c.getContext('2d'),L=[],ok=0,fail=0,done=0;if(under)under(x,c.width,c.height);
 for(var j=0;j<rows;j++)for(var i=0;i<cols;i++)L.push([i,j]);
 return new Promise(function(res){var k=0,run=0;function next(){if(SIM&&tok&&SIM.token!==tok){res(null);return}
   if(done===L.length){res(ok>=L.length*(under?.3:.6)?c:null);return}
   if(done>=8&&ok===0){res(null);return} // 前幾塊都失敗：多半是不允許跨網域，直接放棄
   while(run<8&&k<L.length){(function(p){run++;var im=new Image();im.crossOrigin='anonymous';var fin=function(good){if(good){try{x.drawImage(im,p[0]*256,p[1]*256);ok++}catch(e){fail++}}else fail++;run--;done++;prog&&prog(done,L.length);next()};
     im.onload=function(){fin(true)};im.onerror=function(){fin(false)};im.src=IMG_URL+z+'/'+(Y0+p[1])+'/'+(X0+p[0])})(L[k++])}}
  next()})}
function simTex(gl,canvas,mip){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 var src=canvas;if(mip){var w=1;while(w<canvas.width)w*=2;var h=1;while(h<canvas.height)h*=2;var mx=gl.getParameter(gl.MAX_TEXTURE_SIZE)||4096;w=Math.min(w,mx);h=Math.min(h,mx);if(w!==canvas.width||h!==canvas.height){var c2=document.createElement('canvas');c2.width=w;c2.height=h;var x2=c2.getContext('2d');x2.imageSmoothingQuality='high';x2.drawImage(canvas,0,0,w,h);src=c2}}
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,src);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 if(mip){gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);var an=gl.getExtension('EXT_texture_filter_anisotropic')||gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))}
 else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t}
function simLoadImg(S){var g=S.g,I=g.img,tok=S.token;if(IN_PREVIEW){S.imgState='preview';return}
 S.imgState='loading';simStatus('正在載入航照…');
 simImgTiles(I.z,I.X0,I.Y0,I.cols,I.rows,function(d,n){simStatus('正在載入航照 '+d+' / '+n)},tok).then(function(c){if(!SIM||SIM.token!==tok)return;
  if(!c){S.imgState='fail';simStatus('');simNotes();return}
  S.imgCanvas=c;S.imgTex=simTex(S.gl,c,true);S.imgState='ok';simStatus('');simNotes();simFrame();
  var F=g.far;if(F)simImgTiles(F.img.z,F.img.X0,F.img.Y0,F.img.cols,F.img.rows,null,tok).then(function(c2){if(!SIM||SIM.token!==tok||!c2)return;S.farTex=simTex(S.gl,c2,true);simFrame()})})}
// 近處高解析航照：以山友為中心約 4.5 公里，隨移動更新
function simDetail(S){simDetailNear(S);if(S.imgState!=='ok'||S.detLoading)return;var me=simAt(S.s),z=S.view==='over'?Math.min(16,S.g.img.z+2):S.view==='drone'?16:17,half=z>=17?1200:z===16?2400:4800;if(z<=S.g.img.z)return;
 if(S.det&&S.det.z===z&&Math.hypot(me[0]-S.det.cx,me[1]-S.det.cz)<half*.45)return;
 var g=S.g,ll=g.toLL(me[0],me[1]),n=Math.pow(2,z),cx=Math.floor(lon2x(ll[1])*n),cy=Math.floor(lat2y(ll[0])*n),X0=cx-3,Y0=cy-3,tok=S.token;
 var I=g.img,k=Math.pow(2,z-I.z),bc=S.imgCanvas;
 S.detLoading=true;simImgTiles(z,X0,Y0,8,8,null,tok,function(x,w,h){if(bc)x.drawImage(bc,X0*256/k-I.X0*256,Y0*256/k-I.Y0*256,w/k,h/k,0,0,w,h)}).then(function(c){if(!SIM||SIM.token!==tok)return;S.detLoading=false;if(!c)return;
  var a=g.toXZ(y2lat(Y0/n),x2lon(X0/n)),b=g.toXZ(y2lat((Y0+8)/n),x2lon((X0+8)/n));
  if(S.det&&S.det.tex)S.gl.deleteTexture(S.det.tex);S.det={z:z,X0:X0,Y0:Y0,cx:me[0],cz:me[1],cv:c,tex:simTex(S.gl,c,true),r:[a[0],a[1],1/(b[0]-a[0]),1/(b[1]-a[1])]};simFrame()})}
// 鏡頭附近的高解析航照（第 18 級，約 0.5 公尺一像素）：空拍與第三人稱貼近地面時不再糊
function simDetailNear(S){if((S.imgState!=='ok'&&S.imgState!=='loading')||!S.g||!S.g.img||S.view==='over'||S.det0Loading)return;var me=simAt(S.s),z=18;
 if(S.det0&&Math.hypot(me[0]-S.det0.cx,me[1]-S.det0.cz)<260)return;
 var g=S.g,ll=g.toLL(me[0],me[1]),n=Math.pow(2,z),cx=Math.floor(lon2x(ll[1])*n),cy=Math.floor(lat2y(ll[0])*n),X0=cx-4,Y0=cy-4,tok=S.token,src=S.det&&S.det.cv?S.det:null;
 S.det0Loading=true;simImgTiles(z,X0,Y0,8,8,null,tok,function(x,w,h){var I=src?{z:src.z,X0:src.X0,Y0:src.Y0}:g.img,k=Math.pow(2,z-I.z),bc=src?src.cv:S.imgCanvas;if(bc)x.drawImage(bc,X0*256/k-I.X0*256,Y0*256/k-I.Y0*256,w/k,h/k,0,0,w,h)}).then(function(c){if(!SIM||SIM.token!==tok)return;S.det0Loading=false;if(!c)return;
  var a=g.toXZ(y2lat(Y0/n),x2lon(X0/n)),b=g.toXZ(y2lat((Y0+8)/n),x2lon((X0+8)/n));
  if(S.det0&&S.det0.tex)S.gl.deleteTexture(S.det0.tex);S.det0={z:z,cx:me[0],cz:me[1],tex:simTex(S.gl,c,true),r:[a[0],a[1],1/(b[0]-a[0]),1/(b[1]-a[1])]};simFrame()})}
// 近處細網格地形：以山友為中心 4 公里，約 16 公尺一格
function simInner(S){var g=S.g;if(!g.demH||S.view==='over')return;var me=simAt(S.s);
 if(S.inner&&Math.hypot(me[0]-S.inner.cx,me[1]-S.inner.cz)<1100)return;
 var size=4000,N=250,cell=size/(N-1),x0=me[0]-size/2,z0=me[1]-size/2,h=new Float32Array(N*N);
 for(var j=0;j<N;j++)for(var i=0;i<N;i++){var X=x0+i*cell,Z=z0+j*cell,ll=g.toLL(X,Z),v=g.demH(ll[0],ll[1]);h[j*N+i]=v==null?simHg(g.h,g.NX,g.x0,g.z0,g.cell,X,Z,g.NY):Math.max(0,v)}
 // 外圈加一圈往下的裙邊，接縫處不會露出縫隙
 var M=N+2,V=new Float32Array(M*M*9),c2=2*cell,ao=simAO(h,N,N,cell);
 for(var j2=0;j2<M;j2++)for(var i2=0;i2<M;i2++){var ii=Math.max(0,Math.min(N-1,i2-1)),jj=Math.max(0,Math.min(N-1,j2-1)),k=jj*N+ii,ring=(i2===0||j2===0||i2===M-1||j2===M-1),
  hl=h[jj*N+Math.max(0,ii-1)],hr=h[jj*N+Math.min(N-1,ii+1)],hu=h[Math.max(0,jj-1)*N+ii],hd=h[Math.min(N-1,jj+1)*N+ii],nn=v3n([(hl-hr)/c2,1,(hu-hd)/c2]),X2=x0+ii*cell,Z2=z0+jj*cell,ll2=g.toLL(X2,Z2),uv=simUV(g,ll2[0],ll2[1]),o=(j2*M+i2)*9;
  V[o]=X2;V[o+1]=h[k]-(ring?40:0);V[o+2]=Z2;V[o+3]=nn[0];V[o+4]=nn[1];V[o+5]=nn[2];V[o+6]=uv[0];V[o+7]=uv[1];V[o+8]=ao[k]}
 var I=new Uint16Array((M-1)*(M-1)*6),q=0;for(var a=0;a<M-1;a++)for(var b=0;b<M-1;b++){var p=a*M+b,p2=p+1,p3=p+M,p4=p3+1;I[q++]=p;I[q++]=p4;I[q++]=p2;I[q++]=p;I[q++]=p3;I[q++]=p4}
 var gl=S.gl;if(S.inner){gl.deleteBuffer(S.inner.vb);gl.deleteBuffer(S.inner.ib);if(S.inner.shTex)gl.deleteTexture(S.inner.shTex)}
 var vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);var ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
 S.inner={cx:me[0],cz:me[1],x0:x0,z0:z0,size:size,cell:cell,N:N,h:h,vb:vb,ib:ib,nI:I.length};S.rbW=0}
function simStatus(t){var e=$('#smstat');if(!e)return;e.textContent=t;e.hidden=!t}
function simNotes(){var S=SIM;if(!S||!S.g)return;var g=S.g,m=S.m,n=[];
 if(!g.dem)n.push(IN_PREVIEW?'預覽頁連不到地形資料，先用簡化地形；裝到手機後會顯示真實地形。':'連不到地形資料，先用簡化地形；連網或下載離線地圖後會顯示真實地形。');
 if(S.imgState==='fail')n.push('航照暫時載入不到，先用地形上色。');
 if(!m.built)n.push('步道位置為概略連線，校正後會沿實際步道。');else if(!m.verified)n.push('步道位置依 OpenStreetMap，但和官方里程差異大，僅供參考。');
 $('#smnote').textContent=n.join(' ');$('#smnote').hidden=!n.length;
 $('#smattr').textContent='地形 © '+(g.local?'內政部 20 公尺 DTM':'Mapzen')+(S.imgState==='ok'?'・航照 © 內政部國土測繪中心':'')}

// --- 路線：沿線重新取樣、航點錨點、時間軸 ---
function simPath(m,g){
 var P=[],D=[],step=Math.max(4,Math.min(25,g.cell*.5));
 for(var i=0;i<m.ll.length;i++){var q=g.toXZ(m.ll[i][1],m.ll[i][0]);if(!i){P.push(q);D.push(0);continue}var p=P[P.length-1],L=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(1,Math.ceil(L/step)),d0=D[D.length-1];
  for(var k=1;k<=n;k++){P.push([p[0]+(q[0]-p[0])*k/n,p[1]+(q[1]-p[1])*k/n]);D.push(d0+L*k/n)}}
 var len=D[D.length-1],sc=m.len/(len||1);for(var i2=0;i2<D.length;i2++)D[i2]*=sc; // 以路線模型的長度為準
 return {P:P,D:D,len:m.len}}
function simAnchors(m){var A=[],pf=m.track?1:paceF(),t=0;
 m.wps.forEach(function(w,i){var s=m.built&&w.bk!=null?w.bk*1000:m.cum[Math.min(i,m.cum.length-1)];if(i)t+=(w.m||0)*pf;if(A.length&&s<A[A.length-1].s)s=A[A.length-1].s;A.push({s:s,km:w.k,t:t,w:w,i:i})});
 A[A.length-1].s=Math.max(A[A.length-1].s,m.len);
 // 多個航點擠在同一位置時，依官方里程在前後不同位置之間分開
 for(var i=1;i<A.length-1;i++){if(A[i].s>A[i-1].s+1)continue;var j=i;while(j<A.length-1&&A[j].s<=A[i-1].s+1)j++;var a=A[i-1],b=A[j];if(b.s<=a.s+1){i=j;continue}
  for(var q=i;q<j;q++){var f=(b.km>a.km)?(A[q].km-a.km)/(b.km-a.km):(q-i+1)/(j-i+1);A[q].s=a.s+Math.max(0,Math.min(1,f))*(b.s-a.s)}i=j-1}
 return A}

// --- 開啟模擬 ---
function simOpen(m){
 if(SIM)simClose();
 var el=$('#sim');if(el.hidden&&typeof histPush==='function')histPush('sim');el.hidden=false;document.body.classList.add('simon');
 var cv=$('#smgl'),gl=null;try{gl=cv.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:false})||cv.getContext('experimental-webgl')}catch(e){}
 $('#smttl').textContent=m.r.name;$('#smload').hidden=false;$('#smload .spin').hidden=false;$('#smloadt').textContent='正在建立 3D 地形…';
 if(!gl){$('#smloadt').innerHTML='這台裝置不支援 3D 繪圖，無法顯示模擬。<br><button class="btn s tap" style="margin-top:14px" onclick="simClose()">返回路線</button>';$('#smload .spin').hidden=true;return}
 var uint=!!gl.getExtension('OES_element_index_uint');
 var pl=PLANS.filter(function(p){return p.route===m.id&&!p.done&&parseYmd(p.date)>=new Date(new Date().toDateString())}).sort(function(a,b){return a.date<b.date?-1:1})[0];
 SIM={m:m,gl:gl,cv:cv,ov:$('#smov'),view:'tp',mode:SIMV.some(function(v){return v.k===loadKV('simview5','drone')})?loadKV('simview5','drone'):'drone',wxOn:loadKV('simwx',false)===true,meOn:loadKV('simme',true)!==false,orbDone:{},s:0,play:false,spd:loadKV('simspd',8),dep:loadKV('simdep','05:30'),timeOn:loadKV('simtime2',false)===true,fxCloud:true,q:simAutoQ(),fxTree:true,last:0,raf:0,passed:{},date:pl?parseYmd(pl.date):new Date(),plan:!!pl,token:{}};
 var tok=SIM.token;SIM.view=SIM.mode==='cine'?'tp':SIM.mode;simCamReset(SIM,true);simUI();simGeoStart(SIM);if(SIM.wxOn)simWxLoad(SIM);
 simBuild(m,uint,function(t){$('#smloadt').textContent=t}).then(function(g){if(!SIM||SIM.token!==tok)return;
  SIM.g=g;SIM.path=simPath(m,g);SIM.A=simAnchors(m);SIM.days=simDays(m,SIM.A);
  if(!g.dem)simFitPath(g,SIM.path,m);
  try{simGL(SIM)}catch(err){$('#smloadt').textContent='3D 地形建立失敗，請稍後再試。';$('#smload .spin').hidden=true;return}
  $('#smload').hidden=true;simNotes();
  simProfile();simFrame(true);simLoadImg(SIM);
 })}

// 簡化地形時，把路線附近的地形拉到路線實際高度，避免步道浮空或鑽地
function simFitPath(g,path,m){var S=[],stp=Math.max(1,Math.floor(path.P.length/260));
 for(var i=0;i<path.P.length;i+=stp){var p=path.P[i],e=simProfE(m,path.D[i]);S.push([p[0],p[1],e-simH(g,p[0],p[1])])}
 var sg=Math.max(700,g.cell*5),k2=1/(2*sg*sg);
 for(var j=0;j<g.NY;j++)for(var i2=0;i2<g.NX;i2++){var X=g.x0+i2*g.cell,Z=g.z0+j*g.cell,sw=0,sd=0;for(var q=0;q<S.length;q++){var dx=X-S[q][0],dz=Z-S[q][1],d2=dx*dx+dz*dz;if(d2>9*sg*sg)continue;var w=Math.exp(-d2*k2);sw+=w;sd+=w*S[q][2]}
  if(sw>0)g.h[j*g.NX+i2]=Math.max(0,g.h[j*g.NX+i2]+sd/(sw+.35))}}

function simDays(m,A){var B=[],it=m.r.itin||[],from=0,cum=0,end=A[A.length-1];
 for(var d=0;d<it.length-1;d++){var to=it[d].to;cum+=it[d].km||0;var hit=-1;
  for(var i=from+1;i<A.length-1;i++){var n=A[i].w.n;if(n===to||(to.indexOf(n)===0&&n.length>=2)){hit=i;break}}
  if(hit>0){if(!B.length||B[B.length-1].i!==hit)B.push({i:hit,s:A[hit].s,t:A[hit].t,n:A[hit].w.n});from=hit;continue}
  // 名稱對不上時，用行程累計里程估計過夜點
  if(cum>0&&cum<end.km-.3&&cum>A[from].km+.3){var s=simLerp(A.map(function(a){return a.km}),A.map(function(a){return a.s}),cum),t=simLerp(A.map(function(a){return a.km}),A.map(function(a){return a.t}),cum);B.push({i:-1,s:s,t:t,n:to})}}
 B.sort(function(a,b){return a.s-b.s});return B}
// 沿線數值
function simKm(s){var A=SIM.A;return simLerp(A.map(function(a){return a.s}),A.map(function(a){return a.km}),s)}
function simT(s){var A=SIM.A;return simLerp(A.map(function(a){return a.s}),A.map(function(a){return a.t}),s)}
function simSofT(t){var A=SIM.A;return simLerp(A.map(function(a){return a.t}),A.map(function(a){return a.s}),t)}
function simProfE(m,s){var pr=m.prof,km=m.built?s/1000:(SIM&&SIM.A?simKm(s):s/1000);return simLerp(pr.map(function(p){return p[0]}),pr.map(function(p){return p[1]}),km)}
function simProfKm(s){return SIM.m.built?s/1000:simKm(s)}
function simClock(s){var t=simT(s),B=SIM.days,day=1,tb=0;for(var i=0;i<B.length;i++)if(s>B[i].s+1){day++;tb=B[i].t}
 var hm=SIM.dep.split(':'),mins=(+hm[0])*60+(+hm[1])+(t-tb),d=new Date(SIM.date);d.setHours(0,0,0,0);d.setDate(d.getDate()+day-1);d.setMinutes(mins);return {day:day,d:d}}
function simAt(s){var P=SIM.path.P,D=SIM.path.D,i=Math.max(1,Math.min(D.length-1,(function(){var lo=0,hi=D.length-1;while(hi-lo>1){var md=(lo+hi)>>1;if(D[md]<=s)lo=md;else hi=md}return hi})())),f=(s-D[i-1])/((D[i]-D[i-1])||1);f=Math.max(0,Math.min(1,f));
 return [P[i-1][0]+(P[i][0]-P[i-1][0])*f,P[i-1][1]+(P[i][1]-P[i-1][1])*f]}

// --- GL 資源 ---
function simGL(S){var gl=S.gl,g=S.g;
 S.pT=simProg(gl,SIM_VS,SIM_FS);S.pS=simProg(gl,SIM_SKY_VS,SIM_SKY_FS);S.pR=simProg(gl,SIM_RB_VS,SIM_RB_FS);S.pC=simProg(gl,SIM_CL_VS,SIM_CL_FS);S.pTr=simProg(gl,SIM_TR_VS,SIM_TR_FS);
 var NX=g.NX,NY=g.NY,V=new Float32Array(NX*NY*9),h=g.h,c2=2*g.cell,ao=simAO(h,NX,NY,g.cell);
 for(var j=0;j<NY;j++)for(var i=0;i<NX;i++){var k=j*NX+i,o=k*9,hl=h[j*NX+Math.max(0,i-1)],hr=h[j*NX+Math.min(NX-1,i+1)],hu=h[Math.max(0,j-1)*NX+i],hd=h[Math.min(NY-1,j+1)*NX+i],n=v3n([(hl-hr)/c2,1,(hu-hd)/c2]);
  var ll=g.toLL(g.x0+i*g.cell,g.z0+j*g.cell),uv=simUV(g,ll[0],ll[1]);V[o]=g.x0+i*g.cell;V[o+1]=h[k];V[o+2]=g.z0+j*g.cell;V[o+3]=n[0];V[o+4]=n[1];V[o+5]=n[2];V[o+6]=uv[0];V[o+7]=uv[1];V[o+8]=ao[k]}
 var big=NX*NY>65535,I=big?new Uint32Array((NX-1)*(NY-1)*6):new Uint16Array((NX-1)*(NY-1)*6),q=0;
 for(var j2=0;j2<NY-1;j2++)for(var i2=0;i2<NX-1;i2++){var a=j2*NX+i2,b=a+1,c=a+NX,d=c+1;I[q++]=a;I[q++]=d;I[q++]=b;I[q++]=a;I[q++]=c;I[q++]=d}
 S.vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,S.vb);gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);
 S.ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,S.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);S.nI=I.length;S.iT=big?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
 S.qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,S.qb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 S.rb=gl.createBuffer();S.rbW=0;
 var bl=document.createElement('canvas');bl.width=bl.height=2;S.blank=simTex(gl,bl,false);S.white=simLumTex(gl,1,1,new Uint8Array([255]));
 var mx=0,sm=0;for(var t=0;t<h.length;t++){if(h[t]>mx)mx=h[t];sm+=h[t]}g.maxH=mx;g.meanH=sm/h.length;
 var mon=S.date.getMonth();S.snow=(mon<=2||mon===11)?1:0;
 var F=g.far;if(F){var FN=F.N,FV=new Float32Array(FN*FN*9),fao=simAO(F.h,FN,FN,F.cell),fc2=2*F.cell,fh=F.h;
  for(var fj=0;fj<FN;fj++)for(var fi=0;fi<FN;fi++){var fk=fj*FN+fi,fo=fk*9,fn=v3n([(fh[fj*FN+Math.max(0,fi-1)]-fh[fj*FN+Math.min(FN-1,fi+1)])/fc2,1,(fh[Math.max(0,fj-1)*FN+fi]-fh[Math.min(FN-1,fj+1)*FN+fi])/fc2]),fX=F.x0+fi*F.cell,fZ=F.z0+fj*F.cell,fll=g.toLL(fX,fZ),fuv=simUVi(F.img,fll[0],fll[1]);
   FV[fo]=fX;FV[fo+1]=fh[fk];FV[fo+2]=fZ;FV[fo+3]=fn[0];FV[fo+4]=fn[1];FV[fo+5]=fn[2];FV[fo+6]=fuv[0];FV[fo+7]=fuv[1];FV[fo+8]=fao[fk]}
  var fbig=FN*FN>65535,FI=fbig?new Uint32Array((FN-1)*(FN-1)*6):new Uint16Array((FN-1)*(FN-1)*6),fq=0;for(var fj2=0;fj2<FN-1;fj2++)for(var fi2=0;fi2<FN-1;fi2++){var fa=fj2*FN+fi2,fb=fa+1,fcc=fa+FN,fd=fcc+1;FI[fq++]=fa;FI[fq++]=fd;FI[fq++]=fb;FI[fq++]=fa;FI[fq++]=fcc;FI[fq++]=fd}
  S.fvb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,S.fvb);gl.bufferData(gl.ARRAY_BUFFER,FV,gl.STATIC_DRAW);S.fib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,S.fib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,FI,gl.STATIC_DRAW);S.fnI=FI.length;S.fiT=fbig?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
  for(var t2=0;t2<fh.length;t2++)if(fh[t2]>g.maxH)g.maxH=fh[t2]}
 simCloudInit(S);
 var P2=[],LX=F?F.R-500:g.W/2-80,LZ=F?F.R-500:g.H/2-80;(PEAKS||[]).concat(XPEAKS||[]).forEach(function(p){var q=g.toXZ(p.la,p.lo);if(Math.abs(q[0])>LX||Math.abs(q[1])>LZ)return;var nn=p.n.replace(/[（(].*$/,'');if(S.m.wps.some(function(w){var a=w.n.replace(/[（(].*$/,'');return a===nn||(nn.length>=2&&a.indexOf(nn)===0&&/^(主峰|山|峰)$/.test(a.slice(nn.length)))}))return;P2.push({n:nn,e:p.e,X:q[0],Z:q[1],b:p.b?1:0})});S.pk=P2}
function simRibbon(S,w,lift){var gl=S.gl,g=S.g,P=S.path.P,D=S.path.D,n=P.length,V=new Float32Array(n*2*5);
 for(var i=0;i<n;i++){var a=P[Math.max(0,i-1)],b=P[Math.min(n-1,i+1)],tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1,px=-tz/l*w,pz=tx/l*w;
  var L=[P[i][0]+px,P[i][1]+pz],R=[P[i][0]-px,P[i][1]-pz],o=i*10,hc=simH(g,P[i][0],P[i][1]);
  V[o]=L[0];V[o+1]=Math.max(simH(g,L[0],L[1]),hc)+lift;V[o+2]=L[1];V[o+3]=D[i];V[o+4]=-1;
  V[o+5]=R[0];V[o+6]=Math.max(simH(g,R[0],R[1]),hc)+lift;V[o+7]=R[1];V[o+8]=D[i];V[o+9]=1}
 gl.bindBuffer(gl.ARRAY_BUFFER,S.rb);gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);S.rbN=n*2;S.rbW=w}

// --- 環境遮蔽、山的投影陰影、雲海遮罩、立體樹木 ---
// 環境遮蔽：每個格點往 8 個方向看地平線，山谷、溝底會比較暗
function simAO(h,NX,NY,cell){var ao=new Float32Array(NX*NY),D=[[1,0],[.7071,.7071],[0,1],[-.7071,.7071],[-1,0],[-.7071,-.7071],[0,-1],[.7071,-.7071]];
 for(var j=0;j<NY;j++)for(var i=0;i<NX;i++){var h0=h[j*NX+i],occ=0;for(var q=0;q<8;q++){var mx=0,dx=D[q][0],dy=D[q][1];for(var k=1;k<=12;k++){var st=k+k*k*.18,x=Math.round(i+dx*st),y=Math.round(j+dy*st);if(x<0||y<0||x>=NX||y>=NY)break;var v=(h[y*NX+x]-h0)/(st*cell);if(v>mx)mx=v}occ+=mx/Math.sqrt(1+mx*mx)}
  ao[j*NX+i]=Math.max(0,Math.min(1,1-occ/8*1.25))}return ao}
function simLumTex(gl,w,h,data,t){if(!t)t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,w,h,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t}
// 投影陰影：分幀計算（每幀最多約 6 毫秒），太陽移動時不會卡頓
function simShadePart(S,which,alt,az){var g=S.g,P=which==='in'?S.inner:which==='far'?g.far:null,h=P?P.h:g.h,N=P?P.N:g.NX,M=P?P.N:g.NY,cell=P?P.cell:g.cell,x0=P?P.x0:g.x0,z0=P?P.z0:g.z0,st=(N*M>60000)?2:1;
 var MX=Math.ceil(N/st),MY=Math.ceil(M/st);return {which:which,P:P,h:h,N:N,M:M,cell:cell,x0:x0,z0:z0,st:st,MX:MX,MY:MY,row:0,out:new Uint8Array(MX*MY),tanA:Math.tan(alt),sx:Math.sin(az),sz:-Math.cos(az),maxH:g.maxH}}
function simShadeRows(S,J,until){var g=S.g,h=J.h,N=J.N,M=J.M,cell=J.cell,mh=J.maxH,ta=J.tanA,aA=Math.atan(ta),inner=J.which==='in';
 function hb(x,y){if(x<0||y<0||x>N-1||y>M-1){if(!inner)return null;return simHg(g.h,g.NX,g.x0,g.z0,g.cell,J.x0+x*cell,J.z0+y*cell,g.NY)}var i=Math.min(N-2,x|0),j=Math.min(M-2,y|0),a=x-i,b=y-j,k=j*N+i;return h[k]*(1-a)*(1-b)+h[k+1]*a*(1-b)+h[k+N]*(1-a)*b+h[k+N+1]*a*b}
 while(J.row<J.MY){var j=J.row*J.st;for(var ii=0;ii<J.MX;ii++){var i=Math.min(N-1,ii*J.st),h0=h[Math.min(M-1,j)*N+i]+1.5,best=-1e9,d=cell*.9;
   while(d<16000){var v=hb(i+J.sx*d/cell,j+J.sz*d/cell);if(v==null)break;var sl=(v-h0)/d;if(sl>best)best=sl;if((mh-h0)/d<ta-.03||(mh-h0)/d<best)break;d+=cell*.9+d*.07}
   var df=aA-Math.atan(best),t=Math.max(0,Math.min(1,(df+.012)/.045));J.out[J.row*J.MX+ii]=Math.round(255*t*t*(3-2*t))}
  J.row++;if(performance.now()>until)break}
 return J.row>=J.MY}
function simShade(S,alt,az){var gl=S.gl;if(alt<.009){S.shOn=0;return}S.shOn=1;
 var key=Math.round(alt*180/Math.PI/.7)+'/'+Math.round(az*180/Math.PI/1.1);
 var needO=S.shKey!==key,needI=S.inner&&S.inner.shKey!==key&&S.view!=='over',needF=S.g.far&&S.farShKey!==key;if(!needO&&!needI&&!needF){S.shJob=null;return}
 var J=S.shJob;if(!J||J.key!==key||(J.part.which==='in'&&J.part.P!==S.inner)){J=S.shJob={key:key,part:simShadePart(S,needO?'out':needI?'in':'far',alt,az),alt:alt,az:az}}
 var until=performance.now()+(S.shKey==null?40:6);
 if(simShadeRows(S,J,until)){var q=J.part,st=q.st;
  if(q.which==='out'){S.shTex=simLumTex(gl,q.MX,q.MY,q.out,S.shTex);S.shR=[q.x0-.5*st*q.cell,q.z0-.5*st*q.cell,1/(q.MX*st*q.cell),1/(q.MY*st*q.cell)];S.shKey=key}
  else if(q.which==='far'){S.farSh=simLumTex(gl,q.MX,q.MY,q.out,S.farSh);S.farShR=[q.x0-.5*st*q.cell,q.z0-.5*st*q.cell,1/(q.MX*st*q.cell),1/(q.MY*st*q.cell)];S.farShKey=key}
  else if(q.P===S.inner){S.inner.shTex=simLumTex(gl,q.MX,q.MY,q.out,S.inner.shTex);S.inner.shR=[q.x0-.5*st*q.cell,q.z0-.5*st*q.cell,1/(q.MX*st*q.cell),1/(q.MY*st*q.cell)];S.inner.shKey=key}
  S.shJob=null;if((S.shKey!==key)||(S.inner&&S.inner.shKey!==key)||(S.g.far&&S.farShKey!==key))S.shMore=true}
 else S.shMore=true}
// 雲海高度：比整條路線最低處再低一些，不會蓋住步道
function simCloudInit(S){var g=S.g,gl=S.gl,pr=S.m.prof,lo=Infinity;pr.forEach(function(p){lo=Math.min(lo,p[1])});
 var H=Math.max(900,Math.min(2700,lo-300));S.cloudH=H;var F=g.far,G=F?{h:F.h,NX:F.N,NY:F.N,x0:F.x0,z0:F.z0,cell:F.cell,W:2*F.R,H:2*F.R}:g,st=2,MX=Math.ceil(G.NX/st),MY=Math.ceil(G.NY/st),D=new Uint8Array(MX*MY),any=0;
 for(var j=0;j<MY;j++)for(var i=0;i<MX;i++){var v=H-(F?simH(g,G.x0+i*st*G.cell,G.z0+j*st*G.cell):G.h[Math.min(G.NY-1,j*st)*G.NX+Math.min(G.NX-1,i*st)]),t=Math.max(0,Math.min(1,(v-15)/140)),e=Math.min(i,j,MX-1-i,MY-1-j)/(Math.min(MX,MY)*.07),f=t*t*(3-2*t)*Math.min(1,e);D[j*MX+i]=Math.round(255*f);if(f>.3)any++}
 S.cloudOk=any>MX*MY*.03;S.cmTex=simLumTex(gl,MX,MY,D);S.cmR=[G.x0-.5*st*G.cell,G.z0-.5*st*G.cell,1/(MX*st*G.cell),1/(MY*st*G.cell)];
 S.cqb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,S.cqb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([G.x0,G.z0,G.x0+G.W,G.z0,G.x0,G.z0+G.H,G.x0+G.W,G.z0+G.H]),gl.STATIC_DRAW)}
// 立體樹木：依航照顏色判斷森林，只放在山友附近 1 公里內，避開步道
function simTrees(S){if(!S.fxTree||S.imgState!=='ok'||(S.view!=='fp'&&S.view!=='tp'))return;var g=S.g,me=simAt(S.s),src=S.det&&S.det.cv?S.det:null,sid=src?src.cx+','+src.cz:'base';
 sid+='|'+S.q;if(S.tr&&Math.hypot(me[0]-S.tr.cx,me[1]-S.tr.cz)<320&&S.tr.sid===sid)return;
 var R=1000,step=9,cw,ch,rx0,ry0,px;
 // 取這一區的航照像素
 function pxOf(X,Z){if(src){var u=(X-src.r[0])*src.r[2],v=(Z-src.r[1])*src.r[3];return [u*src.cv.width,v*src.cv.height]}var ll=g.toLL(X,Z),uv=simUV(g,ll[0],ll[1]);return [uv[0]*S.imgCanvas.width,uv[1]*S.imgCanvas.height]}
 var cv=src?src.cv:S.imgCanvas;if(!cv)return;var a=pxOf(me[0]-R,me[1]-R),b=pxOf(me[0]+R,me[1]+R);rx0=Math.max(0,Math.floor(Math.min(a[0],b[0])));ry0=Math.max(0,Math.floor(Math.min(a[1],b[1])));cw=Math.min(cv.width,Math.ceil(Math.max(a[0],b[0])))-rx0;ch=Math.min(cv.height,Math.ceil(Math.max(a[1],b[1])))-ry0;if(cw<4||ch<4)return;
 try{px=cv.getContext('2d').getImageData(rx0,ry0,cw,ch).data}catch(e){return}
 // 步道附近不放樹
 var P=S.path.P,hash={},hc=12;for(var i=0;i<P.length;i++){var p=P[i];if(Math.abs(p[0]-me[0])>R+30||Math.abs(p[1]-me[1])>R+30)continue;var k=Math.floor(p[0]/hc)+','+Math.floor(p[1]/hc);(hash[k]||(hash[k]=[])).push(p)}
 function nearPath(X,Z){var cx=Math.floor(X/hc),cz=Math.floor(Z/hc);for(var dx=-1;dx<=1;dx++)for(var dz=-1;dz<=1;dz++){var L=hash[(cx+dx)+','+(cz+dz)];if(L)for(var q=0;q<L.length;q++){var e=X-L[q][0],f=Z-L[q][1];if(e*e+f*f<144)return true}}return false}
 function rnd(x,z,s2){var v=Math.sin(x*12.9898+z*78.233+s2*37.719)*43758.5453;return v-Math.floor(v)}
 var T=[],MAX=15500;
 for(var Z=me[1]-R;Z<me[1]+R;Z+=step)for(var X=me[0]-R;X<me[0]+R;X+=step){var dx2=X-me[0],dz2=Z-me[1];if(dx2*dx2+dz2*dz2>R*R)continue;
  var x=X+(rnd(X,Z,1)-.5)*step*.9,z=Z+(rnd(X,Z,2)-.5)*step*.9,q2=pxOf(x,z),ix=Math.floor(q2[0])-rx0,iy=Math.floor(q2[1])-ry0;if(ix<0||iy<0||ix>=cw||iy>=ch)continue;
  var o=(iy*cw+ix)*4,r=px[o],gg=px[o+1],bb=px[o+2],lum=.3*r+.59*gg+.11*bb;
  if(!(lum<88&&gg>=r&&gg>=bb*.97&&gg-(r+bb)/2>4))continue;var dens=Math.min(1,(92-lum)/34);if(rnd(X,Z,3)>dens)continue;
  if(nearPath(x,z))continue;var e=simH(g,x,z),s2=rnd(X,Z,4);
  // 高度帶：低海拔闊葉林、中高海拔冷杉鐵杉林；3350 公尺以上是箭竹草坡，不放樹
  if(e>3350)continue;
  var conifer=e>2300||(e>1700&&s2>.55),shrub=lum>62&&!conifer,ht=e>3150?5+s2*6:e>2900?9+s2*9:conifer?14+s2*12:shrub?2.5+s2*3:8+s2*7;
  var k2=1.05+.25*s2;T.push([x,e-.4,z,ht,(conifer?1:-1)*(.05+s2),Math.min(1,r/255*k2),Math.min(1,gg/255*k2),Math.min(1,bb/255*k2)]);if(T.length>=MAX)break}
 S.trList=T;T.id=(simTrees.id=(simTrees.id||0)+1);S.tsKey=null;
 if(SIMQ[S.q].tree3d){var near=[],far=[];T.forEach(function(t){(Math.hypot(t[0]-me[0],t[2]-me[1])<420?near:far).push(t)});simT3Build(S,near);T=far}else if(S.t3)S.t3.n=0;
 var gl=S.gl,n=T.length,V=new Float32Array(n*4*10),I=new Uint16Array(n*6),C=[[-1,0],[1,0],[-1,1],[1,1]];
 for(var t=0;t<n;t++){var A=T[t];for(var c=0;c<4;c++){var o2=(t*4+c)*10;V[o2]=A[0];V[o2+1]=A[1];V[o2+2]=A[2];V[o2+3]=C[c][0];V[o2+4]=C[c][1];V[o2+5]=A[3];V[o2+6]=A[4];V[o2+7]=A[5];V[o2+8]=A[6];V[o2+9]=A[7]}
  var b4=t*4;I[t*6]=b4;I[t*6+1]=b4+1;I[t*6+2]=b4+2;I[t*6+3]=b4+2;I[t*6+4]=b4+1;I[t*6+5]=b4+3}
 if(!S.tr){S.tr={vb:gl.createBuffer(),ib:gl.createBuffer()}}
 gl.bindBuffer(gl.ARRAY_BUFFER,S.tr.vb);gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,S.tr.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
 S.tr.n=n*6;S.tr.cx=me[0];S.tr.cz=me[1];S.tr.sid=sid}

// --- 相機 ---
// 視角參數：每種視角各自的預設仰角、可縮放範圍
var SIMCAM={fp:{el:0,lo:-.65,hi:.55,z0:.45,z1:2.6},tp:{el:.30,lo:.02,hi:1.35,z0:.45,z1:9},drone:{el:.62,lo:.12,hi:1.4,z0:.3,z1:4},over:{el:.72,lo:.22,hi:1.45,z0:.35,z1:1.9}};
function simCamReset(S,snap){var c=SIMCAM[S.view];S.tg={yaw:0,el:c.el,zoom:1};S.vel={yaw:0,el:0};if(snap||!S.cs)S.cs={yaw:0,el:c.el,zoom:1}}
function simHeading(S,s){var g=S.g,len=S.path.len,me=simAt(s),ax=0,az=0,cnt=0;for(var d=30;d<=160;d+=26){var q=simAt(Math.min(len,s+d));ax+=q[0];az+=q[1];cnt++}
 ax/=cnt;az/=cnt;var dx=ax-me[0],dz=az-me[1];if(Math.hypot(dx,dz)<1){var bk=simAt(Math.max(0,s-80));dx=me[0]-bk[0];dz=me[1]-bk[1]}return Math.atan2(dz,dx)}
function simCam(S){if(S.orbit||S.mode==='cine')return simCine(S);var g=S.g,s=S.s,len=S.path.len,v=S.view,EX={fp:1,tp:1,drone:1.25,over:1.45}[v],me=simAt(s),hMe=simH(g,me[0],me[1]),c=S.cs;
 if(S.hd==null)S.hd=simHeading(S,s);
 var ang=S.hd+c.yaw,fx=Math.cos(ang),fz=Math.sin(ang),eye,ctr,near,far,fov,fog,me3=[me[0],hMe*EX,me[1]];
 if(v==='fp'){var eh=g.cell>60?7:g.cell>30?4:2.2,ey=hMe+eh,ahead=simAt(Math.min(len,s+90)),ay=simH(g,ahead[0],ahead[1]),dd=90,base=Math.atan2(ay+eh*.6-ey,dd)*.7;
  var pit=base+c.el;eye=[me[0],ey*EX,me[1]];ctr=[me[0]+fx*Math.cos(pit)*100,(ey+Math.sin(pit)*100)*EX,me[1]+fz*Math.cos(pit)*100];
  near=.6;fog=g.far?26000:Math.max(5500,g.ext*.5);far=g.far?g.far.R*2.3:fog*2.6;fov=Math.max(22,Math.min(80,68/c.zoom))}
 else if(v==='tp'||v==='drone'){var D=(v==='tp'?11:390)*c.zoom,el=c.el,hx=v==='tp'?1.25:0;
  eye=[me[0]-fx*D*Math.cos(el),0,me[1]-fz*D*Math.cos(el)];var ey2=hMe+hx+D*Math.sin(el);ey2=Math.max(ey2,simH(g,eye[0],eye[2])+(v==='tp'?2.5:12));eye[1]=ey2*EX;
  var la=v==='tp'?2.5:30;ctr=[me[0]+fx*la,(hMe+hx)*EX,me[1]+fz*la];near=v==='tp'?.8:4;fog=g.far?(v==='tp'?28000:34000):Math.max(v==='tp'?7000:14000,g.ext*(v==='tp'?.6:.9));far=g.far?g.far.R*2.3:fog*2.6;fov=v==='tp'?60:55}
 else{var R=g.ext*.62*c.zoom,a2=c.yaw+.6+s/len*.5,el2=c.el;eye=[Math.sin(a2)*R*Math.cos(el2),0,Math.cos(a2)*R*Math.cos(el2)];eye[1]=(g.meanH+R*Math.sin(el2))*EX;ctr=[0,g.meanH*EX,0];near=Math.max(10,R*.02);fog=Math.max(g.far?36000:0,g.ext*2.2)*Math.max(1,c.zoom);far=Math.max(g.far?g.far.R*2.6:0,g.ext*5*Math.max(1,c.zoom));fov=50}
 return {eye:eye,ctr:ctr,near:near,far:far,fov:fov,fog:fog,ex:EX,me:me3,fwd:[fx,fz]}}

// 平滑更新：視角跟手指走（含慣性），行進方向慢慢轉，避免畫面抖動
function simAnim(S,dt){var c=S.cs,g=S.tg,v=S.vel,C=SIMCAM[S.view],moving=false;
 if(!S.drag){if(Math.abs(v.yaw)>1e-4||Math.abs(v.el)>1e-4){g.yaw+=v.yaw*dt;g.el+=v.el*dt;var k=Math.exp(-dt*5);v.yaw*=k;v.el*=k;moving=true}else{v.yaw=0;v.el=0}}
 g.el=Math.max(C.lo,Math.min(C.hi,g.el));g.zoom=Math.max(C.z0,Math.min(C.z1,g.zoom));
 var f=1-Math.exp(-dt*16);['yaw','el','zoom'].forEach(function(k2){var d=g[k2]-c[k2];if(Math.abs(d)>(k2==='zoom'?1e-3:2e-4)){c[k2]+=d*f;moving=true}else c[k2]=g[k2]});
 var th=simHeading(S,S.s);if(S.hd==null)S.hd=th;var dh=Math.atan2(Math.sin(th-S.hd),Math.cos(th-S.hd));if(Math.abs(dh)>2e-3){S.hd+=dh*(1-Math.exp(-dt*(S.play?(S.mode==='cine'?.7:2.2):9)));moving=true}else S.hd=th;
 return moving}
// 統一的繪製迴圈：播放、手勢或動畫還在進行就繼續
function simKick(){var S=SIM;if(!S||!S.g||S.loop)return;S.loop=true;S.last=0;
 function step(ts){var S2=SIM;if(!S2||S2!==S){return}var dt=S.last?Math.min(.25,(ts-S.last)/1000):1/60;S.last=ts;
  var hold=simOrbitTick(S,ts);
  if(S.play&&!hold&&S.mode==='cine'){S.s=Math.min(S.path.len,S.s+dt*S.spd*S.path.len/Math.max(1,simT(S.path.len)))}
  else if(S.play&&!hold){var t2=simT(S.s)+dt*S.spd,ns=simSofT(t2);if(ns<=S.s+.01)ns=S.s+dt*S.spd*40;S.s=Math.min(S.path.len,ns)}
  var mv=simAnim(S,dt);simFrame();
  // 畫質自動：連續很卡就降一級（省電模式不動）
  if(S.last&&S.q!=='lo'&&(S.play||S.drag)){var fr=(ts-(S.pts||ts));S.pts=ts;if(fr>0&&fr<1000){S.slow=(S.slow||0)*.95+(fr>48?1:0)*.05*20;if(S.slow>12){S.q=S.q==='hi'?'mid':'lo';if(loadKV('simsave',false)!==true)saveKV('simautoq',S.q);S.slow=0;S.tr&&(S.tr.sid=null)}}}else S.pts=ts;
  // 動態解析度：每 40 格看一次平均幀時間，卡就降一點解析度、順就慢慢加回去，維持 60fps
  if(S.play||S.drag||S.orbit){var ft=S.lts?ts-S.lts:16.7;S.lts=ts;if(ft>0&&ft<250){S.fta=(S.fta||16.7)*.9+ft*.1;S.fn=(S.fn||0)+1;if(S.fn>=40){S.fn=0;var dy=S.dyn||1;if(S.fta>24&&dy>.8)S.dyn=Math.max(.8,dy-.05);else if(S.fta<18&&dy<1)S.dyn=Math.min(1,dy+.1)}}}else S.lts=0;
  if(S.play&&S.s>=S.path.len)simEnd();
  if(S.play||mv||S.drag||S.orbit||(S.mode==='cine'&&S.cn&&S.cn.bl<1)||simWildBusy(S)){S.raf=requestAnimationFrame(step)}else{S.loop=false;if((S.dyn||1)<1){S.dyn=1;setTimeout(function(){if(SIM===S&&!S.loop)simFrame()},0)}}}
 S.raf=requestAnimationFrame(step)}
function simEnd(){var S=SIM;simSetPlay(false);var last=S.A[S.A.length-1].w,ck=simClock(S.s);
 simBanner('抵達 '+last.n,(S.timeOn?(S.days.length?'第 '+ck.day+' 天 ':'')+simHM(ck.d):'總計約 '+fmtMin(simT(S.path.len)))+(last.t==='peak'?'・下山約 '+fmtMin(routeTime(S.m).down):''),'peak')}
function simHM(d){return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}

// --- 每幀繪製 ---
function simAtmU(gl,u,A){gl.uniform3fv(u.uTop,A.top);gl.uniform3fv(u.uHz,A.hz);gl.uniform3fv(u.uSun,A.sun);gl.uniform3fv(u.uSunC,A.sunC);gl.uniform1f(u.uGlow,A.glow);gl.uniform1f(u.uHdr,A.hdr);gl.uniform1f(u.uSkyOn,A.skyOn);gl.uniform1i(u.uSkyL,4)}
function simFrame(force){var S=SIM;if(!S||!S.g)return;if(S.view!=='over'){simInner(S);simTrees(S)}simDetail(S);var gl=S.gl,cv=S.cv,Q=SIMQ[S.q]||SIMQ.hi,dpr=Math.max(.75,Math.min(window.devicePixelRatio||1,Q.scale)*(S.dyn||1)),odpr=Math.min(window.devicePixelRatio||1,2),W=cv.clientWidth,H=cv.clientHeight;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
 if(S.ov.width!==Math.round(W*odpr)||S.ov.height!==Math.round(H*odpr)){S.ov.width=Math.round(W*odpr);S.ov.height=Math.round(H*odpr)}
 var PP=simPostSetup(S,cv.width,cv.height);Q=SIMQ[S.q];
 var C=simCam(S),P=m4per(C.fov*Math.PI/180,W/H,C.near,C.far);if(S.view==='tp')P[9]=-.2*(H>W?1:.4);var Vw=m4look(C.eye,C.ctr,[0,1,0]),M=m4mul(P,Vw);S.M=M;S.C=C;
 var ck=simClock(S.s),sp=S.timeOn?sunPos(ck.d,S.g.lat0,S.g.lon0):{alt:36*Math.PI/180,az:122*Math.PI/180},altD=sp.alt*180/Math.PI,L=simLight(altD),sun=[Math.sin(sp.az)*Math.cos(sp.alt),Math.sin(sp.alt),-Math.cos(sp.az)*Math.cos(sp.alt)];
 var night=altD<-4,head=night&&(S.view==='fp'||S.view==='tp')?1:0;S.night=night;
 // 光線：太陽光色、天空環境光、晨昏光暈；夜裡改成微弱的月光
 var vis=Math.max(0,Math.min(1,(altD+1)/7)),mx=Math.max(L.top[0],L.top[1],L.top[2])||1,
  A={top:L.top,hz:L.hz,sun:sun,glow:Math.max(0,Math.min(1,1-Math.abs(altD-1.5)/10)),sunC:L.tint.map(function(v,i){return v*vis+[.10,.12,.18][i]*(1-vis)})},
  amb=L.top.map(function(v){return 1+(v/mx-1)*.28}),ld=altD>.5?sun:v3n([.3,.9,-.25]);
 // 物理天空：太陽光穿過大氣後的顏色、天空環境光的色調
 var SK=simSky(S,sun,Math.max(0,C.eye[1]/C.ex));if(SK){var st=SK.sunT,ms=Math.max(st[0],st[1],st[2])||1,ir=SK.irr,mi=Math.max(ir[0],ir[1],ir[2])||1;
  A.sunC=st.map(function(v,i){return (v/ms)*vis*Math.min(1,.35+ms*.9)+[.09,.11,.17][i]*(1-vis)});var ah=ir.map(function(v){return 1+(v/mi-1)*.16}),al=ah[0]*.3+ah[1]*.59+ah[2]*.11;amb=ah.map(function(v){return v/al});}
 // 光色拉回中性，避免航照被天空染成藍綠
 if(!night){var kl=function(c,k,w){var l=c[0]*.2126+c[1]*.7152+c[2]*.0722;return c.map(function(v,i){return (l+(v-l)*k)*w[i]})};A.sunC=kl(A.sunC,.32,[1.02,1,.97]);amb=kl(amb,.35,[1,1,1])}
 A.hdr=PP&&PP.hdr?1:0;A.skyOn=SK?1:0;gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,S.skyTex||S.blank);gl.activeTexture(gl.TEXTURE0);
 simShade(S,sp.alt,sp.az);var WX=simWxMod(S,C,A,ck);if(WX){L.day*=WX.dim}
 if(PP){gl.bindFramebuffer(gl.FRAMEBUFFER,PP.sc.f);gl.viewport(0,0,PP.w,PP.h)}else{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height)}
 gl.clearColor(L.hz[0],L.hz[1],L.hz[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 // 天空
 gl.disable(gl.DEPTH_TEST);gl.useProgram(S.pS.p);gl.bindBuffer(gl.ARRAY_BUFFER,S.qb);var aq=gl.getAttribLocation(S.pS.p,'aQ');gl.enableVertexAttribArray(aq);gl.vertexAttribPointer(aq,2,gl.FLOAT,false,0,0);
 gl.uniformMatrix4fv(S.pS.u.uInv,false,m4inv(M));simAtmU(gl,S.pS.u,A);gl.uniform1f(S.pS.u.uSunA,altD>-3?1:0);gl.uniform1f(S.pS.u.uStar,altD<-8?1:0);gl.uniform1f(S.pS.u.uCld,(Q.sky&&S.fxCloud?1:0)*(WX?WX.cld:1));gl.uniform1f(S.pS.u.uT,simT(S.s)*2);gl.uniform3fv(S.pS.u.uAmb,amb);gl.uniform1f(S.pS.u.uDay,Math.max(L.day,.05));
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(aq);
 // 地形
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CCW);
 var pt=S.pT;gl.useProgram(pt.p);var a1=gl.getAttribLocation(pt.p,'aP'),a2=gl.getAttribLocation(pt.p,'aN'),a3=gl.getAttribLocation(pt.p,'aT'),a4=gl.getAttribLocation(pt.p,'aA');
 var day=(S.view==='drone'||S.view==='over')?Math.max(.36,L.day):L.day;
 gl.uniformMatrix4fv(pt.u.uM,false,M);gl.uniform1f(pt.u.uEx,C.ex);gl.uniform3fv(pt.u.uCam,C.eye);simAtmU(gl,pt.u,A);gl.uniform3fv(pt.u.uAmb,amb);gl.uniform3fv(pt.u.uLd,ld);
 var hd=v3n([C.ctr[0]-C.eye[0],C.ctr[1]-C.eye[1],C.ctr[2]-C.eye[2]]);gl.uniform3fv(pt.u.uHd,hd);gl.uniform1f(pt.u.uDay,day);gl.uniform1f(pt.u.uFog,C.fog);gl.uniform1f(pt.u.uHead,head);gl.uniform1f(pt.u.uSnow,S.snow);
 var hasImg=S.imgState==='ok',hasDet=hasImg&&S.det&&(S.view!=='over'||S.det.z>S.g.img.z),hasDet0=hasImg&&S.det0&&S.view!=='over';gl.uniform1f(pt.u.uHasImg,hasImg?1:0);gl.uniform1f(pt.u.uHasDet,hasDet?1:0);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,hasImg?S.imgTex:S.blank);gl.uniform1i(pt.u.uImg,0);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,hasDet?S.det.tex:S.blank);gl.uniform1i(pt.u.uDet,1);gl.uniform4fv(pt.u.uDetR,hasDet?S.det.r:[0,0,1,1]);gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,hasDet0?S.det0.tex:S.blank);gl.uniform1i(pt.u.uDet0,6);gl.uniform4fv(pt.u.uDetR0,hasDet0?S.det0.r:[0,0,1,1]);gl.uniform1f(pt.u.uHasDet0,hasDet0?1:0);gl.activeTexture(gl.TEXTURE0);
 gl.uniform1i(pt.u.uSh,2);gl.uniform1f(pt.u.uBump,{hi:1,mid:.6,lo:0}[S.q]);gl.uniform1f(pt.u.uT,performance.now()/1000);
 if(S.lakes===undefined)simLakes(S);gl.uniform1f(pt.u.uLkN,S.lakeN||0);if(S.lakeN)gl.uniform4fv(pt.u['uLk[0]'],S.lakes.concat([0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]).slice(0,16));
 var tsOk=S.fxTree&&S.tr&&(S.view==='fp'||S.view==='tp');if(tsOk)simTreeShadow(S,sp.alt,sp.az);tsOk=tsOk&&S.tsOn&&S.tsTex;gl.uniform1f(pt.u.uTSOn,tsOk?1:0);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,tsOk?S.tsTex:S.white);gl.uniform1i(pt.u.uTS,5);gl.activeTexture(gl.TEXTURE0);gl.uniform4fv(pt.u.uTSR,tsOk?S.tsR:[0,0,1,1]);
 function shBind(tex,r){gl.activeTexture(gl.TEXTURE2);var ok=S.shOn&&tex;gl.bindTexture(gl.TEXTURE_2D,ok?tex:S.white);gl.uniform1f(pt.u.uShOn,ok?1:0);gl.uniform4fv(pt.u.uShR,ok?r:[0,0,1,1]);gl.activeTexture(gl.TEXTURE0)}
 var inn=S.inner&&S.view!=='over'?S.inner:null;gl.uniform1f(pt.u.uHoleOn,inn?1:0);if(inn)gl.uniform4fv(pt.u.uHole,[inn.x0+inn.cell,inn.z0+inn.cell,inn.x0+inn.size-inn.cell,inn.z0+inn.size-inn.cell]);
 function drawMesh(vb,ib,n,type){gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.enableVertexAttribArray(a1);gl.enableVertexAttribArray(a2);gl.enableVertexAttribArray(a3);gl.enableVertexAttribArray(a4);
  gl.vertexAttribPointer(a1,3,gl.FLOAT,false,36,0);gl.vertexAttribPointer(a2,3,gl.FLOAT,false,36,12);gl.vertexAttribPointer(a3,2,gl.FLOAT,false,36,24);gl.vertexAttribPointer(a4,1,gl.FLOAT,false,36,32);gl.drawElements(gl.TRIANGLES,n,type,0)}
 // 遠景：挖掉近景範圍，只畫外圈
 if(S.fvb){var g0=S.g;gl.uniform1f(pt.u.uHoleOn,1);gl.uniform4fv(pt.u.uHole,[g0.x0+2*g0.cell,g0.z0+2*g0.cell,g0.x0+(g0.NX-3)*g0.cell,g0.z0+(g0.NY-3)*g0.cell]);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,S.farTex||S.blank);gl.uniform1f(pt.u.uHasImg,S.farTex?1:0);gl.uniform1f(pt.u.uHasDet,0);shBind(S.farShKey===S.shKey?S.farSh:null,S.farShR);
  drawMesh(S.fvb,S.fib,S.fnI,S.fiT);
  gl.bindTexture(gl.TEXTURE_2D,hasImg?S.imgTex:S.blank);gl.uniform1f(pt.u.uHasImg,hasImg?1:0);gl.uniform1f(pt.u.uHasDet,hasDet?1:0);gl.uniform1f(pt.u.uHoleOn,inn?1:0);if(inn)gl.uniform4fv(pt.u.uHole,[inn.x0+inn.cell,inn.z0+inn.cell,inn.x0+inn.size-inn.cell,inn.z0+inn.size-inn.cell])}
 shBind(S.shTex,S.shR);drawMesh(S.vb,S.ib,S.nI,S.iT);
 if(inn){gl.uniform1f(pt.u.uHoleOn,0);var iok=inn.shTex&&inn.shKey===S.shKey;shBind(iok?inn.shTex:S.shTex,iok?inn.shR:S.shR);drawMesh(inn.vb,inn.ib,inn.nI,gl.UNSIGNED_SHORT)}
 gl.disableVertexAttribArray(a1);gl.disableVertexAttribArray(a2);gl.disableVertexAttribArray(a3);gl.disableVertexAttribArray(a4);gl.disable(gl.CULL_FACE);
 // 立體樹木
 var useI0=inn&&inn.shTex&&inn.shKey===S.shKey;if(S.fxTree&&S.t3&&S.t3.n&&(S.view==='fp'||S.view==='tp'))simT3Draw(S,M,C,{A:A,amb:amb,ld:ld,hd:hd,day:L.day,head:head,shTex:S.shOn?(useI0?inn.shTex:S.shTex):null,shR:useI0?inn.shR:S.shR});
 if(S.fxTree&&S.tr&&S.tr.n&&(S.view==='fp'||S.view==='tp')){var pq=S.pTr;gl.useProgram(pq.p);var t1=gl.getAttribLocation(pq.p,'aB'),t2=gl.getAttribLocation(pq.p,'aC'),t3=gl.getAttribLocation(pq.p,'aK');
  gl.uniformMatrix4fv(pq.u.uM,false,M);gl.uniform1f(pq.u.uEx,C.ex);gl.uniform3fv(pq.u.uCam,C.eye);simAtmU(gl,pq.u,A);gl.uniform3fv(pq.u.uAmb,amb);gl.uniform3fv(pq.u.uLd,ld);gl.uniform1f(pq.u.uDay,L.day);gl.uniform1f(pq.u.uFog,C.fog);
  var useI=inn&&inn.shTex&&inn.shKey===S.shKey;gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,S.shOn?(useI?inn.shTex:S.shTex||S.white):S.white);gl.uniform1i(pq.u.uSh,2);gl.uniform1f(pq.u.uShOn,S.shOn&&(useI||S.shTex)?1:0);gl.uniform4fv(pq.u.uShR,useI?inn.shR:(S.shR||[0,0,1,1]));gl.activeTexture(gl.TEXTURE0);
  gl.bindBuffer(gl.ARRAY_BUFFER,S.tr.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,S.tr.ib);gl.enableVertexAttribArray(t1);gl.enableVertexAttribArray(t2);gl.enableVertexAttribArray(t3);
  gl.uniform3fv(pq.u.uHd,hd);gl.uniform1f(pq.u.uHead,head);simClrU(gl,pq.u,S,C);gl.vertexAttribPointer(t1,3,gl.FLOAT,false,40,0);gl.vertexAttribPointer(t2,4,gl.FLOAT,false,40,12);gl.vertexAttribPointer(t3,3,gl.FLOAT,false,40,28);gl.uniform1f(pq.u.uAT,PP?.5:.06);if(!PP)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);gl.drawElements(gl.TRIANGLES,S.tr.n,gl.UNSIGNED_SHORT,0);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.disableVertexAttribArray(t1);gl.disableVertexAttribArray(t2);gl.disableVertexAttribArray(t3)}
 // 雲海
 if(S.fxCloud&&S.cloudOk){var pc=S.pC;gl.useProgram(pc.p);var c1=gl.getAttribLocation(pc.p,'aQ');gl.bindBuffer(gl.ARRAY_BUFFER,S.cqb);gl.enableVertexAttribArray(c1);gl.vertexAttribPointer(c1,2,gl.FLOAT,false,0,0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.uniformMatrix4fv(pc.u.uM,false,M);gl.uniform1f(pc.u.uEx,C.ex);gl.uniform3fv(pc.u.uCam,C.eye);simAtmU(gl,pc.u,A);gl.uniform3fv(pc.u.uAmb,amb);gl.uniform3fv(pc.u.uLd,ld);gl.uniform1f(pc.u.uDay,day);gl.uniform1f(pc.u.uFog,C.fog);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,S.cmTex);gl.uniform1i(pc.u.uCM,3);gl.activeTexture(gl.TEXTURE0);gl.uniform4fv(pc.u.uCMR,S.cmR);gl.uniform1f(pc.u.uT,simT(S.s)*2);
  var nL=Q.cl,below=C.eye[1]/C.ex>S.cloudH+60;for(var li=0;li<nL;li++){var k=below?li:nL-1-li,f=nL>1?k/(nL-1):0;gl.uniform1f(pc.u.uH,S.cloudH+f*130);gl.uniform1f(pc.u.uK,f);gl.uniform1f(pc.u.uA,.92-f*.42);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  gl.depthMask(true);gl.disable(gl.BLEND);gl.disableVertexAttribArray(c1)}
 // 3D 山友與腳下陰影
 if(S.view==='tp'){if(!S.hk)simHikerInit(S);var me0=C.me;simContact(S,M,C,me0[0],me0[2],.55,.42*Math.max(.35,L.day));gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);simHikerDraw(S,M,C,{A:A,amb:amb,ld:ld,day:L.day,head:head,alt:sp.alt,az:sp.az});gl.disable(gl.CULL_FACE)}
 // 路線
 var rw=S.mode==='cine'&&S.cn&&S.cn.k==='drone'?1.4:{fp:.22,tp:.22,drone:2.6,over:Math.max(7,S.g.ext/560)}[S.view],lift={fp:.12,tp:.12,drone:2.5,over:5}[S.view];if(S.rbW!==rw)simRibbon(S,rw,lift);
 var pr=S.pR;gl.useProgram(pr.p);gl.bindBuffer(gl.ARRAY_BUFFER,S.rb);var b1=gl.getAttribLocation(pr.p,'aP'),b2=gl.getAttribLocation(pr.p,'aD');gl.enableVertexAttribArray(b1);gl.enableVertexAttribArray(b2);
 gl.vertexAttribPointer(b1,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(b2,2,gl.FLOAT,false,20,12);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-2,-4);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
 gl.uniformMatrix4fv(pr.u.uM,false,M);gl.uniform1f(pr.u.uEx,C.ex);gl.uniform1f(pr.u.uS,S.s);gl.uniform1f(pr.u.uDay,L.day);gl.uniform1f(pr.u.uFog,C.fog);gl.uniform1f(pr.u.uDash,{fp:0,tp:0,drone:60,over:Math.max(160,S.g.ext/70)}[S.view]);gl.uniform3fv(pr.u.uCam,C.eye);gl.uniform3fv(pr.u.uHz,L.hz);gl.uniform1f(pr.u.uA,S.view==='fp'?.55:1);gl.uniform1f(pr.u.uT,performance.now()/1000);gl.uniform1f(pr.u.uHdr,A.hdr);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,S.rbN);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.POLYGON_OFFSET_FILL);gl.disableVertexAttribArray(b1);gl.disableVertexAttribArray(b2);
 simWildDraw(S,M,C,{A:A,amb:amb,ld:ld,day:L.day,head:head,alt:sp.alt,az:sp.az});simBeacon(S,M,C,{A:A,amb:amb,ld:ld,day:L.day,head:0});
 if(PP)simPostRun(S,cv.width,cv.height);
 simOverlay(S,odpr,W,H);simOverlay2(S,odpr,W,H,WX);simHud(ck,altD,night);
 // 陰影還沒算完：下一幀繼續
 if(S.shMore){S.shMore=false;if(!S.loop&&!S.shRaf)S.shRaf=requestAnimationFrame(function(){S.shRaf=0;if(SIM===S)simFrame()})}
}
function simProj(S,X,Y,Z,W,H){var M=S.M,x=M[0]*X+M[4]*Y+M[8]*Z+M[12],y=M[1]*X+M[5]*Y+M[9]*Z+M[13],w=M[3]*X+M[7]*Y+M[11]*Z+M[15];if(w<=.1)return null;return [(x/w*.5+.5)*W,(1-(y/w*.5+.5))*H,w]}
function simLOS(S,X,Y,Z,n){var g=S.g,e=S.C.eye,ex=S.C.ex;n=n||12;for(var k=1;k<n;k++){var f=(k/n)*(k/n);if(f>.97)break;var x=e[0]+(X-e[0])*f,y=e[1]+(Y-e[1])*f,z=e[2]+(Z-e[2])*f;if(simH(g,x,z)*ex>y+4)return false}return true}
function simOverlay(S,dpr,W,H){var c=S.ov.getContext('2d'),A=S.A,ex=S.C.ex;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
 var rt=$('.smrow2').getBoundingClientRect(),rb=$('#smbot').getBoundingClientRect(),topLim=Math.max(rt.bottom,$('#smhud').getBoundingClientRect().bottom+38)+4,botLim=rb.top-6;
 var items=[];A.forEach(function(a){var ahead=a.s-S.s;if(S.view!=='over'&&(ahead<-30||ahead>(S.view==='fp'?6000:9000)))return;var p=simAt(a.s),h=simH(S.g,p[0],p[1]),pr=simProj(S,p[0],(h+(S.view==='over'?40:S.view==='drone'?18:6))*ex,p[1],W,H);if(!pr)return;
  if(pr[0]<-60||pr[0]>W+60||pr[1]<topLim||pr[1]>botLim)return;var vis=S.view==='over'||simLOS(S,p[0],(h+8)*ex,p[1]);items.push({a:a,x:pr[0],y:pr[1],d:pr[2],vis:vis,ahead:ahead})});
 items.sort(function(p,q){return q.d-p.d});var placed=[];
 c.font='600 12.5px "Noto Sans TC",-apple-system,"PingFang TC",sans-serif';c.textBaseline='middle';
 items.forEach(function(it){var w=it.a.w,col=SIMC[w.t]||'#6E6458',name=w.n,dist=it.ahead>40&&S.view!=='over'?' '+(it.ahead>=1000?(it.ahead/1000).toFixed(1)+' km':Math.round(it.ahead/10)*10+' m'):'';
  var txt=name+dist,tw=c.measureText(txt).width+22,bx=Math.max(6,Math.min(W-tw-6,it.x-tw/2)),by=it.y-34;
  if(placed.some(function(r){return bx<r[2]&&bx+tw>r[0]&&by<r[3]&&by+24>r[1]}))return;placed.push([bx,by,bx+tw,by+24]);
  c.globalAlpha=it.vis?1:.42;c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.5;c.beginPath();c.moveTo(it.x,it.y);c.lineTo(it.x,by+24);c.stroke();
  c.fillStyle=col;c.beginPath();c.arc(it.x,it.y,4,0,7);c.fill();c.strokeStyle='#fff';c.lineWidth=1.5;c.stroke();
  c.fillStyle='rgba(251,247,239,.94)';simRR(c,bx,by,tw,24,12);c.fill();c.fillStyle=col;c.beginPath();c.arc(bx+11,by+12,3.5,0,7);c.fill();
  c.fillStyle='#2A2723';c.fillText(txt,bx+18,by+12.5);c.globalAlpha=1});
 // 山名：看得到的山頭標上名稱與海拔（百岳優先、近的優先）
 if(S.pk&&S.pk.length){var C=S.C,cand=[];S.pk.forEach(function(p){var dx=p.X-C.eye[0],dz=p.Z-C.eye[2],d=Math.hypot(dx,dz);if(d<120||d>C.fog*1.25)return;var h=simH(S.g,p.X,p.Z),pr=simProj(S,p.X,(h+2)*ex,p.Z,W,H);
   if(!pr||pr[0]<24||pr[0]>W-24||pr[1]<topLim+8||pr[1]>botLim)return;cand.push({p:p,h:h,x:pr[0],y:pr[1],d:d})});
  cand.sort(function(a,b){return (b.p.b-a.p.b)||(a.d-b.d)});var nP=0,cap=S.view==='over'?8:9,night=S.night;
  cand.forEach(function(k){if(nP>=cap)return;if(!simLOS(S,k.p.X,(k.h+3)*ex,k.p.Z,Math.max(12,Math.min(64,Math.round(k.d/110)))))return;
   c.font='700 12.5px "Noto Sans TC",-apple-system,"PingFang TC",sans-serif';var tw=c.measureText(k.p.n).width;c.font='500 10.5px "Noto Sans TC",-apple-system,"PingFang TC",sans-serif';var ew=c.measureText(k.p.e.toLocaleString()).width,bw=Math.max(tw,ew)+8,bx=k.x-bw/2,by=k.y-40;
   if(placed.some(function(r){return bx<r[2]&&bx+bw>r[0]&&by<r[3]&&by+34>r[1]}))return;placed.push([bx,by,bx+bw,by+34]);nP++;
   var fade=Math.max(.55,Math.min(1,1.25-k.d/(C.fog*1.4)));c.globalAlpha=fade;c.lineJoin='round';c.textAlign='center';
   c.strokeStyle=night?'rgba(0,0,0,.7)':'rgba(18,22,28,.78)';c.fillStyle='#fff';c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=4;
   c.beginPath();c.moveTo(k.x,k.y-2);c.lineTo(k.x-5,k.y-10);c.lineTo(k.x+5,k.y-10);c.closePath();c.lineWidth=2.5;c.stroke();c.fill();
   c.font='700 12.5px "Noto Sans TC",-apple-system,"PingFang TC",sans-serif';c.lineWidth=3.2;c.strokeText(k.p.n,k.x,by+9);c.fillText(k.p.n,k.x,by+9);
   c.font='500 10.5px "Noto Sans TC",-apple-system,"PingFang TC",sans-serif';c.lineWidth=2.8;c.strokeText(k.p.e.toLocaleString(),k.x,by+23);c.fillStyle='rgba(255,255,255,.92)';c.fillText(k.p.e.toLocaleString(),k.x,by+23);
   c.textAlign='start';c.globalAlpha=1;c.shadowBlur=0});S.pkN=nP}
 // 山友位置
 if(S.view==='drone'||S.view==='over'){var me=S.C.me,pr2=simProj(S,me[0],me[1]+2*ex,me[2],W,H);if(pr2){var x=pr2[0],y=pr2[1];
  c.fillStyle='rgba(178,58,46,.22)';c.beginPath();c.arc(x,y,16,0,7);c.fill();c.fillStyle='#B23A2E';c.beginPath();c.arc(x,y,7,0,7);c.fill();c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke()}}
}
function simRR(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}

// --- 儀表 ---
function simSlope(s){var a=simProfE(SIM.m,Math.max(0,s-60)),b=simProfE(SIM.m,Math.min(SIM.path.len,s+60)),d=Math.min(SIM.path.len,s+60)-Math.max(0,s-60);return d>0?(b-a)/d*100:0}
function simHud(ck,altD,night){var S=SIM,s=S.s,km=simKm(s),tot=S.A[S.A.length-1].km,e=simProfE(S.m,s),sl=simSlope(s),asl=Math.abs(sl);
 $('#smel').textContent=Math.round(e).toLocaleString();$('#smsl').textContent=(Math.round(asl)===0?'':sl>0?'+':'−')+Math.round(asl)+'%';
 $('#smsll').textContent=asl<8?'平緩':asl<18?'中等':asl<30?'陡':'很陡';$('#smsll').className='smt'+(asl>=30?' hot':asl>=18?' warm':'');
 $('#smrm').textContent=Math.max(0,tot-km).toFixed(1);
 $('#smclk').hidden=!S.timeOn;
 if(S.timeOn)$('#smclk').innerHTML='<b>'+(S.days.length?'第 '+ck.day+' 天 ':'')+simHM(ck.d)+'</b>'+(night?'<span class="smhl">頭燈時段</span>':altD<6?'<span class="smtw">'+(ck.d.getHours()<12?'日出前後':'日落前後')+'</span>':'');
 var nx=null;for(var i=0;i<S.A.length;i++)if(S.A[i].s>s+5){nx=S.A[i];break}
 var nh;if(nx){var dk=Math.max(0,nx.km-km),eta;
  if(S.timeOn){var ck2=simClock(nx.s);eta='約 '+(ck2.day!==ck.day?'第 '+ck2.day+' 天 ':'')+simHM(ck2.d)}else eta='約 '+fmtMin(Math.max(1,Math.round(simT(nx.s)-simT(s))))+'後';
  nh='<i style="background:'+(SIMC[nx.w.t]||'#6E6458')+'"></i><span class="smnn">'+esc(nx.w.n)+'</span><span class="smnd">'+(dk>=1?dk.toFixed(1)+' km':Math.round(dk*1000/10)*10+' m')+'・'+eta+'</span>'}
 else nh='<i style="background:#B23A2E"></i><span class="smnn">已到終點</span><span class="smnd">'+esc(S.A[S.A.length-1].w.n)+'</span>';
 if(nh!==S.nh){S.nh=nh;$('#smnx').innerHTML=nh}
 var r=$('#smrange');if(document.activeElement!==r)r.value=Math.round(s/S.path.len*1000);
 var cur=$('#smpcur');if(cur){var x=simProfKm(s)/S.pmax*S.pw;cur.setAttribute('transform','translate('+x.toFixed(1)+',0)')}
 simEvents(s);
}
function simHazard(w){var hz=SIM.m.r.hazards||[],n=w.n.replace(/[（(].*$/,'');for(var L=Math.min(4,n.length);L>=2;L--)for(var i=0;i+L<=n.length;i++){var sub=n.substr(i,L),f=hz.filter(function(h){return h.indexOf(sub)>=0})[0];if(f)return f}return '危險地形，放慢腳步、注意落石與腳下。'}
function simEvents(s){var S=SIM;if(!S.play)return;
 S.A.forEach(function(a,i){if(!i)return;var key='a'+i;var w=a.w;
  if(w.t==='risk'&&!S.passed['p'+i]&&s>=a.s-300&&s<a.s){S.passed['p'+i]=1;simBanner('前方 '+Math.round((a.s-s)/10)*10+' 公尺：'+w.n,simHazard(w),'risk');haptic([30,60,30])}
  if(!S.passed[key]&&s>=a.s){S.passed[key]=1;var t=w.t,sub='';
   if(t==='hut')sub=(w.water?'有水源，可補水。':'水源請先確認。')+'海拔 '+w.e.toLocaleString()+' 公尺';
   else if(t==='peak')sub='登頂！海拔 '+w.e.toLocaleString()+' 公尺';
   else if(t==='water'||w.water)sub='水源，視季節水量會變。';
   else if(t==='risk')sub=simHazard(w);
   else if(t==='camp')sub='營地，海拔 '+w.e.toLocaleString()+' 公尺';
   else sub=SIMT[t]||'航點';
   var dB=S.days.filter(function(b){return b.i===i})[0];
   if(dB){var ck=simClock(a.s);sub=S.timeOn?'第 '+ck.day+' 天在這裡過夜，隔天 '+S.dep+' 出發。':'第 '+ck.day+' 天在這裡過夜。';}
   simBanner((t==='peak'?'抵達 ':'經過 ')+w.n,sub,t==='peak'?'peak':t==='risk'?'risk':'');if(t==='peak')haptic(20)}});
 S.days.forEach(function(B,j){if(B.i<0&&!S.passed['d'+j]&&s>=B.s){S.passed['d'+j]=1;var ck=simClock(B.s+.5);simBanner(B.n+' 過夜','第 '+ck.day+' 天在這裡紮營'+(S.timeOn?'，隔天 '+S.dep+' 出發。':'。'),'')}});
 if(S.timeOn&&S.night&&!S.passed.night){S.passed.night=1;simBanner('天黑了','打開頭燈，放慢速度、跟緊隊友。','risk')}
 if(!S.night)S.passed.night=0;
}
function simBanner(t,s,k){var b=$('#smal');if(!b)return;b.className='smal on'+(k?' '+k:'');b.innerHTML='<b>'+esc(t)+'</b>'+(s?'<span>'+esc(s)+'</span>':'');$('#smnext').classList.add('alert');clearTimeout(simBanner.t);simBanner.t=setTimeout(simBannerOff,s&&s.length>22?5200:3800)}
function simBannerOff(){clearTimeout(simBanner.t);var b=$('#smal');if(b)b.className='smal';var n=$('#smnext');if(n)n.classList.remove('alert')}

// 迷你剖面

// --- 介面與操作 ---
function simUI(){var S=SIM;
 $('#smplay').innerHTML=simPlayIc(false);$('#smplay').setAttribute('aria-label','播放');simBannerOff();simMenu(false);$('#smnote').hidden=true;S.nh='';
 $('#smdate').textContent=(S.plan?'依行程 ':'')+(S.date.getMonth()+1)+'/'+S.date.getDate();
}
// 選單：視角、速度、時間與光線、天氣、我的位置、山頂環景、省電（畫面上只留播放與進度）
function simMenuHTML(){var S=SIM,sv=loadKV('simsave',false)===true,pk=S.A&&S.A.some(function(a){return a.w.t==='peak'});
 function sw(id,on,t,sub){return '<button id="'+id+'" class="tap smsw2'+(on?' on':'')+'" role="switch" aria-checked="'+on+'"><span><b>'+t+'</b>'+(sub?'<em>'+sub+'</em>':'')+'</span><i class="smswk"></i></button>'}
 return '<div class="smmh">視角</div><div class="smvg">'+SIMV.map(function(x){var on=S.mode===x.k;return '<button class="tap'+(on?' on':'')+'" data-smv="'+x.k+'" aria-pressed="'+on+'"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+x.i+'</svg><span>'+x.n+'</span></button>'}).join('')+'</div>'
  +'<div class="smmh">播放速度</div><div id="smspd" class="seg">'+SIM_SPD.map(function(v){return '<button class="tap'+(S.spd===v.k?' on':'')+'" data-sms="'+v.k+'">'+v.n+'</button>'}).join('')+'</div>'
  +'<div class="smmg">'+sw('smtime',S.timeOn,'時間與光線',S.timeOn?'依出發時間模擬日照':'固定白天')+(S.timeOn?'<button id="smdep" class="tap smmr"><span>出發時間</span><b>'+S.dep+'</b></button>':'')
  +sw('smwx',S.wxOn,'依預報天氣',S.wxOn?(S.wxNote||'讀取預報中…'):'雲霧與雨會遮住部分地形')
  +sw('smme',S.meOn,'我的位置','在 3D 裡標出你現在在哪')+'</div>'
  +'<div class="smmg">'
  +'<button id="smrst" class="tap smmr"><span>重設視角</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>'
  +sw('smsave',sv,'省電','關掉光暈與立體樹木')+'</div>'}
function simPlayIc(on){return on?'<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>':'<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>'}
function simSetPlay(on){var S=SIM;if(!S||!S.g)return;if(on&&S.s>=S.path.len-1){S.s=0;S.passed={}}S.play=on;$('#smplay').innerHTML=simPlayIc(on);$('#smplay').setAttribute('aria-label',on?'暫停':'播放');if(on)simKick()}
function simSeek(s){var S=SIM;if(!S||!S.g)return;var old=S.s;S.s=Math.max(0,Math.min(S.path.len,s));if(S.s<old-5){S.passed={}}else{S.A.forEach(function(a,i){if(a.s<=S.s)S.passed['a'+i]=1});S.days.forEach(function(B,j){if(B.s<=S.s)S.passed['d'+j]=1})}if(Math.abs(S.s-old)>150)S.hd=null;if(Math.abs(S.s-old)>30&&S.cn)S.cn.cut=true;simFrame()}
function simClose(){var S=SIM;if(!S)return;simGeoStop(S);if(typeof histPop==='function')setTimeout(function(){histPop('sim')},0);S.play=false;S.loop=false;cancelAnimationFrame(S.raf);SIM=null;simBannerOff();$('#sim').hidden=true;document.body.classList.remove('simon');
 try{var gl=S.gl;[S.vb,S.ib,S.qb,S.rb,S.cqb,S.fvb,S.fib,S.tr&&S.tr.vb,S.tr&&S.tr.ib,S.inner&&S.inner.vb,S.inner&&S.inner.ib].forEach(function(b){if(b)gl.deleteBuffer(b)});[S.imgTex,S.farTex,S.farSh,S.tsTex,S.blank,S.white,S.shTex,S.cmTex,S.inner&&S.inner.shTex,S.det&&S.det.tex,S.det0&&S.det0.tex].forEach(function(x){if(x)gl.deleteTexture(x)});[S.pT,S.pS,S.pR,S.pC,S.pTr].forEach(function(p){if(p)gl.deleteProgram(p.p)});if(S.shRaf)cancelAnimationFrame(S.shRaf);simPostFree(S);if(S.skyTex)gl.deleteTexture(S.skyTex);if(S.hk)Object.keys(S.hk).forEach(function(k){gl.deleteBuffer(S.hk[k].b)});[S.pPB,S.pPL,S.pPC,S.pHk,S.pCS,S.pT3];if(S.t3)gl.deleteBuffer(S.t3.vb);[].forEach(function(p){if(p)gl.deleteProgram(p.p)})}catch(e){}}
function simVwRender(){if(SIM&&!$('#smmp').hidden)$('#smmp').innerHTML=simMenuHTML()}
function simVwPos(){}
function simMenuSync(){simVwRender()}
function simMenu(on){var p=$('#smmp'),b=$('#smmn');if(!p)return;if(on){p.innerHTML=simMenuHTML();p.style.top=($('#smtop .smrow').getBoundingClientRect().bottom+8)+'px';p.hidden=false}else p.hidden=true;b.setAttribute('aria-expanded',on?'true':'false')}
// 手勢：單指拖曳轉視角、雙指捏合縮放與旋轉、雙指上下推改變俯仰、點兩下回正；滑鼠滾輪縮放
(function(){var P={},last=null,tapT=0,tapX=0,tapY=0,moved=0;
 function pts(){return Object.keys(P).map(function(k){return P[k]})}
 function two(){var a=pts();return {d:Math.hypot(a[1].x-a[0].x,a[1].y-a[0].y)||1,a:Math.atan2(a[1].y-a[0].y,a[1].x-a[0].x),y:(a[0].y+a[1].y)/2}}
 function sens(){var S=SIM,h=S.cv.clientHeight||700;return {rot:(S.view==='fp'?1.1:2.4)/h*(S.view==='fp'?1/S.cs.zoom:1),el:(S.view==='fp'?1.1:1.6)/h}}
 document.addEventListener('pointerdown',function(e){var S=SIM;if(!S||!S.g||e.target!==S.ov)return;e.preventDefault();if(!$('#smmp').hidden)simMenu(false);try{S.ov.setPointerCapture(e.pointerId)}catch(_){}
  P[e.pointerId]={x:e.clientX,y:e.clientY,t:performance.now()};S.drag=true;S.vel={yaw:0,el:0};moved=0;
  var n=pts().length;last=n>=2?two():{x:e.clientX,y:e.clientY,t:performance.now()};simKick()},{passive:false});
 document.addEventListener('pointermove',function(e){var S=SIM;if(!S||!P[e.pointerId])return;e.preventDefault();P[e.pointerId].x=e.clientX;P[e.pointerId].y=e.clientY;
  var n=pts().length,k=sens(),now=performance.now();
  if(n>=2){var c=two();if(last&&last.d){S.tg.zoom*=last.d/c.d;var da=c.a-last.a;da=Math.atan2(Math.sin(da),Math.cos(da));S.tg.yaw-=da;S.tg.el+=(c.y-last.y)*k.el*.9}last=c;moved=99}
  else if(last&&last.x!=null){var dx=e.clientX-last.x,dy=e.clientY-last.y,dtm=Math.max(1,now-last.t)/1000;moved+=Math.abs(dx)+Math.abs(dy);
   var dyaw=-dx*k.rot,del=(S.view==='fp'?-dy:dy)*k.el;S.tg.yaw+=dyaw;S.tg.el+=del;
   S.vel={yaw:S.vel.yaw*.6+dyaw/dtm*.4,el:S.vel.el*.6+del/dtm*.4};last={x:e.clientX,y:e.clientY,t:now}}
  simKick()},{passive:false});
 function up(e){var S=SIM;if(!P[e.pointerId])return;delete P[e.pointerId];if(!S)return;var n=pts().length;
  if(n===0){S.drag=false;var now=performance.now(),et=e.timeStamp||now;if(now-(last&&last.t||0)>90)S.vel={yaw:0,el:0};
   if(moved<8){if(et-tapT<350&&Math.hypot(e.clientX-tapX,e.clientY-tapY)<30){simCamReset(S);tapT=0;haptic(6)}else{tapT=et;tapX=e.clientX;tapY=e.clientY}}
   simKick()}
  else{var a=pts()[0];last=n>=2?two():{x:a.x,y:a.y,t:performance.now()};S.vel={yaw:0,el:0}}}
 document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);
 document.addEventListener('wheel',function(e){var S=SIM;if(!S||!S.g||e.target!==S.ov)return;e.preventDefault();S.tg.zoom*=Math.exp(e.deltaY*(e.ctrlKey?.01:.0016));simKick()},{passive:false});
 // iOS Safari 的捏合手勢不要變成整頁縮放
 ['gesturestart','gesturechange'].forEach(function(n){document.addEventListener(n,function(e){if(SIM&&e.target&&e.target.closest&&e.target.closest('#sim'))e.preventDefault()},{passive:false})})})();
document.addEventListener('click',function(e){if(!SIM)return;var b=e.target.closest('[data-smv],[data-sms],#smplay,#smx,#smdep,#smrst,#smtime,#smal,#smmn,#smsave,#smwx,#smme,#smorb');if(!b){if(!$('#smmp').hidden&&!e.target.closest('#smmp'))simMenu(false);return}
 if(b.id==='smmn'){simMenu($('#smmp').hidden);haptic(6);return}
 if(b.id==='smsave'){var sv=!(loadKV('simsave',false)===true);saveKV('simsave',sv);SIM.q=simAutoQ();SIM.slow=0;SIM.tr&&(SIM.tr.sid=null);simMenuSync();simFrame();haptic(6);return}
 if(b.id==='smwx'){SIM.wxOn=!SIM.wxOn;saveKV('simwx',SIM.wxOn);if(SIM.wxOn)simWxLoad(SIM);simMenuSync();simFrame();haptic(6);return}
 if(b.id==='smme'){SIM.meOn=!SIM.meOn;saveKV('simme',SIM.meOn);if(SIM.meOn)simGeoStart(SIM,true);else simGeoStop(SIM);simMenuSync();simFrame();haptic(6);return}
 if(b.dataset.sms){SIM.spd=+b.dataset.sms;saveKV('simspd',SIM.spd);simMenuSync();haptic(4);return}
 if(b.id==='smtime'){SIM.timeOn=!SIM.timeOn;saveKV('simtime2',SIM.timeOn);SIM.nh='';simMenuSync();simFrame();haptic(6);return}
 if(b.id==='smdep'){var i0=(SIM_DEP.indexOf(SIM.dep)+1)%SIM_DEP.length;SIM.dep=SIM_DEP[i0];saveKV('simdep',SIM.dep);simMenuSync();simFrame();return}
 if(b.dataset.smv){var k=b.dataset.smv;SIM.mode=k;SIM.cn=null;SIM.orbit=null;SIM.view=k==='cine'?'tp':k;simCamReset(SIM,true);saveKV('simview5',k);simMenuSync();haptic(6);simKick();simFrame();return}
 if(b.id!=='smmn'&&!$('#smmp').hidden)simMenu(false);
 if(b.id==='smx'){simClose();return}
 if(b.id==='smplay'){simSetPlay(!SIM.play);haptic(6);return}
 if(b.id==='smrst'){simMenu(false);simCamReset(SIM);simKick();haptic(6);return}
 if(b.id==='smtime'){SIM.timeOn=!SIM.timeOn;saveKV('simtime2',SIM.timeOn);b.classList.toggle('on',SIM.timeOn);b.setAttribute('aria-checked',SIM.timeOn?'true':'false');$('#smdep').hidden=!SIM.timeOn;SIM.nh='';simVwPos();simFrame();haptic(6);return}
 if(b.id==='smal'){simBannerOff();return}
 if(b.id==='smdep'){var i=(SIM_DEP.indexOf(SIM.dep)+1)%SIM_DEP.length;SIM.dep=SIM_DEP[i];saveKV('simdep',SIM.dep);b.textContent='出發 '+SIM.dep;simFrame();return}
 if(b.dataset.smv){SIM.view=b.dataset.smv;simCamReset(SIM,true);saveKV('simview2',SIM.view);$('#smvw').querySelectorAll('button').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});simVwPos();haptic(6);simFrame();return}
 if(b.dataset.sms){SIM.spd=+b.dataset.sms;saveKV('simspd',SIM.spd);$('#smspd').querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b)});return}});
document.addEventListener('input',function(e){if(SIM&&e.target.id==='smrange')simSeek(+e.target.value/1000*SIM.path.len)});
(function(){var dr=false;function at(e){var svg=$('#smprof'),r=svg.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),km=f*SIM.pmax;
  var s=SIM.m.built?km*1000:simLerp(SIM.A.map(function(a){return a.km}),SIM.A.map(function(a){return a.s}),km);simSeek(s)}
 document.addEventListener('pointerdown',function(e){if(SIM&&SIM.g&&e.target.closest('#smprof')){dr=true;at(e)}});document.addEventListener('pointermove',function(e){if(dr&&SIM)at(e)});document.addEventListener('pointerup',function(){dr=false})})();
window.addEventListener('resize',function(){if(SIM&&SIM.g){simProfile();simVwPos();simFrame()}});
if(window.ResizeObserver)document.addEventListener('DOMContentLoaded',function(){var b=document.getElementById('smbot');if(b)new ResizeObserver(function(){if(SIM)simVwPos()}).observe(b)});
document.addEventListener('visibilitychange',function(){if(document.hidden&&SIM&&SIM.play)simSetPlay(false)});
document.addEventListener('keydown',function(e){if(SIM&&e.key==='Escape')simClose()});

// ---------- 路程模擬：電影級畫面（物理天空、後製、3D 山友、立體樹、湖面） ----------
// 畫質：高＝後製全開＋立體雲＋3D 樹；中＝後製（無光暈）＋看板樹；低＝直接繪製
var SIMQ={hi:{n:'高',post:1,bloom:1,scale:2,sky:1,cl:4,tree3d:1},mid:{n:'中',post:1,bloom:0,scale:1.5,sky:1,cl:3,tree3d:0},lo:{n:'低',post:0,bloom:0,scale:1,sky:0,cl:2,tree3d:0}};

// --- 大氣散射（Rayleigh＋Mie＋臭氧）：算出天空查表、太陽光色、天空環境光 ---
function simScat(d,s,h0,out,N,M){var Re=6360e3,Ra=6420e3,HR=8000,HM=1200,bR=[5.8e-6,13.5e-6,33.1e-6],bO=[.65e-6,1.881e-6,.085e-6],bM=16e-6,g=.76;
 var oy=Re+h0,b=d[1]*oy,c=oy*oy-Ra*Ra,t=-b+Math.sqrt(Math.max(0,b*b-c)),c2=oy*oy-Re*Re,dis=b*b-c2;if(dis>0){var tg=-b-Math.sqrt(dis);if(tg>0)t=tg}
 var oR=0,oM=0,sR=[0,0,0],sM=[0,0,0];
 for(var i=0;i<N;i++){var u0=i/N,u1=(i+1)/N,ds=t*(u1*u1-u0*u0),tt=t*Math.pow((u0+u1)/2,2),px=d[0]*tt,py=oy+d[1]*tt,pz=d[2]*tt,r=Math.sqrt(px*px+py*py+pz*pz),h=r-Re,hr=Math.exp(-h/HR)*ds,hm=Math.exp(-h/HM)*ds;oR+=hr;oM+=hm;
  var b2=(px*s[0]+py*s[1]+pz*s[2]),c3=r*r-Ra*Ra,tl=-b2+Math.sqrt(Math.max(0,b2*b2-c3)),c4=r*r-Re*Re,d4=b2*b2-c4;if(d4>0&&-b2-Math.sqrt(d4)>0)continue;
  var dl=tl/M,lR=0,lM=0;for(var j=0;j<M;j++){var q=dl*(j+.5),qx=px+s[0]*q,qy=py+s[1]*q,qz=pz+s[2]*q,hq=Math.sqrt(qx*qx+qy*qy+qz*qz)-Re;lR+=Math.exp(-hq/HR)*dl;lM+=Math.exp(-hq/HM)*dl}
  for(var k=0;k<3;k++){var at=Math.exp(-((bR[k]+bO[k])*(oR+lR)+bM*1.1*(oM+lM)));sR[k]+=at*hr;sM[k]+=at*hm}}
 var mu=d[0]*s[0]+d[1]*s[1]+d[2]*s[2],pR=3/(16*Math.PI)*(1+mu*mu),pM=3/(8*Math.PI)*((1-g*g)*(1+mu*mu))/((2+g*g)*Math.pow(1+g*g-2*g*mu,1.5));
 for(var k2=0;k2<3;k2++)out[k2]=20*(sR[k2]*bR[k2]*pR+sM[k2]*bM*pM);return out}
function simSunT(s,h0){var Re=6360e3,Ra=6420e3,HR=8000,HM=1200,bR=[5.8e-6,13.5e-6,33.1e-6],bO=[.65e-6,1.881e-6,.085e-6],bM=16e-6,oy=Re+h0,b=s[1]*oy,c=oy*oy-Ra*Ra,tl=-b+Math.sqrt(Math.max(0,b*b-c)),d4=b*b-(oy*oy-Re*Re);
 if(d4>0&&-b-Math.sqrt(d4)>0)return [0,0,0];var M=16,dl=tl/M,lR=0,lM=0;for(var j=0;j<M;j++){var q=dl*(j+.5),qx=s[0]*q,qy=oy+s[1]*q,qz=s[2]*q,hq=Math.sqrt(qx*qx+qy*qy+qz*qz)-Re;lR+=Math.exp(-hq/HR)*dl;lM+=Math.exp(-hq/HM)*dl}
 return [0,1,2].map(function(k){return Math.exp(-((bR[k]+bO[k])*lR+bM*1.1*lM))})}
// 天空查表：橫軸＝和太陽的方位差（0–180°），縱軸＝仰角（−9° 到天頂，靠地平線較密）
var SKY_K=2.1;
function simSkyLUT(S,sun,h0){var W=32,H=32,D=new Uint8Array(W*H*4),o=[0,0,0],sh=Math.hypot(sun[0],sun[2])||1,sx=sun[0]/sh,sz=sun[2]/sh,irr=[0,0,0],nI=0,zen=null,hz=[0,0,0];
 for(var j=0;j<H;j++){var v=j/(H-1),el=-.15+Math.pow(v,1.8)*(Math.PI/2+.15),ce=Math.cos(el),se=Math.sin(el);
  for(var i=0;i<W;i++){var az=i/(W-1)*Math.PI,ca=Math.cos(az),sa=Math.sin(az),dx=(sx*ca-sz*sa)*ce,dz=(sz*ca+sx*sa)*ce,dir=[dx,se,dz];simScat(dir,sun,h0,o,12,4);
   var k=(j*W+i)*4;for(var c=0;c<3;c++){var val=o[c]*SKY_K;D[k+c]=Math.max(0,Math.min(255,Math.round(Math.sqrt(val/6)*255)))}D[k+3]=255;
   if(el>.05){var w=se*ce;irr[0]+=o[0]*SKY_K*w;irr[1]+=o[1]*SKY_K*w;irr[2]+=o[2]*SKY_K*w;nI+=w}
   if(j===H-1&&!zen)zen=o.map(function(x){return x*SKY_K});if(j===Math.round(H*.32)&&i===Math.round(W/2)){hz=o.map(function(x){return x*SKY_K})}}}
 var gl=S.gl;if(!S.skyTex)S.skyTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,S.skyTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 irr=irr.map(function(x){return nI?x/nI:0});return {irr:irr,zen:zen,hz:hz,sunT:simSunT(sun,h0)}}
// 每幀：太陽動了才重算
function simSky(S,sun,h0){var key=sun.map(function(v){return Math.round(v*200)}).join(',')+'|'+Math.round(h0/400);if(S.skyKey===key&&S.skyR)return S.skyR;
 var now=performance.now();if(S.skyR&&S.play&&now-(S.skyT||0)<220)return S.skyR;S.skyT=now;S.skyKey=key;S.skyR=simSkyLUT(S,sun,h0);return S.skyR}

// --- 後製：場景畫到離屏緩衝，再做光暈、電影調色、暗角、抗鋸齒 ---
var SIM_PP_VS='attribute vec2 aQ;varying vec2 vU;void main(){vU=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}';
var SIM_PP_BR='precision highp float;varying vec2 vU;uniform sampler2D uS;uniform vec2 uPx;uniform float uThr;void main(){vec3 c=vec3(0.);c+=texture2D(uS,vU+uPx*vec2(-1.,-1.)).rgb;c+=texture2D(uS,vU+uPx*vec2(1.,-1.)).rgb;c+=texture2D(uS,vU+uPx*vec2(-1.,1.)).rgb;c+=texture2D(uS,vU+uPx*vec2(1.,1.)).rgb;c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*max(l-uThr,0.)/max(l,1e-4),1.);}';
var SIM_PP_BL='precision highp float;varying vec2 vU;uniform sampler2D uS;uniform vec2 uD;void main(){vec3 c=texture2D(uS,vU).rgb*.227;c+=(texture2D(uS,vU+uD*1.385).rgb+texture2D(uS,vU-uD*1.385).rgb)*.316;c+=(texture2D(uS,vU+uD*3.231).rgb+texture2D(uS,vU-uD*3.231).rgb)*.070;gl_FragColor=vec4(c,1.);}';
var SIM_PP_CO='precision highp float;varying vec2 vU;uniform sampler2D uS,uB;uniform vec2 uPx;uniform float uHdr,uBl,uExp,uNight;'
 +'vec3 ntm(vec3 c){float x=min(c.r,min(c.g,c.b));c-=x<.08?x-6.25*x*x:.04;float pk=max(c.r,max(c.g,c.b));if(pk<.8)return c;float np=1.-.04/(pk-.6);c*=np/pk;return mix(c,vec3(np),1.-1./(.15*(pk-np)+1.));}'
 +'float lu(vec3 c){return dot(c/(1.+c),vec3(.299,.587,.114));}'
 +'vec3 fxaa(){vec3 cM=texture2D(uS,vU).rgb,cA=texture2D(uS,vU+uPx*vec2(-1.,-1.)).rgb,cB=texture2D(uS,vU+uPx*vec2(1.,-1.)).rgb,cC=texture2D(uS,vU+uPx*vec2(-1.,1.)).rgb,cD=texture2D(uS,vU+uPx*vec2(1.,1.)).rgb;'
 +'float lM=lu(cM),lA=lu(cA),lB=lu(cB),lC=lu(cC),lD=lu(cD),mn=min(lM,min(min(lA,lB),min(lC,lD))),mx=max(lM,max(max(lA,lB),max(lC,lD)));if(mx-mn<max(.04,mx*.12))return cM;'
 +'vec2 d=vec2(-((lA+lB)-(lC+lD)),((lA+lC)-(lB+lD)));float rd=max((lA+lB+lC+lD)*.03125,1./128.),rc=1./(min(abs(d.x),abs(d.y))+rd);d=clamp(d*rc,-8.,8.)*uPx;'
 +'vec3 a=.5*(texture2D(uS,vU+d*(1./3.-.5)).rgb+texture2D(uS,vU+d*(2./3.-.5)).rgb);vec3 b=a*.5+.25*(texture2D(uS,vU-d*.5).rgb+texture2D(uS,vU+d*.5).rgb);float lb=lu(b);return (lb<mn||lb>mx)?a:b;}'
 +'void main(){vec3 c=fxaa();{vec3 nb=(texture2D(uS,vU+vec2(uPx.x,0.)).rgb+texture2D(uS,vU-vec2(uPx.x,0.)).rgb+texture2D(uS,vU+vec2(0.,uPx.y)).rgb+texture2D(uS,vU-vec2(0.,uPx.y)).rgb)*.25;vec3 dd=c-nb;c+=clamp(dd,-.08,.08)*.55;}if(uBl>0.)c+=texture2D(uB,vU).rgb*uBl;'
 +'if(uHdr>.5){c*=uExp;c=ntm(c);}'
 +'float l=dot(c,vec3(.2126,.7152,.0722)) ;'
 +'c=mix(vec3(l),c,1.04-.2*uNight);c=mix(c,c*c*(3.-2.*c),.12);'
 +'vec2 q=vU-.5;c*=1.-.16*smoothstep(.32,.95,length(q*vec2(1.,1.3)));'
 +'c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(clamp(c,0.,1.),1.);}';
function simFBO(gl,w,h,type,depth){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,type,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 var f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);var rb=null;
 if(depth){rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb)}
 var ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(!ok){gl.deleteTexture(t);gl.deleteFramebuffer(f);if(rb)gl.deleteRenderbuffer(rb);return null}return {t:t,f:f,rb:rb,w:w,h:h}}
function simPostFree(S){var gl=S.gl,P=S.pp;if(!P)return;[P.sc,P.b1,P.b2].forEach(function(x){if(!x)return;gl.deleteTexture(x.t);gl.deleteFramebuffer(x.f);if(x.rb)gl.deleteRenderbuffer(x.rb)});S.pp=null}
// 依畫質建立緩衝；半精度浮點可用時走高動態範圍
function simPostSetup(S,w,h){var Q=SIMQ[S.q];if(!Q.post){simPostFree(S);return null}var P=S.pp;if(P&&P.w===w&&P.h===h&&P.q===S.q)return P;simPostFree(S);var gl=S.gl;
 if(!S.pPB){S.pPB=simProg(gl,SIM_PP_VS,SIM_PP_BR);S.pPL=simProg(gl,SIM_PP_VS,SIM_PP_BL);S.pPC=simProg(gl,SIM_PP_VS,SIM_PP_CO)}
 var hf=gl.getExtension('OES_texture_half_float'),hl=gl.getExtension('OES_texture_half_float_linear');gl.getExtension('EXT_color_buffer_half_float');
 var sc=null,hdr=false;if(hf&&hl){sc=simFBO(gl,w,h,hf.HALF_FLOAT_OES,true);hdr=!!sc}if(!sc)sc=simFBO(gl,w,h,gl.UNSIGNED_BYTE,true);if(!sc){S.q='lo';return null}
 var bw=Math.max(8,w>>2),bh=Math.max(8,h>>2),bt=hdr?hf.HALF_FLOAT_OES:gl.UNSIGNED_BYTE,b1=null,b2=null;if(Q.bloom){b1=simFBO(gl,bw,bh,bt,false);b2=b1&&simFBO(gl,bw,bh,bt,false)}
 S.pp={w:w,h:h,q:S.q,sc:sc,hdr:hdr,b1:b1,b2:b2};return S.pp}
function simPostRun(S,cvW,cvH){var gl=S.gl,P=S.pp;gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.bindBuffer(gl.ARRAY_BUFFER,S.qb);
 function quad(pr){var a=gl.getAttribLocation(pr.p,'aQ');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(a)}
 gl.activeTexture(gl.TEXTURE0);
 if(P.b1&&P.b2){var bw=P.b1.w,bh=P.b1.h;gl.bindFramebuffer(gl.FRAMEBUFFER,P.b1.f);gl.viewport(0,0,bw,bh);gl.useProgram(S.pPB.p);gl.bindTexture(gl.TEXTURE_2D,P.sc.t);gl.uniform1i(S.pPB.u.uS,0);gl.uniform2f(S.pPB.u.uPx,1/P.w,1/P.h);gl.uniform1f(S.pPB.u.uThr,P.hdr?.95:.72);quad(S.pPB);
  for(var it=0;it<2;it++){gl.useProgram(S.pPL.p);gl.uniform1i(S.pPL.u.uS,0);gl.bindFramebuffer(gl.FRAMEBUFFER,P.b2.f);gl.bindTexture(gl.TEXTURE_2D,P.b1.t);gl.uniform2f(S.pPL.u.uD,(1+it)/bw,0);quad(S.pPL);
   gl.bindFramebuffer(gl.FRAMEBUFFER,P.b1.f);gl.bindTexture(gl.TEXTURE_2D,P.b2.t);gl.uniform2f(S.pPL.u.uD,0,(1+it)/bh);quad(S.pPL)}}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cvW,cvH);var pc=S.pPC;gl.useProgram(pc.p);gl.bindTexture(gl.TEXTURE_2D,P.sc.t);gl.uniform1i(pc.u.uS,0);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,P.b1?P.b1.t:S.blank);gl.uniform1i(pc.u.uB,1);gl.activeTexture(gl.TEXTURE0);
 gl.uniform2f(pc.u.uPx,1/P.w,1/P.h);gl.uniform1f(pc.u.uHdr,P.hdr?1:0);gl.uniform1f(pc.u.uBl,P.b1?(P.hdr?.55:.35):0);gl.uniform1f(pc.u.uExp,1.0);gl.uniform1f(pc.u.uNight,S.night?1:0);quad(pc)}

// --- 3D 山友：分件組成（腿、軀幹、背包、頭、帽、手臂、登山杖），依走路距離擺動 ---
var SIM_HK_VS='attribute vec3 aP;attribute vec3 aN;uniform mat4 uM,uW;varying vec3 vN;varying vec3 vW;void main(){vec4 w=uW*vec4(aP,1.);vW=w.xyz;vN=normalize((uW*vec4(aN,0.)).xyz);gl_Position=uM*w;}';
var SIM_HK_FS='precision highp float;varying vec3 vN;varying vec3 vW;uniform vec3 uCol,uCam,uAmb,uLd;uniform float uDay,uSh,uFog,uEx,uHead;uniform vec3 uHd;'+'$COM$'+'$AF$'
 +'void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);float d=max(dot(n,uLd),0.)*uSh,rim=pow(1.-max(dot(n,v),0.),3.);float sp=pow(max(dot(reflect(-uLd,n),v),0.),24.)*uSh*.25;'
 +'vec3 lit=uCol*(uAmb*(.42+.26*n.y)+uSunC*1.0*d)*uDay+uSunC*sp*uDay+uAmb*rim*.10*uDay;if(uHead>0.)lit+=uCol*.25*uHead;'
 +'float dist=length(vW-uCam);gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist))),1.);}';
function simMeshBox(V,N,cx,cy,cz,sx,sy,sz){var F=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];F.forEach(function(n){var u=n[0]?[0,1,0]:[1,0,0],w=v3c(n,u);var c=[cx+n[0]*sx,cy+n[1]*sy,cz+n[2]*sz];
  var P=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];P.forEach(function(p){V.push(c[0]+(u[0]*p[0]+w[0]*p[1])*sx,c[1]+(u[1]*p[0]+w[1]*p[1])*sy,c[2]+(u[2]*p[0]+w[2]*p[1])*sz);N.push(n[0],n[1],n[2])})})}
// 圓柱（可收尖），沿 y 軸從 y0 到 y1
function simMeshCyl(V,N,r0,r1,y0,y1,seg,cap){for(var i=0;i<seg;i++){var a0=i/seg*Math.PI*2,a1=(i+1)/seg*Math.PI*2,c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1),ny=(r0-r1)/(y1-y0);
  var q=[[c0*r0,y0,s0*r0,c0,ny,s0],[c1*r0,y0,s1*r0,c1,ny,s1],[c1*r1,y1,s1*r1,c1,ny,s1],[c0*r0,y0,s0*r0,c0,ny,s0],[c1*r1,y1,s1*r1,c1,ny,s1],[c0*r1,y1,s0*r1,c0,ny,s0]];
  q.forEach(function(p){var l=Math.hypot(p[3],p[4],p[5]);V.push(p[0],p[1],p[2]);N.push(p[3]/l,p[4]/l,p[5]/l)});
  if(cap){V.push(0,y1,0,c1*r1,y1,s1*r1,c0*r1,y1,s0*r1);N.push(0,1,0,0,1,0,0,1,0)}}}
function simMeshSph(V,N,r,cy,seg){for(var i=0;i<seg;i++)for(var j=0;j<seg/2;j++){var t0=j/(seg/2)*Math.PI,t1=(j+1)/(seg/2)*Math.PI,p0=i/seg*Math.PI*2,p1=(i+1)/seg*Math.PI*2;
  function pt(t,p){var x=Math.sin(t)*Math.cos(p),y=Math.cos(t),z=Math.sin(t)*Math.sin(p);V.push(x*r,cy+y*r,z*r);N.push(x,y,z)}pt(t0,p0);pt(t1,p0);pt(t1,p1);pt(t0,p0);pt(t1,p1);pt(t0,p1)}}
function m4T(x,y,z){return [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]}function m4RY(a){var c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]}function m4RX(a){var c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]}function m4RZ(a){var c=Math.cos(a),s=Math.sin(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]}
// 單點陰影：從山友位置往太陽方向看有沒有被山擋住
function simPtShadow(S,X,Z,alt,az){if(alt<.01)return 0;var g=S.g,h0=simH(g,X,Z)+1.5,ta=Math.tan(alt),sx=Math.sin(az),sz=-Math.cos(az),best=-1e9,d=20;
 while(d<14000){var v=simH(g,X+sx*d,Z+sz*d),sl=(v-h0)/d;if(sl>best)best=sl;if((g.maxH-h0)/d<ta-.03)break;d+=15+d*.08}var df=alt-Math.atan(best),t=Math.max(0,Math.min(1,(df+.012)/.045));return t*t*(3-2*t)}
// 山友腳下的接觸陰影
var SIM_CS_VS='attribute vec2 aQ;uniform mat4 uM;uniform vec3 uC;uniform float uR,uEx;varying vec2 vQ;void main(){vQ=aQ;gl_Position=uM*vec4(uC.x+aQ.x*uR,uC.y*uEx+.05,uC.z+aQ.y*uR*.75,1.);}';
var SIM_CS_FS='precision highp float;varying vec2 vQ;uniform float uA;void main(){float r=length(vQ);gl_FragColor=vec4(0.,0.,0.,uA*(1.-smoothstep(.25,1.,r)));}';
function simContact(S,M,C,X,Z,R,A){var gl=S.gl;if(!S.pCS)S.pCS=simProg(gl,SIM_CS_VS,SIM_CS_FS);var p=S.pCS;gl.useProgram(p.p);gl.bindBuffer(gl.ARRAY_BUFFER,S.qb);var a=gl.getAttribLocation(p.p,'aQ');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 gl.uniformMatrix4fv(p.u.uM,false,M);gl.uniform3f(p.u.uC,X,simH(S.g,X,Z),Z);gl.uniform1f(p.u.uR,R);gl.uniform1f(p.u.uEx,C.ex);gl.uniform1f(p.u.uA,A);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-2,-6);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disableVertexAttribArray(a)}

// --- 近處 3D 樹（高畫質）：針葉三層錐、闊葉球冠，雙面著色 ---
var SIM_T3_VS='attribute vec3 aP;attribute vec3 aN;attribute vec3 aK;attribute vec2 aB;uniform mat4 uM;uniform float uEx;varying vec3 vN;varying vec3 vW;varying vec3 vK;varying vec2 vB;void main(){vec3 p=vec3(aP.x,aP.y*uEx,aP.z);vW=p;vN=aN;vK=aK;vB=aB;gl_Position=uM*vec4(p,1.);}';
var SIM_T3_FS='precision highp float;varying vec3 vN;varying vec3 vW;varying vec3 vK;varying vec2 vB;uniform vec3 uCam,uAmb,uLd,uHd;uniform float uEx,uDay,uFog,uShOn,uHead;uniform vec4 uShR;uniform sampler2D uSh;'+'$COM$'+'$AF$'
 +'uniform vec3 uCe,uMe;uniform float uClr;float clrK(vec3 p){vec3 ab=uMe-uCe;float t=clamp(dot(p-uCe,ab)/max(dot(ab,ab),1e-3),0.,1.);float d=length(p-uCe-ab*t);return smoothstep(1.6,4.2,d);}void main(){if(uClr>0.){float ck=clrK(vW);if(ck<.999&&fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>ck)discard;}vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float sh=mix(1.,texture2D(uSh,(vB-uShR.xy)*uShR.zw).r,uShOn);float d=max(dot(n,uLd),0.)*sh,wr=max(dot(-n,uLd),0.)*sh*.25;vec3 v=normalize(uCam-vW);float rim=pow(1.-abs(dot(n,v)),2.5);'
 +'float nz=.80+.26*n2(vW.xz*1.7+vW.y*.9)+.16*n2(vW.xz*6.3+vW.y*5.1);vec3 c=vK*nz*(gl_FrontFacing?1.:.7);vec3 lit=c*(uAmb*(.42+.34*max(n.y,0.))+uSunC*(.95*d+wr))*uDay+c*skyc(vec3(n.x,max(n.y,.2),n.z))*rim*.18*uDay;'
 +'float dist=length(vW-uCam);if(uHead>0.){vec3 dv=normalize(vW-uCam);lit+=c*vec3(1.,.92,.76)*uHead*exp(-dist/40.)*smoothstep(.55,.92,dot(dv,uHd))*1.4;}gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist))),1.);}';
function simT3Build(S,T){var gl=S.gl,out=[],tmp=[];
 function tri(a,b,c,na,nb,nc,col,bx,bz,cB,cC){[[a,na,col],[b,nb,cB||col],[c,nc,cC||col]].forEach(function(q){out.push(q[0][0],q[0][1],q[0][2],q[1][0],q[1][1],q[1][2],q[2][0],q[2][1],q[2][2],bx,bz)})}
 T.forEach(function(t){var X=t[0],Y=t[1],Z=t[2],h=t[3],con=t[4]>0,sd=Math.abs(t[4]),col=[t[5],t[6],t[7]],rot=sd*40,tc=[.22,.16,.11];
  function P(x,y,z){var c=Math.cos(rot),s=Math.sin(rot);return [X+(x*c-z*s)*h,Y+y*h,Z+(x*s+z*c)*h]}function Nn(x,y,z){var c=Math.cos(rot),s=Math.sin(rot),l=Math.hypot(x,y,z)||1;return [(x*c-z*s)/l,y/l,(x*s+z*c)/l]}
  // 樹幹
  var tr=con?.022:.03,ty=con?.22:.4;for(var i=0;i<4;i++){var a0=i/4*6.283,a1=(i+1)/4*6.283,p0=P(Math.cos(a0)*tr,0,Math.sin(a0)*tr),p1=P(Math.cos(a1)*tr,0,Math.sin(a1)*tr),p2=P(Math.cos(a1)*tr*.7,ty,Math.sin(a1)*tr*.7),p3=P(Math.cos(a0)*tr*.7,ty,Math.sin(a0)*tr*.7),n0=Nn(Math.cos(a0),0,Math.sin(a0)),n1=Nn(Math.cos(a1),0,Math.sin(a1));tri(p0,p1,p2,n0,n1,n1,tc,X,Z);tri(p0,p2,p3,n0,n1,n0,tc,X,Z)}
  if(con){var tiers=[[.16,.62,.30],[.40,.84,.235],[.62,1.0,.16]],sides=7;tiers.forEach(function(L,k){var y0=L[0],y1=L[1],r=L[2]*(.9+.2*((sd*7+k)%1)),cc=col.map(function(v){return v*(.82+k*.1)});
    for(var i=0;i<sides;i++){var a0=i/sides*6.283+k*.4,a1=(i+1)/sides*6.283+k*.4,am=(a0+a1)/2,sl=r/(y1-y0);var b0=P(Math.cos(a0)*r,y0,Math.sin(a0)*r),b1=P(Math.cos(a1)*r,y0,Math.sin(a1)*r),ap=P(0,y1,0);
     tri(b0,b1,ap,Nn(Math.cos(a0),sl,Math.sin(a0)),Nn(Math.cos(a1),sl,Math.sin(a1)),Nn(Math.cos(am),sl,Math.sin(am)),cc,X,Z);
     var ctr=P(0,y0+.04,0);tri(b1,b0,ctr,Nn(0,-1,0),Nn(0,-1,0),Nn(0,-1,0),cc.map(function(v){return v*.6}),X,Z)}})}
  else{var cy=.62,rx=.40,ry=.34,la=5,lo=10;for(var j=0;j<la;j++)for(var i2=0;i2<lo;i2++){var t0=j/la*Math.PI,t1=(j+1)/la*Math.PI,q0=i2/lo*6.283,q1=(i2+1)/lo*6.283;
    function sp(t,q){var w=1+(.16*Math.sin(q*3+sd*20)+.07*Math.sin(q*5+sd*9))*Math.sin(t*1.6)-.05*Math.cos(t);return [Math.sin(t)*Math.cos(q)*rx*w,cy+Math.cos(t)*ry*w,Math.sin(t)*Math.sin(q)*rx*w]}
    var A=sp(t0,q0),B=sp(t1,q0),C2=sp(t1,q1),D=sp(t0,q1);function cv(t){return col.map(function(v,ci){return Math.min(1,v*[1.18,1.32,1.12][ci]*(.84+.22*Math.cos(t)))})}var c0=cv(t0),c1=cv(t1);
    function nn(p){return Nn(p[0]/rx,(p[1]-cy)/ry,p[2]/rx)}tri(P(A[0],A[1],A[2]),P(B[0],B[1],B[2]),P(C2[0],C2[1],C2[2]),nn(A),nn(B),nn(C2),c0,X,Z,c1,c1);tri(P(A[0],A[1],A[2]),P(C2[0],C2[1],C2[2]),P(D[0],D[1],D[2]),nn(A),nn(C2),nn(D),c0,X,Z,c1,c0)}}});
 var F=new Float32Array(out);if(!S.t3)S.t3={vb:gl.createBuffer()};gl.bindBuffer(gl.ARRAY_BUFFER,S.t3.vb);gl.bufferData(gl.ARRAY_BUFFER,F,gl.STATIC_DRAW);S.t3.n=F.length/11}
function simT3Draw(S,M,C,U){if(!S.t3||!S.t3.n)return;var gl=S.gl;if(!S.pT3)S.pT3=simProg(gl,SIM_T3_VS,SIM_T3_FS.replace('$COM$',SIM_COM).replace('$AF$',SIM_AF));var p=S.pT3;gl.useProgram(p.p);
 gl.uniformMatrix4fv(p.u.uM,false,M);gl.uniform1f(p.u.uEx,C.ex);gl.uniform3fv(p.u.uCam,C.eye);simAtmU(gl,p.u,U.A);gl.uniform3fv(p.u.uAmb,U.amb);gl.uniform3fv(p.u.uLd,U.ld);gl.uniform3fv(p.u.uHd,U.hd);gl.uniform1f(p.u.uDay,U.day);gl.uniform1f(p.u.uFog,C.fog);gl.uniform1f(p.u.uHead,U.head);simClrU(gl,p.u,S,C);
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,U.shTex||S.white);gl.uniform1i(p.u.uSh,2);gl.uniform1f(p.u.uShOn,U.shTex?1:0);gl.uniform4fv(p.u.uShR,U.shR||[0,0,1,1]);gl.activeTexture(gl.TEXTURE0);
 var L=['aP','aN','aK','aB'].map(function(n){return gl.getAttribLocation(p.p,n)}),O=[0,12,24,36],Z=[3,3,3,2];gl.bindBuffer(gl.ARRAY_BUFFER,S.t3.vb);L.forEach(function(l,i){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,Z[i],gl.FLOAT,false,44,O[i])});
 gl.disable(gl.CULL_FACE);gl.drawArrays(gl.TRIANGLES,0,S.t3.n);L.forEach(function(l){gl.disableVertexAttribArray(l)})}
// --- 樹影：把每棵樹的影子畫在一張地面貼圖上，跟著太陽方向變長變短 ---
function simTreeShadow(S,alt,az){var T=S.trList;if(!T||!T.length||alt<.03){S.tsOn=0;return}var key=Math.round(alt*57.3)+'/'+Math.round(az*57.3/2)+'/'+S.trList.id;if(S.tsKey===key){S.tsOn=1;return}
 var now=performance.now();if(S.tsKey&&S.play&&now-(S.tsT||0)<600){S.tsOn=1;return}S.tsT=now;S.tsKey=key;
 var N=1024,R=1080,cx=S.tr.cx,cz=S.tr.cz,cv=S.tsCv||(S.tsCv=document.createElement('canvas'));cv.width=cv.height=N;var x=cv.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,N,N);
 var k=N/(2*R),sx=-Math.sin(az),sz=Math.cos(az),L=Math.min(8,1/Math.tan(alt));x.fillStyle='rgba(255,255,255,.62)';
 for(var i=0;i<T.length;i++){var t=T[i],h=t[3],w=h*(t[4]>0?.26:.40),len=h*.62*L,px=(t[0]-cx+R+sx*len*.55)*k,pz=(t[2]-cz+R+sz*len*.55)*k;
  x.beginPath();x.ellipse(px,pz,Math.max(.8,w*k),Math.max(.8,(len*.5+w*.6)*k),Math.atan2(sz,sx)-Math.PI/2,0,6.283);x.fill()}
 var gl=S.gl;if(!S.tsTex)S.tsTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,S.tsTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,gl.LUMINANCE,gl.UNSIGNED_BYTE,cv);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 S.tsR=[cx-R,cz-R,1/(2*R),1/(2*R)];S.tsOn=1}
// 湖面：路線上的湖泊航點，依地形高度當水面
function simLakes(S){var g=S.g,L=[];S.m.wps.forEach(function(w){if(L.length>=4)return;if(!(w.t==='lake'||(/[湖池]$/.test(w.n)&&w.t!=='hut')))return;var ll=[w.lon,w.lat],pts=S.m.ll,best=null;
  var q=g.toXZ(w.lat,w.lon);if(Math.abs(q[0])>g.W/2||Math.abs(q[1])>g.H/2)return;var lv=simHg(g.h,g.NX,g.x0,g.z0,g.cell,q[0],q[1],g.NY);L.push(q[0],q[1],w.t==='lake'?260:120,lv)});
 S.lakes=L;S.lakeN=L.length/4}

// ===================== v24：模擬體驗 =====================
// 共用：角色著色器（布料細紋、腳邊遮蔽、皮膚柔光、金屬反光、自發光）
var SIM_HK2_FS='precision highp float;varying vec3 vN;varying vec3 vW;uniform vec3 uCol,uCam,uAmb,uLd;uniform float uDay,uSh,uFog,uEx,uHead,uEm,uMat,uBase;uniform vec3 uHd;'+'$COM$'+'$AF$'
 +'void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);float ndl=dot(n,uLd),d=max(ndl,0.)*uSh,wr=max((ndl+.4)/1.4,0.)*uSh;'
 +'float cloth=step(uMat,.5),skin=step(.5,uMat)*step(uMat,1.5),metal=step(1.5,uMat);'
 +'float fab=1.+cloth*((n2(vW.xz*36.+vW.y*44.)-.5)*.14+(n2(vec2(vW.x+vW.z,vW.y)*120.)-.5)*.07)+(1.-cloth)*(n2(vW.xz*9.+vW.y*7.)-.5)*.06;'
 +'float ao=.70+.30*clamp((vW.y-uBase)/1.7,0.,1.);float rim=pow(1.-max(dot(n,v),0.),3.);'
 +'float ex=mix(mix(14.,26.,skin),80.,metal),ks=mix(mix(.07,.16,skin),.7,metal);float sp=pow(max(dot(reflect(-uLd,n),v),0.),ex)*uSh*ks;'
 +'vec3 c=uCol*fab;vec3 dif=mix(vec3(d),vec3(wr)*vec3(1.,.86,.8),skin*.6);'
 +'vec3 lit=c*(uAmb*(.36+.32*max(n.y,0.))*ao+uSunC*dif*1.05)*uDay+uSunC*sp*uDay+skyc(vec3(n.x,max(n.y,.12),n.z))*rim*(.16+.2*metal)*uDay*ao;'
 +'if(uHead>0.)lit+=c*.28*uHead;lit=mix(lit,uCol,uEm);'
 +'float dist=length(vW-uCam);gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist)*(1.-uEm*.7))),1.);}';
// 網格小工具：橢球、任意旋轉位移
function hkEll(V,N,rx,ry,rz,cx,cy,cz,seg){var a=V.length;simMeshSph(V,N,1,0,seg||18);for(var i=a;i<V.length;i+=3){V[i]=V[i]*rx+cx;V[i+1]=V[i+1]*ry+cy;V[i+2]=V[i+2]*rz+cz;var nx=N[i]/rx,ny=N[i+1]/ry,nz=N[i+2]/rz,l=Math.hypot(nx,ny,nz)||1;N[i]=nx/l;N[i+1]=ny/l;N[i+2]=nz/l}}
function hkXf(V,N,a,rx,rz,tx,ty,tz){var cx=Math.cos(rx||0),sx=Math.sin(rx||0),cz=Math.cos(rz||0),sz=Math.sin(rz||0);for(var i=a;i<V.length;i+=3){[[V,1],[N,0]].forEach(function(q){var A=q[0],x=A[i],y=A[i+1],z=A[i+2],y2=y*cx-z*sx,z2=y*sx+z*cx,x3=x*cz-y2*sz,y3=x*sz+y2*cz;A[i]=x3+(q[1]?tx||0:0);A[i+1]=y3+(q[1]?ty||0:0);A[i+2]=z2+(q[1]?tz||0:0)})}}
function hkCyl(V,N,r0,r1,y0,y1,seg,cap,rx,rz,tx,ty,tz){var a=V.length;simMeshCyl(V,N,r0,r1,y0,y1,seg||14,cap);if(rx||rz||tx||ty||tz)hkXf(V,N,a,rx,rz,tx,ty,tz)}
function hkBuf(gl,f){var V=[],N=[];f(V,N);var b=gl.createBuffer(),A=new Float32Array(V.length*2);for(var i=0;i<V.length/3;i++){A[i*6]=V[i*3];A[i*6+1]=V[i*3+1];A[i*6+2]=V[i*3+2];A[i*6+3]=N[i*3];A[i*6+4]=N[i*3+1];A[i*6+5]=N[i*3+2]}gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,A,gl.STATIC_DRAW);return {b:b,n:V.length/3}}
function hkProg(S){if(!S.pHk2)S.pHk2=simProg(S.gl,SIM_HK_VS,SIM_HK2_FS.replace('$COM$',SIM_COM).replace('$AF$',SIM_AF));return S.pHk2}
// 開始畫角色：設定共用 uniform，回傳畫零件的函式
function hkBegin(S,M,C,U,base,sh){var gl=S.gl,pr=hkProg(S);gl.useProgram(pr.p);gl.uniformMatrix4fv(pr.u.uM,false,M);simAtmU(gl,pr.u,U.A);gl.uniform3fv(pr.u.uCam,C.eye);gl.uniform3fv(pr.u.uAmb,U.amb);gl.uniform3fv(pr.u.uLd,U.ld);gl.uniform1f(pr.u.uDay,U.day);gl.uniform1f(pr.u.uFog,C.fog);gl.uniform1f(pr.u.uEx,C.ex);gl.uniform1f(pr.u.uHead,U.head||0);gl.uniform1f(pr.u.uSh,sh==null?1:sh);gl.uniform1f(pr.u.uBase,base);gl.uniform1f(pr.u.uEm,0);
 var a1=gl.getAttribLocation(pr.p,'aP'),a2=gl.getAttribLocation(pr.p,'aN');gl.enableVertexAttribArray(a1);gl.enableVertexAttribArray(a2);
 return {pr:pr,a1:a1,a2:a2,part:function(mesh,W,col,mat,em){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);gl.vertexAttribPointer(a1,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(a2,3,gl.FLOAT,false,24,12);gl.uniformMatrix4fv(pr.u.uW,false,W);gl.uniform3fv(pr.u.uCol,col);gl.uniform1f(pr.u.uMat,mat||0);if(em!=null)gl.uniform1f(pr.u.uEm,em);gl.drawArrays(gl.TRIANGLES,0,mesh.n);if(em)gl.uniform1f(pr.u.uEm,0)},
  end:function(){gl.disableVertexAttribArray(a1);gl.disableVertexAttribArray(a2)}}}

// ---------- 高質感登山者：外套、背包（頂袋、睡墊、水壺、背帶）、帽簷、登山杖，走路有屈膝、擺手、上坡前傾 ----------
var HKC={jack:[.56,.13,.085],jackD:[.40,.09,.06],pant:[.105,.115,.13],gait:[.15,.16,.16],boot:[.26,.17,.10],sole:[.06,.06,.06],pack:[.17,.23,.27],packA:[.80,.43,.11],strap:[.07,.075,.085],cap:[.62,.55,.40],skin:[.78,.58,.44],pole:[.24,.25,.27],grip:[.05,.05,.05],pad:[.72,.62,.30],bottle:[.20,.45,.62]};
function simHikerInit(S){var gl=S.gl,B=function(f){return hkBuf(gl,f)};
 S.hk2={
  thigh:B(function(V,N){hkCyl(V,N,.088,.07,-.44,0,16,false);hkEll(V,N,.07,.07,.07,0,-.44,0,12)}),
  shin:B(function(V,N){hkCyl(V,N,.066,.052,-.24,0,16,false)}),
  gait:B(function(V,N){hkCyl(V,N,.064,.058,-.41,-.22,16,false)}),
  boot:B(function(V,N){hkEll(V,N,.058,.052,.122,0,-.43,.035,16)}),
  sole:B(function(V,N){simMeshBox(V,N,0,-.478,.038,.06,.012,.128)}),
  pelvis:B(function(V,N){hkEll(V,N,.165,.105,.112,0,0,0,18)}),
  belt:B(function(V,N){hkCyl(V,N,.182,.182,-.035,.03,20,false,0,0,0,.02,-.01)}),
  torso:B(function(V,N){hkEll(V,N,.19,.27,.125,0,.27,0,24);hkEll(V,N,.2,.07,.115,0,.45,0,20)}),
  zip:B(function(V,N){simMeshBox(V,N,0,.28,.118,.006,.2,.006)}),
  collar:B(function(V,N){hkCyl(V,N,.072,.066,.49,.565,16,false)}),
  hood:B(function(V,N){hkEll(V,N,.1,.05,.055,0,.53,-.085,14)}),
  neck:B(function(V,N){hkCyl(V,N,.044,.042,.54,.62,12,false)}),
  head:B(function(V,N){hkEll(V,N,.092,.106,.098,0,.7,.006,24);hkEll(V,N,.02,.026,.016,-.098,.7,0,8);hkEll(V,N,.02,.026,.016,.098,.7,0,8)}),
  cap:B(function(V,N){var a=V.length;hkEll(V,N,.102,.068,.106,0,.735,-.004,22);for(var i=a;i<V.length;i+=3)if(V[i+1]<.735)V[i+1]=.735-(.735-V[i+1])*.35;hkCyl(V,N,.13,.13,.728,.736,24,true,0,0,0,0,.012)}),
  shade:B(function(V,N){simMeshBox(V,N,0,.712,.097,.07,.013,.006)}),
  pack:B(function(V,N){var a=V.length;hkEll(V,N,.165,.265,.1,0,.32,-.2,24);for(var i=a;i<V.length;i+=3){var kx=Math.abs(V[i])/.165;V[i]*=1+.12*(1-kx*kx)}[-1,1].forEach(function(g){simMeshBox(V,N,g*.152,.3,-.2,.006,.2,.03)})}),
  lid:B(function(V,N){hkEll(V,N,.13,.055,.095,0,.575,-.215,20)}),
  pocket:B(function(V,N){hkEll(V,N,.118,.135,.04,0,.24,-.315,16)}),
  pad:B(function(V,N){hkCyl(V,N,.058,.058,-.17,.17,20,true,0,Math.PI/2,0,.055,-.215)}),
  bottle:B(function(V,N){hkCyl(V,N,.034,.034,0,.19,12,true,0,0,.185,.08,-.2);hkCyl(V,N,.02,.02,.19,.22,10,true,0,0,.185,.08,-.2)}),
  straps:B(function(V,N){[-1,1].forEach(function(k){var a=V.length;simMeshBox(V,N,0,0,0,.024,.15,.011);hkXf(V,N,a,-.12,k*.08,k*.095,.34,.122)});simMeshBox(V,N,0,.36,.132,.1,.009,.008)}),
  arm:B(function(V,N){hkCyl(V,N,.058,.047,-.27,0,16,false);hkEll(V,N,.052,.06,.055,0,0,0,14);hkEll(V,N,.05,.05,.05,0,-.27,0,10)}),
  fore:B(function(V,N){hkCyl(V,N,.049,.04,-.25,0,14,false)}),
  glove:B(function(V,N){hkEll(V,N,.042,.052,.04,0,-.285,.005,12)}),
  pole:B(function(V,N){hkCyl(V,N,.011,.009,-1.12,-.06,8,false);hkCyl(V,N,.04,.04,-1.03,-1.022,14,true)}),
  grip:B(function(V,N){hkCyl(V,N,.019,.017,-.13,.05,10,true)})};
 S.hk=S.hk2}
function simHikerDraw(S,M,C,U){if(!S.hk2)return;var gl=S.gl,me=C.me,X=me[0],Z=me[2],h=simH(S.g,X,Z),ex=C.ex,hd=S.hd||0,yaw=-hd+Math.PI/2;
 // 步伐：走過的距離決定步伐相位；暫停時慢慢停下來呼吸
 var tgt=S.play&&!S.orbit?1:0;S.wk=(S.wk==null?tgt:S.wk)+(tgt-(S.wk||0))*.12;var wk=S.wk,now=performance.now()/1000;
 var ph=S.s/1.35*Math.PI*2+(1-wk)*0,br=Math.sin(now*1.6)*.006*(1-wk);
 var gr=0;try{gr=(simProfE(S.m,Math.min(S.path.len,S.s+8))-simProfE(S.m,Math.max(0,S.s-8)))/16}catch(e){}var lean=Math.max(-.12,Math.min(.34,gr*.55))*.9+.05;
 if(S.hkShT==null||Math.abs(S.hkShS-S.s)>8||S.hkShK!==S.shKey){S.hkSh=simPtShadow(S,X,Z,U.alt,U.az);S.hkShS=S.s;S.hkShK=S.shKey}S.hkShT=1;
 var R=hkBegin(S,M,C,U,h*ex,S.hkSh),P=R.part,K=S.hk2,c=HKC;
 var base=m4mul(m4T(X,h*ex,Z),m4RY(yaw)),bob=Math.abs(Math.cos(ph))*.028*wk,py=Math.sin(ph)*.07*wk;
 var pel=m4mul(base,m4mul(m4T(0,.925-bob*.6+br,0),m4RY(py)));P(K.pelvis,pel,c.pant);P(K.belt,pel,c.strap);
 var leg=function(sg,p){var th=-Math.sin(p)*.38*wk+lean*.25,kn=.08+(.82*Math.max(0,Math.cos(p))*wk)+lean*.35*(1-wk*.5);
  var hip=m4mul(pel,m4mul(m4T(sg*.088,-.02,0),m4mul(m4RX(th),m4RZ(-sg*.03))));P(K.thigh,hip,c.pant);
  var knee=m4mul(hip,m4mul(m4T(0,-.44,0),m4RX(kn)));P(K.shin,knee,c.pant);P(K.gait,knee,c.gait);
  var ank=m4mul(knee,m4RX(-(th+kn)*.85));P(K.boot,ank,c.boot);P(K.sole,ank,c.sole)};
 leg(-1,ph);leg(1,ph+Math.PI);
 var tor=m4mul(pel,m4mul(m4RY(-py*.7),m4mul(m4T(0,.03,0),m4RX(lean+.04*wk))));
 P(K.torso,tor,c.jack);P(K.zip,tor,c.jackD);P(K.collar,tor,c.jackD);P(K.hood,tor,c.jack);P(K.straps,tor,c.strap);
 P(K.pack,tor,c.pack);P(K.lid,tor,c.packA);P(K.pocket,tor,c.pack.map(function(v){return v*.8}));P(K.pad,tor,c.pad);P(K.bottle,tor,c.bottle);
 var head=m4mul(tor,m4mul(m4T(0,0,0),m4RX(-lean*.55)));P(K.neck,head,c.skin,1);P(K.head,head,c.skin,1);P(K.cap,head,c.cap);P(K.shade,head,[.05,.06,.07],2);
 var arm=function(sg,p){var sw=Math.sin(p)*.42*wk,sh=m4mul(tor,m4mul(m4T(sg*.205,.44,0),m4mul(m4RX(sw-.12-lean*.3),m4RZ(sg*.07))));P(K.arm,sh,c.jack);
  var fo=m4mul(sh,m4mul(m4T(0,-.27,0),m4RX(-.62-wk*.1)));P(K.fore,fo,c.jack);P(K.glove,fo,c.strap);
  var pl=m4mul(fo,m4mul(m4T(0,-.285,.01),m4RX(.62+lean*.4-sw*.35)));P(K.grip,pl,c.grip);P(K.pole,pl,c.pole,0)};
 arm(-1,ph+Math.PI);arm(1,ph);
 R.end()}

// ---------- 電影運鏡：跟拍、側拍、空拍、迎面，沿路自動切換；登頂自動 360° 環景 ----------
var CINE=[{k:'follow',d:13},{k:'side',d:9},{k:'follow',d:11},{k:'drone',d:9},{k:'follow',d:12},{k:'front',d:8}];
// 每種鏡頭的目標位置（不含遮擋處理）；鏡頭內只做很慢的移動
function simShotCam(S,k,u,me,hMe,ang){var c=S.cs,z=c.zoom,fx=Math.cos(ang),fz=Math.sin(ang),eye,ctr,cl=2.5,fov=58;
 if(k==='follow'){var D=11*z,el=Math.max(.12,.24+c.el-.30);eye=[me[0]-fx*D*Math.cos(el),hMe+1.4+D*Math.sin(el),me[1]-fz*D*Math.cos(el)];ctr=[me[0]+fx*3.5,hMe+1.25,me[1]+fz*3.5];fov=55}
 else if(k==='side'){var sd=(S.cn&&S.cn.sd)||1,a=ang+sd*(Math.PI*.42+(-.12+.24*u)),D2=17*z;eye=[me[0]+Math.cos(a)*D2,hMe+2.4+D2*.14,me[1]+Math.sin(a)*D2];ctr=[me[0]+fx*1.5,hMe+1.1,me[1]+fz*1.5];fov=48}
 else if(k==='front'){var D3=12*z;eye=[me[0]+fx*D3,hMe+1.6+D3*.16,me[1]+fz*D3];ctr=[me[0],hMe+1.15,me[1]];fov=50}
 else if(k==='drone'){var D4=130*z,el4=.55;eye=[me[0]-fx*D4*Math.cos(el4),hMe+D4*Math.sin(el4),me[1]-fz*D4*Math.cos(el4)];ctr=[me[0]+fx*25,hMe,me[1]+fz*25];cl=20;fov=50}
 else{var oa=(S.orbit?S.orbit.a0:0)+u*Math.PI*2+c.yaw,D5=40*z;eye=[me[0]+Math.cos(oa)*D5,hMe+6+D5*.12,me[1]+Math.sin(oa)*D5];ctr=[me[0],hMe+4,me[1]];cl=4;fov=64}
 return {eye:eye,ctr:ctr,fov:fov,cl:cl}}
// 視線被山擋住時要抬高多少（只看地形；樹木改成在鏡頭與山友之間自動透明）
function simLift(S,eye,ctr){var g=S.g,L=0,dd=Math.hypot(eye[0]-ctr[0],eye[2]-ctr[2]);for(var t=0;t<8;t++){var blk=false;for(var q=1;q<12;q++){var f=q/12,x=eye[0]+(ctr[0]-eye[0])*f,zq=eye[2]+(ctr[2]-eye[2])*f,y=eye[1]+L+(ctr[1]-eye[1]-L)*f;if(simH(g,x,zq)>y-1){blk=true;break}}if(!blk)break;L+=Math.max(2,dd*.12)}return L}
function simCine(S){var g=S.g,s=S.s,me=simAt(s),hMe=simH(g,me[0],me[1]),now=performance.now()/1000,cn=S.cn;if(S.hd==null)S.hd=simHeading(S,s);
 if(!cn){cn=S.cn={i:0,t0:now,k:'follow',sd:1,lt:now,cut:true,bl:1}}
 var dt=Math.min(.1,Math.max(0,now-cn.lt));cn.lt=now;
 var k,u;if(S.orbit){k='orbit';u=Math.min(1,(now-S.orbit.t0)/S.orbit.dur)}
 else if(S.mode!=='cine'){k='follow';u=0}
 else{var sh=CINE[cn.i];if(S.play&&now-cn.t0>sh.d){cn.i=(cn.i+1)%CINE.length;cn.t0=now;cn.sd=-cn.sd;sh=CINE[cn.i]}k=sh.k;u=Math.min(1,(now-cn.t0)/sh.d)}
 if(cn.k!==k){cn.k=k;cn.cut=true}
 var T=simShotCam(S,k,u,me,hMe,S.hd+S.cs.yaw),lf=simLift(S,T.eye,T.ctr);
 // 換鏡頭直接切；同一個鏡頭內，鏡頭相對於山友的位置平滑變化（不會落後山友，也不會一閃一閃）
 var M3=[me[0],hMe,me[1]],rel=function(P){return [P[0]-M3[0],P[1]-M3[1],P[2]-M3[2]]};var Te=rel(T.eye),Tc=rel(T.ctr);
 if(cn.cut||!cn.oe){cn.oe=Te;cn.oc=Tc;cn.fov=T.fov;cn.lf=lf;cn.cut=false}
 else{var fe=1-Math.exp(-dt*(S.drag?8:3)),fc=1-Math.exp(-dt*5),fl=1-Math.exp(-dt*(lf>cn.lf?2.4:.7));
  for(var i=0;i<3;i++){cn.oe[i]+=(Te[i]-cn.oe[i])*fe;cn.oc[i]+=(Tc[i]-cn.oc[i])*fc}cn.fov+=(T.fov-cn.fov)*fe;cn.lf+=(lf-cn.lf)*fl}
 var eye=[M3[0]+cn.oe[0],M3[1]+cn.oe[1]+cn.lf,M3[2]+cn.oe[2]],ctr=[M3[0]+cn.oc[0],M3[1]+cn.oc[1],M3[2]+cn.oc[2]];eye[1]=Math.max(eye[1],simH(g,eye[0],eye[2])+T.cl);
 cn.eye=eye;cn.T=Te;
 cn.bl=Math.hypot(Te[0]-cn.oe[0],Te[1]-cn.oe[1],Te[2]-cn.oe[2])>.05?0:1;
 var fx=Math.cos(S.hd),fz=Math.sin(S.hd),fog=g.far?30000:Math.max(8000,g.ext*.7);
 return {eye:eye,ctr:ctr,near:k==='drone'?2:.8,far:g.far?g.far.R*2.3:fog*2.6,fov:cn.fov,fog:fog,ex:1,me:[me[0],hMe,me[1]],fwd:[fx,fz]}}
// 樹木在鏡頭與山友之間自動變透明
function simClrU(gl,u,S,C){if(!u.uClr)return;var on=S.view==='tp'&&C.me;gl.uniform1f(u.uClr,on?1:0);if(on){gl.uniform3fv(u.uCe,C.eye);gl.uniform3fv(u.uMe,[C.me[0],C.me[1]+1.1*C.ex,C.me[2]])}}
// 登頂時停下來環景一圈（約 11 秒），山名標籤會一起出現
function simOrbitTick(S,ts){if(S.orbit){if(performance.now()/1000-S.orbit.t0>S.orbit.dur){S.orbit=null;if(S.orbView){S.view=S.orbView;S.orbView=null;S.rbW=0;simCamReset(S,true)}if(S.cn){S.cn.cut=true;S.cn.t0=performance.now()/1000}return false}return true}
 if(!S.A||!S.play||true)return false;for(var i=0;i<S.A.length;i++){var a=S.A[i];if(a.w.t==='peak'&&!S.orbDone[i]&&S.s>=a.s-3&&S.s<=a.s+60){S.orbDone[i]=1;simOrbitStart(S);return true}}return false}
function simOrbitStart(S){if(!S.orbit)S.orbView=S.view;S.view='tp';S.rbW=0;S.orbit={t0:performance.now()/1000,dur:12,a0:(S.hd||0)+Math.PI};if(S.cn)S.cn.cut=true;simBanner('山頂 360° 環景','看看四周的山，標籤是山名與海拔','peak');simKick()}
function simOrbitGo(S){if(!S||!S.A)return;var best=null;S.A.forEach(function(a,i){if(a.w.t==='peak'&&(!best||a.w.e>best.w.e))best=a});if(!best)return;simSeek(best.s);S.hd=null;simOrbitStart(S)}

// ---------- 依預報天氣：雲量、能見度、降雨（Open-Meteo 逐時，16 天內） ----------
function simWxLoad(S){if(S.wx||S.wxLoading||!S.g&&!S.m)return;var mid=S.m.ll[Math.floor(S.m.ll.length/2)],d=S.date,ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),dd=Math.round((new Date(d.toDateString())-new Date(new Date().toDateString()))/864e5);
 if(dd>15||dd<0){S.wxNote='只能顯示 16 天內的預報';S.wx={none:1};simMenuSync();return}
 S.wxLoading=true;fetch('https://api.open-meteo.com/v1/forecast?latitude='+mid[1].toFixed(3)+'&longitude='+mid[0].toFixed(3)+'&hourly=cloud_cover,precipitation,visibility,weather_code&timezone=Asia%2FTaipei&start_date='+ds+'&end_date='+ds).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){var J=Array.isArray(j)?j[0]:j;if(!J||!J.hourly)throw 0;S.wx=J.hourly;S.wxLoading=false;S.wxNote='';if(SIM===S){simMenuSync();simFrame()}}).catch(function(){S.wxLoading=false;S.wx={none:1};S.wxNote='預報暫時無法取得';if(SIM===S)simMenuSync()})}
function simWxMod(S,C,A,ck){if(!S.wxOn||!S.wx||S.wx.none||!S.wx.cloud_cover)return null;var hr=ck.d.getHours(),H=S.wx,cv=(H.cloud_cover[hr]||0)/100,pr=H.precipitation[hr]||0,vis=H.visibility&&H.visibility[hr]!=null?H.visibility[hr]:24000;
 C.fog=Math.min(C.fog,Math.max(350,vis*1.15));A.sunC=A.sunC.map(function(v){return v*(1-.6*cv*cv)});
 var note=(pr>=.2?'降雨 '+pr.toFixed(1)+' mm':'雲量 '+Math.round(cv*100)+'%')+'・能見度 '+(vis>=10000?Math.round(vis/1000):(vis/1000).toFixed(1))+' km';if(note!==S.wxNow){S.wxNow=note;var e=$('#smstat');if(e){e.textContent='預報 '+String(hr).padStart(2,'0')+' 時・'+note;e.hidden=false}}
 return {cld:Math.min(1,.35+cv*.75),dim:1-.28*cv,rain:pr}}
// 第二層畫面：降雨、你的位置、遇見的動物
function simOverlay2(S,dpr,W,H,WX){var c=S.ov.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
 if(WX&&WX.rain>=.2&&S.view!=='over'){var n=Math.min(220,40+WX.rain*45),t=performance.now()/1000;c.strokeStyle='rgba(225,232,240,.38)';c.lineWidth=1;c.beginPath();for(var i=0;i<n;i++){var x=((i*97.13+t*240*(1+i%3*.2))%(W+60))-30,y=((i*53.7+t*900*(1+i%5*.1))%(H+80))-40;c.moveTo(x,y);c.lineTo(x-4,y+16)}c.stroke();S.rainOn=true}else S.rainOn=false;
 // 你的位置
 if(S.meOn&&S.gp&&S.gp.X!=null){var h=simH(S.g,S.gp.X,S.gp.Z),p=simProj(S,S.gp.X,(h+(S.view==='over'?60:S.view==='drone'?30:8))*S.C.ex,S.gp.Z,W,H);if(p&&p[0]>10&&p[0]<W-10&&p[1]>60&&p[1]<H-60){var tx='你在這裡'+(S.gp.off>60?'・離路線 '+(S.gp.off>=1000?(S.gp.off/1000).toFixed(1)+' km':Math.round(S.gp.off/10)*10+' m'):''),tw=c.measureText(tx).width+20;c.font='700 12.5px "Noto Sans TC",-apple-system,sans-serif';tw=c.measureText(tx).width+22;
  c.fillStyle='#2F6FA8';simRR(c,p[0]-tw/2,p[1]-38,tw,24,12);c.fill();c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center';c.fillText(tx,p[0],p[1]-25.5);c.textAlign='left';c.beginPath();c.moveTo(p[0]-5,p[1]-14);c.lineTo(p[0]+5,p[1]-14);c.lineTo(p[0],p[1]-8);c.closePath();c.fillStyle='#2F6FA8';c.fill()}}
 // 動物標籤
 if(S.wild&&S.view==='tp'){c.font='700 12px "Noto Sans TC",-apple-system,sans-serif';S.wild.forEach(function(a){if(!a.vis||a.d>110)return;var p=simProj(S,a.X,(a.h+a.sp.lh)*S.C.ex,a.Z,W,H);if(!p||p[1]<70||p[1]>H-170)return;var tw=c.measureText(a.sp.n).width+20;c.globalAlpha=Math.max(.35,Math.min(1,(110-a.d)/40));c.fillStyle='rgba(251,247,239,.92)';simRR(c,p[0]-tw/2,p[1]-30,tw,22,11);c.fill();c.fillStyle='#4B6B2E';c.textBaseline='middle';c.textAlign='center';c.fillText(a.sp.n,p[0],p[1]-18.5);c.textAlign='left';c.globalAlpha=1})}}

// ---------- 我的位置：定位已允許就自動顯示（不會主動跳出權限詢問，除非在選單打開） ----------
function simGeoStart(S,ask){if(!S.meOn||S.geoW!=null||!navigator.geolocation)return;function go(){S.geoW=navigator.geolocation.watchPosition(function(p){simGeoSet(S,p.coords.latitude,p.coords.longitude)},function(){},{enableHighAccuracy:true,maximumAge:15000,timeout:20000})}
 if(typeof GEO!=='undefined'&&GEO.pos)setTimeout(function(){simGeoSet(S,GEO.pos.la,GEO.pos.lo)},0);
 if(ask){go();return}try{navigator.permissions.query({name:'geolocation'}).then(function(r){if(r.state==='granted'&&SIM===S&&S.geoW==null)go()}).catch(function(){})}catch(e){}}
function simGeoStop(S){if(S&&S.geoW!=null){try{navigator.geolocation.clearWatch(S.geoW)}catch(e){}S.geoW=null}if(S)S.gp=null}
function simGeoSet(S,la,lo){if(SIM!==S||!S.g)return;var q=S.g.toXZ(la,lo),F=S.g.far,R=F?F.R:Math.max(S.g.W,S.g.H)/2;if(Math.abs(q[0])>R||Math.abs(q[1])>R){S.gp=null;return}var P=S.path.P,b=1e9;for(var i=0;i<P.length;i+=3){var d=Math.hypot(P[i][0]-q[0],P[i][1]-q[1]);if(d<b)b=d}S.gp={X:q[0],Z:q[1],off:b};simFrame()}
// 3D 裡的定位光柱
function simBeacon(S,M,C,U){if(!S.meOn||!S.gp||S.gp.X==null)return;var gl=S.gl;if(!S.bcn)S.bcn={col:hkBuf(gl,function(V,N){hkCyl(V,N,1,.6,0,1,24,false)}),disc:hkBuf(gl,function(V,N){hkCyl(V,N,1,1,0,.02,32,true)})};
 var h=simH(S.g,S.gp.X,S.gp.Z),d=Math.hypot(C.eye[0]-S.gp.X,C.eye[2]-S.gp.Z),k=Math.max(1,d/60),t=performance.now()/1000,pu=.85+.15*Math.sin(t*3);
 var R=hkBegin(S,M,C,U,h*C.ex,1);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.disable(gl.CULL_FACE);
 R.part(S.bcn.col,m4mul(m4T(S.gp.X,h*C.ex,S.gp.Z),[.5*k,0,0,0,0,22*k,0,0,0,0,.5*k,0,0,0,0,1]),[.10*pu,.24*pu,.45*pu],0,1);
 R.part(S.bcn.disc,m4mul(m4T(S.gp.X,h*C.ex+.15,S.gp.Z),[3*k*pu,0,0,0,0,1,0,0,0,0,3*k*pu,0,0,0,0,1]),[.08,.2,.4],0,1);
 gl.depthMask(true);gl.disable(gl.BLEND);R.end();if(!S.bcnT){S.bcnT=setInterval(function(){if(SIM!==S){clearInterval(S.bcnT);return}if(!S.loop&&!S.play)simFrame()},120)}}

// ---------- 野生動物：依真實海拔棲地，偶爾出現在步道旁 ----------
var WILD=[{k:'sambar',n:'水鹿',lo:2000,hi:3700,w:3,lh:1.9,note:'台灣最大的鹿，常在高山草坡與森林邊緣活動'},{k:'muntjac',n:'山羌',lo:300,hi:2800,w:3,lh:.9,note:'體型小，常聽到牠像狗一樣的叫聲'},{k:'macaque',n:'台灣獼猴',lo:0,hi:2600,w:3,lh:1,note:'不要餵食，食物收在背包裡'},{k:'pheasant',n:'帝雉',lo:1800,hi:3300,w:2,lh:.75,note:'台灣特有種，清晨常在步道旁出現'},{k:'bear',n:'台灣黑熊',lo:1200,hi:3200,w:.35,lh:1.6,note:'遇到時慢慢後退、不要奔跑，讓牠知道你在'}];
function simWildInit(S){var len=S.path.len,n=Math.max(2,Math.min(6,Math.round(len/2600))),seed=0,id=String(S.m.id||'');for(var i=0;i<id.length;i++)seed=(seed*31+id.charCodeAt(i))%100000;var rnd=function(){seed=(seed*9301+49297)%233280;return seed/233280},L=[];
 for(var j=0;j<n;j++){var s=len*(.12+.8*(j+rnd()*.7)/n),e=simProfE(S.m,s),ok=WILD.filter(function(w){return e>=w.lo&&e<=w.hi});if(!ok.length)continue;var tw=ok.reduce(function(a,w){return a+w.w},0),r=rnd()*tw,sp=ok[0];for(var q=0;q<ok.length;q++){r-=ok[q].w;if(r<=0){sp=ok[q];break}}
  var p=simAt(s),p2=simAt(Math.min(len,s+8)),dx=p2[0]-p[0],dz=p2[1]-p[1],l=Math.hypot(dx,dz)||1,side=rnd()<.5?-1:1,off=(sp.k==='pheasant'?5:sp.k==='macaque'?8:14)+rnd()*(sp.k==='bear'?40:18),X=p[0]-dz/l*off*side,Z=p[1]+dx/l*off*side;
  L.push({sp:sp,s:s,X:X,Z:Z,h:simH(S.g,X,Z),yaw:rnd()*6.28,ph:rnd()*6,seen:false})}
 S.wild=L;S.wm={}}
function simWildBusy(S){return !!(S.wild&&S.wild.some(function(a){return a.vis&&a.d<120}))}
function simWildMesh(S,k){if(S.wm[k])return S.wm[k];var gl=S.gl,B=function(f){return hkBuf(gl,f)},m={};
 if(k==='sambar'||k==='muntjac'){var s=k==='sambar'?1:.52;m.body=B(function(V,N){hkEll(V,N,.26*s,.3*s,.62*s,0,1.08*s,0,20);hkEll(V,N,.2*s,.22*s,.18*s,0,1.1*s,-.52*s,14)});
  m.leg=B(function(V,N){hkCyl(V,N,.055*s,.03*s,-.86*s,0,10,false);hkEll(V,N,.035*s,.04*s,.045*s,0,-.88*s,.01,8)});
  m.neck=B(function(V,N){hkCyl(V,N,.14*s,.1*s,0,.42*s,14,false,-.62,0,0,0,0)});m.head=B(function(V,N){hkEll(V,N,.09*s,.1*s,.2*s,0,0,.1*s,14);hkEll(V,N,.04*s,.07*s,.02*s,-.08*s,.09*s,-.02,8);hkEll(V,N,.04*s,.07*s,.02*s,.08*s,.09*s,-.02,8)});
  m.ant=B(function(V,N){[-1,1].forEach(function(g){hkCyl(V,N,.014*s,.008*s,0,.36*s,6,false,-.3,g*.35,g*.05*s,.1*s,-.02);hkCyl(V,N,.01*s,.006*s,0,.16*s,6,false,-1.0,g*.2,g*.1*s,.25*s,.04*s)})});
  m.tail=B(function(V,N){hkEll(V,N,.05*s,.1*s,.04*s,0,1.15*s,-.66*s,8)});m.col=k==='sambar'?[.27,.20,.14]:[.50,.31,.17];m.s=s}
 else if(k==='bear'){m.body=B(function(V,N){hkEll(V,N,.38,.38,.68,0,.72,0,22)});m.leg=B(function(V,N){hkCyl(V,N,.11,.1,-.55,0,12,false);hkEll(V,N,.11,.06,.14,0,-.56,.04,10)});m.neck=B(function(V,N){hkEll(V,N,.24,.24,.2,0,0,0,14)});
  m.head=B(function(V,N){hkEll(V,N,.2,.19,.2,0,0,0,16);hkEll(V,N,.09,.08,.13,0,-.04,.18,12);hkEll(V,N,.06,.06,.03,-.14,.15,-.02,8);hkEll(V,N,.06,.06,.03,.14,.15,-.02,8)});m.chest=B(function(V,N){[-1,1].forEach(function(g){var a=V.length;simMeshBox(V,N,0,0,0,.035,.012,.14);hkXf(V,N,a,1.15,g*.55,g*.07,.88,.52)})});m.col=[.05,.05,.06];m.s=1}
 else if(k==='macaque'){m.body=B(function(V,N){hkEll(V,N,.17,.22,.15,0,.3,0,18);hkEll(V,N,.18,.1,.2,0,.12,.04,14)});m.head=B(function(V,N){hkEll(V,N,.11,.11,.1,0,0,0,16)});m.face=B(function(V,N){hkEll(V,N,.07,.075,.04,0,-.01,.075,12)});
  m.leg=B(function(V,N){hkCyl(V,N,.04,.032,-.24,0,10,false)});m.tail=B(function(V,N){hkCyl(V,N,.025,.015,0,.32,8,false,1.9,0,0,.12,-.14)});m.col=[.47,.41,.33];m.s=1}
 else{m.body=B(function(V,N){hkEll(V,N,.1,.11,.19,0,.26,0,16)});m.head=B(function(V,N){hkEll(V,N,.05,.055,.06,0,0,0,12);hkEll(V,N,.012,.012,.03,0,-.01,.06,6)});m.face=B(function(V,N){hkEll(V,N,.03,.03,.02,-.035,.005,.02,8);hkEll(V,N,.03,.03,.02,.035,.005,.02,8)});
  m.tail=B(function(V,N){var a=V.length;simMeshBox(V,N,0,0,0,.03,.006,.34);hkXf(V,N,a,-.28,0,0,.3,-.48)});m.bar=B(function(V,N){for(var i=0;i<5;i++){var a=V.length;simMeshBox(V,N,0,0,0,.032,.008,.012);hkXf(V,N,a,-.28,0,0,.31+.03*0-.0+0,-.24-i*.13)}});
  m.leg=B(function(V,N){hkCyl(V,N,.012,.01,-.17,0,6,false)});m.col=[.09,.12,.22];m.s=1}
 return S.wm[k]=m}
function simWildDraw(S,M,C,U){if(S.view!=='tp'||!S.g||!S.path)return;if(!S.wild)simWildInit(S);if(!S.wild.length)return;var gl=S.gl,t=performance.now()/1000,me=C.me;gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);var R=null;
 S.wild.forEach(function(a){a.d=Math.hypot(C.eye[0]-a.X,C.eye[2]-a.Z);var dm=Math.hypot(me[0]-a.X,me[2]-a.Z);a.vis=a.d<280;if(!a.vis)return;
  if(!a.seen&&dm<60&&S.play){a.seen=true;simBanner('遇見'+a.sp.n,a.sp.note,'view')}
  var look=dm<45?Math.atan2(me[0]-a.X,me[2]-a.Z):a.yaw;a.cy=(a.cy==null?look:a.cy)+Math.atan2(Math.sin(look-(a.cy||0)),Math.cos(look-(a.cy||0)))*.06;
  if(!R)R=hkBegin(S,M,C,U,a.h*C.ex,1);var m=simWildMesh(S,a.sp.k),P=R.part,s=m.s,base=m4mul(m4T(a.X,a.h*C.ex,a.Z),m4RY(a.cy)),k=a.sp.k,tt=t+a.ph,graze=dm>30?(Math.sin(tt*.6)>.2?1:0):0;
  if(k==='sambar'||k==='muntjac'){[[-1,.42],[1,.42],[-1,-.42],[1,-.42]].forEach(function(q){P(m.leg,m4mul(base,m4T(q[0]*.15*s,.92*s,q[1]*s)),m.col)});P(m.body,base,m.col);P(m.tail,base,m.col.map(function(v){return v*1.4}));
   var nk=m4mul(base,m4mul(m4T(0,1.2*s,.5*s),m4RX(graze*.95-.05)));P(m.neck,nk,m.col);var hd=m4mul(nk,m4mul(m4T(0,.36*s,.24*s),m4RX(-graze*.5+.15+Math.sin(tt*2)*.03)));P(m.head,hd,m.col.map(function(v){return v*.85}));if(k==='sambar'||a.ph>3)P(m.ant,hd,[.42,.34,.24])}
  else if(k==='bear'){[[-1,.36],[1,.36],[-1,-.36],[1,-.36]].forEach(function(q){P(m.leg,m4mul(base,m4T(q[0]*.22,.56,q[1])),m.col)});P(m.body,base,m.col);P(m.chest,base,[.82,.80,.72]);var bh=m4mul(base,m4mul(m4T(0,.9,.68),m4RX(.2+graze*.5)));P(m.neck,bh,m.col);P(m.head,m4mul(bh,m4T(0,.06,.16)),m.col)}
  else if(k==='macaque'){P(m.body,base,m.col);P(m.tail,base,m.col);[-1,1].forEach(function(g){P(m.leg,m4mul(base,m4mul(m4T(g*.12,.38,.08),m4RX(-.9+Math.sin(tt*1.3+g)*.15))),m.col)});var mh=m4mul(base,m4mul(m4T(0,.6,.03),m4RY(Math.sin(tt*.7)*.5)));P(m.head,mh,m.col);P(m.face,mh,[.80,.45,.38],1)}
  else{var hop=Math.max(0,Math.sin(tt*1.7))*.0;[-1,1].forEach(function(g){P(m.leg,m4mul(base,m4T(g*.04,.17,0)),[.65,.6,.55])});P(m.body,base,m.col);P(m.tail,base,m.col);P(m.bar,base,[.85,.85,.82]);var ph2=m4mul(base,m4mul(m4T(0,.36-graze*.12,.17+graze*.04),m4RX(graze*1.0)));P(m.head,ph2,m.col);P(m.face,ph2,[.75,.14,.12],1)}});
 if(R)R.end();gl.disable(gl.CULL_FACE)}

// ---------- 剖面加上分日與山屋標記，點一下會吸附到最近的標記 ----------
function simProfile(){var S=SIM,svg=$('#smprof'),W=svg.clientWidth||320,H=46,pr=S.m.prof,mx=pr[pr.length-1][0]||1,lo=Infinity,hi=-Infinity;pr.forEach(function(p){lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1])});
 S.pmax=mx;S.pw=W;var span=Math.max(200,hi-lo),Y=function(e){return 6+(1-(e-lo)/span)*(H-10)},pts=pr.map(function(p){return (p[0]/mx*W).toFixed(1)+','+Y(p[1]).toFixed(1)}).join(' ');
 var ticks='',days='',snaps=[];
 S.days.forEach(function(B,j){var x=simProfKm(B.s)/mx*W;snaps.push(B.s);days+='<line x1="'+x.toFixed(1)+'" y1="0" x2="'+x.toFixed(1)+'" y2="'+H+'" stroke="var(--ink2)" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/><text x="'+(x+4).toFixed(1)+'" y="10" font-size="9.5" font-weight="800" fill="var(--ink2)">D'+(j+2)+'</text>'});
 if(S.days.length)days+='<text x="3" y="10" font-size="9.5" font-weight="800" fill="var(--ink2)">D1</text>';
 S.A.forEach(function(a){var x=simProfKm(a.s)/mx*W,c=SIMC[a.w.t]||'#6E6458',y=Y(a.w.e);if(a.w.t==='hut'||a.w.t==='camp'){snaps.push(a.s);ticks+='<g transform="translate('+x.toFixed(1)+','+(y-1).toFixed(1)+')"><circle r="5.2" fill="'+c+'" stroke="#fff" stroke-width="1.3"/><path d="M-2.6 .4L0-2.2 2.6 .4M-1.8 0v2.2h3.6V0" fill="none" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/></g>'}
  else if(a.w.t==='peak'){snaps.push(a.s);ticks+='<path d="M'+x.toFixed(1)+' '+(y-6).toFixed(1)+'l4.6 7.6h-9.2z" fill="'+c+'" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>'}
  else if(a.w.t==='risk')ticks+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="2.6" fill="'+c+'" stroke="#fff" stroke-width="1"/>'});
 S.snaps=snaps;svg.setAttribute('viewBox','0 0 '+W+' '+H);
 svg.innerHTML=days+'<polygon points="0,'+H+' '+pts+' '+W+','+H+'" fill="var(--smpf)"/><polyline points="'+pts+'" fill="none" stroke="var(--ink2)" stroke-width="1.4"/>'+ticks+'<g id="smpcur"><line x1="0" y1="0" x2="0" y2="'+H+'" stroke="#B23A2E" stroke-width="2"/><circle cx="0" cy="3" r="3.5" fill="#B23A2E"/></g>'}
// 剖面點擊吸附：離山屋、山頂、分日點 12px 內就跳到那裡
document.addEventListener('pointerup',function(e){var S=SIM;if(!S||!S.g||!S.snaps||!e.target.closest||!e.target.closest('#smprof'))return;var svg=$('#smprof'),r=svg.getBoundingClientRect(),x=e.clientX-r.left,best=null,bd=13;
 S.snaps.forEach(function(s){var sx=simProfKm(s)/S.pmax*r.width,d=Math.abs(sx-x);if(d<bd){bd=d;best=s}});if(best!=null){simSeek(best+.5);haptic(5)}},true);

// ===================== v32：高質感登山者（單一平滑網格＋骨架蒙皮）=====================
// 骨架：0 骨盆 1 胸 2 頭 3-5 左上臂/前臂/手 6-8 右 9-11 左大腿/小腿/腳 12-14 右 15/16 登山杖
var HK3J=[[0,.95,0],[0,1.05,0],[0,1.47,0],[-.19,1.405,0],[-.19,1.125,0],[-.19,.875,0],[.19,1.405,0],[.19,1.125,0],[.19,.875,0],[-.095,.93,0],[-.095,.5,0],[-.095,.08,0],[.095,.93,0],[.095,.5,0],[.095,.08,0],[-.19,.805,.012],[.19,.805,.012]];
var HK3C={jack:[.60,.15,.10],jackD:[.42,.10,.07],jackT:[.85,.80,.74],pant:[.22,.24,.28],pantK:[.17,.19,.22],gait:[.20,.22,.22],boot:[.30,.20,.12],bootL:[.40,.28,.17],sole:[.07,.07,.07],pack:[.18,.26,.31],packD:[.12,.17,.21],packA:[.14,.20,.24],strap:[.09,.10,.11],beanie:[.19,.21,.24],beanieB:[.28,.30,.34],skin:[.80,.60,.47],hair:[.17,.13,.10],glass:[.05,.09,.13],gaiter:[.20,.42,.46],glove:[.10,.11,.12],pad:[.36,.42,.30],bottle:[.75,.78,.80],pole:[.55,.57,.60],grip:[.06,.06,.06],buckle:[.05,.05,.05]};
function hk3V(a,b,c){return [a,b,c]}
function hk3sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}function hk3cr(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}function hk3dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}function hk3nz(a){var l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
function hk3ss(e0,e1,x){var t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t)}
// 通用格點網格：f(i,j) 回傳 {p,o(朝外參考點),c,m,b0,b1,w}；法線用相鄰點計算，繞向自動修正
function hk3Grid(O,nu,nv,f,closeU){var G=[];for(var i=0;i<=nu;i++){G[i]=[];for(var j=0;j<=nv;j++)G[i][j]=f(closeU&&i===nu?0:i,j)}
 var N=[];for(i=0;i<=nu;i++){N[i]=[];for(j=0;j<=nv;j++){var ia=closeU?(i-1+nu)%nu:Math.max(0,i-1),ib=closeU?(i+1)%nu:Math.min(nu,i+1),ja=Math.max(0,j-1),jb=Math.min(nv,j+1);
  var du=hk3sub(G[ib][j].p,G[ia][j].p),dv=hk3sub(G[i][jb].p,G[i][ja].p),n=hk3cr(du,dv),out=hk3sub(G[i][j].p,G[i][j].o);if(Math.hypot(n[0],n[1],n[2])<1e-9)n=out;n=hk3nz(n);if(hk3dot(n,out)<0)n=[-n[0],-n[1],-n[2]];N[i][j]=n}}
 function put(i,j){var g=G[i][j],n=N[i][j];O.push(g.p[0],g.p[1],g.p[2],n[0],n[1],n[2],g.c[0],g.c[1],g.c[2],g.b0,g.b1==null?g.b0:g.b1,g.w==null?1:g.w,g.m||0)}
 for(i=0;i<nu;i++)for(j=0;j<nv;j++){var q=[[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]];for(var t=0;t<6;t+=3){var A=G[q[t][0]][q[t][1]].p,B=G[q[t+1][0]][q[t+1][1]].p,C=G[q[t+2][0]][q[t+2][1]].p,fn=hk3cr(hk3sub(B,A),hk3sub(C,A));if(Math.hypot(fn[0],fn[1],fn[2])<1e-12)continue;
  var nn=N[q[t][0]][q[t][1]],nb=N[q[t+1][0]][q[t+1][1]],nc=N[q[t+2][0]][q[t+2][1]],avg=[nn[0]+nb[0]+nc[0],nn[1]+nb[1]+nc[1],nn[2]+nb[2]+nc[2]];
  if(hk3dot(fn,avg)>=0){put(q[t][0],q[t][1]);put(q[t+1][0],q[t+1][1]);put(q[t+2][0],q[t+2][1])}else{put(q[t][0],q[t][1]);put(q[t+2][0],q[t+2][1]);put(q[t+1][0],q[t+1][1])}}}}
// 沿折線掃出的管狀體：prof(v) 回傳 {rx,rz,dz,e(超橢圓指數)}；兩端自動做圓頂
function hk3Sweep(O,pts,prof,skin,col,opt){opt=opt||{};var L=[0];for(var k=1;k<pts.length;k++)L.push(L[k-1]+Math.hypot.apply(null,hk3sub(pts[k],pts[k-1])));var TL=L[L.length-1];
 function at(v){var s=v*TL,k=1;while(k<pts.length-1&&L[k]<s)k++;var f=(s-L[k-1])/((L[k]-L[k-1])||1);f=Math.max(0,Math.min(1,f));var a=pts[k-1],b=pts[k];return {c:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f],t:hk3nz(hk3sub(b,a))}}
 var nv=opt.nv||28,nu=opt.nu||22,capN=opt.cap===false?0:4,rows=[];
 for(var r=0;r<=capN;r++)rows.push({v:0,k:-1+r/capN*1,cap:-1+r/capN});for(r=1;r<nv;r++)rows.push({v:r/nv});for(r=0;r<=capN;r++)rows.push({v:1,cap:r/capN});
 if(!capN){rows=[];for(r=0;r<=nv;r++)rows.push({v:r/nv})}
 hk3Grid(O,nu,rows.length-1,function(i,j){var R=rows[j],v=R.v,A=at(Math.min(.9999,Math.max(1e-4,v))),P=prof(v),t=A.t;
  var side=hk3nz(hk3sub([1,0,0],[t[0]*t[0],t[0]*t[1],t[0]*t[2]]));if(Math.abs(t[0])>.85)side=hk3nz(hk3sub([0,1,0],[t[1]*t[0],t[1]*t[1],t[1]*t[2]]));var fwd=hk3nz(hk3cr(t,side));if(fwd[2]<0&&Math.abs(t[1])<.5||(Math.abs(t[1])>=.5&&fwd[2]<0))fwd=[-fwd[0],-fwd[1],-fwd[2]];
  var sc=1,off=0;if(R.cap!=null){var th=Math.abs(R.cap)*Math.PI/2;sc=Math.cos(th);off=Math.sin(th)*Math.min(P.rx,P.rz)*(opt.capK||.9)*(R.cap<0?-1:1)}
  var a=i/nu*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),e=P.e||2,x=Math.sign(ca)*Math.pow(Math.abs(ca),2/e),z=Math.sign(sa)*Math.pow(Math.abs(sa),2/e);
  var rz=P.rz*(z<0&&P.bk?P.bk:1),c0=[A.c[0]+t[0]*off+fwd[0]*(P.dz||0),A.c[1]+t[1]*off+fwd[1]*(P.dz||0),A.c[2]+t[2]*off+fwd[2]*(P.dz||0)];
  var p=[c0[0]+(side[0]*P.rx*x+fwd[0]*rz*z)*sc,c0[1]+(side[1]*P.rx*x+fwd[1]*rz*z)*sc,c0[2]+(side[2]*P.rx*x+fwd[2]*rz*z)*sc];
  var S=skin(v,p),C=col(v,a,p);return {p:p,o:[A.c[0]+t[0]*off*.3,A.c[1]+t[1]*off*.3,A.c[2]+t[2]*off*.3],c:C[0],m:C[1],b0:S[0],b1:S[1],w:S[2]}},true)}
// 超橢球（圓角方塊）
function hk3Blob(O,c,r,e,bone,col,mat,opt){opt=opt||{};var nu=opt.nu||24,nv=opt.nv||16;
 hk3Grid(O,nu,nv,function(i,j){var u=i/nu*Math.PI*2,v=-Math.PI/2+j/nv*Math.PI,cv=Math.cos(v),sv=Math.sin(v),cu=Math.cos(u),su=Math.sin(u),pw=function(x,k){return Math.sign(x)*Math.pow(Math.abs(x),2/k)};
  var x=pw(cv,e[1])*pw(cu,e[0]),y=pw(sv,e[1]),z=pw(cv,e[1])*pw(su,e[0]);var q=[x*r[0],y*r[1],z*r[2]];if(opt.def)q=opt.def(q,x,y,z);
  if(opt.rx){var cr=Math.cos(opt.rx),sr=Math.sin(opt.rx);q=[q[0],q[1]*cr-q[2]*sr,q[1]*sr+q[2]*cr]}
  var p=[c[0]+q[0],c[1]+q[1],c[2]+q[2]],C=typeof col==='function'?col(x,y,z,p):[col,mat];return {p:p,o:c,c:C[0],m:C[1],b0:bone,w:1}},true)}
// 頭（臉部收窄、下巴、後腦）＋鼻子耳朵
function hk3Head(O){var c=[0,1.615,.012],K=HK3C;
 hk3Blob(O,c,[.084,.108,.099],[2,2],2,function(x,y,z,p){var t=hk3ss(-.1,-.5,z)*hk3ss(-.62,-.38,y)*(.35+.65*hk3ss(.95,.55,Math.abs(x)));return [[K.skin[0]+(K.hair[0]-K.skin[0])*t,K.skin[1]+(K.hair[1]-K.skin[1])*t,K.skin[2]+(K.hair[2]-K.skin[2])*t],t>.5?0:1]},1,{nu:30,nv:22,def:function(q,x,y,z){var lo=Math.max(0,-y);q[0]*=1-.18*lo*lo-(z>0?.06*Math.max(0,-y)*z:0);q[2]*=1+(z<0?.06:-.02)*(1-Math.abs(y));if(y<-.2&&z>0)q[2]*=1-.12*(-y-.2);return q}});
 hk3Blob(O,[0,1.598,.106],[.014,.02,.018],[2,2],2,K.skin,1,{nu:10,nv:8});
 [-1,1].forEach(function(s){hk3Blob(O,[s*.083,1.61,.0],[.012,.026,.02],[2,2],2,K.skin,1,{nu:10,nv:8})});
 // 毛帽：帽身＋反折帽緣（針織紋路由著色器處理）
 hk3Blob(O,[0,1.655,.004],[.095,.082,.104],[2,2],2,function(x,y,z){return [K.beanie,3]},3,{nu:30,nv:16,def:function(q,x,y,z){if(y<0)q[1]*=.25;return q}});
 hk3Sweep(O,[[0,1.632,.004],[0,1.668,.004]],function(v){return {rx:.1,rz:.109,e:2}},function(){return [2,2,1]},function(){return [K.beanieB,3]},{nv:4,nu:30,cap:false});
 // 太陽眼鏡：包覆式鏡片
 (function(){var nu=24,nv=4;hk3Grid(O,nu,nv,function(i,j){var a=-1.05+i/nu*2.1,y=1.618+(j/nv-.5)*.024*(1-.35*Math.pow(Math.sin(a*3),2)),r=.104-.004*Math.pow(j/nv-.5,2);return {p:[Math.sin(a)*r*.9,y,.012+Math.cos(a)*r],o:[0,y,.012],c:K.glass,m:2,b0:2,w:1}},false)})()}
function hk3Build(){var O=[],K=HK3C,J=HK3J;
 // ---- 軀幹（腰以下是褲子，以上是外套；外套下擺略寬）----
 var TK=[[.84,.135,.11],[.9,.162,.118],[.93,.168,.122],[.955,.165,.12],[1.0,.152,.112],[1.08,.148,.108],[1.18,.165,.118],[1.3,.17,.124],[1.38,.168,.118],[1.43,.15,.104],[1.47,.11,.08],[1.5,.062,.058]];
 function tk(y){for(var k=1;k<TK.length;k++)if(y<=TK[k][0]){var f=hk3ss(TK[k-1][0],TK[k][0],y);return [TK[k-1][1]+(TK[k][1]-TK[k-1][1])*f,TK[k-1][2]+(TK[k][2]-TK[k-1][2])*f]}return [TK[TK.length-1][1],TK[TK.length-1][2]]}
 hk3Sweep(O,[[0,.84,0],[0,1.5,0]],function(v){var y=.84+v*.66,r=tk(y),hem=Math.exp(-Math.pow((y-.935)/.012,2))*.006;return {rx:r[0]+hem,rz:r[1]+hem,e:y>1.05&&y<1.44?2.35:2.1,bk:y>1.1&&y<1.42?.96:1}},
  function(v,p){var w=hk3ss(.98,1.16,p[1]);return [1,0,w]},
  function(v,a,p){var y=p[1],z=Math.sin(a);if(y<.93)return [K.pant,0];if(Math.abs(Math.cos(a)+0)<.03&&z>0&&y<1.44)return [K.jackD,0];if(y>1.43)return [K.jackD,0];var yk=Math.abs(y-1.29)<.012?K.jackD:K.jack;return [yk,0]},{nv:44,nu:30});
 // 頸部保暖圍脖＋脖子
 hk3Sweep(O,[[0,1.44,.005],[0,1.545,.012]],function(v){return {rx:.064-.008*v,rz:.062-.008*v,e:2}},function(){return [2,1,.75]},function(v){return [K.gaiter,0]},{nv:8,nu:22});
 // ---- 手臂（袖子）＋袖口＋手套 ----
 [-1,1].forEach(function(s){var u=s<0?3:6,f=s<0?4:7,h=s<0?5:8,x=s*.185;
  hk3Sweep(O,[[s*.15,1.43,0],[x,1.395,0],[x+s*.012,1.26,0],[x,1.125,.002],[x,.89,.008]],function(v){var y=1.43-v*.54,r=y>1.4?.056:y>1.2?.058-(1.4-y)*.035:y>1.11?.05:.048-(1.11-y)*.045;return {rx:r,rz:r*.95,e:2,bk:y>1.13&&y<1.35?1.06:1}},
   function(v,p){var y=p[1];if(y>1.34){return [1,u,hk3ss(1.43,1.34,y)]}if(y>1.17)return [u,u,1];if(y>1.08)return [u,f,hk3ss(1.17,1.08,y)];return [f,f,1]},
   function(v,a,p){return [p[1]<.93?K.jackD:K.jack,0]},{nv:30,nu:20});
  // 手套（連指型）＋拇指
  hk3Blob(O,[x,.815,.01],[.034,.068,.047],[2.4,2],h,K.glove,0,{nu:18,nv:12});
  hk3Blob(O,[x-s*.018,.835,.045],[.016,.034,.017],[2,2],h,K.glove,0,{nu:10,nv:8,rx:-.4});
 });
 // ---- 腿（褲子）＋綁腿＋登山鞋 ----
 [-1,1].forEach(function(s){var th=s<0?9:12,sh=s<0?10:13,ft=s<0?11:14,x=s*.095;
  hk3Sweep(O,[[x,1.0,0],[x,.93,0],[x+s*.006,.72,.005],[x,.5,.012],[x,.3,-.004],[x,.11,0]],function(v){var y=1.0-v*.89,r;if(y>.93)r=.09;else if(y>.55)r=.088-(.93-y)*.07;else if(y>.45)r=.062;else if(y>.3){r=.058+.006*Math.sin((y-.3)/.15*Math.PI)}else r=.058-(.3-y)*.06;return {rx:r,rz:r*1.02,e:2,bk:y<.48&&y>.25?1.12:1,dz:y<.48&&y>.25?-.004:0}},
   function(v,p){var y=p[1];if(y>.9)return [0,th,hk3ss(1.0,.88,y)];if(y>.56)return [th,th,1];if(y>.45)return [th,sh,hk3ss(.56,.45,y)];if(y>.16)return [sh,sh,1];return [sh,ft,hk3ss(.16,.1,y)]},
   function(v,a,p){var y=p[1];if(y<.27)return [K.gait,0];if(Math.abs(y-.52)<.035&&Math.sin(a)>0)return [K.pantK,0];return [K.pant,0]},{nv:40,nu:20});
  // 登山鞋：鞋身、鞋頭護片、鞋底、鞋口
  hk3Blob(O,[x,.062,.035],[.056,.058,.128],[2.6,2.4],ft,function(X,Y,Z){return [Z>.55&&Y<.2?K.bootL:K.boot,0]},0,{nu:26,nv:14,def:function(q,X,Y,Z){if(Y<0)q[1]*=.55;if(Z<0)q[1]+=.012*(1+Y);q[1]+=Z>0?-.018*Z*Z:0;return q}});
  hk3Blob(O,[x,.016,.036],[.06,.017,.135],[3.2,3.2],ft,K.sole,0,{nu:24,nv:8});
  hk3Sweep(O,[[x,.095,-.004],[x,.135,-.004]],function(v){return {rx:.06,rz:.064,e:2.2}},function(){return [ft,ft,1]},function(){return [K.boot,0]},{nv:4,nu:20,cap:false});
 });
 // ---- 背包：主袋、頂袋、前袋、側邊水壺、底部睡墊、肩帶、腰帶 ----
 var PZ=-.198;
 hk3Blob(O,[0,1.205,PZ],[.155,.24,.1],[3.4,3.0],1,function(X,Y,Z){return [Z<-.6&&Math.abs(X)<.75&&Y<.55&&Y>-.5?K.packD:K.pack,0]},0,{nu:30,nv:20,def:function(q,X,Y,Z){if(Z>0)q[2]*=.55;q[0]*=1-.08*Y;return q}});
 hk3Blob(O,[0,1.455,PZ-.01],[.128,.038,.09],[3,2.4],1,function(X,Y,Z){return [Math.abs(Y)<.18?[.80,.42,.12]:K.packA,0]},0,{nu:26,nv:12});
 hk3Blob(O,[0,1.17,PZ-.1],[.11,.14,.04],[3,3],1,K.packD,0,{nu:20,nv:14});
 hk3Sweep(O,[[0,1.08,PZ-.098],[0,1.32,PZ-.098]],function(v){return {rx:.004,rz:.004,e:2}},function(){return [1,1,1]},function(){return [K.packA,0]},{nv:6,nu:8});
 hk3Sweep(O,[[-.175,.955,PZ+.01],[.175,.955,PZ+.01]],function(v){return {rx:.057,rz:.057,e:2}},function(){return [1,1,1]},function(v,a){return [Math.abs(v-.2)<.025||Math.abs(v-.8)<.025?K.strap:K.pad,0]},{nv:20,nu:22,capK:.25});
 hk3Sweep(O,[[.172,1.04,PZ+.02],[.172,1.24,PZ+.02]],function(v){return {rx:.033,rz:.033,e:2}},function(){return [1,1,1]},function(v){return [v>.86?K.strap:K.bottle,2]},{nv:10,nu:16,capK:.5});
 [-1,1].forEach(function(s){
  hk3Sweep(O,[[s*.075,1.42,-.115],[s*.1,1.465,-.04],[s*.108,1.462,.04],[s*.112,1.4,.118],[s*.118,1.28,.132],[s*.128,1.14,.122],[s*.15,1.06,.06],[s*.165,1.02,-.06],[s*.15,1.02,-.12]],function(v){return {rx:.03,rz:.009,e:3}},function(v,p){return [1,1,1]},function(v){return [Math.abs(v-.6)<.02?K.buckle:K.strap,0]},{nv:40,nu:10});
 });
 hk3Sweep(O,[[-.12,1.24,.136],[.12,1.24,.136]],function(v){return {rx:.008,rz:.005,e:2}},function(){return [1,1,1]},function(){return [K.strap,0]},{nv:8,nu:8});
 (function(){var nu=36,nv=4;hk3Grid(O,nu,nv,function(i,j){var a=-2.55+i/nu*5.1,y=.955+(j/nv-.5)*.07,rx=.178,rz=.134;return {p:[Math.sin(a)*rx,y,Math.cos(a)*rz-.005],o:[0,y,-.005],c:Math.abs(a)<.12?K.buckle:K.strap,m:0,b0:0,w:1}},false)})();
 hk3Head(O);
 // ---- 登山杖 ----
 [-1,1].forEach(function(s){var pb=s<0?15:16,J0=J[pb];
  hk3Sweep(O,[[J0[0],J0[1]+.06,J0[2]],[J0[0],J0[1]-.09,J0[2]]],function(v){return {rx:.019,rz:.019,e:2}},function(){return [pb,pb,1]},function(){return [K.grip,0]},{nv:6,nu:12});
  hk3Sweep(O,[[J0[0],J0[1]-.09,J0[2]],[J0[0],J0[1]-.6,J0[2]],[J0[0],J0[1]-1.12,J0[2]]],function(v){return {rx:.011-.003*v,rz:.011-.003*v,e:2}},function(){return [pb,pb,1]},function(v){return [Math.abs(v-.47)<.02?K.grip:K.pole,2]},{nv:10,nu:10,capK:.3});
  hk3Sweep(O,[[J0[0],J0[1]-1.0,J0[2]],[J0[0],J0[1]-1.012,J0[2]]],function(v){return {rx:.03,rz:.03,e:2}},function(){return [pb,pb,1]},function(){return [K.grip,0]},{nv:2,nu:14,capK:.2});
 });
 return new Float32Array(O)}
var SIM_HK3_VS='attribute vec3 aP,aN,aC;attribute vec4 aX;uniform mat4 uM,uW;uniform mat4 uB[17];varying vec3 vN,vW,vC,vL;varying float vMt;'
 +'void main(){mat4 k=uB[int(aX.x+.5)]*aX.z+uB[int(aX.y+.5)]*(1.-aX.z);vec4 w=uW*(k*vec4(aP,1.));vW=w.xyz;vN=normalize((uW*(k*vec4(aN,0.))).xyz);vC=aC;vMt=aX.w;vL=aP;gl_Position=uM*w;}';
var SIM_HK3_FS='precision highp float;varying vec3 vN,vW,vC,vL;varying float vMt;uniform vec3 uCam,uAmb,uLd;uniform float uDay,uSh,uFog,uEx,uHead,uBase;'+'$COM$'+'$AF$'
 +'void main(){float skin=step(.5,vMt)*step(vMt,1.5),gl=step(1.5,vMt)*step(vMt,2.5),knit=step(2.5,vMt),cloth=1.-skin-gl-knit;'
 +'vec3 n=normalize(vN),v=normalize(uCam-vW);'
 +'float nz=n2(vL.xy*190.+vL.z*90.)-.5,nz2=n2(vec2(vL.x+vL.z,vL.y)*520.)-.5;'
 +'n=normalize(n+cloth*vec3(nz*.07,nz2*.05,-nz*.05)+knit*vec3(0.,sin(vL.y*900.)*.16,0.));'
 +'float ndl=dot(n,uLd),wrap=mix(.25,.55,skin),d=clamp((ndl+wrap)/(1.+wrap),0.,1.)*uSh;'
 +'float ao=.62+.38*smoothstep(0.,1.75,vW.y-uBase);ao*=1.-.18*knit*(.5+.5*sin(vL.y*900.));'
 +'float fr=pow(1.-max(dot(n,v),0.),4.);vec3 h=normalize(uLd+v);'
 +'float sp=pow(max(dot(n,h),0.),mix(mix(18.,40.,skin),140.,gl))*mix(mix(.10,.18,skin),1.1,gl)*uSh*step(0.,ndl);'
 +'vec3 c=vC*(1.+cloth*(nz*.10+nz2*.05)+knit*(.06*sin(vL.y*900.)));'
 +'vec3 sss=skin*vec3(.35,.12,.06)*clamp(1.-abs(ndl),0.,1.)*uSh;'
 +'vec3 amb=uAmb*(.42+.30*max(n.y,0.))*ao+skyc(vec3(n.x,max(n.y,.1),n.z))*.18*ao;'
 +'vec3 lit=(c*(amb+uSunC*(d*1.02+sss))+uSunC*sp+skyc(reflect(-v,n))*fr*mix(mix(.10,.05,skin),.45,gl)*ao+c*fr*cloth*.35*uSunC*uSh)*uDay;'
 +'if(uHead>0.)lit+=c*.25*uHead;'
 +'float dist=length(vW-uCam);gl_FragColor=vec4(tm(mix(lit,fcol(vW),af(vW,dist))),1.);}';
function simHikerInit(S){var gl=S.gl;if(S.hk3)return;var A=hk3Build(),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,A,gl.STATIC_DRAW);
 S.hk3={b:b,n:A.length/13,M:new Float32Array(17*16)};S.pHk3=simProg(gl,SIM_HK3_VS,SIM_HK3_FS.replace('$COM$',SIM_COM).replace('$AF$',SIM_AF));S.hk=S.hk2=S.hk3}
function simHikerDraw(S,M,C,U){if(!S.hk3)return;var gl=S.gl,me=C.me,X=me[0],Z=me[2],h=simH(S.g,X,Z),ex=C.ex,hd=S.hd||0,yaw=-hd+Math.PI/2,J=HK3J;
 var tgt=S.play&&!S.orbit?1:0;S.wk=(S.wk==null?tgt:S.wk)+(tgt-(S.wk||0))*.12;var wk=S.wk,now=performance.now()/1000;
 var ph=S.s/1.35*Math.PI*2,br=Math.sin(now*1.6)*.006*(1-wk);
 var gr=0;try{gr=(simProfE(S.m,Math.min(S.path.len,S.s+8))-simProfE(S.m,Math.max(0,S.s-8)))/16}catch(e){}var lean=Math.max(-.12,Math.min(.34,gr*.55))*.9+.05;
 if(S.hkShT==null||Math.abs(S.hkShS-S.s)>8||S.hkShK!==S.shKey){S.hkSh=simPtShadow(S,X,Z,U.alt,U.az);S.hkShS=S.s;S.hkShK=S.shKey}S.hkShT=1;
 var bob=Math.abs(Math.cos(ph))*.026*wk,py=Math.sin(ph)*.07*wk,roll=Math.sin(ph)*.035*wk,W=[];
 W[0]=m4mul(m4T(0,.95-bob*.6+br,0),m4mul(m4RY(py),m4RZ(roll)));
 W[1]=m4mul(W[0],m4mul(m4RY(-py*.75),m4mul(m4T(0,.10,0),m4mul(m4RX(lean+.04*wk),m4RZ(-roll*1.4)))));
 W[2]=m4mul(W[1],m4mul(m4T(0,.42,0),m4mul(m4RX(-lean*.6),m4mul(m4RY(py*.5),m4RZ(roll*.8)))));
 [[-1,ph],[1,ph+Math.PI]].forEach(function(q){var sg=q[0],p=q[1],o=sg<0?9:12,th=-Math.sin(p)*.38*wk+lean*.25,kn=.08+(.82*Math.max(0,Math.cos(p))*wk)+lean*.35*(1-wk*.5);
  W[o]=m4mul(W[0],m4mul(m4T(sg*.095,-.02,0),m4mul(m4RX(th),m4RZ(-sg*.03-roll))));W[o+1]=m4mul(W[o],m4mul(m4T(0,-.43,0),m4RX(kn)));W[o+2]=m4mul(W[o+1],m4mul(m4T(0,-.42,0),m4RX(-(th+kn)*.85)))});
 [[-1,ph+Math.PI],[1,ph]].forEach(function(q){var sg=q[0],p=q[1],o=sg<0?3:6,sw=Math.sin(p)*.42*wk;
  W[o]=m4mul(W[1],m4mul(m4T(sg*.19,.355,0),m4mul(m4RX(sw-.12-lean*.3),m4RZ(sg*.08))));W[o+1]=m4mul(W[o],m4mul(m4T(0,-.28,0),m4RX(-.62-wk*.1)));
  W[o+2]=m4mul(W[o+1],m4mul(m4T(0,-.25,0),m4RX(.12)));W[sg<0?15:16]=m4mul(W[o+2],m4mul(m4T(0,-.07,.012),m4RX(.5+lean*.4-sw*.35)))});
 var B=S.hk3.M;for(var b=0;b<17;b++){var sk=m4mul(W[b],m4T(-J[b][0],-J[b][1],-J[b][2]));for(var k=0;k<16;k++)B[b*16+k]=sk[k]}
 var pr=S.pHk3;gl.useProgram(pr.p);gl.uniformMatrix4fv(pr.u.uM,false,M);gl.uniformMatrix4fv(pr.u.uW,false,m4mul(m4T(X,h*ex,Z),m4RY(yaw)));gl.uniformMatrix4fv(pr.u['uB[0]'],false,B);
 simAtmU(gl,pr.u,U.A);gl.uniform3fv(pr.u.uCam,C.eye);gl.uniform3fv(pr.u.uAmb,U.amb);gl.uniform3fv(pr.u.uLd,U.ld);gl.uniform1f(pr.u.uDay,U.day);gl.uniform1f(pr.u.uFog,C.fog);gl.uniform1f(pr.u.uEx,C.ex);gl.uniform1f(pr.u.uHead,U.head||0);gl.uniform1f(pr.u.uSh,S.hkSh==null?1:S.hkSh);gl.uniform1f(pr.u.uBase,h*ex);
 var L=['aP','aN','aC','aX'].map(function(n){return gl.getAttribLocation(pr.p,n)});gl.bindBuffer(gl.ARRAY_BUFFER,S.hk3.b);
 L.forEach(function(l,i){if(l<0)return;gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,i===3?4:3,gl.FLOAT,false,52,[0,12,24,36][i])});
 gl.drawArrays(gl.TRIANGLES,0,S.hk3.n);L.forEach(function(l){if(l>=0)gl.disableVertexAttribArray(l)})}

var SIMOPEN_REAL=simOpen;