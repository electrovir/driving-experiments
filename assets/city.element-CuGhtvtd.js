import{a as e,i as t,n,o as r,r as i,s as a,t as o}from"./antha-entity-3d.mod-CLeFCQCM.js";import{$ as s,B as c,E as l,F as u,G as d,H as f,I as p,J as m,K as h,L as g,M as _,N as v,O as y,P as ee,Q as b,R as x,T as te,U as ne,W as re,Y as S,Z as C,c as ie,ct as w,et as ae,i as oe,it as T,j as se,k as E,l as D,m as O,n as ce,nt as k,o as le,p as ue,q as de,r as fe,s as pe,st as me,t as he,u as ge,w as _e}from"./ParticleSystem3D-TR7LMQWS.js";import{Bt as ve,Dt as A,W as j,dt as M,ft as ye,h as be,n as xe,s as Se,st as Ce,t as we,tt as Te,zt as Ee}from"./define-driving-element-CQgsggnb.js";import{K as De,Z as Oe,f as ke}from"./CanvasPool-D7Wx_ufv.js";import{t as N}from"./Container3D-lpVHZlmk.js";var Ae=class e{alea;static fromSeed(t){return new e(new je(t))}static fromState(t){let n=new je(``);return n.importState(t),new e(n)}exportState(){return this.alea.exportState()}constructor(e){this.alea=e}next(){return this.alea.next()}clone(){return e.fromState(this.exportState())}},je=class{n=4022871197;s=[this.mash(` `),this.mash(` `),this.mash(` `),1];mash(e){let t=e.toString();for(let e=0;e<t.length;e++){this.n+=t.codePointAt(e);let n=.02519603282416938*this.n;this.n=n>>>0,n-=this.n,n*=this.n,this.n=n>>>0,n-=this.n,this.n+=n*4294967296}return(this.n>>>0)*23283064365386963e-26}constructor(e){this.s[0]-=this.mash(e),this.s[0]<0&&(this.s[0]+=1),this.s[1]-=this.mash(e),this.s[1]<0&&(this.s[1]+=1),this.s[2]-=this.mash(e),this.s[2]<0&&(this.s[2]+=1)}next(){let e=2091639*this.s[0]+this.s[3]*23283064365386963e-26;return this.s[0]=this.s[1],this.s[1]=this.s[2],this.s[2]=e-(this.s[3]=e|0)}importState(e){this.s=e}exportState(){return[...this.s]}},Me={gpu:`
fn fxaaLuma(color: vec4<f32>) -> f32 {
  return dot(color.rgb, vec3<f32>(0.299, 0.587, 0.114));
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let px = inputTexel();
  let halfTexel = px * 0.5;
  let colorNw = sampleColor(uv + vec2<f32>(-halfTexel.x, -halfTexel.y));
  let colorSw = sampleColor(uv + vec2<f32>(-halfTexel.x, halfTexel.y));
  let colorNe = sampleColor(uv + vec2<f32>(halfTexel.x, -halfTexel.y));
  let colorSe = sampleColor(uv + vec2<f32>(halfTexel.x, halfTexel.y));
  let center = sampleColor(uv);
  let lumaNw = fxaaLuma(colorNw);
  let lumaSw = fxaaLuma(colorSw);
  let lumaNe = fxaaLuma(colorNe) + 1.0 / 384.0;
  let lumaSe = fxaaLuma(colorSe);
  let lumaM = fxaaLuma(center);

  let lumaMax = max(max(lumaNe, lumaSe), max(lumaNw, lumaSw));
  let lumaMin = min(min(lumaNe, lumaSe), min(lumaNw, lumaSw));
  let lumaRange = max(lumaMax, lumaM) - min(lumaMin, lumaM);
  let alphaMax = max(max(colorNe.a, colorSe.a), max(colorNw.a, colorSw.a));
  let alphaMin = min(min(colorNe.a, colorSe.a), min(colorNw.a, colorSw.a));
  let alphaRange = max(alphaMax, center.a) - min(alphaMin, center.a);
  if (max(lumaRange, alphaRange) < max(fx.uFxaa.y, lumaMax * fx.uFxaa.x)) {
    return center;
  }

  let byAlpha = alphaRange > lumaRange;
  let dirSwMinusNe = select(lumaSw - lumaNe, colorSw.a - colorNe.a - 1.0 / 384.0, byAlpha);
  let dirSeMinusNw = select(lumaSe - lumaNw, colorSe.a - colorNw.a, byAlpha);
  let dir1 = normalize(vec2<f32>(dirSwMinusNe + dirSeMinusNw, dirSwMinusNe - dirSeMinusNw));
  let colorN1 = sampleColor(uv - dir1 * halfTexel);
  let colorP1 = sampleColor(uv + dir1 * halfTexel);

  let dirAbsMinTimesC = max(min(abs(dir1.x), abs(dir1.y)) * fx.uFxaa.z, 1e-6);
  let dir2 = clamp(dir1 / dirAbsMinTimesC, vec2<f32>(-2.0), vec2<f32>(2.0));
  let colorN2 = sampleColor(uv - dir2 * px * 2.0);
  let colorP2 = sampleColor(uv + dir2 * px * 2.0);

  let colorA = colorN1 + colorP1;
  let colorB = (colorN2 + colorP2) * 0.25 + colorA * 0.25;
  let edgeB = select(fxaaLuma(colorB), colorB.a, byAlpha);
  let edgeMin = select(lumaMin, alphaMin, byAlpha);
  let edgeMax = select(lumaMax, alphaMax, byAlpha);
  return select(colorB, colorA * 0.5, edgeB < edgeMin || edgeB > edgeMax);
}
`,gl:`
float fxaaLuma(vec4 color) {
  return dot(color.rgb, vec3(0.299, 0.587, 0.114));
}
vec4 effect(vec2 uv) {
  vec2 px = inputTexel();
  vec2 halfTexel = px * 0.5;
  vec4 colorNw = sampleColor(uv + vec2(-halfTexel.x, -halfTexel.y));
  vec4 colorSw = sampleColor(uv + vec2(-halfTexel.x, halfTexel.y));
  vec4 colorNe = sampleColor(uv + vec2(halfTexel.x, -halfTexel.y));
  vec4 colorSe = sampleColor(uv + vec2(halfTexel.x, halfTexel.y));
  vec4 center = sampleColor(uv);
  float lumaNw = fxaaLuma(colorNw);
  float lumaSw = fxaaLuma(colorSw);
  float lumaNe = fxaaLuma(colorNe) + 1.0 / 384.0;
  float lumaSe = fxaaLuma(colorSe);
  float lumaM = fxaaLuma(center);

  float lumaMax = max(max(lumaNe, lumaSe), max(lumaNw, lumaSw));
  float lumaMin = min(min(lumaNe, lumaSe), min(lumaNw, lumaSw));
  float lumaRange = max(lumaMax, lumaM) - min(lumaMin, lumaM);
  float alphaMax = max(max(colorNe.a, colorSe.a), max(colorNw.a, colorSw.a));
  float alphaMin = min(min(colorNe.a, colorSe.a), min(colorNw.a, colorSw.a));
  float alphaRange = max(alphaMax, center.a) - min(alphaMin, center.a);
  if (max(lumaRange, alphaRange) < max(uFxaa.y, lumaMax * uFxaa.x)) {
    return center;
  }

  bool byAlpha = alphaRange > lumaRange;
  float dirSwMinusNe = byAlpha ? colorSw.a - colorNe.a - 1.0 / 384.0 : lumaSw - lumaNe;
  float dirSeMinusNw = byAlpha ? colorSe.a - colorNw.a : lumaSe - lumaNw;
  vec2 dir1 = normalize(vec2(dirSwMinusNe + dirSeMinusNw, dirSwMinusNe - dirSeMinusNw));
  vec4 colorN1 = sampleColor(uv - dir1 * halfTexel);
  vec4 colorP1 = sampleColor(uv + dir1 * halfTexel);

  float dirAbsMinTimesC = max(min(abs(dir1.x), abs(dir1.y)) * uFxaa.z, 1e-6);
  vec2 dir2 = clamp(dir1 / dirAbsMinTimesC, -2.0, 2.0);
  vec4 colorN2 = sampleColor(uv - dir2 * px * 2.0);
  vec4 colorP2 = sampleColor(uv + dir2 * px * 2.0);

  vec4 colorA = colorN1 + colorP1;
  vec4 colorB = (colorN2 + colorP2) * 0.25 + colorA * 0.25;
  float edgeB = byAlpha ? colorB.a : fxaaLuma(colorB);
  float edgeMin = byAlpha ? alphaMin : lumaMin;
  float edgeMax = byAlpha ? alphaMax : lumaMax;
  return (edgeB < edgeMin || edgeB > edgeMax) ? colorA * 0.5 : colorB;
}
`},Ne=class e extends d{static defaultOptions={stage:`afterToneMapping`,edgeThreshold:.125,edgeThresholdMin:.05,edgeSharpness:8};uniforms=new ke({uFxaa:{value:new Float32Array(4),type:`vec4<f32>`}});fragment=Me;constructor(t={}){let{edgeThreshold:n,edgeThresholdMin:r,edgeSharpness:i,...a}={...e.defaultOptions,...Oe(t)};super(a),this.edgeThreshold=n,this.edgeThresholdMin=r,this.edgeSharpness=i}get edgeThreshold(){return this.uniforms.uniforms.uFxaa[0]}set edgeThreshold(e){this.writeLane(this.uniforms,`uFxaa`,0,e)}get edgeThresholdMin(){return this.uniforms.uniforms.uFxaa[1]}set edgeThresholdMin(e){this.writeLane(this.uniforms,`uFxaa`,1,e)}get edgeSharpness(){return this.uniforms.uniforms.uFxaa[2]}set edgeSharpness(e){this.writeLane(this.uniforms,`uFxaa`,2,e)}},P=function(e){return e.Boost=`boost`,e.Clutch=`clutch`,e.CycleCamera=`cycle-camera`,e.RollLeft=`roll-left`,e.RollRight=`roll-right`,e.Recover=`recover`,e.Respawn=`respawn`,e.ShiftDown=`shift-down`,e.ShiftUp=`shift-up`,e.ToggleHeadlights=`toggle-headlights`,e.ToggleManualShifting=`toggle-manual-shifting`,e}({}),Pe={boost:[`KeyF`],clutch:[`KeyV`],"cycle-camera":[`KeyC`],"roll-left":[`KeyQ`],"roll-right":[`KeyE`],recover:[`KeyR`],respawn:[`KeyG`],"shift-down":[`KeyZ`],"shift-up":[`KeyX`],"toggle-headlights":[`KeyH`],"toggle-manual-shifting":[`KeyT`]},Fe={boost:[{direction:p.Positive,inputName:g.FaceAlt1}],clutch:[{direction:p.Positive,inputName:g.FaceCancel}],"cycle-camera":[{direction:p.Positive,inputName:g.FaceAlt2}],"roll-left":[{direction:p.Positive,inputName:g.L1}],"roll-right":[{direction:p.Positive,inputName:g.R1}],recover:[{direction:p.Positive,inputName:g.Select}],respawn:[{direction:p.Positive,inputName:g.Start}],"shift-down":[{direction:p.Positive,inputName:g.DPadLeft}],"shift-up":[{direction:p.Positive,inputName:g.DPadRight}],"toggle-headlights":[{direction:p.Positive,inputName:g.DPadUp}],"toggle-manual-shifting":[{direction:p.Positive,inputName:g.DPadDown}]},Ie=[{action:`Drive`,gamepad:`R2 / L2, left stick`,keyboard:`WASD / arrows`},{action:`Handbrake`,gamepad:`A`,keyboard:`Space / Shift`},{action:`Boost`,gamepad:`X`,keyboard:`F`},{action:`Roll in the air`,gamepad:`L1 / R1`,keyboard:`Q / E`},{action:`Look around`,gamepad:`right stick`,keyboard:`drag`},{action:`Camera`,gamepad:`Y`,keyboard:`C`},{action:`Manual / automatic`,gamepad:`D-pad down`,keyboard:`T`},{action:`Shift down / up (manual)`,gamepad:`D-pad left / right`,keyboard:`Z / X`},{action:`Clutch (manual)`,gamepad:`B`,keyboard:`V`},{action:`Headlights`,gamepad:`D-pad up`,keyboard:`H`},{action:`Back on wheels`,gamepad:`Select`,keyboard:`R`},{action:`Back to start`,gamepad:`Start`,keyboard:`G`}],Le=24,Re=18,ze=4,Be={x:64,z:170},Ve={x:2,z:2},He=25;function Ue(e){return Be[e]+8+(e===`x`?Le:Re)}function We(e){return w(Ve[e]+1,t=>(t-Ve[e]/2)*Ue(e))}var Ge=We(`x`),Ke=We(`z`),qe=M.isDefined(Ge[0]),Je=M.isDefined(Ge.at(-1)),Ye=M.isDefined(Ke[0]),Xe=M.isDefined(Ke.at(-1)),Ze=w(Ve.x*Ve.z,e=>{let t=e%Ve.x,n=Math.floor(e/Ve.x);return{center:{x:qe+(t+.5)*Ue(`x`),z:Ye+(n+.5)*Ue(`z`)},halfSize:{x:Be.x/2,z:Be.z/2}}}),F={x:Je+Le/2+ze+He,z:Xe+Re/2+ze+He},I={curbHeight:.17,roads:[...Ge.map(e=>({controlPoints:[{x:e,z:Ye-Re/2},{x:e,z:Xe+Re/2}],isOpen:!0,width:Le})),...Ke.map(e=>({controlPoints:[{x:qe-Le/2,z:e},{x:Je+Le/2,z:e}],isOpen:!0,width:Re}))],sidewalkWidth:ze},Qe={heading:0,point:{x:M.isDefined(Ge[Math.floor(Ge.length/2)])-Le/4,z:Ye+Re}},$e=[{max:28,min:18,weight:4},{max:40,min:28,weight:3},{max:60,min:40,weight:1}],et={max:40,min:26},tt=[{max:35,min:20,weight:5},{max:70,min:35,weight:4},{max:140,min:70,weight:1.5},{max:230,min:140,weight:.4}],nt=1.4,rt=1.5,it=[{max:1.5,min:.5,weight:4},{max:4,min:1.5,weight:2},{max:12,min:4,weight:1}],at={max:7,min:5},ot=45,st=.6,ct=7;function lt({max:e,min:t,random:n}){return t+(e-t)*n.next()}function ut({random:e,ranges:t}){let n=e.next()*t.reduce((e,t)=>e+t.weight,0),r=t.reduce((e,t)=>e.range?e:{range:e.remaining<t.weight?t:void 0,remaining:e.remaining-t.weight},{range:void 0,remaining:n}).range;return lt({...r??t[0]??{max:0,min:0},random:e})}function dt({length:e,random:t}){let n=$e[0]?.min??0,r=ut({random:t,ranges:$e}),i=lt({...at,random:t}),a=e-r-i;return a<n?[{isAlley:!1,width:e}]:[{isAlley:!1,width:r},{isAlley:!0,width:i},...dt({length:a,random:t})]}function ft({axis:e,pieces:t,span:n}){let r=n.center[e]-n.halfSize[e];return t.flatMap(({isAlley:i,width:a},o)=>{let s=t.slice(0,o).reduce((e,t)=>e+t.width,0),c=r+s+a/2;return i?[]:[e===`x`?{center:{x:c,z:n.center.z},halfSize:{x:a/2,z:n.halfSize.z}}:{center:{x:n.center.x,z:c},halfSize:{x:n.halfSize.x,z:a/2}}]})}function pt({block:e,random:t}){let n=lt({...et,random:t}),r=lt({...et,random:t}),i=lt({...at,random:t}),a=e.center.z-e.halfSize.z,o=e.center.z+e.halfSize.z,s=[{from:a,to:a+n},{from:o-r,to:o}].map(({from:t,to:n})=>({center:{x:e.center.x,z:(t+n)/2},halfSize:{x:e.halfSize.x,z:(n-t)/2}})),c=e.halfSize.z-(n+r)/2-i,l=a+n+i+c,u=(e.halfSize.x-i/2)/2,d=[-1,1].map(t=>({center:{x:e.center.x+t*(i/2+u),z:l},halfSize:{x:u,z:c}}));return[...s.flatMap(e=>ft({axis:`x`,span:e,pieces:dt({length:e.halfSize.x*2,random:t})}).map(e=>({isOnAvenue:!0,lot:e}))),...d.flatMap(e=>ft({axis:`z`,span:e,pieces:dt({length:e.halfSize.z*2,random:t})}).map(e=>({isOnAvenue:!1,lot:e})))]}function mt({inset:e,rect:t}){return{center:t.center,halfSize:{x:Math.max(0,t.halfSize.x-e),z:Math.max(0,t.halfSize.z-e)}}}function ht({radius:e,rect:t}){return Math.min(e,.9*Math.min(t.halfSize.x,t.halfSize.z))}function gt({isOnAvenue:e,lot:t,random:n}){let r=Math.min(ut({random:n,ranges:tt})*(e?nt:1),12*Math.min(t.halfSize.x,t.halfSize.z)),i=ut({random:n,ranges:it}),a=r>=ot&&n.next()<st?1+Math.floor(n.next()*3):0,o=w(a+1,e=>e?lt({max:1,min:.4,random:n}):1.5),s=o.reduce((e,t)=>e+t,0);return{tiers:o.reduce((e,a)=>{let o=e.at(-1),c=o?mt({inset:lt({max:.25*Math.min(o.halfSize.x,o.halfSize.z),min:rt,random:n}),rect:o}):t,l=o?.top??0;return o&&Math.min(c.halfSize.x,c.halfSize.z)<ct?e:[...e,{...c,bottom:l,cornerRadius:ht({radius:i,rect:c}),top:l+r*a/s}]},[])}}function _t({blocks:e,seed:t}){return e.flatMap((e,n)=>{let r=Ae.fromSeed(`${t}:block-${n}`);return pt({block:e,random:r}).map(({isOnAvenue:e,lot:t})=>gt({isOnAvenue:e,lot:t,random:r}))})}function vt({segmentsPerCorner:e,tier:t}){let n=Math.min(t.cornerRadius,t.halfSize.x,t.halfSize.z);return[{x:1,z:1},{x:-1,z:1},{x:-1,z:-1},{x:1,z:-1}].flatMap((r,i)=>{let a=i*Math.PI/2;return w(e+1,i=>{let o=a+i/e*(Math.PI/2),s={x:Math.cos(o),z:Math.sin(o)};return{normal:s,point:{x:t.center.x+r.x*(t.halfSize.x-n)+s.x*n,z:t.center.z+r.z*(t.halfSize.z-n)+s.z*n}}})})}var yt=_t({blocks:Ze,seed:`city-blocks`}),L={x:0,y:0,z:0};function R({x:e,y:t,z:n}){return{x:e,y:t,z:n}}function z(...e){return e.reduce((e,t)=>({x:e.x+t.x,y:e.y+t.y,z:e.z+t.z}),{...L})}function B({left:e,right:t}){return{x:e.x-t.x,y:e.y-t.y,z:e.z-t.z}}function V(e,t){return{x:e.x*t,y:e.y*t,z:e.z*t}}function H({left:e,right:t}){return e.x*t.x+e.y*t.y+e.z*t.z}function U({left:e,right:t}){return{x:e.y*t.z-e.z*t.y,y:e.z*t.x-e.x*t.z,z:e.x*t.y-e.y*t.x}}function W(e){return Math.sqrt(H({left:e,right:e}))}function bt(e){let t=W(e);return t>1e-5?V(e,1/t):{...L}}function G({from:e,to:t,amount:n}){return e+(t-e)*Math.min(1,Math.max(0,n))}function xt({from:e,to:t,amount:n}){return{x:G({from:e.x,to:t.x,amount:n}),y:G({from:e.y,to:t.y,amount:n}),z:G({from:e.z,to:t.z,amount:n})}}function K(e){return Math.min(1,Math.max(0,e))}function St(e,t){let n=W(e);return n>t?V(e,t/n):{...e}}function Ct({vector:e,normal:t}){return B({left:e,right:V(t,H({left:e,right:t}))})}function wt({left:e,right:t}){return{w:e.w*t.w-e.x*t.x-e.y*t.y-e.z*t.z,x:e.w*t.x+e.x*t.w+e.y*t.z-e.z*t.y,y:e.w*t.y-e.x*t.z+e.y*t.w+e.z*t.x,z:e.w*t.z+e.x*t.y-e.y*t.x+e.z*t.w}}function Tt(e){return{w:e.w,x:-e.x,y:-e.y,z:-e.z}}function Et(e,t){let n=Math.sin(t/2);return{w:Math.cos(t/2),x:e.x*n,y:e.y*n,z:e.z*n}}function q(e,t){let n={x:e.x,y:e.y,z:e.z},r=V(U({left:n,right:t}),2);return z(t,V(r,e.w),U({left:n,right:r}))}function Dt(e,t){return q(Tt(e),t)}function J(e){return{x:-e.x,y:e.y,z:e.z}}function Ot(e){return{w:e.w,x:e.x,y:-e.y,z:-e.z}}function kt(e){return{x:e.x,y:-e.y,z:-e.z}}var At={friction:.3,restitution:0},jt=5,Mt=50,Nt=5;function Pt({center:e,size:t}){return{depth:t.z,height:t.y,material:At,offset:e,type:n.Box,width:t.x}}function Ft(){return[-1,1].flatMap(e=>[{center:{x:0,z:e*(F.z+jt/2)},size:{x:2*(F.x+jt),z:jt}},{center:{x:e*(F.x+jt/2),z:0},size:{x:jt,z:2*(F.z+jt)}}].map(({center:e,size:t})=>Pt({center:{...e,y:Mt/2},size:{...t,y:Mt}})))}function It(){return yt.flatMap(e=>e.tiers.map(e=>({material:At,offset:{x:e.center.x,y:0,z:e.center.z},points:vt({segmentsPerCorner:Nt,tier:{...e,center:{x:0,z:0}}}).flatMap(({point:t})=>[e.bottom,e.top].map(e=>({...t,y:e}))),type:n.Hull})))}function Lt(){let e=ue(I).filter(({normal:e,surface:t})=>t===D.Curb||(t===D.Asphalt||t===D.Sidewalk)&&e.y>.5),t=e.reduce((e,t,n)=>(e.push(M.isDefined(e[n])+t.corners.length),e),[0]);return{material:At,triangles:e.flatMap(({corners:e,normal:n},r)=>{let i=M.isDefined(t[r]),a=M.isDefined(e[0]);return e.slice(2).map((t,r)=>H({left:U({left:B({left:M.isDefined(e[r+1]),right:a}),right:B({left:t,right:a})}),right:n})>=0?[i,i+r+1,i+r+2]:[i,i+r+2,i+r+1])}),type:n.Mesh,vertices:e.flatMap(({corners:e})=>e)}}var Rt=2*(Math.max(F.x,F.z)+jt)+20;function zt(){return[Pt({center:{x:0,y:-1,z:0},size:{x:Rt,y:2,z:Rt}}),...Ft(),...Ze.map(e=>Pt({center:{...e.center,y:I.curbHeight/2},size:{x:2*e.halfSize.x,y:I.curbHeight,z:2*e.halfSize.z}})),...It(),Lt()]}var Bt=9.81,Vt=7,Ht=.05,Ut=4,Wt=.01,Gt={angular:L,linear:L};function Kt({bodyBoxes:e,centerOfMassOffset:t}){let n=e.map(e=>({box:e,volume:e.halfSize.x*e.halfSize.y*e.halfSize.z})),r=n.reduce((e,t)=>e+t.volume,0),i=n.reduce((e,{box:n,volume:i})=>{let a=B({left:n.center,right:t}),o=n.halfSize;return z(e,V(R({x:(o.y**2+o.z**2)/3+a.y**2+a.z**2,y:(o.x**2+o.z**2)/3+a.x**2+a.z**2,z:(o.x**2+o.y**2)/3+a.x**2+a.y**2}),i/r))},L);return{centerOfMassOffset:{...t},inverseInertia:R({x:1/i.x,y:1/i.y,z:1/i.z})}}function qt({body:e,localPoint:t,shape:n}){return z(e.centerOfMass,q(e.rotation,B({left:t,right:n.centerOfMassOffset})))}function Jt(e,t){return z(e.velocity,U({left:e.angularVelocity,right:B({left:t,right:e.centerOfMass})}))}function Yt({body:e,shape:t,vector:n}){let r=Dt(e.rotation,n);return q(e.rotation,R({x:r.x*t.inverseInertia.x,y:r.y*t.inverseInertia.y,z:r.z*t.inverseInertia.z}))}function Xt({body:e,force:t,point:n,shape:r}){return{angular:Yt({body:e,shape:r,vector:U({left:B({left:n,right:e.centerOfMass}),right:t})}),linear:{...t}}}function Zt(...e){return{angular:z(...e.map(e=>e.angular)),linear:z(...e.map(e=>e.linear))}}function Qt({acceleration:e,body:t,dtSeconds:n,linearDrag:r}){return{...t,angularVelocity:St(V(z(t.angularVelocity,V(e.angular,n)),K(1-Ht*n)),Vt),velocity:V(z(t.velocity,V(e.linear,n)),K(1-r*n))}}function $t({body:e,direction:t,offset:n,shape:r}){return 1+H({left:t,right:U({left:Yt({body:e,shape:r,vector:U({left:n,right:t})}),right:n})})}function en({body:e,impulse:t,offset:n,shape:r}){return{...e,angularVelocity:z(e.angularVelocity,Yt({body:e,shape:r,vector:U({left:n,right:t})})),velocity:z(e.velocity,t)}}function tn({body:e,contact:t,shape:n}){let r=B({left:t.point,right:e.centerOfMass}),i=H({left:Jt(e,t.point),right:t.normal});if(i>=0)return e;let a=-i/$t({body:e,direction:t.normal,offset:r,shape:n}),o=en({body:e,impulse:V(t.normal,a),offset:r,shape:n}),s=Ct({vector:Jt(o,t.point),normal:t.normal}),c=W(s);if(c<1e-6)return o;let l=V(s,1/c);return en({body:o,impulse:V(l,-Math.min(c/$t({body:e,direction:l,offset:r,shape:n}),t.friction*a)),offset:r,shape:n})}function nn({body:e,contacts:t,shape:n}){if(!t.length)return e;let r=w(Ut,()=>void 0).reduce(e=>t.reduce((e,t)=>tn({body:e,contact:t,shape:n}),e),e),i=t.toSorted((e,t)=>t.depth-e.depth).reduce((e,t)=>{let n=t.depth-Wt-H({left:e,right:t.normal});return n>0?z(e,V(t.normal,n*.8)):e},L);return{...r,centerOfMass:z(r.centerOfMass,i)}}function Y({time:e,value:t,inTangent:n=0,outTangent:r=n}){return{inTangent:n,outTangent:r,time:e,value:t}}function rn(e,t){let n=e[0],r=e[e.length-1];if(!n||!r)return 0;if(t<=n.time)return n.value;if(t>=r.time)return r.value;let i=e.findIndex(e=>e.time>t),a=e[i-1],o=e[i];if(!a||!o)return r.value;let s=o.time-a.time,c=(t-a.time)/s,l=c*c,u=l*c;return(2*u-3*l+1)*a.value+(u-2*l+c)*s*a.outTangent+(-2*u+3*l)*o.value+(u-l)*s*o.inTangent}function an(e){return e[e.length-1]?.time??0}var on=function(e){return e.Sedan=`sedan`,e}({}),sn=.7,cn=1.023,ln=-1.043,un=-.201,dn=[Y({time:0,value:.304,inTangent:8.827}),Y({time:.193,value:1.209}),Y({time:1,value:1.052})],fn=[Y({time:0,value:.304,inTangent:8.827}),Y({time:.193,value:1.999}),Y({time:1,value:1.052})],pn=[Y({time:0,value:.307,inTangent:8.81}),Y({time:.201,value:.998}),Y({time:.396,value:.859,inTangent:-.265}),Y({time:1,value:.802})],mn=[Y({time:0,value:1,inTangent:-.079}),Y({time:30,value:.198,inTangent:-.002})],hn=[Y({time:0,value:.1}),Y({time:50,value:.2})],gn=[Y({time:0,value:.87,inTangent:.062}),Y({time:4.181,value:.999}),Y({time:8.043,value:.004,inTangent:-.329})],_n={downforce:2,driftPush:2,driftSpinAssist:2,driftSpinExponent:2,driftSpinSpeed:3,straightenAssist:1},vn={flipPower:{x:0,y:0,z:0}},yn=[{center:{x:0,y:-.05,z:0},halfSize:{x:.85,y:.28,z:1.9}},{center:{x:0,y:.45,z:-.25},halfSize:{x:.72,y:.24,z:.95}}];function bn({front:e,rear:t,shared:n}){function r(e){return{...e,x:-e.x}}return{[O.FrontLeft]:{...n,...e,pivot:r(e.pivot)},[O.FrontRight]:{...n,...e},[O.RearLeft]:{...n,...t,pivot:r(t.pivot)},[O.RearRight]:{...n,...t}}}var xn={ackermannFactor:.1,brakeForce:.5,breakLooseSlip:1/0,ebrakeForce:0,extendSpeed:20,feedbackRpmBias:0,forwardFriction:5,hardContactForce:50,isDriven:!1,rimRadius:.22,sidewaysFriction:5,sidewaysFrictionCurve:dn,springDamping:.5,springExponent:1.5,springForce:5,steerFactor:1,steerRange:40,suspensionDistance:.2,tireRadius:.296,tireWidth:.11},Sn={ackermannFactor:.2,ebrakeForce:1,isDriven:!0,sidewaysFriction:4,sidewaysFrictionCurve:fn,steerFactor:0,steerRange:50},Cn={x:sn,y:un,z:cn},wn={x:sn,y:un,z:ln};function Tn(e){return[-3.5,0,...e].map(e=>({ratio:e}))}var X={sedan:{assist:_n,bodyBoxes:yn,boostThrust:10,boostPowerCurve:hn,centerOfMassOffset:{x:0,y:-.1,z:0},description:`Rear-wheel drive with a six-speed automatic. Holds the road and forgives.`,flip:vn,hasHeadlights:!0,label:`Sedan`,linearDrag:0,mass:1,vehicle:{burnoutSpin:5,burnoutThreshold:.9,motor:{driveDividePower:3,inertia:.8,power:1,torqueCurve:gn},steerCurve:mn,steerRate:.1,transmission:{driveDividePower:3,gears:Tn([3,2,1.6,1.2,.9,.7]),shiftDuration:{milliseconds:170},startGear:2},wheels:bn({front:{pivot:Cn},rear:{...Sn,pivot:wn},shared:xn})}}};function En({from:e,radius:t,translation:n,world:r}){let i=r.castBall?.({from:J(e),radius:t,translation:J(n)});return i?{normal:J(i.normal),point:J(i.point)}:void 0}function Dn({bottom:e,point:t,radius:n,world:r}){let i=r.getWheelContact({point:{x:-t.x,z:t.z},radius:n,wheelBottom:e});return{height:i.height,normal:bt(R({x:-i.push.x,y:1,z:i.push.z})),...i.wall?{wall:{depth:i.wall.depth,outward:R({x:-i.wall.outward.x,y:0,z:i.wall.outward.z})}}:{}}}var On=.15,kn=.5,An=300,jn=.5;function Mn(e,t){let n=Math.min(...t.map(e=>e.center.y-e.halfSize.y));return e.center.y-e.halfSize.y<=n+1e-6}function Nn(e){return e.map(t=>Mn(t,e)?{center:{...t.center,y:t.center.y+On/2},halfSize:{...t.halfSize,y:t.halfSize.y-On/2}}:t)}function Pn(e){return e.filter(t=>Mn(t,e)).flatMap(e=>{let t=e.center.y-e.halfSize.y,n=[{x:-1,z:-1},{x:1,z:-1},{x:1,z:1},{x:-1,z:1}].map(n=>R({x:e.center.x+n.x*e.halfSize.x,y:t,z:e.center.z+n.z*e.halfSize.z}));return n.flatMap((e,r)=>{let i=n[(r+1)%n.length]??e,a=Math.max(1,Math.ceil(Math.hypot(i.x-e.x,i.z-e.z)/kn));return w(a,n=>R({x:e.x+(i.x-e.x)*n/a,y:t,z:e.z+(i.z-e.z)*n/a}))})})}var Fn=j(X,(e,t)=>Pn(t.bodyBoxes));function In({body:e,dtSeconds:t,preset:n,shape:r,world:i}){let a=Fn[n].flatMap(t=>{let n=qt({body:e,localPoint:t,shape:r}),a=Dn({bottom:n.y,point:n,radius:On/2,world:i}),o=Math.min(a.height-n.y,On);return o>0?[{depth:o,normal:a.normal,point:n}]:[]}),o=a.map(({depth:n,normal:i,point:o})=>{let s=-H({left:Jt(e,o),right:i});return Xt({body:e,force:V(i,Math.max(0,Math.min(An*n,(s+jn)/t/a.length/$t({body:e,direction:i,offset:B({left:o,right:e.centerOfMass}),shape:r})))),point:o,shape:r})});return{acceleration:o.length?Zt(...o):Gt,contacts:a.map(({normal:e,point:t})=>({normal:e,point:t}))}}var Ln=R({x:1,y:0,z:0}),Rn=R({x:0,y:1,z:0}),zn=R({x:0,y:0,z:1});function Bn(e){return{forward:q(e.rotation,zn),localAngularVelocity:Dt(e.rotation,e.angularVelocity),localVelocity:Dt(e.rotation,e.velocity),right:q(e.rotation,Ln),up:q(e.rotation,Rn)}}function Vn(e){return e<0?-1:1}function Hn({left:e,right:t}){return Math.abs(e)>=Math.abs(t)?e:t}function Un({accel:e,body:t,brake:n,groundNormal:r,groundedWheelCount:i,steer:a,tuning:o}){let s=Bn(t),c=W(t.velocity),l=c>0?V(t.velocity,1/c):L;if(i===0)return{angular:L,linear:L};let u=(a*o.driftSpinSpeed*(s.localVelocity.z<0?Vn(Hn({left:e,right:-n})):1)-s.localAngularVelocity.y)*o.driftSpinAssist*K(Math.abs(s.localVelocity.x)**o.driftSpinExponent/10),d=H({left:s.right,right:l}),f=o.straightenAssist>0&&a===0&&Math.abs(d)<.1&&c**2>5?d*100*Vn(s.localVelocity.z)*o.driftSpinAssist:0,p=Math.abs((e-n)*Math.abs(s.localVelocity.x)*o.driftPush*(1-Math.abs(H({left:s.forward,right:l})))),m=U({left:s.forward,right:r}),h=V(s.up,-K(Math.abs(s.localVelocity.z)/20)*o.downforce);return{angular:q(t.rotation,R({x:0,y:o.driftSpinAssist>0?u+f:0,z:0})),linear:z(V(m,p*Vn(s.localVelocity.x)),V(s.forward,p*Vn(s.localVelocity.z)),h)}}function Wn({angularVelocity:e,input:t,power:n}){return t!==0&&Math.abs(e)>1&&Math.sign(t*Vn(n))!==Math.sign(e)?-e*Math.abs(n):t*n-e*(1-Math.abs(t))*Math.abs(n)}function Gn({body:e,inputs:t,tuning:n}){let r=Bn(e).localAngularVelocity,i=R({x:n.flipPower.x===0?0:Wn({angularVelocity:r.x,input:t.pitch,power:n.flipPower.x}),y:n.flipPower.y===0?0:Wn({angularVelocity:r.y,input:t.yaw,power:n.flipPower.y}),z:n.flipPower.z===0?0:Wn({angularVelocity:r.z,input:t.roll,power:n.flipPower.z})});return{angular:q(e.rotation,i),linear:L}}function Kn(e,t){return e.length?bt(z(...e)):{...t}}var qn=.1,Jn=.4,Yn=.15,Xn=.25,Zn={released:.35,floored:.8},Qn=.8,$n=2;function er(){return{rpm:0,throttle:0,torque:0}}function tr(e){return{gearIndex:e.startGear,clutch:1,ratio:e.gears[e.startGear]?.ratio??1,shiftSeconds:0}}function nr({feedbackRpm:e,motor:t,situation:n,tuning:r}){let i=G({from:n.isReversing&&n.accel<=0?n.brake:n.accel,to:Math.max(n.accel,n.burnout),amount:n.burnout}),a=K(i),o=an(r.torqueCurve),s=n.isBoosting?1+n.boostBoost:1,c=G({from:t.rpm,to:a*o*1e3*s,amount:1-r.inertia});return{rpm:c,throttle:i,torque:e>c?0:rn(r.torqueCurve,e*.001-(n.isBoosting?n.boostBoost:0))*G({from:t.torque,to:r.power*Math.abs(Math.sign(a)),amount:1-r.inertia})*s}}function rr({clutchPedal:e,dtSeconds:t,engineRpm:n,maxKiloRpm:r,throttle:i,transmission:a,wheelRpm:o}){let s=r*1e3,c=s*qn,l=K(i),u=G({from:c,to:s*Jn,amount:l}),d=Math.abs(o),f=d<u?d+(u-d)**2/u:d,p=a.ratio===0,m=G({from:c,to:s,amount:l});return G({from:n,to:Math.min(s,p?m:G({from:f,to:m,amount:e})),amount:G({from:K(t/Yn),to:1,amount:p?0:a.clutch})})}function ir(e,t){let n=e[Math.min(e.length-1,Math.max(0,t))];if(!n)throw Error(`A gearbox needs at least one gear.`);return n}function ar({direction:e,fromIndex:t,gears:n}){let r=t+e;return ir(n,r).ratio===0&&r>0&&r<n.length-1?ar({direction:e,fromIndex:r,gears:n}):Math.min(n.length-1,Math.max(0,r))}function or(e){return A(e.shiftDuration,{seconds:!0}).seconds}function sr({dtSeconds:e,engineFeedbackRpm:t,maxKiloRpm:n,situation:r,transmission:i,tuning:a}){let o=a.gears,s=Math.max(0,i.shiftSeconds-e),c=i.gearIndex,l=ir(o,c).ratio,u=ar({direction:1,fromIndex:c,gears:o}),d=ar({direction:-1,fromIndex:c,gears:o}),f=ir(o,u),p=ir(o,d),m=n*1e3*G({from:Zn.released,to:Zn.floored,amount:K(r.accel)}),h=l>0?Math.abs(t)>=m:l===0||t>=0,g=p.ratio>0&&l>0?Math.abs(t)*p.ratio/l<m*Qn:t<=0,_=Math.max(0,o.findIndex(e=>e.ratio>0));function v(e){return{gearIndex:e,ratio:ir(o,e).ratio,shiftSeconds:or(a)}}let y={gearIndex:c,ratio:l,shiftSeconds:s};if(s>0||r.groundedWheelCount===0)return y;if(r.burnout>0)return c===_?y:v(_);if(!(Math.abs(r.forwardSpeed)>1||r.accel>0||r.brake>0))return y;let ee=c<o.length-1&&(h||l<=0&&f.ratio>0&&(!r.isReversing||r.accel>0&&r.forwardSpeed>l*10))&&!(r.brake>0&&f.ratio>=0)&&!(r.forwardSpeed<0&&r.accel===0),b=c>0&&(g||l>=0&&p.ratio<0&&(r.isReversing||(r.accel<0||r.brake>0)&&r.forwardSpeed<l*10))&&!(r.accel>0&&p.ratio<=0)&&(p.ratio>0||r.forwardSpeed<1);return ee?v(u):b?v(d):y}function cr({dtSeconds:e,gearChange:t,situation:n,transmission:r,tuning:i}){let a=Math.min(i.gears.length-1,Math.max(0,r.gearIndex+Math.sign(t))),o=ir(i.gears,a).ratio;return a===r.gearIndex||o<0&&n.forwardSpeed>1?{...r,shiftSeconds:Math.max(0,r.shiftSeconds-e)}:{gearIndex:a,ratio:o,shiftSeconds:or(i)}}function lr({drivenWheelCount:e,dtSeconds:t,engineFeedbackRpm:n,engineRpm:r,maxKiloRpm:i,motor:a,shiftRequest:o,situation:s,transmission:c,tuning:l}){let u=c.ratio===0||c.shiftSeconds>0,d=1+$n*Math.max(0,r-Math.abs(n))/(i*1e3),f=u?{rpm:0,torque:0}:{rpm:a.rpm/c.ratio,torque:Math.abs(c.ratio)*a.torque*c.clutch*d*(1/Math.max(1,e))**l.driveDividePower},p=o.isManual?cr({dtSeconds:t,gearChange:o.gearChange,situation:s,transmission:c,tuning:l}):sr({dtSeconds:t,engineFeedbackRpm:n,maxKiloRpm:i,situation:s,transmission:c,tuning:l});return{transmission:{...p,clutch:p.shiftSeconds>0?0:Math.min(1-o.clutchPedal,c.clutch+t/Xn)},wheelDrive:f}}function ur({transmission:e,tuning:t}){if(e.ratio<0)return`R`;let n=t.gears.findIndex(e=>e.ratio>0);return e.ratio===0?`N`:`${e.gearIndex-n+1}`}var dr=R({x:1,y:0,z:0}),fr=R({x:0,y:1,z:0}),pr=R({x:0,y:0,z:1}),mr=Math.PI/180,hr=.5,gr=.5,_r=.201,vr=8;function yr(e){return w(14,()=>0).reduce(t=>{let n=(t.low+t.high)/2;return rn(pn,n)<e?{high:t.high,low:n}:{high:n,low:t.low}},{high:_r,low:0}).high}function br({breakLooseSlip:e,demand:t,grip:n,holdLimit:r,push:i}){return i>r||Math.abs(t)>e?t:Math.sign(t)*Math.min(Math.abs(t),yr(i/n))}function xr(){return{compression:1,contact:void 0,currentRpm:0,feedbackRpm:0,forwardSlip:0,frictionForce:L,rawRpm:0,sidewaysSlip:0,spinAngle:0,steer:0,travel:1}}function Sr({side:e,steer:t,tuning:n}){let r=Math.sign(t)===e?1+n.ackermannFactor:1-n.ackermannFactor;return t*n.steerRange*r*mr}function Cr({body:e,shape:t,side:n,tuning:r,wheel:i}){let a=wt({left:e.rotation,right:Et(fr,Sr({side:n,steer:i.steer,tuning:r}))});return{position:z(qt({body:e,localPoint:r.pivot,shape:t}),q(e.rotation,R({x:0,y:-r.suspensionDistance*i.travel,z:0}))),rotation:wt({left:a,right:Et(dr,i.spinAngle)})}}function wr({body:e,drive:t,dtSeconds:n,inputs:r,shape:i,side:a,tuning:o,wheel:s,world:c}){let l=o.tireRadius,u=Math.PI*2*l,d=G({from:s.steer,to:r.steerTarget*o.steerFactor,amount:r.steerRate}),f=q(e.rotation,fr),p=V(f,-1),m=qt({body:e,localPoint:o.pivot,shape:i}),h=z(m,V(p,o.suspensionDistance)),g=Dn({bottom:m.y-l,point:h,radius:l,world:c}),_=f.y>.3?(m.y-g.height)/f.y-l:1/0,v=_<=o.suspensionDistance,y=v?K(_/o.suspensionDistance):1,ee=y<s.travel||v?y:G({from:s.travel,to:y,amount:o.extendSpeed*n}),b=z(m,V(p,o.suspensionDistance*ee)),x=R({x:b.x,y:g.height,z:b.z}),te=wt({left:e.rotation,right:Et(fr,Sr({side:a,steer:d,tuning:o}))}),ne=bt(Ct({vector:q(te,pr),normal:g.normal})),re=bt(Ct({vector:q(te,dr),normal:g.normal})),S=q(e.rotation,pr),C=Jt({...e,angularVelocity:B({left:e.angularVelocity,right:V(S,H({left:e.angularVelocity,right:S}))})},b),ie=H({left:C,right:ne}),w=H({left:C,right:re}),ae=o.isDriven?t.rpm:0,oe=o.brakeForce*r.brake*(ae===0?1:1-r.burnout),T=o.ebrakeForce*r.ebrake,se=o.isDriven?G({from:t.torque,to:Math.abs(r.accel),amount:r.burnout}):0,E=v?ie/u*(Math.PI*100):G({from:s.rawRpm,to:ae,amount:se+oe+T}),D=G({from:E,to:G({from:G({from:E,to:ae,amount:se}),to:0,amount:Math.max(oe,T)}),amount:se+oe+T}),O=.01*(E-D),ce=o.forwardFriction,k=v?T>0?O:br({breakLooseSlip:Math.abs(D)>Math.abs(E)?o.breakLooseSlip:vr,demand:O,grip:ce,holdLimit:ce*rn(pn,_r)*(1-r.burnout),push:o.forwardFriction*rn(pn,Math.abs(O))}):0,le=v?E-k/.01:D,ue=v?w*.1:0,de={...s,compression:y,contact:v?{normal:g.normal,point:x}:void 0,currentRpm:le,feedbackRpm:G({from:le,to:E,amount:o.feedbackRpmBias}),forwardSlip:k,rawRpm:E,sidewaysSlip:ue,spinAngle:(s.spinAngle+le*n*mr)%(Math.PI*2),steer:d,travel:ee},fe=q(te,dr),pe=kr({axle:fe,body:e,center:b,dtSeconds:n,radius:l,shape:i,width:o.tireWidth,world:c}),me=[Number.isFinite(_)?void 0:Ar({axle:fe,center:b,radius:l,width:o.tireWidth,world:c}),g.wall?{depth:g.wall.depth,friction:.3,normal:g.wall.outward,point:b}:void 0].filter(e=>e!=null);if(!v)return{acceleration:pe,contacts:me,wheel:{...de,frictionForce:xt({from:s.frictionForce,to:L,amount:.5})}};let he=H({left:Jt(e,x),right:g.normal}),ge=V(g.normal,o.springForce*((1-y)**Math.max(1,o.springExponent)-o.springDamping*Math.max(-1,Math.min(1,he)))),_e=r.burnout>0&&ae!==0&&T===0?(1-r.burnout)*(1-Math.abs(r.accel)):1,ve=rn(pn,Math.abs(k))*-Math.sign(k)*o.forwardFriction*(r.accel===0&&Math.abs(D)<Math.abs(E)?1+.6000000000000001*r.brake:1),A=rn(o.sidewaysFrictionCurve,Math.abs(ue-(T===0&&Math.abs(D)<Math.abs(E)?0:k)))*-Math.sign(ue)*o.sidewaysFriction*_e,j=.5+(1-y)*.5*K(Math.abs(w)*10),M=xt({from:s.frictionForce,to:V(z(V(ne,ve),V(re,A)),j),amount:.5}),ye=r.burnout>0&&o.isDriven?V(ne,-a*r.steerInput*r.burnoutSpin*le*Math.min(.1,se)*.001*r.burnout):L,be=_<0?{depth:-_*f.y,friction:hr,normal:bt(xt({from:f,to:g.normal,amount:gr})),point:x}:void 0;return{acceleration:Zt(Xt({body:e,force:ge,point:x,shape:i}),Xt({body:e,force:M,point:b,shape:i}),Xt({body:e,force:ye,point:m,shape:i}),pe),contacts:be?[...me,be]:me,wheel:{...de,frictionForce:M}}}var Tr=.03,Er=.8,Dr=.5,Or=5;function kr({axle:e,body:t,center:n,dtSeconds:r,radius:i,shape:a,width:o,world:s}){let c=Jt(t,n),l=V(e,H({left:c,right:e})),u=R({x:c.x*r,y:0,z:c.z*r}),d=En({from:B({left:R({...n,y:n.y-i+Tr+o/2}),right:u}),radius:o/2,translation:u,world:s}),f=d&&d.normal.y<Er?-H({left:l,right:d.normal}):0;return d&&f>0?Xt({body:t,force:V(d.normal,Math.min(f*Dr,Or)/$t({body:t,direction:d.normal,offset:B({left:d.point,right:t.centerOfMass}),shape:a})/r),point:d.point,shape:a}):Gt}function Ar({axle:e,center:t,radius:n,width:r,world:i}){let a=Ct({normal:e,vector:V(fr,-1)}),o=W(a),s=z(z(t,o?V(a,n/o):L),V(e,-Math.sign(e.y)*r/2)),c=Dn({bottom:s.y,point:s,radius:r/2,world:i}),l=c.height-s.y;return l>0?{depth:l*c.normal.y,friction:hr,normal:c.normal,point:s}:void 0}var jr=.015;function Mr({body:e,dtSeconds:t,next:n,previous:r,shape:i,tunings:a}){if(!t)return Gt;let o=Object.keys(n).reduce((e,t)=>{let i=n[t],o=r[t],s=a[t];return!i||!o||!s?e:e+jr*.5*s.tireRadius**2*(i.currentRpm-o.currentRpm)*mr},0);return{angular:q(e.rotation,R({x:-o/t*i.inverseInertia.x,y:0,z:0})),linear:L}}var Nr=R({x:0,y:1,z:0}),Pr=.1,Fr=.05,Ir={[O.FrontLeft]:-1,[O.FrontRight]:1,[O.RearLeft]:-1,[O.RearRight]:1},Lr={brake:0,handbrake:0,isBoostHeld:!1,roll:0,steer:0,throttle:0};function Rr(e){return Math.max(...Object.values(e.vehicle.wheels).map(e=>e.tireRadius+e.suspensionDistance-e.pivot.y))}function zr({groundHeight:e,point:t,preset:n,yaw:r}){let i=X[n],a=Kt({bodyBoxes:i.bodyBoxes,centerOfMassOffset:i.centerOfMassOffset}),o=Et(Nr,r),s=z(R({x:t.x,y:e+Rr(i)+Fr,z:t.z}),q(o,a.centerOfMassOffset));return{areHeadlightsOn:!!i.hasHeadlights,body:{angularVelocity:L,centerOfMass:s,rotation:o,velocity:L},blinkSeconds:0,burnout:0,engineRpm:0,hitCooldownSeconds:0,stuckSeconds:0,impacts:[],isBoosting:!1,isReversing:!1,lastInputs:Lr,motor:er(),preset:n,shape:a,transmission:tr(i.vehicle.transmission),wheels:j(Ir,()=>xr())}}function Br({groundHeight:e=0,heading:t,point:n,preset:r}){let i=J(q(Et(Nr,t),{x:0,y:0,z:1}));return zr({groundHeight:e,point:{x:-n.x,z:n.z},preset:r,yaw:Math.atan2(i.x,i.z)})}function Vr(e){return qt({body:e.body,localPoint:L,shape:e.shape})}function Hr(e){let t=q(e.body.rotation,{x:0,y:0,z:1});return Math.abs(t.x)+Math.abs(t.z)<1e-6?0:Math.atan2(t.x,t.z)}function Ur(e,t){return Dn({bottom:e.y,point:e,radius:.5,world:t}).height}function Wr({preset:e,vehicle:t,world:n}){let r=Vr(t);return zr({groundHeight:Ur(z(r,R({x:0,y:2,z:0})),n),point:r,preset:e,yaw:Hr(t)})}var Gr=.3,Kr=1,qr={seconds:2},Jr={seconds:2};function Yr({vehicle:e,world:t}){return{...Wr({preset:e.preset,vehicle:e,world:t}),areHeadlightsOn:e.areHeadlightsOn,blinkSeconds:Jr.seconds}}function Xr(e){return{...e,areHeadlightsOn:!e.areHeadlightsOn}}function Zr({contact:e,hitVelocity:t,vehicle:n}){let r=W(t);if(n.hitCooldownSeconds>0||r<=1||H({left:t,right:e.normal})<=1)return n;let i={isCrash:r**2>20&&H({left:e.normal,right:V(t,1/r)})>.2,normal:J(e.normal),position:J(e.point),speed:Math.max(0,H({left:t,right:e.normal}))};return{...n,hitCooldownSeconds:Pr,impacts:[...n.impacts,i]}}function Qr({inputs:e}){let t=!!e.isManual;return{clutchPedal:t?K(e.clutchPedal??0):0,gearChange:e.gearChange??0,isManual:t}}function $r(e){return Object.values(e.wheels).filter(e=>e.contact).length}function ei({dtSeconds:e,inputs:t,vehicle:n}){let r=X[n.preset],i=Dt(n.body.rotation,n.body.velocity).z,a=$r(n),o=r.vehicle.burnoutThreshold,s=a>0&&o>=0&&t.throttle>o&&t.brake>o,c=s?(5-Math.min(5,Math.abs(i)))/5*t.throttle:0,l=G({from:n.burnout,to:c,amount:e*5}),u=!s&&l<.01?0:l,d=Qr({inputs:t}).isManual,f=!d&&u===0&&(t.brake>0&&i<1||i<0&&n.isReversing&&!(t.throttle>0&&i>-1)),p=d?n.transmission.ratio<0:t.throttle===0&&f;return{boostBoost:rn(r.boostPowerCurve,Math.abs(i)),boostDirection:p?-1:1,burnout:u,forwardSpeed:i,groundedWheelCount:a,isBoosting:t.isBoostHeld,isBoostPushing:t.isBoostHeld&&Ee(O).some(e=>r.vehicle.wheels[e].isDriven&&!!n.wheels[e].contact),isReversing:f}}var ti=.15,ni=.8,ri=4e-4,ii=25;function ai({tuning:e,vehicle:t}){let n=Ee(O).filter(t=>e.wheels[t].isDriven);return n.length?n.reduce((e,n)=>e+t.wheels[n].feedbackRpm,0)/n.length*t.transmission.ratio:0}function oi({driver:e,dtSeconds:t,inputs:n,vehicle:r}){let i=X[r.preset].vehicle;if(!t)return L;let a=r.transmission.ratio===0?0:r.transmission.clutch,o=Math.max(0,Math.abs(ai({tuning:i,vehicle:r}))/(an(i.motor.torqueCurve)*1e3)-1),s=(ti+((n.throttle||n.brake?0:ni)+ii*o)*a+ri*e.forwardSpeed**2)*Math.min(1,e.groundedWheelCount/Ee(O).length);return q(r.body.rotation,R({x:0,y:0,z:-Math.sign(e.forwardSpeed)*Math.min(s,Math.abs(e.forwardSpeed)/t)}))}function si({dtSeconds:e,inputs:t,isBodyTouching:n,vehicle:r,world:i}){let a=X[r.preset],o=ei({dtSeconds:e,inputs:t,vehicle:r}),s=ci({dtSeconds:e,inputs:t,situation:{accel:t.throttle,boostBoost:o.boostBoost,brake:t.brake,burnout:o.burnout,forwardSpeed:o.forwardSpeed,groundedWheelCount:o.groundedWheelCount,isBoosting:o.isBoostPushing,isReversing:o.isReversing},tuning:a.vehicle,vehicle:r,world:i}),c=Ce(s.wheels).flatMap(e=>e.contact?[e.contact.normal]:[]),l=Un({accel:t.throttle,body:r.body,brake:t.brake,groundNormal:Kn(c,q(r.body.rotation,Nr)),groundedWheelCount:c.length,steer:t.steer,tuning:a.assist}),u=c.length===0?[Gn({body:r.body,inputs:{pitch:t.throttle-t.brake,roll:t.roll,yaw:t.steer},tuning:a.flip})]:[],d=In({body:r.body,dtSeconds:e,preset:r.preset,shape:r.shape,world:i}),f=Qt({acceleration:Zt(...s.accelerations,l,...u,d.acceleration,{angular:L,linear:z(R({x:0,y:-Bt,z:0}),o.isBoostPushing?q(r.body.rotation,R({x:0,y:0,z:a.boostThrust*o.boostDirection})):L,oi({driver:o,dtSeconds:e,inputs:t,vehicle:r}))}),body:r.body,dtSeconds:e,linearDrag:a.linearDrag}),p=nn({body:n?{...f,angularVelocity:V(f.angularVelocity,Math.exp(-1.5*e)),velocity:{...f.velocity,x:f.velocity.x*Math.exp(-2*e),z:f.velocity.z*Math.exp(-2*e)}}:f,contacts:s.contacts,shape:r.shape});return{...d.contacts.reduce((e,t)=>Zr({contact:t,hitVelocity:V(Jt(r.body,t.point),-1),vehicle:e}),{...r,hitCooldownSeconds:Math.max(0,r.hitCooldownSeconds-e)}),...s.parts,body:p,burnout:o.burnout,isBoosting:o.isBoosting,isReversing:o.isReversing,wheels:s.wheels}}function ci({dtSeconds:e,inputs:t,situation:n,tuning:r,vehicle:i,world:a}){let o=Ee(O).filter(e=>r.wheels[e].isDriven),s=ai({tuning:r,vehicle:i}),c=nr({feedbackRpm:s,motor:i.motor,situation:n,tuning:r.motor}),l=an(r.motor.torqueCurve),u=Qr({inputs:t}),d=lr({drivenWheelCount:o.length,dtSeconds:e,engineFeedbackRpm:s,engineRpm:i.engineRpm,maxKiloRpm:l,motor:c,shiftRequest:u,situation:n,transmission:i.transmission,tuning:r.transmission}),f=t.steer*rn(r.steerCurve,Math.abs(n.forwardSpeed)),p=j(i.wheels,(o,s)=>wr({body:i.body,drive:d.wheelDrive,dtSeconds:e,inputs:{accel:t.throttle,brake:u.isManual||n.forwardSpeed>0?t.brake:K(t.throttle),burnout:n.burnout,burnoutSpin:r.burnoutSpin,ebrake:t.handbrake,forwardSpeed:n.forwardSpeed,steerInput:t.steer,steerRate:r.steerRate,steerTarget:f},shape:i.shape,side:Ir[o],tuning:r.wheels[o],wheel:s,world:a})),m=j(p,(e,t)=>t.wheel),h=Object.values(m).every(e=>!e.contact);return{accelerations:[...Object.values(p).map(e=>e.acceleration),...h?[Mr({body:i.body,dtSeconds:e,next:m,previous:i.wheels,shape:i.shape,tunings:r.wheels})]:[]],contacts:Object.values(p).flatMap(e=>e.contacts),parts:{engineRpm:rr({clutchPedal:u.clutchPedal,dtSeconds:e,engineRpm:i.engineRpm,maxKiloRpm:l,throttle:c.throttle,transmission:d.transmission,wheelRpm:s}),motor:c,transmission:d.transmission},wheels:m}}function li({dtSeconds:e,vehicle:t,world:n}){let r=q(t.body.rotation,Nr).y<Gr&&W(t.body.velocity)<Kr?t.stuckSeconds+e:0;return r<A(qr,{seconds:!0}).seconds?{...t,blinkSeconds:Math.max(0,t.blinkSeconds-e),stuckSeconds:r}:Yr({vehicle:t,world:n})}function ui(e){let t=X[e.preset].vehicle;return j(e.wheels,(n,r)=>{let i=t.wheels[n],a=Cr({body:e.body,shape:e.shape,side:Ir[n],tuning:i,wheel:r});return{compression:r.contact?1-r.compression:0,contactNormal:J(r.contact?.normal??Nr),contactPoint:J(r.contact?.point??B({left:a.position,right:R({x:0,y:i.tireRadius,z:0})})),isGrounded:!!r.contact,position:J(a.position),radius:i.tireRadius,rotation:Ot(a.rotation),slip:Math.abs(Math.abs(r.sidewaysSlip)>=Math.abs(r.forwardSlip)?r.sidewaysSlip:r.forwardSlip),width:i.tireWidth}})}function di(e){let t=X[e.preset],n=Dt(e.body.rotation,e.body.velocity).z,r=e.lastInputs;return{boost:{isBoosting:e.isBoosting},engine:{gearLabel:ur({transmission:e.transmission,tuning:t.vehicle.transmission}),isShifting:e.transmission.shiftSeconds>0,kiloRpm:e.engineRpm*.001,pitch:K(e.engineRpm/(an(t.vehicle.motor.torqueCurve)*1e3)),shiftModeLabel:Qr({inputs:r}).isManual?`M`:`A`,throttle:K(e.motor.throttle)},forwardSpeed:n,groundedWheelCount:$r(e),impacts:e.impacts,blinkSeconds:e.blinkSeconds,lights:{areHeadlightsOn:e.areHeadlightsOn,brake:e.isReversing?n<0?K(r.throttle):0:r.brake,isReversing:e.transmission.ratio<0},position:J(Vr(e)),preset:e.preset,rotation:Ot(e.body.rotation),velocity:J(e.body.velocity),wheels:ui(e)}}var fi={seconds:1/120},pi=1200,mi=.02,hi=-1,gi=.01,_i=.5,{defineEntity:vi,updateEntitiesMod:yi}=o({physics:{stepDuration:fi}}),bi=class extends vi({key:`city`,physics(){return{shapes:zt(),type:i.Static}}}){};function xi(e){return Nn(X[e].bodyBoxes).map(e=>Pt({center:J(e.center),size:V(e.halfSize,2)}))}function Si(e){return J(B({left:e.body.centerOfMass,right:q(e.body.rotation,e.shape.centerOfMassOffset)}))}var Ci=class extends vi({key:`car`,physics:{enableHitEvents:!0,gravityScale:0,isBullet:!0,type:i.Dynamic},touches:[bi]}){syncedBody;syncedPreset;correctionVelocity={x:0,y:0,z:0};preStepBody;world;async initInstance(){await super.initInstance(),this.world=wi(this.state.entityStore.physicsWorld),this.physics.setSleepEnabled(!1),this.state.entityStore.physicsWorld.setHitEventThreshold(1)}sync({state:e,vehicle:t}){if(t.preset!==this.syncedPreset&&(this.physics.setShapes(xi(t.preset)),this.physics.setMassData({center:J(t.shape.centerOfMassOffset),mass:pi,rotationalInertia:{x:{x:pi/t.shape.inverseInertia.x,y:0,z:0},y:{x:0,y:pi/t.shape.inverseInertia.y,z:0},z:{x:0,y:0,z:pi/t.shape.inverseInertia.z}}}),this.syncedPreset=t.preset),t.body!==this.syncedBody)return this.physics.setRotation(Ot(t.body.rotation)),this.physics.setPosition(Si(t)),this.correctionVelocity={x:0,y:0,z:0},this.writeVelocity(t.body),this.syncedBody=t.body,t;let n=Ot(this.physics.getRotation()),r={angularVelocity:kt(this.physics.getAngularVelocity()),centerOfMass:z(J(this.physics.getPosition()),q(n,t.shape.centerOfMassOffset)),rotation:n,velocity:B({left:J(this.physics.getVelocity()),right:this.correctionVelocity})},i={...t,body:r};return e.vehicle=i,this.syncedBody=r,i}writeVelocity(e){this.physics.setVelocity(J(z(e.velocity,this.correctionVelocity))),this.physics.setAngularVelocity(kt(e.angularVelocity))}update({state:e}){if(!e.vehicle||!e.vehicleInputs)return;let t=this.sync({state:e,vehicle:e.vehicle}),n=this.physics.getContacts().some(e=>e.separation<mi),r=si({dtSeconds:fi.seconds,inputs:e.vehicleInputs,isBodyTouching:n,vehicle:t,world:M.isDefined(this.world)});this.correctionVelocity=V(B({left:r.body.centerOfMass,right:t.body.centerOfMass}),1/fi.seconds),this.preStepBody=r.body,this.writeVelocity(r.body),e.vehicle=r,this.syncedBody=r.body,e.vehicleInputs={...e.vehicleInputs,gearChange:0}}contactHit(e,t){let n=this.sync({state:this.state,vehicle:this.state.vehicle}),r=J(t.point);this.state.vehicle=Zr({contact:{normal:J(t.normal),point:r},hitVelocity:V(Jt(this.preStepBody??n.body,r),-1),vehicle:n})}render({state:e}){if(!e.vehicle)return;let t=this.sync({state:e,vehicle:e.vehicle}),n=Ot(this.view.quaternion);e.vehicleView=di({...t,body:{...t.body,centerOfMass:z(J(this.view.position),q(n,t.shape.centerOfMassOffset)),rotation:n}})}};function wi(e){let t={category:Ci.collision.category,mask:bi.collision.category};function r({point:r,radius:i,startY:a}){let o=e.castShape({filter:t,position:{x:r.x,y:a,z:r.z},shape:{radius:i,type:n.Sphere},translation:{x:0,y:hi-a,z:0}});return o&&o.normal.y>0?o:void 0}function i({center:n,radius:r}){return e.collideMover({capsule:{center1:{x:0,y:0,z:0},center2:{x:0,y:0,z:0},radius:r},filter:t,position:n}).reduce((e,t)=>{let n=Math.hypot(t.normal.x,t.normal.z);return t.normal.y<_i&&n>0&&t.offset>(e?.depth??0)?{depth:t.offset,outward:{x:t.normal.x/n,z:t.normal.z/n}}:e},void 0)}return{castBall({from:r,radius:i,translation:a}){let o=e.castShape({filter:t,position:r,shape:{radius:i,type:n.Sphere},translation:a});return o&&(o.normal.x||o.normal.y||o.normal.z)?{normal:R(o.normal),point:R(o.point)}:void 0},getWheelContact({point:e,radius:t,wheelBottom:n}){let a=r({point:e,radius:t,startY:n+2*t}),o=a?void 0:r({point:e,radius:t,startY:n+t}),s=a||o?void 0:r({point:e,radius:gi,startY:n+t}),c=a??o??s;return{height:c?c.point.y+c.normal.y*t-t:hi,push:c?{x:c.normal.x/c.normal.y,z:c.normal.z/c.normal.y}:{x:0,z:0},wall:a?void 0:i({center:{x:e.x,y:n+t,z:e.z},radius:t})}}}}function Ti(){let e=new WeakSet;return k({modName:`city-spawn`,async execute({state:t}){t.entityStore&&!e.has(t.entityStore)&&(e.add(t.entityStore),await t.entityStore.addEntity(bi),await t.entityStore.addEntity(Ci))}})}function Ei(){return k({modName:`city-drive`,execute({msSinceLastExecute:e,state:t}){if(!t.vehicle||!t.entityStore)return;let n=wi(t.entityStore.physicsWorld),r=t.activeBindings?.[x.One];function i(e){return u({activeBinding:r?.[e]})}let a=[e=>i(P.Respawn)?Br({...Qe,preset:e.preset}):void 0,e=>i(P.Recover)?Yr({vehicle:e,world:n}):void 0,e=>i(P.ToggleHeadlights)?Xr(e):void 0].reduce((e,t)=>t(e)??e,t.vehicle);i(P.ToggleManualShifting)&&(t.isManualShifting=!t.isManualShifting);let o=se(r),s=r?.[P.RollLeft]?.value??0,c=r?.[P.RollRight]?.value??0,l={...o,gearChange:+!!i(P.ShiftUp)-!!i(P.ShiftDown)+(t.vehicleInputs?.gearChange??0),isManual:t.isManualShifting,isBoostHeld:(r?.[P.Boost]?.value??0)>0,clutchPedal:r?.[P.Clutch]?.value??0,roll:Math.max(-1,Math.min(1,s-c))};t.carControls=o,t.vehicleInputs=l,t.vehicle=li({dtSeconds:_e(e),vehicle:{...a,impacts:[],lastInputs:l},world:n})}})}var Di=3.6;function Oi(e){return Math.abs(e)*Di}function ki(e){return{redlineKiloRpm:X[e].vehicle.motor.torqueCurve.at(-1)?.time??0}}var Ai=pe({max:240,tickStep:20,unit:`km/h`}),ji=j(X,e=>{let{redlineKiloRpm:t}=ki(e);return pe({max:Math.ceil(t)+1,redlineStart:t,tickStep:1,unit:`×1000 rpm`})}),Mi=44,Ni=14;function Pi({color:e,label:t,value:n,x:r}){let i=Mi*n;return be`
        <rect x=${r} y="4" width="10" height=${Mi} fill="rgba(0, 0, 0, 0.55)" stroke="white" stroke-width="0.5"></rect>
        <rect x=${r} y=${48-i} width="10" height=${i} fill=${e}></rect>
        <text x=${r+5} y="56" fill="white" font-size="5" text-anchor="middle">${t}</text>
    `}function Fi(e){let t=e.steer*Ni;return xe`
        <svg viewBox="0 0 32 72" width="56" font-family="sans-serif">
            ${Pi({color:`#ff4030`,label:`BRK`,value:e.brake,x:3})}
            ${Pi({color:`#40d060`,label:`GAS`,value:e.throttle,x:19})}
            <rect
                x="2"
                y="62"
                width=${28}
                height="6"
                fill="rgba(0, 0, 0, 0.55)"
                stroke="white"
                stroke-width="0.5"
            ></rect>
            <rect
                x=${16+Math.min(0,t)}
                y="62"
                width=${Math.abs(t)}
                height="6"
                fill="#40a0ff"
            ></rect>
            <line x1="16" y1="61" x2="16" y2="69" stroke="white" stroke-width="0.5"></line>
        </svg>
    `}function Ii(e){let{engine:t,preset:n}=e.vehicleView,r=be`
        <text y="38" fill="white" font-size="11" font-weight="bold" text-anchor="middle">
            ${t.gearLabel}
        </text>
        <text x="-16" y="38" fill="#bbbbbb" font-size="7" text-anchor="middle">
            ${t.shiftModeLabel}
        </text>
    `;return xe`
        <div
            style=${Se`
                align-items: flex-end;
                bottom: 16px;
                display: flex;
                gap: 8px;
                left: 16px;
                pointer-events: none;
                position: absolute;
            `}
        >
            ${le({extras:[ie(!!e.vehicleInputs.handbrake)],face:Ai,value:Oi(e.vehicleView.forwardSpeed)})}
            ${le({extras:r,face:ji[n],value:t.kiloRpm})}
            ${Fi(e.vehicleInputs)}
        </div>
    `}function Li(e){return xe`
        <div
            style=${Se`
                color: white;
                font-family: monospace;
                font-size: 12px;
                pointer-events: none;
                position: absolute;
                right: 16px;
                text-shadow: 0 0 4px black;
                top: 40px;
            `}
        >
            x ${e.position.x.toFixed(2)} y ${e.position.y.toFixed(2)} z
            ${e.position.z.toFixed(2)}
        </div>
    `}function Ri(e){return xe`
        <div
            style=${Se`
                color: white;
                font-family: monospace;
                font-size: 12px;
                left: 16px;
                pointer-events: none;
                position: absolute;
                text-shadow: 0 0 4px black;
                top: 40px;
            `}
        >
            ${e} fps
        </div>
    `}function zi(){let e={elapsedMs:0,fps:0,frames:0};return k({modName:`city-hud`,execute({msSinceLastExecute:t,state:n}){let{vehicleInputs:r,vehicleView:i}=n;if(e.frames++,e.elapsedMs+=t,e.elapsedMs>=1e3&&(e.fps=Math.round(e.frames*1e3/e.elapsedMs),e.frames=0,e.elapsedMs=0),i&&r)return xe`
                ${Ri(e.fps)} ${Li(i)}
                ${Ii({vehicleInputs:r,vehicleView:i})}
            `}})}function Bi(e){return me(e,{max:1,min:0})}var Vi=5e-4,Hi=.5,Ui=3,Wi={strong:0,weak:0};function Gi(e){return e.reduce((e,t)=>({strong:Math.max(e.strong,t.strong),weak:Math.max(e.weak,t.weak)}),Wi)}function Ki({msSinceLastFrame:e,previous:t,view:n}){let r=t!=null,i=Ce(n.wheels),a={strong:0,weak:Bi((Math.max(0,...i.filter(e=>e.isGrounded).map(e=>e.slip))-Hi)/3.5)*.5},o=Gi(n.impacts.map(e=>{let t=Bi(e.speed*.1);return{strong:t,weak:t*(e.isCrash?1:.6)}})),s=r?{strong:Bi(Ui*Math.max(...Ce(j(n.wheels,(e,n)=>n.isGrounded?Math.abs(n.compression-t.compressions[e]):0)))),weak:0}:Wi,c=r&&!t.groundedWheelCount&&n.groundedWheelCount?{strong:.7,weak:.3}:Wi,l=r&&n.engine.isShifting&&!t.isShifting?{strong:0,weak:.35}:Wi,u=r?Vi**(e/1e3):0,d=Gi([{strong:(t?.pulse.strong??0)*u,weak:(t?.pulse.weak??0)*u},o,s,c,l]);return{rumble:Gi([d,a]),snapshot:{compressions:j(n.wheels,(e,t)=>t.compression),groundedWheelCount:n.groundedWheelCount,isShifting:n.engine.isShifting,pulse:d}}}var qi=100,Ji={milliseconds:250},Yi={strong:0,weak:0};function Xi(){return navigator.getGamepads().filter(ye.isTruthy).map(e=>e.vibrationActuator).filter(ye.isTruthy)}function Zi(){Xi().forEach(e=>{e.reset().catch(()=>void 0)})}function Qi(){globalThis.addEventListener(`blur`,Zi),globalThis.addEventListener(`focus`,Zi),globalThis.document.addEventListener(`visibilitychange`,Zi)}function $i(){globalThis.removeEventListener(`blur`,Zi),globalThis.removeEventListener(`focus`,Zi),globalThis.document.removeEventListener(`visibilitychange`,Zi)}function ea(){let e={isListening:!1,isRumbling:!1,msSinceLastPlay:0,previous:void 0};function t(t){e.msSinceLastPlay=0,Xi().forEach(e=>{e.playEffect(`dual-rumble`,{duration:qi,strongMagnitude:t.strong,weakMagnitude:t.weak}).catch(()=>void 0)})}return k({modName:`city-rumble`,cleanup(){e.isRumbling&&t(Yi),$i(),e.isListening=!1,e.previous=void 0,e.isRumbling=!1,e.msSinceLastPlay=0},execute({msSinceLastExecute:n,state:r}){if(e.isListening||=(Qi(),!0),!r.vehicleView)return;let{rumble:i,snapshot:a}=Ki({msSinceLastFrame:n,previous:e.previous,view:r.vehicleView});e.previous=a,e.msSinceLastPlay+=n;let o=i.strong>.01||i.weak>.01;o?t(i):(e.isRumbling||e.msSinceLastPlay>=Ji.milliseconds)&&t(Yi),e.isRumbling=o}})}function ta({center:e}){return{x:-e.x,y:e.y,z:e.z}}function na(e){return e.reduce((e,{center:t,halfSize:n})=>({maxX:Math.max(e.maxX,-t.x+n.x),maxY:Math.max(e.maxY,t.y+n.y),maxZ:Math.max(e.maxZ,t.z+n.z),minX:Math.min(e.minX,-t.x-n.x),minY:Math.min(e.minY,t.y-n.y),minZ:Math.min(e.minZ,t.z-n.z)}),{maxX:-1/0,maxY:-1/0,maxZ:-1/0,minX:1/0,minY:1/0,minZ:1/0})}var ra=Ce(O);function ia(e){return Te(ra.map(t=>[t,e(t)]))}var Z=function(e){return e.Paint=`paint`,e.Accent=`accent`,e.Glass=`glass`,e.Chrome=`chrome`,e.Dark=`dark`,e}({}),aa={[on.Sedan]:{accent:15263976,chrome:14212320,dark:1842208,glass:2108472,paint:3039160,rim:13159632,tire:1579032}};function oa(e){let t=X[e].bodyBoxes,n=na(t),r=t[0],i=t[1]??t[0];if(!r||!i)throw Error(`The ${e} preset has no body boxes.`);return{bounds:n,cabinCenter:ta(i),cabinHalfSize:i.halfSize,lowerBottom:r.center.y-r.halfSize.y,lowerCenter:ta(r),lowerHalfSize:r.halfSize,lowerTop:r.center.y+r.halfSize.y}}function sa({material:e,center:t,halfSize:n}){return{center:t,halfSize:n,material:e}}function ca(e){return[e,{...e,center:{...e.center,x:-e.center.x}}]}function la(e,t){let n=(e.lowerTop-e.lowerBottom)*.22;return[e.bounds.maxZ,e.bounds.minZ].map(r=>sa({material:t,center:{x:0,y:e.lowerBottom+n+.02,z:r+Math.sign(r)*.04},halfSize:{x:e.lowerHalfSize.x+.02,y:n,z:.06}}))}function ua(e){return ca(sa({material:`dark`,center:{x:e.cabinHalfSize.x+.12,y:e.lowerTop+.12,z:e.cabinCenter.z+e.cabinHalfSize.z-.15},halfSize:{x:.1,y:.06,z:.07}}))}var da={[on.Sedan](e){return[...la(e,`dark`),...ua(e)]}};function fa(e){return da[e](oa(e))}function pa(e){let{bounds:t,lowerBottom:n,lowerTop:r}=oa(e),i=n+(r-n)*.62,a=t.maxX*.68;return{brake:{x:a,y:i,z:t.minZ},headlight:{x:a,y:i,z:t.maxZ},reverse:{x:a*.45,y:i,z:t.minZ}}}var ma={format:`r8unorm`,name:`carMask`},ha={gl:{fragment:{end:`outputs.carMask = 1.0;`}},gpu:{fragment:{end:`outputs.carMask = 1.0;`}},name:`carMaskOutput`,outputs:{carMask:`f32`}},ga=40,_a=.1,va=`
fn blurRadius(z: f32) -> f32 {
  return min(fx.uShadow.x * fxh.uFxClip.w / (2.0 * z), ${_a});
}`,ya=`
float blurRadius(float z) {
  return min(uShadow.x * uFxClip.w / (2.0 * z), ${_a});
}`,ba=`${va}
fn blurTaps(radius: f32) -> f32 {
  return clamp(ceil(radius / texel().y), 1.0, ${ga}.0);
}`,xa=`${ya}
float blurTaps(float radius) {
  return clamp(ceil(radius / texel().y), 1.0, ${ga}.0);
}`,Sa=`
fn worldAt(uv: vec2<f32>, z: f32) -> vec3<f32> {
  let ndc = uv * 2.0 - 1.0;
  let position = vec4<f32>(ndc.x * z / fxh.uFxClip.z, ndc.y * z / fxh.uFxClip.w, -z, 1.0);
  return vec3<f32>(dot(position, fx.uWorldX), dot(position, fx.uWorldY), dot(position, fx.uWorldZ));
}
fn uprightShare(uv: vec2<f32>, world: vec3<f32>) -> f32 {
  let rightUv = uv + vec2<f32>(texel().x, 0.0);
  let belowUv = uv + vec2<f32>(0.0, texel().y);
  let right = worldAt(rightUv, linearDepth(sampleDepth(rightUv)));
  let below = worldAt(belowUv, linearDepth(sampleDepth(belowUv)));
  let facing = abs(normalize(cross(right - world, below - world)).y);
  return select(1.0, 0.0, facing > 0.7);
}`,Ca=`
vec3 worldAt(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  vec4 position = vec4(ndc.x * z / uFxClip.z, ndc.y * z / uFxClip.w, -z, 1.0);
  return vec3(dot(position, uWorldX), dot(position, uWorldY), dot(position, uWorldZ));
}
float uprightShare(vec2 uv, vec3 world) {
  vec2 rightUv = uv + vec2(texel().x, 0.0);
  vec2 belowUv = uv + vec2(0.0, texel().y);
  vec3 right = worldAt(rightUv, linearDepth(sampleDepth(rightUv)));
  vec3 below = worldAt(belowUv, linearDepth(sampleDepth(belowUv)));
  float facing = abs(normalize(cross(right - world, below - world)).y);
  return facing > 0.7 ? 0.0 : 1.0;
}`,wa={gpu:`${Sa}${ba}
fn tapGap(uv: vec2<f32>, center: f32) -> vec2<f32> {
  let d = sampleDepth(uv);
  if (d >= 1.0) { return vec2<f32>(0.0, 1.0); }
  let z = linearDepth(d);
  let gap = center - z;
  let nearness = 1.0 - smoothstep(fx.uReach.x * 0.5, fx.uReach.x, abs(gap));
  let world = worldAt(uv, z);
  let isAboveGround = select(0.0, 1.0, world.y > fx.uShadow.w);
  let isCar = sampleColor(uv).r;
  return vec2<f32>(gap * nearness * isAboveGround * (1.0 - isCar), 1.0 - isCar);
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let center = linearDepth(sampleDepth(uv));
  let radius = blurRadius(center);
  let taps = blurTaps(radius);
  let count = i32(taps);
  let stride = vec2<f32>(radius * texel().x / texel().y, 0.0) / taps;
  let sigma = taps / 2.0;
  let middle = tapGap(uv, center);
  var sum = middle.x * middle.y;
  var weight = middle.y;
  for (var i = 1; i <= count; i = i + 1) {
    let fi = f32(i);
    let w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    let ahead = tapGap(uv + stride * fi, center);
    let behind = tapGap(uv - stride * fi, center);
    let pairWeight = w * ahead.y * behind.y;
    sum += (ahead.x + behind.x) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  let world = worldAt(uv, center);
  return vec4<f32>(sum / max(weight, 1e-6), uprightShare(uv, world) * (1.0 - sampleColor(uv).r), 0.0, 1.0);
}
`,gl:`${Ca}${xa}
vec2 tapGap(vec2 uv, float center) {
  float d = sampleDepth(uv);
  if (d >= 1.0) { return vec2(0.0, 1.0); }
  float z = linearDepth(d);
  float gap = center - z;
  float nearness = 1.0 - smoothstep(uReach.x * 0.5, uReach.x, abs(gap));
  vec3 world = worldAt(uv, z);
  float isAboveGround = world.y > uShadow.w ? 1.0 : 0.0;
  float isCar = sampleColor(uv).r;
  return vec2(gap * nearness * isAboveGround * (1.0 - isCar), 1.0 - isCar);
}
vec4 effect(vec2 uv) {
  float center = linearDepth(sampleDepth(uv));
  float radius = blurRadius(center);
  float taps = blurTaps(radius);
  int count = int(taps);
  vec2 stride = vec2(radius * texel().x / texel().y, 0.0) / taps;
  float sigma = taps / 2.0;
  vec2 middle = tapGap(uv, center);
  float sum = middle.x * middle.y;
  float weight = middle.y;
  for (int i = 1; i <= count; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    vec2 ahead = tapGap(uv + stride * fi, center);
    vec2 behind = tapGap(uv - stride * fi, center);
    float pairWeight = w * ahead.y * behind.y;
    sum += (ahead.x + behind.x) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  vec3 world = worldAt(uv, center);
  return vec4(sum / max(weight, 1e-6), uprightShare(uv, world) * (1.0 - sampleColor(uv).r), 0.0, 1.0);
}
`},Ta={gpu:`${ba}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let center = linearDepth(sampleDepth(uv));
  let radius = blurRadius(center);
  let taps = blurTaps(radius);
  let count = i32(taps);
  let stride = vec2<f32>(0.0, radius) / taps;
  let sigma = taps / 2.0;
  var sum = 0.0;
  var weight = 0.0;
  for (var i = -count; i <= count; i = i + 1) {
    let fi = f32(i);
    let sampleUv = uv + stride * fi;
    let offset = (linearDepth(sampleDepth(sampleUv)) - center) / (center * 0.1);
    let tap = sampleColor(sampleUv);
    let w = exp(-(fi * fi) / (2.0 * sigma * sigma)) * exp(-0.5 * offset * offset) * tap.g;
    sum += tap.r * w;
    weight += w;
  }
  return vec4<f32>(sum / max(weight, 1e-6), 0.0, 0.0, 1.0);
}
`,gl:`${xa}
vec4 effect(vec2 uv) {
  float center = linearDepth(sampleDepth(uv));
  float radius = blurRadius(center);
  float taps = blurTaps(radius);
  int count = int(taps);
  vec2 stride = vec2(0.0, radius) / taps;
  float sigma = taps / 2.0;
  float sum = 0.0;
  float weight = 0.0;
  for (int i = -count; i <= count; i++) {
    float fi = float(i);
    vec2 sampleUv = uv + stride * fi;
    float offset = (linearDepth(sampleDepth(sampleUv)) - center) / (center * 0.1);
    vec4 tap = sampleColor(sampleUv);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma)) * exp(-0.5 * offset * offset) * tap.g;
    sum += tap.r * w;
    weight += w;
  }
  return vec4(sum / max(weight, 1e-6), 0.0, 0.0, 1.0);
}
`},Ea=16,Da=`
fn isNearCar(world: vec3<f32>) -> bool {
  return distance(world, fx.uCar.xyz) < fx.uCar.w + fx.uReach.z;
}`,Oa=`
bool isNearCar(vec3 world) {
  return distance(world, uCar.xyz) < uCar.w + uReach.z;
}`,ka={gpu:`${Sa}${Da}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let shadow = sampleColor2(uv).r;
  let isCar = sampleColor(uv).r;
  let d = sampleDepth(uv);
  if (d >= 1.0 || isCar > 0.5) { return vec4<f32>(shadow, isCar, 0.0, 1.0); }
  let P = viewPos(uv);
  if (!isNearCar(worldAt(uv, -P.z))) { return vec4<f32>(shadow, 0.0, 0.0, 1.0); }
  let t = max(texel(), depthTexel());
  let pl = viewPos(uv - vec2<f32>(t.x, 0.0));
  let pr = viewPos(uv + vec2<f32>(t.x, 0.0));
  let pd = viewPos(uv - vec2<f32>(0.0, t.y));
  let pu = viewPos(uv + vec2<f32>(0.0, t.y));
  let ddx = select(pr - P, P - pl, abs(pl.z - P.z) < abs(pr.z - P.z));
  let ddy = select(pu - P, P - pd, abs(pd.z - P.z) < abs(pu.z - P.z));
  var N = normalize(cross(ddx, ddy));
  if (dot(N, -P) < 0.0) { N = -N; }
  let pixel = uv / texel();
  let spin = fract(52.9829189 * fract(dot(pixel, vec2<f32>(0.06711056, 0.00583715)))) * 6.2831853;
  var up = vec3<f32>(0.0, 1.0, 0.0);
  if (abs(N.y) > 0.95) { up = vec3<f32>(1.0, 0.0, 0.0); }
  let tangent = normalize(cross(up, N));
  let bitangent = cross(N, tangent);
  let radius = fx.uReach.z;
  var covered = 0.0;
  for (var i = 0; i < ${Ea}; i = i + 1) {
    let fi = f32(i);
    let angle = fi * 2.3999632 + spin;
    let r = sqrt((fi + 0.5) / ${Ea.toFixed(1)});
    let dir = tangent * (cos(angle) * r) + bitangent * (sin(angle) * r) + N * sqrt(max(1.0 - r * r, 0.0));
    let samplePos = P + dir * (radius * (0.2 + 0.8 * fi / ${Ea.toFixed(1)}));
    let sampleUv = vec2<f32>(samplePos.x * fxh.uFxClip.z, samplePos.y * fxh.uFxClip.w) / (-samplePos.z) * 0.5 + 0.5;
    let sceneZ = -linearDepth(sampleDepth(sampleUv));
    let inRange = 1.0 - smoothstep(radius, 2.0 * radius, abs(P.z - sceneZ));
    covered += select(0.0, inRange * sampleColor(sampleUv).r, sceneZ >= samplePos.z);
  }
  return vec4<f32>(shadow, 0.0, covered / ${Ea.toFixed(1)}, 1.0);
}
`,gl:`${Ca}${Oa}
vec4 effect(vec2 uv) {
  float shadow = sampleColor2(uv).r;
  float isCar = sampleColor(uv).r;
  float d = sampleDepth(uv);
  if (d >= 1.0 || isCar > 0.5) { return vec4(shadow, isCar, 0.0, 1.0); }
  vec3 P = viewPos(uv);
  if (!isNearCar(worldAt(uv, -P.z))) { return vec4(shadow, 0.0, 0.0, 1.0); }
  vec2 t = max(texel(), depthTexel());
  vec3 pl = viewPos(uv - vec2(t.x, 0.0));
  vec3 pr = viewPos(uv + vec2(t.x, 0.0));
  vec3 pd = viewPos(uv - vec2(0.0, t.y));
  vec3 pu = viewPos(uv + vec2(0.0, t.y));
  vec3 ddx = abs(pl.z - P.z) < abs(pr.z - P.z) ? (P - pl) : (pr - P);
  vec3 ddy = abs(pd.z - P.z) < abs(pu.z - P.z) ? (P - pd) : (pu - P);
  vec3 N = normalize(cross(ddx, ddy));
  if (dot(N, -P) < 0.0) { N = -N; }
  vec2 pixel = uv / texel();
  float spin = fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec3 up = abs(N.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(up, N));
  vec3 bitangent = cross(N, tangent);
  float radius = uReach.z;
  float covered = 0.0;
  for (int i = 0; i < ${Ea}; i++) {
    float fi = float(i);
    float angle = fi * 2.3999632 + spin;
    float r = sqrt((fi + 0.5) / ${Ea.toFixed(1)});
    vec3 dir = tangent * (cos(angle) * r) + bitangent * (sin(angle) * r) + N * sqrt(max(1.0 - r * r, 0.0));
    vec3 samplePos = P + dir * (radius * (0.2 + 0.8 * fi / ${Ea.toFixed(1)}));
    vec2 sampleUv = vec2(samplePos.x * uFxClip.z, samplePos.y * uFxClip.w) / (-samplePos.z) * 0.5 + 0.5;
    float sceneZ = -linearDepth(sampleDepth(sampleUv));
    float inRange = 1.0 - smoothstep(radius, 2.0 * radius, abs(P.z - sceneZ));
    covered += sceneZ >= samplePos.z ? inRange * sampleColor(sampleUv).r : 0.0;
  }
  return vec4(shadow, 0.0, covered / ${Ea.toFixed(1)}, 1.0);
}
`},Aa={gpu:`${Sa}${Da}
fn carOcclusion(uv: vec2<f32>, z: f32) -> f32 {
  var sum = 0.0;
  var weight = 0.0;
  for (var x = -2; x <= 2; x = x + 1) {
    for (var y = -2; y <= 2; y = y + 1) {
      let tapUv = uv + vec2<f32>(f32(x), f32(y)) * texel();
      let tap = sampleColor2(tapUv);
      let offset = (linearDepth(sampleDepth(tapUv)) - z) / (z * 0.05);
      let w = (1.0 - tap.g) * exp(-0.5 * offset * offset);
      sum += tap.b * w;
      weight += w;
    }
  }
  return sum / max(weight, 1e-6);
}
fn underCarShade(world: vec3<f32>) -> f32 {
  let offset = world - fx.uCar.xyz;
  let local = vec3<f32>(dot(offset, fx.uCarAxisX.xyz), dot(offset, fx.uCarAxisY.xyz), dot(offset, fx.uCarAxisZ.xyz));
  let gap = fx.uUnderCar.x - local.y;
  let middle = vec2<f32>(fx.uCarFootprint.x + fx.uCarFootprint.y, fx.uCarFootprint.z + fx.uCarFootprint.w) * 0.5;
  let extent = vec2<f32>(fx.uCarFootprint.y - fx.uCarFootprint.x, fx.uCarFootprint.w - fx.uCarFootprint.z) * 0.5;
  let q = abs(local.xz - middle) - extent;
  let edgeDistance = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
  let penumbra = fx.uUnderCar.z * (0.25 + max(gap, 0.0));
  let coverage = 1.0 - smoothstep(-penumbra, penumbra, edgeDistance);
  let heightFade = smoothstep(-0.1, 0.0, gap) * (1.0 - smoothstep(0.0, fx.uUnderCar.w, gap));
  return fx.uUnderCar.y * coverage * heightFade;
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let base = sampleColor(uv);
  let d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  let z = linearDepth(d);
  let packed = sampleColor2(uv);
  let world = worldAt(uv, z);
  let wall = (1.0 - packed.g) * uprightShare(uv, world);
  let gap = packed.r * wall;
  let shadow = clamp(gap / max(z, fx.uReach.y) * fx.uShadow.z, 0.0, 1.0);
  var nearCar = 0.0;
  if (isNearCar(world)) {
    nearCar = max(wall * fx.uReach.w * carOcclusion(uv, z), (1.0 - packed.g) * underCarShade(world));
  }
  return vec4<f32>(base.rgb * (1.0 - fx.uShadow.y * shadow) * (1.0 - nearCar), base.a);
}
`,gl:`${Ca}${Oa}
float carOcclusion(vec2 uv, float z) {
  float sum = 0.0;
  float weight = 0.0;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      vec2 tapUv = uv + vec2(float(x), float(y)) * texel();
      vec4 tap = sampleColor2(tapUv);
      float offset = (linearDepth(sampleDepth(tapUv)) - z) / (z * 0.05);
      float w = (1.0 - tap.g) * exp(-0.5 * offset * offset);
      sum += tap.b * w;
      weight += w;
    }
  }
  return sum / max(weight, 1e-6);
}
float underCarShade(vec3 world) {
  vec3 offset = world - uCar.xyz;
  vec3 local = vec3(dot(offset, uCarAxisX.xyz), dot(offset, uCarAxisY.xyz), dot(offset, uCarAxisZ.xyz));
  float gap = uUnderCar.x - local.y;
  vec2 middle = vec2(uCarFootprint.x + uCarFootprint.y, uCarFootprint.z + uCarFootprint.w) * 0.5;
  vec2 extent = vec2(uCarFootprint.y - uCarFootprint.x, uCarFootprint.w - uCarFootprint.z) * 0.5;
  vec2 q = abs(local.xz - middle) - extent;
  float edgeDistance = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0);
  float penumbra = uUnderCar.z * (0.25 + max(gap, 0.0));
  float coverage = 1.0 - smoothstep(-penumbra, penumbra, edgeDistance);
  float heightFade = smoothstep(-0.1, 0.0, gap) * (1.0 - smoothstep(0.0, uUnderCar.w, gap));
  return uUnderCar.y * coverage * heightFade;
}
vec4 effect(vec2 uv) {
  vec4 base = sampleColor(uv);
  float d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  float z = linearDepth(d);
  vec4 packed = sampleColor2(uv);
  vec3 world = worldAt(uv, z);
  float wall = (1.0 - packed.g) * uprightShare(uv, world);
  float gap = packed.r * wall;
  float shadow = clamp(gap / max(z, uReach.y) * uShadow.z, 0.0, 1.0);
  float nearCar = isNearCar(world)
    ? max(wall * uReach.w * carOcclusion(uv, z), (1.0 - packed.g) * underCarShade(world))
    : 0.0;
  return vec4(base.rgb * (1.0 - uShadow.y * shadow) * (1.0 - nearCar), base.a);
}
`},ja=class extends d{requiredOutputs=[ma];shadowUniforms;underCarShade;constructor({radius:e,strength:t,gain:n,groundHeight:r,buildingReach:i,minDepth:a,besideCarReach:o,besideCarShade:s,underCarShade:c,underCarSpread:l,underCarHeight:u,...d}={}){super(d),this.underCarShade=c??0,this.shadowUniforms=new ke({uShadow:{type:`vec4<f32>`,value:new Float32Array([e??.5,t??.5,n??3,r??0])},uWorldX:{type:`vec4<f32>`,value:new Float32Array([1,0,0,0])},uWorldY:{type:`vec4<f32>`,value:new Float32Array([0,1,0,0])},uWorldZ:{type:`vec4<f32>`,value:new Float32Array([0,0,1,0])},uReach:{type:`vec4<f32>`,value:new Float32Array([i??15,a??15,o??1,s??0])},uCar:{type:`vec4<f32>`,value:new Float32Array(4)},uCarAxisX:{type:`vec4<f32>`,value:new Float32Array(4)},uCarAxisY:{type:`vec4<f32>`,value:new Float32Array(4)},uCarAxisZ:{type:`vec4<f32>`,value:new Float32Array(4)},uCarFootprint:{type:`vec4<f32>`,value:new Float32Array(4)},uUnderCar:{type:`vec4<f32>`,value:new Float32Array([0,this.underCarShade,l??.4,u??1])}})}updateFrame({camera:e,carPosition:t,carRotation:n,carBounds:r,carFade:i}){let a=e.getGlobalTransform().elements;[`uWorldX`,`uWorldY`,`uWorldZ`].forEach((e,t)=>{[0,1,2,3].forEach(n=>{this.writeLane(this.shadowUniforms,e,n,a[n*4+t]??0)})}),[t.x,t.y,t.z,Math.hypot(Math.max(-r.minX,r.maxX),Math.max(-r.minY,r.maxY),Math.max(-r.minZ,r.maxZ))].forEach((e,t)=>{this.writeLane(this.shadowUniforms,`uCar`,t,e)}),[{axis:`x`,name:`uCarAxisX`},{axis:`y`,name:`uCarAxisY`},{axis:`z`,name:`uCarAxisZ`}].forEach(({axis:e,name:t})=>{let r=q(n,{x:0,y:0,z:0,[e]:1});[r.x,r.y,r.z].forEach((e,n)=>{this.writeLane(this.shadowUniforms,t,n,e)})}),[r.minX,r.maxX,r.minZ,r.maxZ].forEach((e,t)=>{this.writeLane(this.shadowUniforms,`uCarFootprint`,t,e)}),this.writeLane(this.shadowUniforms,`uUnderCar`,0,r.minY),this.writeLane(this.shadowUniforms,`uUnderCar`,1,this.underCarShade*(1-i))}build(e,t){let n=e.createColor({format:`rgba16float`,label:`depthShadowBlurX`,resolution:1}),r=e.createColor({format:`rgba16float`,label:`depthShadowBlur`,resolution:1}),i=e.createColor({format:`rgba16float`,label:`depthShadowCarShade`}),a=e.getSceneOutput(ma);e.addPass(new h({fragment:wa,label:`depthShadow:blurX`,reads:{color:a,depth:e.sceneDepth},renderer:t.renderer,uniforms:this.shadowUniforms,writes:n})),e.addPass(new h({fragment:Ta,label:`depthShadow:blurY`,reads:{color:n,depth:e.sceneDepth},renderer:t.renderer,uniforms:this.shadowUniforms,writes:r})),e.addPass(new h({fragment:ka,label:`depthShadow:carShade`,reads:{color:a,color2:r,depth:e.sceneDepth},renderer:t.renderer,uniforms:this.shadowUniforms,writes:i})),e.addPass(new h({fragment:Aa,label:`depthShadow:merge`,reads:{color:t.input,color2:i,depth:e.sceneDepth},renderer:t.renderer,uniforms:this.shadowUniforms,writes:t.output}))}},Q=[ha,{bindings:{material:{carFade:`f32`}},gl:{fragment:{material:`{
  float carFadeNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (carFadeNoise < material.carFade) discard;
}`}},gpu:{fragment:{material:`{
  let carFadeNoise = fract(52.9829189 * fract(dot(input.position.xy, vec2<f32>(0.06711056, 0.00583715))));
  if (carFadeNoise < material.carFade) {
    discard;
  }
}`}},name:`carFade`}],Ma=12,Na=.08,Pa=.05,Fa=.3,Ia=.05,La=.014;function Ra(e){let t=aa[e];return{[Z.Accent]:new C({extraBits:Q,baseColor:t[Z.Accent],roughness:.4}),[Z.Chrome]:new C({extraBits:Q,baseColor:t[Z.Chrome],metallic:1,roughness:.15}),[Z.Dark]:new C({extraBits:Q,baseColor:t[Z.Dark],roughness:.8}),[Z.Glass]:new C({extraBits:Q,baseColor:t[Z.Glass],metallic:.5,roughness:.1}),[Z.Paint]:new C({extraBits:Q,baseColor:t[Z.Paint],metallic:.3,roughness:.35})}}function za({color:e,strength:t}){return new C({extraBits:Q,baseColor:e,emissive:{color:e,strength:t},roughness:.3})}function Ba({center:e,geometry:t,material:n}){let r=new b({geometry:t,material:n});return r.position.set(e.x,e.y,e.z),r}function Va({preset:e,position:t}){let{vehicle:n}=X[e],r=new N,i=n.wheels[t],a=aa[e],o=new C({extraBits:Q,baseColor:a.tire,roughness:.95}),s=new C({extraBits:Q,baseColor:a.rim,metallic:.8,roughness:.25}),c=new N,l=new b({geometry:new m({height:i.tireWidth,radialSegments:20,radiusBottom:i.tireRadius,radiusTop:i.tireRadius}),material:o}),u=new S({depth:i.tireRadius*.28,height:Na,width:i.tireWidth*1.04}),d=new b({geometry:new m({height:i.tireWidth*1.02,radialSegments:16,radiusBottom:i.rimRadius,radiusTop:i.rimRadius}),material:s}),f=new S({depth:.05,height:i.rimRadius*1.9,width:i.tireWidth*1.08});return l.rotation.z=Math.PI/2,d.rotation.z=Math.PI/2,c.addChild(l,...w(Ma,e=>{let t=e/Ma*Math.PI*2,n=Ba({center:{x:0,y:Math.cos(t)*(i.tireRadius-Na/2),z:Math.sin(t)*(i.tireRadius-Na/2)},geometry:u,material:o});return n.rotation.x=t,n})),r.addChild(c,d,...w(2,e=>{let t=new b({geometry:f,material:s});return t.rotation.x=e*Math.PI/2,t})),{root:r}}function Ha(t){let n=X[t],r=Ra(t),i=new N,a=new N,o=na(n.bodyBoxes);n.bodyBoxes.forEach((e,t)=>{let n=ta(e),i={x:e.halfSize.x*2,y:e.halfSize.y*2,z:e.halfSize.z*2},o=new S({depth:i.z,height:i.y,width:i.x});a.addChild(Ba({center:n,geometry:o,material:t?r[Z.Glass]:r[Z.Paint]})),t&&a.addChild(Ba({center:{...n,y:n.y+e.halfSize.y+.012},geometry:new S({depth:i.z*.85,height:.024,width:i.x*.92}),material:r[Z.Paint]}))}),fa(t).forEach(e=>{a.addChild(Ba({center:e.center,geometry:new S({depth:e.halfSize.z*2,height:e.halfSize.y*2,width:e.halfSize.x*2}),material:r[e.material]}))});let s={brake:za({color:16715792,strength:.4}),headlight:za({color:16773840,strength:.15}),reverse:za({color:16777215,strength:0})},l=pa(t),u={brake:new S({depth:.04,height:.12,width:.3}),headlight:new S({depth:.04,height:.12,width:.26}),reverse:new S({depth:.04,height:.08,width:.12})};(n.hasHeadlights?[`brake`,`headlight`,`reverse`]:[`brake`,`reverse`]).forEach(e=>{[-1,1].forEach(t=>{a.addChild(Ba({center:{...l[e],x:l[e].x*t},geometry:u[e],material:s[e]}))})});let d=n.hasHeadlights?[-1,1].map(e=>{let t=new N,n=new c({color:16773840,coneAngle:28,intensity:30,penumbra:1,range:45});return t.position.set(l.headlight.x*e,l.headlight.y,l.headlight.z+.1),t.rotation.y=Math.PI,n.rotation.x=-.08,t.addChild(n),a.addChild(t),n}):[],f=ia(e=>Va({position:e,preset:t})),p=[-1,1].map(e=>({x:.45*e,y:o.minY+.02,z:o.minZ-.15})),h=.036000000000000004,g=new m({height:Fa,openEnded:!0,radialSegments:16,radiusBottom:Pa,radiusTop:Pa}),_=new m({height:Ia,openEnded:!0,radialSegments:16,radiusBottom:h,radiusTop:h}),v=new C({extraBits:Q,baseColor:aa[t][Z.Chrome],doubleSided:!0,metallic:1,roughness:.15}),y=new e({radialSegments:8,radius:Pa-La/2,tube:La/2,tubularSegments:16}),ee=new m({height:.01,radialSegments:16,radiusBottom:h,radiusTop:h});p.forEach(e=>{let t=[{geometry:g,material:r[Z.Chrome],z:e.z+Fa/2},{geometry:_,material:v,z:e.z+Ia/2},{geometry:y,material:r[Z.Chrome],z:e.z},{geometry:ee,material:r[Z.Dark],z:e.z+Ia}].map(({geometry:t,material:n,z:r})=>{let i=Ba({center:{...e,z:r},geometry:t,material:n});return i.rotation.x=Math.PI/2,i});a.addChild(...t)}),i.addChild(a,...ra.map(e=>f[e].root));let x=[];return i.traverse(e=>{e instanceof b&&!x.includes(e.material)&&x.push(e.material)}),{body:a,engineBay:{x:0,y:o.maxY*.4,z:o.maxZ-.6},exhausts:p,group:i,headlights:d,lamps:s,materials:x,wheels:f}}var Ua=3.5,Wa=1,Ga=8,Ka=.4,qa=4;function Ja(e){let t=vt({segmentsPerCorner:Ga,tier:e}),n=Math.min(e.cornerRadius,rt,(e.top-e.bottom)/2),r=[{angle:0,y:e.bottom},...w(5,t=>{let r=t/qa*(Math.PI/2);return{angle:r,y:e.top-n*(1-Math.sin(r))}})],i=r.flatMap(e=>{let r=n*(1-Math.cos(e.angle));return t.map(({normal:t,point:n})=>({normal:{x:t.x*Math.cos(e.angle),y:Math.sin(e.angle),z:t.z*Math.cos(e.angle)},position:{x:n.x-t.x*r,y:e.y,z:n.z-t.z*r}}))}),a=r.slice(1).flatMap((e,n)=>{let r=n*t.length,i=r+t.length;return t.flatMap((e,n)=>{let a=(n+1)%t.length;return[r+n,i+n,r+a,r+a,i+n,i+a]})}),o=i.length-t.length,s=t.slice(2).flatMap((e,t)=>[o,o+t+2,o+t+1]);return{triangles:[...a,...s],vertices:i}}function Ya(){let e=yt.flatMap(e=>e.tiers.map(Ja)),t=e.reduce((e,t)=>[...e,(e.at(-1)??0)+t.vertices.length],[0]),n=e.flatMap(e=>e.vertices);return new b({geometry:new s({indices:new Uint32Array(e.flatMap((e,n)=>{let r=t[n]??0;return e.triangles.map(e=>r+e)})),normals:new Float32Array(n.flatMap(({normal:e})=>[e.x,e.y,e.z])),positions:new Float32Array(n.flatMap(({position:e})=>[e.x,e.y,e.z]))}),material:new C({baseColor:16777215,roughness:.85})})}function Xa(){let e=globalThis.document.createElement(`canvas`);e.width=1,e.height=64;let t=M.isDefined(e.getContext(`2d`)),n=t.createLinearGradient(0,0,0,e.height);return n.addColorStop(0,`rgba(0,0,0,0.4)`),n.addColorStop(.5,`rgba(0,0,0,0.1)`),n.addColorStop(1,`rgba(0,0,0,0)`),t.fillStyle=n,t.fillRect(0,0,e.width,e.height),De.from(e)}function Za(){let e=I.curbHeight+.004,t=yt.map(e=>vt({segmentsPerCorner:Ga,tier:M.isDefined(e.tiers[0])})),n=t.reduce((e,t)=>[...e,(e.at(-1)??0)+2*t.length],[0]);return new b({castShadow:!1,geometry:new s({indices:new Uint32Array(t.flatMap((e,t)=>{let r=n[t]??0;return e.flatMap((t,n)=>{let i=r+2*n,a=r+2*((n+1)%e.length);return[i,a,i+1,i+1,a,a+1]})})),normals:new Float32Array(t.flatMap(e=>e.flatMap(()=>[0,1,0,0,1,0]))),positions:new Float32Array(t.flatMap(t=>t.flatMap(({normal:t,point:n})=>[n.x,e,n.z,n.x+t.x*Ka,e,n.z+t.z*Ka]))),uvs:new Float32Array(t.flatMap(e=>e.flatMap(()=>[.5,0,.5,1])))}),material:new C({alphaMode:`blend`,baseColorTexture:Xa(),roughness:1})})}function Qa(){let e=new N,t=new b({geometry:new de({height:2*F.z+10,width:2*F.x+10}),material:new C({baseColor:11052446,roughness:1})}),n=new C({baseColor:15921904,roughness:.9});t.rotation.x=-Math.PI/2,e.addChild(t);let r=new C({baseColor:12104874,roughness:.95});return Ze.forEach(t=>{let n=new b({geometry:new S({depth:2*t.halfSize.z,height:I.curbHeight,width:2*t.halfSize.x}),material:r});n.position.set(t.center.x,I.curbHeight/2,t.center.z),e.addChild(n)}),[-1,1].forEach(t=>{let r=new b({castShadow:!1,geometry:new S({depth:Wa,height:Ua,width:2*(F.x+Wa)}),material:n}),i=new b({castShadow:!1,geometry:new S({depth:2*(F.z+Wa),height:Ua,width:Wa}),material:n});r.position.set(0,Ua/2,t*(F.z+Wa/2)),i.position.set(t*(F.x+Wa/2),Ua/2,0),e.addChild(r,i)}),e}function $a(){let e=new N;return e.addChild(Qa(),Za(),ge(I),Ya()),e}var eo=.5,to=.3,no=.25,ro=4,io=.03,ao=4,oo=6;function so(e){return to+.7*K((e-eo)/.5)}function co({contactNormal:e,contactPoint:t,lift:n,rotation:r,width:i}){let a=V(bt(Ct({vector:q(r,{x:1,y:0,z:0}),normal:e})),i/2),o=z(t,V(e,n));return{left:z(o,a),right:B({left:o,right:a})}}function lo({lift:e,trail:t,wheel:n}){if(!n.isGrounded||n.slip<.5)return{segment:void 0,trail:void 0};let r=co({contactNormal:n.contactNormal,contactPoint:n.contactPoint,lift:e,rotation:n.rotation,width:n.width}),i=so(n.slip),a={alpha:0,contactPoint:n.contactPoint,edges:r};if(!t)return{segment:void 0,trail:a};let o=W(B({left:n.contactPoint,right:t.contactPoint}));return o>ro?{segment:void 0,trail:a}:o<no?{segment:void 0,trail:t}:{segment:{endAlpha:i,from:t.edges,startAlpha:t.alpha,to:r},trail:{alpha:i,contactPoint:n.contactPoint,edges:r}}}function uo(e){let t=new Uint16Array(e*oo);return w(e,e=>e).forEach(e=>{let n=e*ao;t.set([n,n+1,n+2,n+1,n+3,n+2],e*oo)}),{birthSeconds:new Float32Array(e).fill(-1/0),colors:new Float32Array(e*ao*4),edgeAlphas:new Float32Array(e*2),indices:t,maxSegments:e,nextSegment:0,normals:new Float32Array(e*ao*3).map((e,t)=>+(t%3==1)),positions:new Float32Array(e*ao*3)}}function fo({buffers:e,segment:t,timeSeconds:n}){let r=e.nextSegment;[t.from.left,t.from.right,t.to.left,t.to.right].forEach((t,n)=>{e.positions.set([t.x,t.y,t.z],(r*ao+n)*3)}),e.edgeAlphas.set([t.startAlpha,t.endAlpha],r*2),e.birthSeconds[r]=n,e.nextSegment=(r+1)%e.maxSegments}var po=[0,0,1,1];function mo({buffers:e,fadeSeconds:t,holdSeconds:n,timeSeconds:r}){e.birthSeconds.forEach((i,a)=>{if(!Number.isFinite(i))return;let o=1-K((r-i-n)/t);po.forEach((t,n)=>{let r=(a*ao+n)*4;e.colors[r]=io,e.colors[r+1]=io,e.colors[r+2]=io,e.colors[r+3]=(e.edgeAlphas[a*2+t]??0)*o})})}function ho(e){let t=q(e,{x:0,y:0,z:1});return Math.atan2(t.x,t.z)}function go({carry:e,dtSeconds:t,ratePerSecond:n}){let r=e+n*t,i=Math.floor(r);return{carry:r-i,count:i}}var _o=30;function vo({isGrounded:e,slip:t}){return e?_o*K((t-eo)/(1-eo)):0}var yo=3,bo=36,xo=4,So=6;function Co(e){return e.filter(e=>e.isCrash||e.speed>yo).toSorted((e,t)=>t.speed-e.speed).slice(0,So).map(e=>({count:e.isCrash?bo:xo,impact:e}))}function wo({areHeadlightsOn:e,brake:t,isReversing:n}){return{brake:.4+3.5*K(t),headlight:e?4:.15,reverse:n?3:0}}var To=6e3,Eo=45,Do=30,Oo=.03,ko=260,Ao=160,jo=160,Mo=1.6,No=1,Po=2;function Fo(){let e=globalThis.document.createElement(`canvas`);e.width=64,e.height=64;let t=e.getContext(`2d`);if(t){let e=t.createRadialGradient(32,32,0,32,32,32);e.addColorStop(0,`rgba(255,255,255,1)`),e.addColorStop(.5,`rgba(255,255,255,0.4)`),e.addColorStop(1,`rgba(255,255,255,0)`),t.fillStyle=e,t.fillRect(0,0,64,64)}return De.from(e)}function Io(){let e=globalThis.document.createElement(`canvas`);e.width=64,e.height=64;let t=e.getContext(`2d`);if(t){let e=t.createRadialGradient(32,32,0,32,32,32);e.addColorStop(0,`rgba(255,255,255,1)`),e.addColorStop(.3,`rgba(255,255,255,0.9)`),e.addColorStop(.6,`rgba(255,255,255,0.25)`),e.addColorStop(1,`rgba(255,255,255,0)`),t.fillStyle=e,t.fillRect(0,0,64,64)}return De.from(e)}function Lo(){let e=uo(To),t=new s({colors:e.colors,dynamic:!0,indices:e.indices,normals:e.normals,positions:e.positions}),n=new C({alphaMode:`blend`,baseColor:16777215,doubleSided:!0,roughness:1});return n.vertexColors=!0,{buffers:e,mesh:new b({geometry:t,material:n}),trails:ia(()=>void 0)}}function Ro(){let e=Fo(),t=Lo(),n=new he({alphaEnd:.3,blendMode:`add`,capacity:800,color:16777215,colorEnd:16765024,drag:.5,emitRate:0,gravity:9.81,life:[.3,.8],size:[.08,.14],sizeEnd:.02}),r=new he({alpha:.45,alphaEnd:0,capacity:300,color:13158600,drag:1.2,emitRate:0,gravity:-.4,life:[.8,1.6],size:[.5,.8],sizeEnd:2.2,texture:e}),i=Io(),a=new he({alpha:1,alphaEnd:.2,blendMode:`add`,capacity:400,color:13691135,colorEnd:6324479,drag:0,emitRate:0,gravity:0,life:[.04,.07],size:[.16,.2],sizeEnd:.06,texture:i}),o=new he({alpha:.9,alphaEnd:0,blendMode:`add`,capacity:600,color:16760912,colorEnd:12591104,drag:3,emitRate:0,gravity:-1,life:[.1,.2],size:[.18,.26],sizeEnd:.4,texture:i}),s=new he({alpha:.004,alphaEnd:0,capacity:2400,color:14737632,drag:1,emitRate:0,gravity:0,life:[.9,1.1],size:[.08,.1],sizeEnd:1.2,texture:e}),c=new N;return c.addChild(t.mesh,r,s,o,a,n),{carries:{exhaustSmoke:0,flameCore:0,flamePlume:0,tireSmoke:ia(()=>0)},exhaustSmoke:s,flameCore:a,flamePlume:o,root:c,skid:t,sparks:n,tireSmoke:r}}function zo(e){ra.forEach(t=>{e.skid.trails[t]=void 0})}function Bo(e,t){return z(e.position,q(e.rotation,t))}function $(e,t){return(e()-.5)*t}function Vo({dtSeconds:e,effects:t,model:n,view:r}){let i=q(r.rotation,{x:0,y:0,z:-1}),a=n.exhausts.map(e=>Bo(r,e));[{carry:`flameCore`,exitSpeed:14,spread:.4},{carry:`flamePlume`,exitSpeed:9,spread:1.6}].forEach(n=>{let o=go({carry:t.carries[n.carry],dtSeconds:e,ratePerSecond:r.boost.isBoosting?ko*a.length:0});if(t.carries[n.carry]=o.carry,!o.count||!a.length)return;let s=Math.max(1,Math.round(o.count/a.length));a.forEach(a=>{t[n.carry].spawn(s,{position(t){let r=t()*e*n.exitSpeed;return z(a,V(i,r))},velocity(e){return{x:r.velocity.x+i.x*n.exitSpeed+$(e,n.spread),y:r.velocity.y+i.y*n.exitSpeed+$(e,n.spread),z:r.velocity.z+i.z*n.exitSpeed+$(e,n.spread)}}})})})}function Ho({dtSeconds:e,effects:t,model:n,view:r}){let i=go({carry:t.carries.exhaustSmoke,dtSeconds:e,ratePerSecond:Ao+jo*r.engine.throttle});if(t.carries.exhaustSmoke=i.carry,!i.count||!n.exhausts.length)return;let a=q(r.rotation,{x:0,y:0,z:-1}),o=W(r.velocity);n.exhausts.forEach(n=>{t.exhaustSmoke.spawn(i.count,{life(e){return No*(.9+e()*.2)/(1+o*No/Po)},position(t){let i=t()*e;return z(Bo(r,n),V(r.velocity,-i),V(a,Mo*i))},velocity(e){return{x:a.x*Mo+$(e,.3),y:a.y*Mo+$(e,.3),z:a.z*Mo+$(e,.3)}}})})}function Uo({dtSeconds:e,effects:t,model:n,timeSeconds:r,view:i}){let a=t.skid.buffers.nextSegment;ra.forEach(n=>{let a=i.wheels[n],o=lo({lift:Oo,trail:t.skid.trails[n],wheel:a});t.skid.trails[n]=o.trail,o.segment&&fo({buffers:t.skid.buffers,segment:o.segment,timeSeconds:r});let s=go({carry:t.carries.tireSmoke[n],dtSeconds:e,ratePerSecond:vo(a)});t.carries.tireSmoke[n]=s.carry,s.count&&t.tireSmoke.spawn(s.count,{position:a.contactPoint,velocity(e){return{x:i.velocity.x*.3+$(e,1.5),y:.4+e()*.8,z:i.velocity.z*.3+$(e,1.5)}}})}),t.skid.buffers.nextSegment!==a&&t.skid.mesh.geometry.attributes.aPosition?.buffer.update(),mo({buffers:t.skid.buffers,fadeSeconds:Do,holdSeconds:Eo,timeSeconds:r}),t.skid.mesh.geometry.attributes.aColor?.buffer.update(),Vo({dtSeconds:e,effects:t,model:n,view:i}),Ho({dtSeconds:e,effects:t,model:n,view:i}),Co(i.impacts).forEach(({count:e,impact:n})=>{t.sparks.spawn(e,{position:n.position,velocity(e){let t=V(n.normal,2+e()*4);return{x:t.x+$(e,10),y:Math.max(0,t.y)+1+e()*5,z:t.z+$(e,10)}}})})}var Wo=10275052,Go=2*Math.max(F.x,F.z)+10,Ko=9,qo=3.5,Jo=1,Yo=4,Xo=Math.atan2(2.5,Ko),Zo={max:1.3-Xo,min:.05-Xo},Qo={milliseconds:100},$o={milliseconds:300},es=15;function ts(){return new ja({besideCarReach:1,besideCarShade:.35,underCarShade:.6,groundHeight:I.curbHeight+.05,radius:.5})}function ns(e){return{background:Wo,camera:new re({far:800,fov:vs,near:.3}),environment:{groundColor:7697781,intensity:.6,skyColor:11322590},fog:{color:Wo,far:1.6*Go,near:Go/2,type:`linear`},passes:[e,new Ne({edgeSharpness:2,edgeThreshold:.0625,edgeThresholdMin:.0312})],shadowFilter:`hard`,shadowQuality:`ultra`}}var rs={antialias:!1,autoDensity:!0,background:Wo,preference:`webgpu`,resolution:Math.min(globalThis.devicePixelRatio||1,2)};function is({canvas:e,depthShadow:t,view:n}){let r=new f({castShadow:!0,intensity:2.5,shadow:{cascades:4,maxDistance:500,lambda:.9}}),i=Ro();return r.rotation.set(-Math.PI/3,Math.PI/5,0),n.root.addChild(r,new ne({intensity:.2}),$a(),i.root),{carState:{chase:void 0,current:void 0,groundHeading:void 0,lastPosition:void 0,models:new Map,timeSeconds:0},cameraView:`chase`,depthShadow:t,effects:i,orbit:fe(e),view:n}}function as(e,t){let{emissive:n}=e;n&&n.strength!==t&&(n.strength=t)}function os({preset:e,scene:t}){let{carState:n}=t;n.current&&(n.current.model.group.visible=!1,n.current.model.headlights.forEach(e=>{e.visible=!1}));let r=n.models.get(e)??Ha(e);return n.models.has(e)||(n.models.set(e,r),t.view.root.addChild(r.group)),r.group.visible=!0,n.current={model:r,preset:e},zo(t.effects),r}var ss=6,cs=.7;function ls(e){let t=e.blinkSeconds/Jr.seconds*ss;return cs*(.5-.5*Math.cos(2*Math.PI*t))}function us({model:e,vehicleView:t}){let n=ls(t);e.materials.forEach(e=>{e.data.carFade=n}),e.body.position.set(t.position.x,t.position.y,t.position.z),e.body.quaternion.set(t.rotation.x,t.rotation.y,t.rotation.z,t.rotation.w),ra.forEach(n=>{let r=t.wheels[n],i=e.wheels[n];i.root.position.set(r.position.x,r.position.y,r.position.z),i.root.quaternion.set(r.rotation.x,r.rotation.y,r.rotation.z,r.rotation.w)})}function ds({model:e,vehicleView:t}){let n=wo(t.lights);as(e.lamps.brake,n.brake),as(e.lamps.headlight,n.headlight),as(e.lamps.reverse,n.reverse),e.headlights.forEach(e=>{e.visible=t.lights.areHeadlightsOn})}var fs=function(e){return e.Chase=`chase`,e.FarChase=`far-chase`,e.Roof=`roof`,e.Bumper=`bumper`,e}(fs||{}),ps=Ee(fs);function ms({chase:e,distance:t,height:n,orbit:r,vehicleView:i}){let a=e.heading+r.yaw,o=Math.atan2(n-Jo,t)+r.pitch,s=Math.hypot(t,n-Jo),c=s*Math.cos(o),l={x:i.position.x,y:e.height+Jo,z:i.position.z};return{position:{x:l.x-Math.sin(a)*c,y:l.y+s*Math.sin(o),z:l.z-Math.cos(a)*c},target:{x:l.x+Math.sin(a)*Yo,y:l.y,z:l.z+Math.cos(a)*Yo}}}function hs({mount:e,orbit:t,vehicleView:n}){let r=z(n.position,q(n.rotation,e));return{position:r,target:z(r,q(n.rotation,{x:Math.sin(t.yaw)*Math.cos(t.pitch),y:-Math.sin(t.pitch),z:Math.cos(t.yaw)*Math.cos(t.pitch)}))}}function gs(e){let t=X[e].bodyBoxes;return{bottom:Math.min(...t.map(e=>e.center.y-e.halfSize.y)),front:Math.max(...t.map(e=>e.center.z+e.halfSize.z)),top:Math.max(...t.map(e=>e.center.y+e.halfSize.y))}}var _s={"far-chase"(e){return ms({...e,distance:Ko,height:qo})},chase(e){return ms({...e,distance:5.5,height:2.2})},roof(e){return hs({...e,mount:{x:0,y:gs(e.vehicleView.preset).top+.4,z:0}})},bumper(e){let t=gs(e.vehicleView.preset);return hs({...e,mount:{x:0,y:t.bottom+.4,z:t.front+.1}})}},vs=60,ys={startSpeed:10,fullSpeed:50,extraDegrees:12},bs={startSpeed:45,fullSpeed:80,maxOffset:.012};function xs(e,{startSpeed:t,fullSpeed:n}){return Math.min(1,Math.max(0,(e-t)/(n-t)))}function Ss({scene:e,timeSeconds:t,...n}){let{position:r,target:i}=_s[e.cameraView](n),a=Math.hypot(n.vehicleView.velocity.x,n.vehicleView.velocity.z),o=xs(a,bs)*bs.maxOffset;e.view.camera.fov=vs+xs(a,ys)*ys.extraDegrees,e.view.camera.position.set(r.x+o*Math.sin(t*37)*Math.sin(t*11.3),r.y+o*Math.sin(t*43.7)*Math.sin(t*7.9),r.z+o*Math.sin(t*31.1)*Math.sin(t*13.7)),e.view.camera.lookAt(i),e.depthShadow.updateFrame({camera:e.view.camera,carPosition:n.vehicleView.position,carRotation:n.vehicleView.rotation,carBounds:na(X[n.vehicleView.preset].bodyBoxes),carFade:ls(n.vehicleView)})}function Cs({dtSeconds:e,scene:t,vehicleView:n}){let{carState:r}=t,i=r.current?.preset===n.preset?r.current.model:os({preset:n.preset,scene:t});r.timeSeconds+=e,us({model:i,vehicleView:n}),ds({model:i,vehicleView:n});let a=!!r.lastPosition&&W(B({left:n.position,right:r.lastPosition}))>es;a&&zo(t.effects),r.lastPosition=n.position,Uo({dtSeconds:_e(A({seconds:e},{milliseconds:!0}).milliseconds),effects:t.effects,model:i,timeSeconds:r.timeSeconds,view:n});let o=n.groundedWheelCount||r.groundHeading==null||a?ho(n.rotation):r.groundHeading;r.groundHeading=o;let s=!r.chase||a?{climbRate:0,heading:o,height:n.position.y,turnRate:0}:r.chase,c=s.climbRate+(n.velocity.y-s.climbRate)*(1-Math.exp(-e/A(Qo,{seconds:!0}).seconds)),l=s.height+c*e;r.chase={...ce({bodyHeight:n.position.y,car:{heading:o},chase:s,dtSeconds:e}),climbRate:c,height:n.position.y+(l-n.position.y)*Math.exp(-e/A($o,{seconds:!0}).seconds)},Ss({chase:r.chase,orbit:t.orbit,scene:t,timeSeconds:performance.now()/1e3,vehicleView:n})}function ws(e){let t={scene:void 0};return k({modName:`city-scene`,cleanup(){t.scene?.orbit.destroy(),t.scene=void 0},execute({msSinceLastExecute:n,state:r}){let i=r.graphics3d?.view,a=r.pixi?.canvas;if(!t.scene){if(!i||!a)return;t.scene=is({canvas:a,depthShadow:e,view:i})}let o=A({milliseconds:n},{seconds:!0}).seconds;u({activeBinding:r.activeBindings?.[x.One]?.[P.CycleCamera]})&&(t.scene.cameraView=ps[(ps.indexOf(t.scene.cameraView)+1)%ps.length]??`chase`,t.scene.orbit.yaw=0,t.scene.orbit.pitch=0,t.scene.orbit.pendingDrag={x:0,y:0}),oe({dtSeconds:o,lookStick:v({activeBindings:r.activeBindings?.[x.One],bindingNames:{down:te.LookDown,left:te.LookLeft,right:te.LookRight,up:te.LookUp}}),orbit:t.scene.orbit,pitchRange:Zo}),r.vehicleView&&Cs({dtSeconds:o,scene:t.scene,vehicleView:r.vehicleView})}})}function Ts(e){return me(e,{max:1,min:0})}function Es({from:e,to:t,amount:n}){return e+(t-e)*n}var Ds=function(e){return e.Gas=`gas`,e}({}),Os={[on.Sedan]:{maxRate:1.5,minRate:.5,recording:`gas`}},ks=.99,As=11,js={closed:1400,open:16e3};function Ms({view:e,timeSeconds:t}){let n=Os[e.preset],r=Ts(e.engine.pitch),i=Ts(e.engine.throttle),a=r>=ks&&Math.sin(t*2*Math.PI*As)<0;return{filterFrequency:js.closed*(js.open/js.closed)**i,gain:(.3+.7*r)*Es({amount:i,from:.6,to:1})*(a?.4:1),playbackRate:Es({amount:r,from:n.minRate,to:n.maxRate})*(a?.96:1)}}var Ns=.5;function Ps({view:e}){let t={gain:0,playbackRate:1},n=Ce(e.wheels).filter(e=>e.isGrounded).reduce((e,t)=>e==null||t.slip>e.slip?t:e,void 0);if(!n)return t;let r=Ts((n.slip-Ns)/5.5);return r?{gain:r*Ts(e.groundedWheelCount/ve(e.wheels).length),playbackRate:.75+r*.4}:t}var Fs=45;function Is({view:e}){let t=Ts(Math.hypot(e.velocity.x,e.velocity.y,e.velocity.z)/Fs);return{filterFrequency:300+t*900,gain:t**3*.04}}var Ls=function(e){return e.Crash=`crash`,e.Scrape=`scrape`,e.ShiftBlip=`shift-blip`,e.BoostStart=`boost-start`,e.BoostEnd=`boost-end`,e}({}),Rs={crash:{noise:{duration:{milliseconds:650},endHz:180,filterType:`lowpass`,peakGain:1,q:.8,startHz:2600},tone:{duration:{milliseconds:350},endHz:38,peakGain:1,startHz:110,type:`sine`}},scrape:{noise:{duration:{milliseconds:220},endHz:1800,filterType:`bandpass`,peakGain:.5,q:2.5,startHz:2800}},"shift-blip":{noise:{duration:{milliseconds:110},endHz:600,filterType:`bandpass`,peakGain:.12,q:1.5,startHz:1800}},"boost-start":{noise:{duration:{milliseconds:600},endHz:2600,filterType:`bandpass`,peakGain:.7,q:1.2,startHz:300}},"boost-end":{noise:{duration:{milliseconds:380},endHz:300,filterType:`bandpass`,peakGain:.45,q:1.2,startHz:1800}}};function zs(e){return{isBoosting:e.boost.isBoosting,isShifting:e.engine.isShifting}}function Bs({previous:e,view:t}){let n=zs(t),r=t.impacts.map(e=>({sound:e.isCrash?`crash`:`scrape`,volume:Ts(e.speed*.1)}));return e?{oneShots:[...[...n.isShifting&&!e.isShifting?[`shift-blip`]:[],...n.isBoosting&&!e.isBoosting?[`boost-start`]:[],...!n.isBoosting&&e.isBoosting?[`boost-end`]:[]].map(e=>({sound:e,volume:1})),...r],snapshot:n}:{oneShots:r,snapshot:n}}var Vs=A({milliseconds:40},{seconds:!0}).seconds,Hs=.45,Us={milliseconds:150},Ws={milliseconds:5},Gs=new URL(`/driving-experiments/assets/tire-screech-BXJ69sgL.mp3`,``+import.meta.url),Ks={[Ds.Gas]:new URL(`/driving-experiments/assets/engine-B-YV-PF6.mp3`,``+import.meta.url)},qs={crossfade:{milliseconds:300},end:{milliseconds:500},start:{milliseconds:600}},Js={crossfade:{milliseconds:150},end:{milliseconds:50},start:{milliseconds:50}},Ys=.25,Xs=.1,Zs=.5,Qs=1e-4;function $s(e){let t=e.createBuffer(1,e.sampleRate,e.sampleRate);return t.copyToChannel(Float32Array.from(w(t.length,()=>Math.random()*2-1)),0),t}function ec({context:e,noise:t,destination:n}){let r=e.createBufferSource();r.buffer=t,r.loop=!0,r.connect(n),r.start()}function tc(e,t){return Math.round(A(t,{seconds:!0}).seconds*e.sampleRate)}function nc({context:e,recording:t,trims:n}){let r=t.getChannelData(0),i=tc(e,n.start),a=t.length-tc(e,n.end),o=tc(e,n.crossfade),s=e.createBuffer(1,a-i-o,e.sampleRate);return s.copyToChannel(Float32Array.from(w(s.length,e=>{let t=r[i+e]??0;if(e>=o)return t;let n=e/o;return t*Math.sqrt(n)+(r[a-o+e]??0)*Math.sqrt(1-n)})),0),s}function rc({context:e,destination:t}){let n=e.createGain();return n.gain.value=0,n.connect(t),{gain:n,source:void 0}}async function ic({context:e,loop:t,trims:n,url:r}){let i=await fetch(r),a=await e.decodeAudioData(await i.arrayBuffer()),o=e.createBufferSource();o.buffer=nc({context:e,recording:a,trims:n}),o.loop=!0,o.connect(t.gain),o.start(),t.source=o}async function ac(e){await Promise.all([ic({context:e.context,loop:e.screechLoop,trims:qs,url:Gs}),...Ee(Ds).map(async t=>{await ic({context:e.context,loop:e.engineLoops[t],trims:Js,url:Ks[t]})})])}function oc(){let e=new AudioContext,t=$s(e),n=e.createGain();n.gain.value=.3,n.connect(e.destination);let r=e.createGain();r.connect(n);let i=e.createBiquadFilter();i.type=`lowpass`,i.connect(r);let a=rc({context:e,destination:n}),o=j(Ks,()=>rc({context:e,destination:i})),s=e.createGain();s.gain.value=0;let c=e.createBiquadFilter();c.type=`lowpass`,c.connect(s).connect(n),ec({context:e,destination:c,noise:t});let l=e.createGain();l.gain.value=0;let u=e.createBiquadFilter();return u.type=`lowpass`,u.frequency.value=900,u.connect(l).connect(n),ec({context:e,destination:u,noise:t}),{boostGain:l,context:e,engineDip:r,engineFilter:i,engineLoops:o,master:n,noise:t,screechLoop:a,windFilter:c,windGain:s}}function sc({sound:e,event:t}){if(!t.volume)return;let{context:n}=e,r=n.currentTime,i=Rs[t.sound],a=A(Ws,{seconds:!0}).seconds;function o(i,o){let s=n.createGain(),c=A(o,{seconds:!0}).seconds;return s.gain.setValueAtTime(0,r),s.gain.linearRampToValueAtTime(i*t.volume,r+a),s.gain.exponentialRampToValueAtTime(Qs,r+c),s.connect(e.master),{durationSeconds:c,gain:s}}if(i.noise){let t=o(i.noise.peakGain,i.noise.duration),a=n.createBiquadFilter();a.type=i.noise.filterType,a.Q.value=i.noise.q,a.frequency.setValueAtTime(i.noise.startHz,r),a.frequency.exponentialRampToValueAtTime(i.noise.endHz,r+t.durationSeconds);let s=n.createBufferSource();s.buffer=e.noise,s.connect(a).connect(t.gain),s.start(r),s.stop(r+t.durationSeconds)}if(i.tone){let e=o(i.tone.peakGain,i.tone.duration),t=n.createOscillator();t.type=i.tone.type,t.frequency.setValueAtTime(i.tone.startHz,r),t.frequency.exponentialRampToValueAtTime(i.tone.endHz,r+e.durationSeconds),t.connect(e.gain),t.start(r),t.stop(r+e.durationSeconds)}}function cc(){let e={previous:void 0,sound:void 0};return k({modName:`city-sound`,async cleanup(){await e.sound?.context.close(),e.sound=void 0,e.previous=void 0},execute({state:t}){let{vehicleView:n}=t;if(!n)return;if(!e.sound){if(!navigator.userActivation.hasBeenActive)return;e.sound=oc(),ac(e.sound)}let r=e.sound;r.context.state===`suspended`&&r.context.resume();let i=r.context.currentTime,a=Ms({timeSeconds:i,view:n});r.engineFilter.frequency.setTargetAtTime(a.filterFrequency,i,Vs);let o=r.engineLoops[Os[n.preset].recording];o.source?.playbackRate.setTargetAtTime(a.playbackRate,i,Vs),o.gain.gain.setTargetAtTime(a.gain,i,Vs);let s=Ps({view:n}),c=r.screechLoop.gain.gain,l=s.gain*.8;c.setTargetAtTime(l,i,l>c.value?Ys:Xs),s.gain&&r.screechLoop.source?.playbackRate.setTargetAtTime(s.playbackRate,i,Zs);let u=Is({view:n});r.windFilter.frequency.setTargetAtTime(u.filterFrequency,i,Vs),r.windGain.gain.setTargetAtTime(u.gain,i,Vs),r.boostGain.gain.setTargetAtTime(n.boost.isBoosting?.35:0,i,Vs);let d=Bs({previous:e.previous,view:n});e.previous=d.snapshot,d.oneShots.forEach(e=>{sc({event:e,sound:r})}),d.oneShots.some(e=>e.sound===Ls.ShiftBlip)&&(r.engineDip.gain.cancelScheduledValues(i),r.engineDip.gain.setValueAtTime(Hs,i),r.engineDip.gain.linearRampToValueAtTime(1,i+A(Us,{seconds:!0}).seconds))}})}var lc=Br({...Qe,preset:on.Sedan}),uc=we()({tagName:`driving-city-blocks-game`,styles:Se`
        :host {
            display: block;
            height: 100%;
            overflow: hidden;
            position: relative;
            width: 100%;
        }

        ${T} {
            display: block;
            height: 100%;
            padding: 0;
            position: relative;
            width: 100%;
        }

        .controls {
            border-collapse: collapse;
            bottom: 8px;
            color: white;
            font-family: sans-serif;
            font-size: 11px;
            pointer-events: none;
            position: absolute;
            right: 8px;
            text-shadow: 0 0 4px black;
            z-index: 1;

            & th,
            & td {
                padding: 1px 6px;
                text-align: left;
            }

            & th {
                opacity: 0.7;
            }
        }
    `,state(){let e=ts();return{engine:new ae({initState:{bindingAssignments:l({gamepadInputs:{...y,...Fe},keyboardKeys:{...E,...Pe}}),isManualShifting:!1,vehicle:lc,vehicleInputs:lc.lastInputs,vehicleView:di(lc)},mods:[_(),ee(),r({extraCanvasWrapperStyles:`z-index: auto;`,pixiOptions:rs}),t({viewOptions:ns(e)}),a(),Ti(),Ei(),yi,ws(e),zi(),cc(),ea()]})}},render({state:e}){return xe`
            <${T.assign({engine:e.engine})}></${T}>
            <table class="controls">
                <tr>
                    <th></th>
                    <th>Keyboard</th>
                    <th>Gamepad</th>
                </tr>
                ${Ie.map(e=>xe`
                        <tr>
                            <td>${e.action}</td>
                            <td>${e.keyboard}</td>
                            <td>${e.gamepad}</td>
                        </tr>
                    `)}
            </table>
        `}});export{uc as CityBlocksGame};