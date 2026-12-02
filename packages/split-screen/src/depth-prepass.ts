// cspell:words prepass
import {
    DepthClearPass,
    ForwardRenderPass,
    Pass3D,
    type PassContext,
    type RenderGraph,
    type RenderSession,
    type ShaderBit,
    stateFor3D,
} from '@pixi/3d';
import {solidMeshDescriptor} from '@pixi/3d/extras';

/** The `passes` key a material sets to `true` to draw its depth before the opaque pass shades. */
export const depthPrepassName = 'depthPrepass';

/**
 * Pushes the prepass's depth just behind the surface the opaque pass draws, since its less-than
 * depth test would otherwise reject the very surface the prepass recorded. The offset is a constant
 * clip-space term plus a term proportional to `w`, which is a constant bias in normalized device
 * coordinates. Without either term, or with WebGL's polygon offset, whole triangles of wall vanish
 * at some camera poses.
 */
const pushBackBit: ShaderBit = {
    gl: {
        vertex: {
            end: 'gl_Position.z += 1e-5 * gl_Position.w + 1e-3;',
        },
    },
    gpu: {
        vertex: {
            end: 'output.position.z += 1e-5 * output.position.w + 1e-3;',
        },
    },
    name: 'depthPrepassPushBack',
};

class DepthOnlyRenderPass extends ForwardRenderPass {
    public override render(session: RenderSession) {
        this.pipe.renderer.colorMask.setMask(0);
        try {
            super.render(session);
        } finally {
            this.pipe.renderer.colorMask.setMask(0b1111);
        }
    }
}

/**
 * Draws the depth of every mesh whose material opts in, before the opaque pass, so the opaque pass
 * shades each covered pixel once instead of once per surface drawn over it.
 */
export class DepthPrepass extends Pass3D {
    public readonly stage = 'beforeOpaque';

    public build(graph: RenderGraph, ctx: PassContext) {
        const solidMesh = solidMeshDescriptor();

        /**
         * The view's own depth clear runs after the `beforeOpaque` passes, which would erase this
         * depth. Clearing here first marks the session's depth as cleared, so that one skips.
         */
        graph.addPass(
            new DepthClearPass({
                attachedOutputs: graph.sceneOutputs,
                renderer: ctx.renderer,
            }),
        );
        graph.addPass(
            new DepthOnlyRenderPass({
                descriptor: {
                    shaderDescriptor: {
                        ...solidMesh,
                        bitsGl: [
                            ...(solidMesh.bitsGl ?? []),
                            pushBackBit,
                        ],
                        bitsGpu: [
                            ...(solidMesh.bitsGpu ?? []),
                            pushBackBit,
                        ],
                    },
                    state: stateFor3D(),
                },
                name: depthPrepassName,
                renderer: ctx.renderer,
                sort: 'key',
            }),
        );
    }
}
