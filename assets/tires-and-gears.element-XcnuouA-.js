import{A as e,B as t,D as n,E as r,I as i,M as a,O as o,_t as s,a as c,ft as l,g as u,j as d,k as f,m as p,mt as m,o as h,s as g,ut as _,vt as v,w as y,z as b}from"./ParticleSystem3D-nrIFiLAk.js";import{t as ee}from"./scene.mod-C4l-ioIA.js";import{It as te,U as x,Z as S,h as C,it as w,n as T,p as E,s as D,t as ne,wt as O}from"./define-driving-element-BG0TMl1-.js";import{t as re}from"./player-bindings-CbFP50DV.js";var k=te(function(e){return e.Reverse=`R`,e.Neutral=`N`,e.First=`1`,e.Second=`2`,e.Third=`3`,e.Fourth=`4`,e.Fifth=`5`,e.Sixth=`6`,e}({})),ie={R:-3.3,N:0,1:2.8,2:2.2,3:1.55,4:1.2,5:1,6:.82},ae=function(e){return e.Up=`up`,e.Down=`down`,e}({}),oe={up:1,down:-1},se=3.9,ce=.85,A=900,le=7e3,ue=7200,de=2700,fe=320,pe=20,me=.15,he=3,ge=300,_e={milliseconds:200},ve={milliseconds:250},ye=.5,be=2,j={upshift:{noThrottle:2800,fullThrottle:6600},downshift:{noThrottle:1400,fullThrottle:3e3}},M=[{rpm:1e3,torque:140},{rpm:2500,torque:175},{rpm:4500,torque:200},{rpm:6e3,torque:185},{rpm:7e3,torque:155}],xe={gear:`1`,isAutomatic:!0,rpm:A,shiftSecondsLeft:0};function N(e){let t=M.find(t=>t.rpm>=e),n=M.findLast(t=>t.rpm<=e);return!t||!n||t===n?(t??n)?.torque??0:n.torque+(t.torque-n.torque)*(e-n.rpm)/(t.rpm-n.rpm)}function P(e){return 10+25*e/le}var F=A*P(A)/(N(A)+P(A));function I({rpm:e,throttle:t}){if(e>=ue)return-P(e);let n=F+t**he*(ue-F);return Math.min(1,n/Math.max(e,F))*(N(e)+P(e))-P(e)}function L(e){return Math.min(fe,N(de)*(Math.max(0,e-A)/1800)**2)}function R({dtSeconds:e,load:t,rpm:n,throttle:r}){return n+(I({rpm:n,throttle:r})-t)/me*e*60/(2*Math.PI)}function z({from:e,to:t,amount:n}){return e+(t-e)*n}function B({gear:e,wheelSpeed:t}){return t/u*ie[e]*se*60/(2*Math.PI)}function V({drivetrain:e,gear:t,shift:n}){return{...e,gear:t,shiftSecondsLeft:O(n,{seconds:!0}).seconds}}function Se({direction:e,drivetrain:t,forwardSpeed:n}){let r=k[k.indexOf(t.gear)+oe[e]],i={...t,isAutomatic:!1};return!r||r===`R`&&Math.abs(n)>be?i:V({drivetrain:i,gear:r,shift:_e})}function Ce(e){return{...e,gear:!e.isAutomatic&&e.gear===`N`?`1`:e.gear,isAutomatic:!e.isAutomatic}}function we({controls:e,drivetrain:t,forwardSpeed:n}){let r=Math.abs(n)<ye;if(t.gear===`R`)return r&&e.throttle>0&&!e.brake?`1`:void 0;if(r&&e.brake>0&&!e.throttle)return`R`;let i=k.indexOf(t.gear),a=k.indexOf(`1`),o=B({gear:t.gear,wheelSpeed:n}),s=z({amount:e.throttle,from:j.upshift.noThrottle,to:j.upshift.fullThrottle}),c=z({amount:e.throttle,from:j.downshift.noThrottle,to:j.downshift.fullThrottle});if(!(i<a)){if(e.throttle>0&&o>s)return k[i+1];if(o<c&&i>a)return k[i-1]}}function Te({controls:e,drivetrain:t,forwardSpeed:n}){if(!t.isAutomatic||t.shiftSecondsLeft>0)return t;let r=we({controls:e,drivetrain:t,forwardSpeed:n});return r?V({drivetrain:t,gear:r,shift:ve}):t}function Ee({controls:e,drivetrain:t}){return t.isAutomatic&&t.gear===`R`?{brake:e.throttle,throttle:e.brake}:{brake:e.brake,throttle:e.throttle}}function De({drivetrain:e,dtSeconds:t,throttle:n,wheelSpeed:r}){let i=Math.max(0,e.shiftSecondsLeft-t),a=ie[e.gear],o=B({gear:e.gear,wheelSpeed:r});if(!a||i>0)return{driveForce:0,drivetrain:{...e,rpm:R({dtSeconds:t,load:0,rpm:e.rpm,throttle:e.isAutomatic&&a?s((o-e.rpm)/ge,{max:1,min:0}):n}),shiftSecondsLeft:i}};let c=I({rpm:o,throttle:n}),l=Math.abs(e.rpm-o)<pe&&Math.abs(c)<=L(o),d=Math.sign(e.rpm-o),f=l?c:d*L(e.rpm),p=R({dtSeconds:t,load:f,rpm:e.rpm,throttle:n});return{driveForce:f*a*se*ce/u,drivetrain:{...e,rpm:l||Math.sign(p-o)!==d?o:p,shiftSecondsLeft:i}}}var H=function(e){return e.ShiftUp=`shift-up`,e.ShiftDown=`shift-down`,e.ToggleAutomatic=`toggle-automatic`,e}({}),Oe={"shift-up":[`KeyE`],"shift-down":[`KeyQ`],"toggle-automatic":[`KeyT`]},ke={"shift-up":[{direction:b.Positive,inputName:t.R1}],"shift-down":[{direction:b.Positive,inputName:t.L1}],"toggle-automatic":[{direction:b.Positive,inputName:t.FaceAlt2}]},Ae=[n,`Q / E / L1 / R1: shift`,`T / gamepad Y: automatic or manual`].join(` · `),je=1,Me=3e3,Ne=.2,Pe=.5,U={stiffness:10,shape:1.9,curvature:.97},Fe=4,Ie=.4;function W(e){return(je-Ne*(e-Me)/Me)*e}function G(e){let t=U.stiffness*e;return Math.sin(U.shape*Math.atan(t-U.curvature*(t-Math.atan(t))))}var Le=v(500,e=>e/1e3).reduce((e,t)=>G(t)>G(e)?t:e,0);function Re({brakeForce:e,driveForce:t,lateralSpeed:n,load:r,lockAmount:i,longitudinalSpeed:a}){let o=W(r),s=t-e*Math.tanh(a/Ie),c=Math.max(0,Math.abs(s)/o-1),l=o*(1-.09999999999999998*Math.min(1,c/Pe)),u=-o*G(Math.atan2(n,Math.max(Math.abs(a),Fe))),d=Math.min(1,l/Math.max(Math.hypot(s,u),1e-6)),f=s*d,p=u*d,m=Math.max(Math.hypot(a,n),Ie),h=f+(-.8*o*(a/m)-f)*i,g=p+(-.8*o*(n/m)-p)*i;return{gripUsage:o>0?Math.hypot(h,g)/o:0,lateral:g,longitudinal:h}}var K=9.81,q=1200,ze=2e3,Be=1.6,Ve=.5,He=.95,Ue=.42,We=180,Ge=.5,Ke=.6,qe=1,Je=3,Ye={milliseconds:80},Xe=.005,Ze=240,Qe=50,J={front:{brakeShare:.8,driveShare:0,forwardOffset:1.2,handbrakeShare:0,lateralLoadTransferShare:.75,steerShare:1},rear:{brakeShare:.2,driveShare:1,forwardOffset:-1.4,handbrakeShare:1,lateralLoadTransferShare:.25,steerShare:0}},Y=J.front.forwardOffset-J.rear.forwardOffset,$e={left:-.8,right:Be/2},X={[p.FrontLeft]:{axle:`front`,side:`left`},[p.FrontRight]:{axle:`front`,side:`right`},[p.RearLeft]:{axle:`rear`,side:`left`},[p.RearRight]:{axle:`rear`,side:`right`}};function Z(e){return{forward:J[X[e].axle].forwardOffset,right:$e[X[e].side]}}function et({loadAcceleration:e,position:t}){let n=J[X[t].axle],r=Z(t),i=q*K*(Y-Math.abs(n.forwardOffset))/Y/2,a=-Math.sign(r.forward)*q*e.forward*Ve/Y/2,o=-Math.sign(r.right)*n.lateralLoadTransferShare*q*e.right*Ve/Be;return Math.max(Qe,i+a+o)}var tt={forward:0,right:0},Q={drivetrain:xe,heading:0,lateralSpeed:0,loadAcceleration:tt,speed:0,steerAngle:0,tires:x(X,e=>({gripUsage:0,load:et({loadAcceleration:tt,position:e})})),x:0,yawRate:0,z:0};function nt({controls:e,dtSeconds:t,vehicle:n}){let r=Ee({controls:e,drivetrain:n.drivetrain}),i=De({drivetrain:n.drivetrain,dtSeconds:t,throttle:r.throttle,wheelSpeed:n.speed}),a=x(X,e=>et({loadAcceleration:n.loadAcceleration,position:e})),o=x(J,e=>Math.min(...S(X).filter(([,t])=>t.axle===e).map(([e])=>W(a[e])))),c=x(X,(t,c)=>{let l=J[c.axle],u=Z(t),d=a[t],f=n.speed-n.yawRate*u.right,p=n.lateralSpeed+n.yawRate*u.forward,m=n.steerAngle*l.steerShare,h=Math.cos(m),g=Math.sin(m),_=Re({brakeForce:Math.min(r.brake*He*q*K*l.brakeShare/2,W(d)),driveForce:s(i.driveForce*l.driveShare/2,{max:o[c.axle],min:-o[c.axle]}),lateralSpeed:-f*g+p*h,load:d,lockAmount:e.handbrake*l.handbrakeShare,longitudinalSpeed:f*h+p*g}),v=_.longitudinal*h-_.lateral*g,y=_.longitudinal*g+_.lateral*h;return{forward:v,gripUsage:_.gripUsage,load:d,right:y,torque:u.forward*y-u.right*v}}),l=w(c).reduce((e,t)=>({forward:e.forward+t.forward,right:e.right+t.right,torque:e.torque+t.torque}),{forward:0,right:0,torque:0}),u=Math.hypot(n.speed,n.lateralSpeed),d={forward:(l.forward-Ue*u*n.speed-We*Math.tanh(n.speed/Ge))/q,right:(l.right-Ue*u*n.lateralSpeed)/q},f=n.yawRate+l.torque/ze*t,p=n.speed+(d.forward+f*n.lateralSpeed)*t,m=n.lateralSpeed+(d.right-f*n.speed)*t,h=n.heading-f*t,g=1-Math.exp(-t/O(Ye,{seconds:!0}).seconds);return{...n,drivetrain:i.drivetrain,heading:h,lateralSpeed:m,loadAcceleration:{forward:n.loadAcceleration.forward+(d.forward-n.loadAcceleration.forward)*g,right:n.loadAcceleration.right+(d.right-n.loadAcceleration.right)*g},speed:p,tires:x(c,(e,t)=>({gripUsage:t.gripUsage,load:t.load})),x:n.x+(Math.sin(h)*p-Math.cos(h)*m)*t,yawRate:f,z:n.z+(Math.cos(h)*p+Math.sin(h)*m)*t}}function rt({controls:e,dtSeconds:t,vehicle:n}){let r=Math.atan2(n.lateralSpeed+n.yawRate*J.front.forwardOffset,Math.max(Math.abs(n.speed),qe)),i=Le+Y*K/Math.max(Math.hypot(n.speed,n.lateralSpeed),qe)**2,a=Math.min(Ke,Math.max(i,Math.sign(e.steer)*r+Le)),o=e.steer*a,c=Je*t,l=Math.max(1,Math.ceil(t*Ze));return v(l,()=>void 0).reduce(n=>nt({controls:e,dtSeconds:t/l,vehicle:n}),{...n,drivetrain:Te({controls:e,drivetrain:n.drivetrain,forwardSpeed:n.speed}),steerAngle:n.steerAngle+s(o-n.steerAngle,{max:c,min:-c})})}function it(e){return{pitch:-e.loadAcceleration.forward*Xe,roll:-e.loadAcceleration.right*Xe}}var at={[H.ShiftUp]({drivetrain:e,forwardSpeed:t}){return Se({direction:ae.Up,drivetrain:e,forwardSpeed:t})},[H.ShiftDown]({drivetrain:e,forwardSpeed:t}){return Se({direction:ae.Down,drivetrain:e,forwardSpeed:t})},[H.ToggleAutomatic]({drivetrain:e}){return Ce(e)}};function ot(){return l({modName:`tires-and-gears-drive`,execute({msSinceLastExecute:t,state:n}){if(!n.car)return;let r=n.activeBindings?.[1],i=n.car,a=d(r);n.carControls={...a,steer:e({activeBindings:r,steer:a.steer})?a.steer:Math.sign(a.steer)*a.steer**2},n.car=rt({controls:n.carControls,dtSeconds:y(t),vehicle:{...i,drivetrain:te(H).reduce((e,t)=>re({activeBinding:r?.[t]})?at[t]({drivetrain:e,forwardSpeed:i.speed}):e,i.drivetrain)}}),n.carBodyLean=it(n.car)}})}var st=240,ct=8e3,lt=3.6,ut=g({max:st,tickStep:20,unit:`km/h`}),dt=g({labelDivisor:1e3,max:ct,redlineStart:le,tickStep:500,unit:`×1000 rpm`}),$=15,ft=5,pt=w(Q.tires).reduce((e,t)=>e+t.load,0)/w(Q.tires).length;function mt(e){let t=[{color:`#ff4030`,label:`B`,value:e.brake},{color:`#30d050`,label:`T`,value:e.throttle}];return T`
        <svg viewBox="0 0 34 80" width="34" font-family="sans-serif">
            ${t.map((e,t)=>{let n=2+t*16,r=60*s(e.value,{max:1,min:0});return C`
                    <rect x=${n} y="4" width="12" height=${60} fill="rgba(0, 0, 0, 0.55)" stroke="white" stroke-width="1"></rect>
                    <rect x=${n} y=${64-r} width="12" height=${r} fill=${e.color}></rect>
                    <text x=${n+6} y="76" fill="white" font-size="8" text-anchor="middle">${e.label}</text>
                `})}
        </svg>
    `}function ht(e){return T`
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
            ${S(e).map(([e,t])=>{let n=Z(e);return C`
                    <circle
                        cx=${n.right*$}
                        cy=${-n.forward*$}
                        r=${ft*Math.sqrt(t.load/pt)}
                        fill="hsl(${120*(1-Math.min(t.gripUsage,1))} 80% 50%)"
                        stroke="black"
                        stroke-width="0.5"
                    ></circle>
                `})}
        </svg>
    `}function gt(){return l({modName:`tires-and-gears-gauges`,execute({state:e}){if(e.car)return T`
                <div
                    style=${D`
                        align-items: flex-end;
                        bottom: 16px;
                        display: flex;
                        gap: 8px;
                        left: 16px;
                        pointer-events: none;
                        position: absolute;
                    `}
                >
                    ${h({extras:e.carControls?.handbrake?c:E,face:ut,value:Math.hypot(e.car.speed,e.car.lateralSpeed)*lt})}
                    ${h({extras:C`
                            <text y="38" fill="white" font-size="13" font-weight="bold" text-anchor="middle">
                                ${e.car.drivetrain.gear}
                            </text>
                            <text x="11" y="38" fill="white" font-size="6" text-anchor="start">
                                ${e.car.drivetrain.isAutomatic?`A`:`M`}
                            </text>
                        `,face:dt,value:e.car.drivetrain.rpm})}
                    ${ht(e.car.tires)}
                    ${e.carControls?mt(e.carControls):E}
                </div>
            `}})}var _t={controlPoints:[{x:0,z:0},{x:0,z:50},{x:-15,z:95},{x:-55,z:115},{x:-100,z:100},{x:-110,z:60},{x:-85,z:30},{x:-75,z:0},{x:-95,z:-30},{x:-135,z:-50},{x:-150,z:-90},{x:-120,z:-125},{x:-70,z:-125},{x:-30,z:-110},{x:-5,z:-85},{x:0,z:-50}],width:12},vt=ne()({tagName:`driving-tires-and-gears-game`,styles:D`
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
    `,state(){return{engine:new _({initState:{bindingAssignments:r({gamepadInputs:{...o,...ke},keyboardKeys:{...f,...Oe}}),car:Q,carBodyLean:it(Q)},mods:[a(),i(),ot(),ee({track:_t}),gt()]})}},render({state:e}){return T`
            <${m.assign({engine:e.engine})}></${m}>
            <div class="controls">${Ae}</div>
        `}});export{vt as TiresAndGearsGame};