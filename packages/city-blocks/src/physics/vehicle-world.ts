import {type PartialWithUndefined} from '@augment-vir/common';
import {type GetWheelContact} from '@evir/driving-common/src/road-network.js';
import {createVector, mirrorVector, normalizeVector, type Vector3} from './vector.js';

/** What the car drives on and bumps into, in the scene's world coordinates. */
export type VehicleWorld = {
    getWheelContact: GetWheelContact;
} & PartialWithUndefined<{
    /**
     * The first surface a ball of `radius` hits moving from `from` along `translation`. Worlds with
     * nothing for a tire to hit from the side leave it out.
     */
    castBall: (
        params: Readonly<{
            from: Readonly<Vector3>;
            translation: Readonly<Vector3>;
            radius: number;
        }>,
    ) => {point: Vector3; normal: Vector3} | undefined;
}>;

/** The ground under a point, in the physics' mirrored frame. */
export type GroundProbe = {
    height: number;
    /** Out of the ground. */
    normal: Vector3;
} & Partial<
    Record<
        'wall',
        {
            outward: Vector3;
            depth: number;
        }
    >
>;

/**
 * {@link VehicleWorld.castBall} in the physics' frame, which mirrors the scene's x. Never hits
 * anything in a world without it.
 */
export function castBall({
    from,
    radius,
    translation,
    world,
}: Readonly<{
    world: Readonly<VehicleWorld>;
    from: Readonly<Vector3>;
    translation: Readonly<Vector3>;
    radius: number;
}>) {
    const hit = world.castBall?.({
        from: mirrorVector(from),
        radius,
        translation: mirrorVector(translation),
    });

    return hit
        ? {
              normal: mirrorVector(hit.normal),
              point: mirrorVector(hit.point),
          }
        : undefined;
}

/**
 * Finds the ground under a ball of `radius` whose bottom is at `bottom`, centered over `point`.
 * `point` and the result are in the physics' frame, which mirrors the scene's x.
 */
export function probeGround({
    bottom,
    point,
    radius,
    world,
}: Readonly<{
    world: Readonly<VehicleWorld>;
    point: Readonly<Vector3>;
    radius: number;
    bottom: number;
}>): GroundProbe {
    const contact = world.getWheelContact({
        point: {
            x: -point.x,
            z: point.z,
        },
        radius,
        wheelBottom: bottom,
    });

    return {
        height: contact.height,
        /** The push is sideways force per unit of upward force, which a slope's normal also has. */
        normal: normalizeVector(
            createVector({
                x: -contact.push.x,
                y: 1,
                z: contact.push.z,
            }),
        ),
        ...(contact.wall
            ? {
                  wall: {
                      depth: contact.wall.depth,
                      outward: createVector({
                          x: -contact.wall.outward.x,
                          y: 0,
                          z: contact.wall.outward.z,
                      }),
                  },
              }
            : {}),
    };
}
