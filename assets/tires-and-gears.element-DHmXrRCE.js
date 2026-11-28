import{A as e,D as t,E as n,F as r,I as i,L as a,M as o,O as s,P as c,R as l,a as u,ct as d,et as f,g as p,it as m,j as h,k as g,m as _,nt as v,o as y,s as ee,st as b,w as te}from"./ParticleSystem3D-TR7LMQWS.js";import{t as ne}from"./scene.mod-Ko6FVqWM.js";import{Dt as re,W as x,et as S,h as C,n as w,p as T,s as ie,st as E,t as ae,zt as oe}from"./define-driving-element-CQgsggnb.js";var D=oe(function(e){return e.Reverse=`R`,e.Neutral=`N`,e.First=`1`,e.Second=`2`,e.Third=`3`,e.Fourth=`4`,e.Fifth=`5`,e.Sixth=`6`,e}({})),se={R:-3.3,N:0,1:2.8,2:2.2,3:1.55,4:1.2,5:1,6:.82},ce=function(e){return e.Up=`up`,e.Down=`down`,e}({}),le={up:1,down:-1},ue=3.9,de=.85,O=900,fe=7e3,pe=7200,me=2700,he=320,ge=20,_e=.15,ve=3,ye=300,be={milliseconds:200},xe={milliseconds:250},Se=.5,Ce=2,k={upshift:{noThrottle:2800,fullThrottle:6600},downshift:{noThrottle:1400,fullThrottle:3e3}},A=[{rpm:1e3,torque:140},{rpm:2500,torque:175},{rpm:4500,torque:200},{rpm:6e3,torque:185},{rpm:7e3,torque:155}],we={gear:`1`,isAutomatic:!0,rpm:O,shiftSecondsLeft:0};function j(e){let t=A.find(t=>t.rpm>=e),n=A.findLast(t=>t.rpm<=e);return!t||!n||t===n?(t??n)?.torque??0:n.torque+(t.torque-n.torque)*(e-n.rpm)/(t.rpm-n.rpm)}function M(e){return 10+25*e/fe}var N=O*M(O)/(j(O)+M(O));function P({rpm:e,throttle:t}){if(e>=pe)return-M(e);let n=N+t**ve*(pe-N);return Math.min(1,n/Math.max(e,N))*(j(e)+M(e))-M(e)}function F(e){return Math.min(he,j(me)*(Math.max(0,e-O)/1800)**2)}function I({dtSeconds:e,load:t,rpm:n,throttle:r}){return n+(P({rpm:n,throttle:r})-t)/_e*e*60/(2*Math.PI)}function L({from:e,to:t,amount:n}){return e+(t-e)*n}function R({gear:e,wheelSpeed:t}){return t/p*se[e]*ue*60/(2*Math.PI)}function z({drivetrain:e,gear:t,shift:n}){return{...e,gear:t,shiftSecondsLeft:re(n,{seconds:!0}).seconds}}function B({direction:e,drivetrain:t,forwardSpeed:n}){let r=D[D.indexOf(t.gear)+le[e]],i={...t,isAutomatic:!1};return!r||r===`R`&&Math.abs(n)>Ce?i:z({drivetrain:i,gear:r,shift:be})}function Te(e){return{...e,gear:!e.isAutomatic&&e.gear===`N`?`1`:e.gear,isAutomatic:!e.isAutomatic}}function Ee({controls:e,drivetrain:t,forwardSpeed:n}){let r=Math.abs(n)<Se;if(t.gear===`R`)return r&&e.throttle>0&&!e.brake?`1`:void 0;if(r&&e.brake>0&&!e.throttle)return`R`;let i=D.indexOf(t.gear),a=D.indexOf(`1`),o=R({gear:t.gear,wheelSpeed:n}),s=L({amount:e.throttle,from:k.upshift.noThrottle,to:k.upshift.fullThrottle}),c=L({amount:e.throttle,from:k.downshift.noThrottle,to:k.downshift.fullThrottle});if(!(i<a)){if(e.throttle>0&&o>s)return D[i+1];if(o<c&&i>a)return D[i-1]}}function De({controls:e,drivetrain:t,forwardSpeed:n}){if(!t.isAutomatic||t.shiftSecondsLeft>0)return t;let r=Ee({controls:e,drivetrain:t,forwardSpeed:n});return r?z({drivetrain:t,gear:r,shift:xe}):t}function Oe({controls:e,drivetrain:t}){return t.isAutomatic&&t.gear===`R`?{brake:e.throttle,throttle:e.brake}:{brake:e.brake,throttle:e.throttle}}function ke({drivetrain:e,dtSeconds:t,throttle:n,wheelSpeed:r}){let i=Math.max(0,e.shiftSecondsLeft-t),a=se[e.gear],o=R({gear:e.gear,wheelSpeed:r});if(!a||i>0)return{driveForce:0,drivetrain:{...e,rpm:I({dtSeconds:t,load:0,rpm:e.rpm,throttle:e.isAutomatic&&a?b((o-e.rpm)/ye,{max:1,min:0}):n}),shiftSecondsLeft:i}};let s=P({rpm:o,throttle:n}),c=Math.abs(e.rpm-o)<ge&&Math.abs(s)<=F(o),l=Math.sign(e.rpm-o),u=c?s:l*F(e.rpm),d=I({dtSeconds:t,load:u,rpm:e.rpm,throttle:n});return{driveForce:u*a*ue*de/p,drivetrain:{...e,rpm:c||Math.sign(d-o)!==l?o:d,shiftSecondsLeft:i}}}var V=function(e){return e.ShiftUp=`shift-up`,e.ShiftDown=`shift-down`,e.ToggleAutomatic=`toggle-automatic`,e}({}),Ae={"shift-up":[`KeyE`],"shift-down":[`KeyQ`],"toggle-automatic":[`KeyT`]},je={"shift-up":[{direction:i.Positive,inputName:a.R1}],"shift-down":[{direction:i.Positive,inputName:a.L1}],"toggle-automatic":[{direction:i.Positive,inputName:a.FaceAlt2}]},Me=[t,`Q / E / L1 / R1: shift`,`T / gamepad Y: automatic or manual`].join(` · `),Ne=1,Pe=3e3,Fe=.2,Ie=.5,H={stiffness:10,shape:1.9,curvature:.97},Le=4,Re=.4;function U(e){return(Ne-Fe*(e-Pe)/Pe)*e}function W(e){let t=H.stiffness*e;return Math.sin(H.shape*Math.atan(t-H.curvature*(t-Math.atan(t))))}var ze=d(500,e=>e/1e3).reduce((e,t)=>W(t)>W(e)?t:e,0);function Be({brakeForce:e,driveForce:t,lateralSpeed:n,load:r,lockAmount:i,longitudinalSpeed:a}){let o=U(r),s=t-e*Math.tanh(a/Re),c=Math.max(0,Math.abs(s)/o-1),l=o*(1-.09999999999999998*Math.min(1,c/Ie)),u=-o*W(Math.atan2(n,Math.max(Math.abs(a),Le))),d=Math.min(1,l/Math.max(Math.hypot(s,u),1e-6)),f=s*d,p=u*d,m=Math.max(Math.hypot(a,n),Re),h=f+(-.8*o*(a/m)-f)*i,g=p+(-.8*o*(n/m)-p)*i;return{gripUsage:o>0?Math.hypot(h,g)/o:0,lateral:g,longitudinal:h}}var G=9.81,K=1200,Ve=2e3,He=1.6,Ue=.5,We=.95,Ge=.42,Ke=180,qe=.5,Je=.6,Ye=1,Xe=3,Ze={milliseconds:80},Qe=.005,$e=240,et=50,q={front:{brakeShare:.8,driveShare:0,forwardOffset:1.2,handbrakeShare:0,lateralLoadTransferShare:.75,steerShare:1},rear:{brakeShare:.2,driveShare:1,forwardOffset:-1.4,handbrakeShare:1,lateralLoadTransferShare:.25,steerShare:0}},J=q.front.forwardOffset-q.rear.forwardOffset,tt={left:-1.6/2,right:He/2},Y={[_.FrontLeft]:{axle:`front`,side:`left`},[_.FrontRight]:{axle:`front`,side:`right`},[_.RearLeft]:{axle:`rear`,side:`left`},[_.RearRight]:{axle:`rear`,side:`right`}};function X(e){return{forward:q[Y[e].axle].forwardOffset,right:tt[Y[e].side]}}function nt({loadAcceleration:e,position:t}){let n=q[Y[t].axle],r=X(t),i=K*G*(J-Math.abs(n.forwardOffset))/J/2,a=-Math.sign(r.forward)*K*e.forward*Ue/J/2,o=-Math.sign(r.right)*n.lateralLoadTransferShare*K*e.right*Ue/He;return Math.max(et,i+a+o)}var rt={forward:0,right:0},Z={drivetrain:we,heading:0,lateralSpeed:0,loadAcceleration:rt,speed:0,steerAngle:0,tires:x(Y,e=>({gripUsage:0,load:nt({loadAcceleration:rt,position:e})})),x:0,yawRate:0,z:0};function it({controls:e,dtSeconds:t,vehicle:n}){let r=Oe({controls:e,drivetrain:n.drivetrain}),i=ke({drivetrain:n.drivetrain,dtSeconds:t,throttle:r.throttle,wheelSpeed:n.speed}),a=x(Y,e=>nt({loadAcceleration:n.loadAcceleration,position:e})),o=x(q,e=>Math.min(...S(Y).filter(([,t])=>t.axle===e).map(([e])=>U(a[e])))),s=x(Y,(t,s)=>{let c=q[s.axle],l=X(t),u=a[t],d=n.speed-n.yawRate*l.right,f=n.lateralSpeed+n.yawRate*l.forward,p=n.steerAngle*c.steerShare,m=Math.cos(p),h=Math.sin(p),g=Be({brakeForce:Math.min(r.brake*We*K*G*c.brakeShare/2,U(u)),driveForce:b(i.driveForce*c.driveShare/2,{max:o[s.axle],min:-o[s.axle]}),lateralSpeed:-d*h+f*m,load:u,lockAmount:e.handbrake*c.handbrakeShare,longitudinalSpeed:d*m+f*h}),_=g.longitudinal*m-g.lateral*h,v=g.longitudinal*h+g.lateral*m;return{forward:_,gripUsage:g.gripUsage,load:u,right:v,torque:l.forward*v-l.right*_}}),c=E(s).reduce((e,t)=>({forward:e.forward+t.forward,right:e.right+t.right,torque:e.torque+t.torque}),{forward:0,right:0,torque:0}),l=Math.hypot(n.speed,n.lateralSpeed),u={forward:(c.forward-Ge*l*n.speed-Ke*Math.tanh(n.speed/qe))/K,right:(c.right-Ge*l*n.lateralSpeed)/K},d=n.yawRate+c.torque/Ve*t,f=n.speed+(u.forward+d*n.lateralSpeed)*t,p=n.lateralSpeed+(u.right-d*n.speed)*t,m=n.heading-d*t,h=1-Math.exp(-t/re(Ze,{seconds:!0}).seconds);return{...n,drivetrain:i.drivetrain,heading:m,lateralSpeed:p,loadAcceleration:{forward:n.loadAcceleration.forward+(u.forward-n.loadAcceleration.forward)*h,right:n.loadAcceleration.right+(u.right-n.loadAcceleration.right)*h},speed:f,tires:x(s,(e,t)=>({gripUsage:t.gripUsage,load:t.load})),x:n.x+(Math.sin(m)*f-Math.cos(m)*p)*t,yawRate:d,z:n.z+(Math.cos(m)*f+Math.sin(m)*p)*t}}function at({controls:e,dtSeconds:t,vehicle:n}){let r=Math.atan2(n.lateralSpeed+n.yawRate*q.front.forwardOffset,Math.max(Math.abs(n.speed),Ye)),i=ze+J*G/Math.max(Math.hypot(n.speed,n.lateralSpeed),Ye)**2,a=Math.min(Je,Math.max(i,Math.sign(e.steer)*r+ze)),o=e.steer*a,s=Xe*t,c=Math.max(1,Math.ceil(t*$e));return d(c,()=>void 0).reduce(n=>it({controls:e,dtSeconds:t/c,vehicle:n}),{...n,drivetrain:De({controls:e,drivetrain:n.drivetrain,forwardSpeed:n.speed}),steerAngle:n.steerAngle+b(o-n.steerAngle,{max:s,min:-s})})}function Q(e){return{pitch:-e.loadAcceleration.forward*Qe,roll:-e.loadAcceleration.right*Qe}}var ot={[V.ShiftUp]({drivetrain:e,forwardSpeed:t}){return B({direction:ce.Up,drivetrain:e,forwardSpeed:t})},[V.ShiftDown]({drivetrain:e,forwardSpeed:t}){return B({direction:ce.Down,drivetrain:e,forwardSpeed:t})},[V.ToggleAutomatic]({drivetrain:e}){return Te(e)}};function st(){return v({modName:`tires-and-gears-drive`,execute({msSinceLastExecute:t,state:n}){if(!n.car)return;let i=n.activeBindings?.[l.One],a=n.car,o=h(i);n.carControls={...o,steer:e({activeBindings:i,steer:o.steer})?o.steer:Math.sign(o.steer)*o.steer**2},n.car=at({controls:n.carControls,dtSeconds:te(t),vehicle:{...a,drivetrain:oe(V).reduce((e,t)=>r({activeBinding:i?.[t]})?ot[t]({drivetrain:e,forwardSpeed:a.speed}):e,a.drivetrain)}}),n.carBodyLean=Q(n.car)}})}var ct=240,lt=8e3,ut=3.6,dt=ee({max:ct,tickStep:20,unit:`km/h`}),ft=ee({labelDivisor:1e3,max:lt,redlineStart:fe,tickStep:500,unit:`×1000 rpm`}),$=15,pt=5,mt=E(Z.tires).reduce((e,t)=>e+t.load,0)/E(Z.tires).length;function ht(e){let t=[{color:`#ff4030`,label:`B`,value:e.brake},{color:`#30d050`,label:`T`,value:e.throttle}];return w`
        <svg viewBox="0 0 34 80" width="34" font-family="sans-serif">
            ${t.map((e,t)=>{let n=2+t*16,r=60*b(e.value,{max:1,min:0});return C`
                    <rect x=${n} y="4" width="12" height=${60} fill="rgba(0, 0, 0, 0.55)" stroke="white" stroke-width="1"></rect>
                    <rect x=${n} y=${64-r} width="12" height=${r} fill=${e.color}></rect>
                    <text x=${n+6} y="76" fill="white" font-size="8" text-anchor="middle">${e.label}</text>
                `})}
        </svg>
    `}function gt(e){return w`
        <svg viewBox="-30 -40 60 80" width="72" font-family="sans-serif">
            <rect
                x="-10"
                y="-30"
                width="20"
                height="60"
                rx="5"
                fill="rgba(0, 0, 0, 0.55)"
                stroke="white"
                stroke-width="1"
            ></rect>
            ${S(e).map(([e,t])=>{let n=X(e);return C`
                    <circle
                        cx=${n.right*$}
                        cy=${-n.forward*$}
                        r=${pt*Math.sqrt(t.load/mt)}
                        fill="hsl(${120*(1-Math.min(t.gripUsage,1))} 80% 50%)"
                        stroke="black"
                        stroke-width="0.5"
                    ></circle>
                `})}
        </svg>
    `}function _t(){return v({modName:`tires-and-gears-gauges`,execute({state:e}){if(e.car)return w`
                <div
                    style=${ie`
                        align-items: flex-end;
                        bottom: 16px;
                        display: flex;
                        gap: 8px;
                        left: 16px;
                        pointer-events: none;
                        position: absolute;
                    `}
                >
                    ${y({extras:e.carControls?.handbrake?u:T,face:dt,value:Math.hypot(e.car.speed,e.car.lateralSpeed)*ut})}
                    ${y({extras:C`
                            <text y="38" fill="white" font-size="13" font-weight="bold" text-anchor="middle">
                                ${e.car.drivetrain.gear}
                            </text>
                            <text x="11" y="38" fill="white" font-size="6" text-anchor="start">
                                ${e.car.drivetrain.isAutomatic?`A`:`M`}
                            </text>
                        `,face:ft,value:e.car.drivetrain.rpm})}
                    ${gt(e.car.tires)}
                    ${e.carControls?ht(e.carControls):T}
                </div>
            `}})}var vt={controlPoints:[{x:0,z:0},{x:0,z:50},{x:-15,z:95},{x:-55,z:115},{x:-100,z:100},{x:-110,z:60},{x:-85,z:30},{x:-75,z:0},{x:-95,z:-30},{x:-135,z:-50},{x:-150,z:-90},{x:-120,z:-125},{x:-70,z:-125},{x:-30,z:-110},{x:-5,z:-85},{x:0,z:-50}],width:12},yt=ae()({tagName:`driving-tires-and-gears-game`,styles:ie`
        :host {
            display: block;
            height: 100%;
            overflow: hidden;
            position: relative;
            width: 100%;
        }

        ${m} {
            display: block;
            height: 100%;
            padding: 0;
            position: relative;
            width: 100%;
        }

        .controls {
            top: 8px;
            color: white;
            font-family: sans-serif;
            pointer-events: none;
            position: absolute;
            right: 8px;
            text-shadow: 0 0 4px black;
            z-index: 1;
        }
    `,state(){return{engine:new f({initState:{bindingAssignments:n({gamepadInputs:{...s,...je},keyboardKeys:{...g,...Ae}}),car:Z,carBodyLean:Q(Z)},mods:[o(),c(),st(),ne({track:vt}),_t()]})}},render({state:e}){return w`
            <${m.assign({engine:e.engine})}></${m}>
            <div class="controls">${Me}</div>
        `}});export{yt as TiresAndGearsGame};