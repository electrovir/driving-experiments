import{D as e,E as t,M as n,O as r,P as i,R as a,a as o,et as s,it as c,j as l,k as u,nt as d,o as f,s as p,st as m,w as h}from"./ParticleSystem3D-TR7LMQWS.js";import{t as g}from"./scene.mod-Ko6FVqWM.js";import{n as _,p as v,s as y,t as b}from"./define-driving-element-CQgsggnb.js";var x={heading:0,lateralSpeed:0,speed:0,steerAngle:0,x:0,z:0},S=2.6,C=10,w=22,T=6,E=6,D=40,O=.004,k=.4,A=.6,j=12,M=.1,N=30,P=.5;function F({speed:e,controls:t}){return e>M?t.throttle*C-t.brake*w-t.handbrake*T:e<-.1?t.throttle*w-t.brake*E+t.handbrake*T:(t.throttle*C-t.brake*E)*(1-t.handbrake)}function I(e){return{forward:{x:Math.sin(e),z:Math.cos(e)},right:{x:-Math.cos(e),z:Math.sin(e)}}}function L({car:e,controls:t,dtSeconds:n}){let r=I(e.heading),i=r.forward.x*e.speed+r.right.x*e.lateralSpeed,a=r.forward.z*e.speed+r.right.z*e.lateralSpeed,o=t.steer*A/(1+Math.abs(e.speed)/j),s=e.heading-e.speed/S*Math.tan(o)*(1+t.handbrake*P)*n,c=I(s),l=i*c.forward.x+a*c.forward.z,u=i*c.right.x+a*c.right.z,d=l*Math.abs(l)*O+l*k,f=m(l+(F({controls:t,speed:l})-d)*n,{max:D,min:-10}),p=l*f<0?0:f,h=N+-29*t.handbrake,g=u*Math.exp(-h*n);return{heading:s,lateralSpeed:g,speed:p,steerAngle:o,x:e.x+(c.forward.x*p+c.right.x*g)*n,z:e.z+(c.forward.z*p+c.right.z*g)*n}}function R(){return d({modName:`flat-plane-drive`,execute({msSinceLastExecute:e,state:t}){t.car&&=(t.carControls=l(t.activeBindings?.[a.One]),L({car:t.car,controls:t.carControls,dtSeconds:h(e)}))}})}var z=160,B=3.6,V=p({max:z,tickStep:10,unit:`km/h`});function H(){return d({modName:`flat-plane-speedometer`,execute({state:e}){if(e.car)return _`
                <div
                    style=${y`
                        bottom: 16px;
                        left: 16px;
                        pointer-events: none;
                        position: absolute;
                    `}
                >
                    ${f({extras:e.carControls?.handbrake?o:v,face:V,value:Math.hypot(e.car.speed,e.car.lateralSpeed)*B})}
                </div>
            `}})}var U=b()({tagName:`driving-flat-plane-game`,styles:y`
        :host {
            display: block;
            height: 100%;
            overflow: hidden;
            position: relative;
            width: 100%;
        }

        ${c} {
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
    `,state(){return{engine:new s({initState:{bindingAssignments:t({gamepadInputs:r,keyboardKeys:u}),car:x},mods:[n(),i(),R(),g(),H()]})}},render({state:t}){return _`
            <${c.assign({engine:t.engine})}></${c}>
            <div class="controls">${e}</div>
        `}});export{U as FlatPlaneGame};