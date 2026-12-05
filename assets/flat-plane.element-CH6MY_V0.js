import{D as e,E as t,I as n,M as r,O as i,_t as a,a as o,ft as s,j as c,k as l,mt as u,o as d,s as f,ut as p,w as m}from"./ParticleSystem3D-nrIFiLAk.js";import{t as h}from"./scene.mod-C4l-ioIA.js";import{n as g,p as _,s as v,t as y}from"./define-driving-element-BG0TMl1-.js";var b={heading:0,lateralSpeed:0,speed:0,steerAngle:0,x:0,z:0},x=2.6,S=10,C=22,w=6,T=6,E=40,D=.004,O=.4,k=.6,A=12,j=.1,M=30,N=.5;function P({speed:e,controls:t}){return e>j?t.throttle*S-t.brake*C-t.handbrake*w:e<-.1?t.throttle*C-t.brake*T+t.handbrake*w:(t.throttle*S-t.brake*T)*(1-t.handbrake)}function F(e){return{forward:{x:Math.sin(e),z:Math.cos(e)},right:{x:-Math.cos(e),z:Math.sin(e)}}}function I({car:e,controls:t,dtSeconds:n}){let r=F(e.heading),i=r.forward.x*e.speed+r.right.x*e.lateralSpeed,o=r.forward.z*e.speed+r.right.z*e.lateralSpeed,s=t.steer*k/(1+Math.abs(e.speed)/A),c=e.heading-e.speed/x*Math.tan(s)*(1+t.handbrake*N)*n,l=F(c),u=i*l.forward.x+o*l.forward.z,d=i*l.right.x+o*l.right.z,f=u*Math.abs(u)*D+u*O,p=a(u+(P({controls:t,speed:u})-f)*n,{max:E,min:-10}),m=u*p<0?0:p,h=M+-29*t.handbrake,g=d*Math.exp(-h*n);return{heading:c,lateralSpeed:g,speed:m,steerAngle:s,x:e.x+(l.forward.x*m+l.right.x*g)*n,z:e.z+(l.forward.z*m+l.right.z*g)*n}}function L(){return s({modName:`flat-plane-drive`,execute({msSinceLastExecute:e,state:t}){t.car&&=(t.carControls=c(t.activeBindings?.[1]),I({car:t.car,controls:t.carControls,dtSeconds:m(e)}))}})}var R=160,z=3.6,B=f({max:R,tickStep:10,unit:`km/h`});function V(){return s({modName:`flat-plane-speedometer`,execute({state:e}){if(e.car)return g`
                <div
                    style=${v`
                        bottom: 16px;
                        left: 16px;
                        pointer-events: none;
                        position: absolute;
                    `}
                >
                    ${d({extras:e.carControls?.handbrake?o:_,face:B,value:Math.hypot(e.car.speed,e.car.lateralSpeed)*z})}
                </div>
            `}})}var H=y()({tagName:`driving-flat-plane-game`,styles:v`
        :host {
            display: block;
            height: 100%;
            overflow: hidden;
            position: relative;
            width: 100%;
        }

        ${u} {
            display: block;
            height: 100%;
            padding: 0;
            position: relative;
            width: 100%;
        }

        .controls {
            bottom: 8px;
            color: white;
            font-family: sans-serif;
            pointer-events: none;
            position: absolute;
            right: 8px;
            text-shadow: 0 0 4px black;
            z-index: 1;
        }
    `,state(){return{engine:new p({initState:{bindingAssignments:t({gamepadInputs:i,keyboardKeys:l}),car:b},mods:[r(),n(),L(),h(),V()]})}},render({state:t}){return g`
            <${u.assign({engine:t.engine})}></${u}>
            <div class="controls">${e}</div>
        `}});export{H as FlatPlaneGame};