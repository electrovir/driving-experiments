import {createArray, mapObjectValues} from '@augment-vir/common';
import {
    addAccelerations,
    getAccelerationAtPoint,
    getImpulseResistance,
    getPointVelocity,
    getWorldPoint,
    noAcceleration,
    type BodyShape,
    type RigidBody,
} from './rigid-body.js';
import {createVector, dotVectors, scaleVector, subtractVectors} from './vector.js';
import {carPresets, type BodyBox, type CarPreset} from './vehicle-preset.js';
import {probeGround, type VehicleWorld} from './vehicle-world.js';

/**
 * Meters of the body's underside that fold under like a side skirt instead of hitting rigidly, so a
 * curb slides beneath the body rather than snagging on it.
 */
const skirtHeight = 0.15;
/** Meters between the points along the underside's edges that feel the ground. */
const skirtSpacing = 0.5;
/** Upward push, in meters per second squared, for each meter a point is pressed in. */
const skirtStiffness = 300;
/**
 * Meters per second the push may lift a pressed point out of the ground. Enough to help the car up
 * a curb, too little to launch it.
 */
const skirtMaxRiseSpeed = 0.5;

function isLowest(box: Readonly<BodyBox>, boxes: ReadonlyArray<Readonly<BodyBox>>) {
    const lowest = Math.min(...boxes.map((other) => other.center.y - other.halfSize.y));

    return box.center.y - box.halfSize.y <= lowest + 1e-6;
}

/** The body's boxes with their underside raised by {@link skirtHeight}, for rigid collisions. */
export function getRigidBodyBoxes(boxes: ReadonlyArray<Readonly<BodyBox>>): BodyBox[] {
    return boxes.map((box) => {
        return isLowest(box, boxes)
            ? {
                  center: {
                      ...box.center,
                      y: box.center.y + skirtHeight / 2,
                  },
                  halfSize: {
                      ...box.halfSize,
                      y: box.halfSize.y - skirtHeight / 2,
                  },
              }
            : box;
    });
}

/** Points along the edges of the lowest boxes' undersides, relative to the body's origin. */
function getSkirtPoints(boxes: ReadonlyArray<Readonly<BodyBox>>) {
    return boxes
        .filter((box) => isLowest(box, boxes))
        .flatMap((box) => {
            const y = box.center.y - box.halfSize.y;
            const corners = [
                {
                    x: -1,
                    z: -1,
                },
                {
                    x: 1,
                    z: -1,
                },
                {
                    x: 1,
                    z: 1,
                },
                {
                    x: -1,
                    z: 1,
                },
            ].map((corner) => {
                return createVector({
                    x: box.center.x + corner.x * box.halfSize.x,
                    y,
                    z: box.center.z + corner.z * box.halfSize.z,
                });
            });

            return corners.flatMap((corner, index) => {
                const next = corners[(index + 1) % corners.length] ?? corner;
                const count = Math.max(
                    1,
                    Math.ceil(Math.hypot(next.x - corner.x, next.z - corner.z) / skirtSpacing),
                );

                return createArray(count, (step) => {
                    return createVector({
                        x: corner.x + ((next.x - corner.x) * step) / count,
                        y,
                        z: corner.z + ((next.z - corner.z) * step) / count,
                    });
                });
            });
        });
}

const skirtPoints = mapObjectValues(carPresets, (preset, tuning) => {
    return getSkirtPoints(tuning.bodyBoxes);
});

/**
 * Where the ground rises into the underside's edges, and a gentle push lifting them out. The skirt
 * mostly folds under, so the push never lifts an edge faster than {@link skirtMaxRiseSpeed}.
 */
export function getSkirtPush({
    body,
    dtSeconds,
    preset,
    shape,
    world,
}: Readonly<{
    body: Readonly<RigidBody>;
    shape: Readonly<BodyShape>;
    preset: CarPreset;
    world: Readonly<VehicleWorld>;
    dtSeconds: number;
}>) {
    const contacts = skirtPoints[preset].flatMap((localPoint) => {
        const point = getWorldPoint({
            body,
            localPoint,
            shape,
        });
        const ground = probeGround({
            bottom: point.y,
            point,
            radius: skirtHeight / 2,
            world,
        });
        const depth = Math.min(ground.height - point.y, skirtHeight);

        return depth > 0
            ? [
                  {
                      depth,
                      normal: ground.normal,
                      point,
                  },
              ]
            : [];
    });
    const pushes = contacts.map(({depth, normal, point}) => {
        const pressSpeed = -dotVectors({
            left: getPointVelocity(body, point),
            right: normal,
        });
        /** Split across every pressed point, so together they still can't lift faster. */
        const push = Math.max(
            0,
            Math.min(
                skirtStiffness * depth,
                (pressSpeed + skirtMaxRiseSpeed) /
                    dtSeconds /
                    contacts.length /
                    getImpulseResistance({
                        body,
                        direction: normal,
                        offset: subtractVectors({
                            left: point,
                            right: body.centerOfMass,
                        }),
                        shape,
                    }),
            ),
        );

        return getAccelerationAtPoint({
            body,
            force: scaleVector(normal, push),
            point,
            shape,
        });
    });

    return {
        acceleration: pushes.length ? addAccelerations(...pushes) : noAcceleration,
        contacts: contacts.map(({normal, point}) => {
            return {
                normal,
                point,
            };
        }),
    };
}
