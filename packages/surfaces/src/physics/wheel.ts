import {createArray} from '@augment-vir/common';
import {getSurfaceGrip, Surface, surfaceTraits} from '../surface.js';
import {evaluateCurve} from './animation-curve.js';
import {type DriveForce} from './drivetrain.js';
import {
    addAccelerations,
    getAccelerationAtPoint,
    getImpulseResistance,
    getPointVelocity,
    getWorldPoint,
    noAcceleration,
    type BodyAcceleration,
    type BodyContact,
    type BodyShape,
    type RigidBody,
} from './rigid-body.js';
import {
    addVectors,
    clamp01,
    createAxisAngleQuaternion,
    createVector,
    dotVectors,
    getVectorLength,
    lerpNumber,
    lerpVectors,
    multiplyQuaternions,
    normalizeVector,
    projectOnPlane,
    rotateVector,
    scaleVector,
    subtractVectors,
    zeroVector,
    type Vector3,
} from './vector.js';
import {forwardFrictionCurve, type WheelTuning} from './vehicle-preset.js';
import {castBall, findWallPenetration, probeGround, type VehicleWorld} from './vehicle-world.js';

const xAxis = createVector({
    x: 1,
    y: 0,
    z: 0,
});
const yAxis = createVector({
    x: 0,
    y: 1,
    z: 0,
});
const zAxis = createVector({
    x: 0,
    y: 0,
    z: 1,
});
const degreesToRadians = Math.PI / 180;
/**
 * Grip where a wheel's suspension has bottomed out on its bump stops, so a car that lands or hits a
 * bump hard sheds speed, more the harder it hits.
 */
const bumpStopFriction = 0.5;
/**
 * How far a bottomed-out wheel's push leans from the car's up toward the slope it hit. Along the
 * car's up, a car rolling level onto a speed bump never presses into the push, so the bump only
 * nudges it up without a jolt. Along the full slope, the bump throws the car as if the tire were
 * solid.
 */
const bumpStopSlopeShare = 0.5;

/** Where {@link forwardFrictionCurve} peaks. */
const peakGripSlip = 0.201;
/**
 * The slip the brakes alone have to ask for before they lock the wheel. Brake demand grows with
 * speed, so this is how fast the car has to be going for a full stomp on the brakes to skid.
 */
const brakeLockSlip = 8;
/**
 * Extra forward grip at full brake. Without it the tires cap braking at about 1 g, which feels slow
 * to stop in a game.
 */
const brakeGrip = 1.6;
/**
 * How fast a spinning wheel's speed falls back to the ground's speed, per second for each unit of
 * the tire's grip. A loose surface lets the wheel spin up and stay spun up.
 */
const spinSettleRate = 2;

/**
 * The slip below {@link peakGripSlip} where {@link forwardFrictionCurve} reaches `grip`, found by
 * halving. It never returns zero, since a wheel at exactly zero slip doesn't push at all.
 */
function getSlipForGrip(grip: number) {
    return createArray(14, () => 0).reduce(
        (range) => {
            const middle = (range.low + range.high) / 2;

            return evaluateCurve(forwardFrictionCurve, middle) < grip
                ? {
                      high: range.high,
                      low: middle,
                  }
                : {
                      high: middle,
                      low: range.low,
                  };
        },
        {
            high: peakGripSlip,
            low: 0,
        },
    ).high;
}

/**
 * The wheel's slip once the road pushes back on it. `demand` is how far the engine and brakes alone
 * would spin the wheel past the ground's speed, and `push` is how hard that pushes the car. A tire
 * that can hold `push` keeps the wheel just past the ground's speed, at the slip that makes the
 * same push. One that can't, or that the engine or brakes drive past `breakLooseSlip`, breaks loose
 * and spins or locks all the way to `demand`.
 */
function getHeldSlip({
    breakLooseSlip,
    demand,
    grip,
    holdLimit,
    push,
}: Readonly<{
    demand: number;
    push: number;
    /** The tire's grip, which {@link forwardFrictionCurve} scales. */
    grip: number;
    holdLimit: number;
    breakLooseSlip: number;
}>) {
    return push > holdLimit || Math.abs(demand) > breakLooseSlip
        ? demand
        : Math.sign(demand) * Math.min(Math.abs(demand), getSlipForGrip(push / grip));
}

/** Mirrors the fields of Randomation Vehicle Physics' `Wheel` that carry over between steps. */
export type WheelState = {
    /** Lerps toward the steering input times the wheel's steer factor. */
    steer: number;
    /** From 0 pressed all the way up to 1 hanging all the way down. */
    travel: number;
    rawRpm: number;
    currentRpm: number;
    feedbackRpm: number;
    spinAngle: number;
    frictionForce: Vector3;
    contact: {point: Vector3; normal: Vector3} | undefined;
    /** Same as Randomation's `Suspension.compression`: 0 pressed all the way up, 1 hanging free. */
    compression: number;
    forwardSlip: number;
    sidewaysSlip: number;
    /** What the tire last rolled on. Randomation's `Wheel` has no equivalent. */
    surface: Surface;
};

export function createWheelState(): WheelState {
    return {
        compression: 1,
        contact: undefined,
        currentRpm: 0,
        feedbackRpm: 0,
        forwardSlip: 0,
        frictionForce: zeroVector,
        rawRpm: 0,
        sidewaysSlip: 0,
        spinAngle: 0,
        steer: 0,
        surface: Surface.Asphalt,
        travel: 1,
    };
}

/** The wheel's steering angle in radians, Ackermann included. */
function getSteerRadians({
    side,
    steer,
    tuning,
}: Readonly<{steer: number; tuning: Readonly<WheelTuning>; side: number}>) {
    const ackermann =
        Math.sign(steer) === side ? 1 + tuning.ackermannFactor : 1 - tuning.ackermannFactor;

    return steer * tuning.steerRange * ackermann * degreesToRadians;
}

/** Where the wheel's hub is and which way it faces, in the physics' frame. */
export function getWheelPose({
    body,
    shape,
    side,
    tuning,
    wheel,
}: Readonly<{
    wheel: Readonly<WheelState>;
    tuning: Readonly<WheelTuning>;
    side: number;
    body: Readonly<RigidBody>;
    shape: Readonly<BodyShape>;
}>) {
    const steered = multiplyQuaternions({
        left: body.rotation,
        right: createAxisAngleQuaternion(
            yAxis,
            getSteerRadians({
                side,
                steer: wheel.steer,
                tuning,
            }),
        ),
    });

    return {
        position: addVectors(
            getWorldPoint({
                body,
                localPoint: tuning.pivot,
                shape,
            }),
            rotateVector(
                body.rotation,
                createVector({
                    x: 0,
                    y: -tuning.suspensionDistance * wheel.travel,
                    z: 0,
                }),
            ),
        ),
        rotation: multiplyQuaternions({
            left: steered,
            right: createAxisAngleQuaternion(xAxis, wheel.spinAngle),
        }),
    };
}

/** What the car asks of one wheel on one step. */
export type WheelInputs = {
    accel: number;
    /** The pedal braking this wheel, whichever one the driver is using to brake. */
    brake: number;
    ebrake: number;
    burnout: number;
    burnoutSpin: number;
    steerInput: number;
    /** The car's steering after its speed limit, before each wheel's steer factor. */
    steerTarget: number;
    steerRate: number;
    forwardSpeed: number;
};

/**
 * Same as Randomation Vehicle Physics' `Wheel.FixedUpdate` and `Suspension.FixedUpdate` for one
 * wheel. Returns the wheel's push on the body and any hard contacts for the body to resolve.
 */
export function stepWheel({
    body,
    drive,
    dtSeconds,
    inputs,
    shape,
    side,
    tuning,
    wheel,
    world,
}: Readonly<{
    wheel: Readonly<WheelState>;
    tuning: Readonly<WheelTuning>;
    /** 1 for wheels on the car's right, -1 on its left. */
    side: number;
    body: Readonly<RigidBody>;
    shape: Readonly<BodyShape>;
    world: Readonly<VehicleWorld>;
    drive: Readonly<DriveForce>;
    inputs: Readonly<WheelInputs>;
    dtSeconds: number;
}>): {wheel: WheelState; acceleration: BodyAcceleration; contacts: BodyContact[]} {
    const radius = tuning.tireRadius;
    const circumference = Math.PI * 2 * radius;
    const steer = lerpNumber({
        from: wheel.steer,
        to: inputs.steerTarget * tuning.steerFactor,
        amount: inputs.steerRate,
    });
    const up = rotateVector(body.rotation, yAxis);
    const springDirection = scaleVector(up, -1);
    const pivot = getWorldPoint({
        body,
        localPoint: tuning.pivot,
        shape,
    });
    const extended = addVectors(pivot, scaleVector(springDirection, tuning.suspensionDistance));
    const ground = probeGround({
        /**
         * RVP finds a wheel's ground with a ray cast down from the top of its suspension, so the
         * wheel rides up onto any step below that and only a taller one stops it like a wall. A
         * wall stops a wheel whose bottom sits more than a radius below the step, so this puts the
         * bottom one radius below the suspension's top.
         */
        bottom: pivot.y - radius,
        point: extended,
        radius,
        world,
    });
    const contactDistance = up.y > 0.3 ? (pivot.y - ground.height) / up.y - radius : Infinity;
    const isGrounded = contactDistance <= tuning.suspensionDistance;
    const compression = isGrounded ? clamp01(contactDistance / tuning.suspensionDistance) : 1;
    const travel =
        compression < wheel.travel || isGrounded
            ? compression
            : lerpNumber({
                  from: wheel.travel,
                  to: compression,
                  amount: tuning.extendSpeed * dtSeconds,
              });
    const center = addVectors(
        pivot,
        scaleVector(springDirection, tuning.suspensionDistance * travel),
    );
    const contactPoint = createVector({
        x: center.x,
        y: ground.height,
        z: center.z,
    });
    const steered = multiplyQuaternions({
        left: body.rotation,
        right: createAxisAngleQuaternion(
            yAxis,
            getSteerRadians({
                side,
                steer,
                tuning,
            }),
        ),
    });
    const forward = normalizeVector(
        projectOnPlane({
            vector: rotateVector(steered, zAxis),
            normal: ground.normal,
        }),
    );
    const right = normalizeVector(
        projectOnPlane({
            vector: rotateVector(steered, xAxis),
            normal: ground.normal,
        }),
    );
    const bodyForward = rotateVector(body.rotation, zAxis);
    /**
     * Randomation's prefabs measure and apply tire friction at the wheel's center, not the ground.
     * The body's roll is left out: these wheels are fixed to the body sideways, so a leaning body
     * would drag every tire across the road and their grip would hold the lean in place. Real
     * suspension lets the body lean without the tires scrubbing.
     */
    const pointVelocity = getPointVelocity(
        {
            ...body,
            angularVelocity: subtractVectors({
                left: body.angularVelocity,
                right: scaleVector(
                    bodyForward,
                    dotVectors({
                        left: body.angularVelocity,
                        right: bodyForward,
                    }),
                ),
            }),
        },
        center,
    );
    const forwardVelocity = dotVectors({
        left: pointVelocity,
        right: forward,
    });
    const sidewaysVelocity = dotVectors({
        left: pointVelocity,
        right,
    });

    const targetRpm = tuning.isDriven ? drive.rpm : 0;
    const brakeAmount =
        tuning.brakeForce * inputs.brake * (targetRpm === 0 ? 1 : 1 - inputs.burnout);
    const ebrakeAmount = tuning.ebrakeForce * inputs.ebrake;
    const torque = tuning.isDriven
        ? lerpNumber({
              from: drive.torque,
              to: Math.abs(inputs.accel),
              amount: inputs.burnout,
          })
        : 0;
    const rawRpm = isGrounded
        ? (forwardVelocity / circumference) * (Math.PI * 100)
        : lerpNumber({
              from: wheel.rawRpm,
              to: targetRpm,
              amount: torque + brakeAmount + ebrakeAmount,
          });
    const surface = isGrounded
        ? world.getSurface({
              x: -center.x,
              z: center.z,
          })
        : wheel.surface;
    const surfaceGrip = getSurfaceGrip({
        speed: forwardVelocity,
        surface,
    });
    const grip = tuning.forwardFriction * surfaceGrip;
    /**
     * How fast the engine and brakes would turn the wheel from `fromRpm` if the road didn't push
     * back.
     */
    function getEngineOnlyRpm(fromRpm: number) {
        return lerpNumber({
            from: fromRpm,
            to: lerpNumber({
                from: lerpNumber({
                    from: fromRpm,
                    to: targetRpm,
                    amount: torque,
                }),
                to: 0,
                amount: Math.max(brakeAmount, ebrakeAmount),
            }),
            amount: torque + brakeAmount + ebrakeAmount,
        });
    }
    /** The slip past which the wheel breaks loose, given where the engine and brakes alone turn it. */
    function getBreakLooseSlip(engineOnlyRpm: number) {
        return Math.abs(engineOnlyRpm) > Math.abs(rawRpm) ? tuning.breakLooseSlip : brakeLockSlip;
    }
    /** How hard the engine and brakes push the tire against the road when asking for `demandSlip`. */
    function getPush(demandSlip: number) {
        return tuning.forwardFriction * evaluateCurve(forwardFrictionCurve, Math.abs(demandSlip));
    }

    const holdLimit =
        grip * evaluateCurve(forwardFrictionCurve, peakGripSlip) * (1 - inputs.burnout);
    const freshEngineOnlyRpm = getEngineOnlyRpm(rawRpm);
    /** The slip Randomation would ask for this step, starting from the ground's speed. */
    const freshDemandSlip = 0.01 * (rawRpm - freshEngineOnlyRpm);
    /**
     * Randomation starts every step from the ground's speed, so a wheel that broke loose only ever
     * spins a step's worth of torque past it and the engine never revs. Here a loose wheel keeps
     * its spin. While the engine or brakes still overpower the tire, the spin carries on toward
     * whatever they ask for, so a floored engine revs to its redline. Once they don't, the road's
     * grip slows the spin back toward the ground's speed.
     */
    const startRpm =
        isGrounded && Math.abs(wheel.forwardSlip) > peakGripSlip
            ? getPush(freshDemandSlip) > holdLimit ||
              Math.abs(freshDemandSlip) > getBreakLooseSlip(freshEngineOnlyRpm)
                ? wheel.currentRpm
                : lerpNumber({
                      from: wheel.currentRpm,
                      to: rawRpm,
                      amount: clamp01(dtSeconds * grip * spinSettleRate),
                  })
            : rawRpm;
    const engineOnlyRpm = getEngineOnlyRpm(startRpm);
    const demandSlip = 0.01 * (rawRpm - engineOnlyRpm);
    /**
     * Randomation lets the engine and brakes set the wheel's speed on their own, so the driven
     * wheels spin at every hard launch. Here the road holds the wheel near the ground's speed
     * unless the push is more than the tire can take: a burnout, a locked handbrake, or a powerful
     * engine flooring it.
     */
    const forwardSlip = isGrounded
        ? ebrakeAmount > 0
            ? demandSlip
            : getHeldSlip({
                  breakLooseSlip: getBreakLooseSlip(engineOnlyRpm),
                  demand: demandSlip,
                  grip,
                  holdLimit,
                  push: getPush(demandSlip),
              })
        : 0;
    const currentRpm = isGrounded ? rawRpm - forwardSlip / 0.01 : engineOnlyRpm;
    const sidewaysSlip = isGrounded ? sidewaysVelocity * 0.1 : 0;

    const nextWheel: WheelState = {
        ...wheel,
        compression,
        contact: isGrounded
            ? {
                  normal: ground.normal,
                  point: contactPoint,
              }
            : undefined,
        currentRpm,
        feedbackRpm: lerpNumber({
            from: currentRpm,
            to: rawRpm,
            amount: tuning.feedbackRpmBias,
        }),
        forwardSlip,
        rawRpm,
        sidewaysSlip,
        spinAngle: (wheel.spinAngle + currentRpm * dtSeconds * degreesToRadians) % (Math.PI * 2),
        steer,
        surface,
        travel,
    };

    const axle = rotateVector(steered, xAxis);
    const tireImpact = getTireImpact({
        axle,
        body,
        center,
        dtSeconds,
        radius,
        shape,
        width: tuning.tireWidth,
        world,
    });
    const wallContacts: BodyContact[] = [
        /**
         * Only once the car tips far enough that the suspension ignores the ground. A leaning
         * tire's edge touches the road a little before its suspension reaches it, and a rigid
         * contact there would prop the car up on that corner and hold the lean.
         */
        Number.isFinite(contactDistance)
            ? undefined
            : getTireGroundContact({
                  axle,
                  center,
                  radius,
                  width: tuning.tireWidth,
                  world,
              }),
        ground.wall
            ? {
                  depth: ground.wall.depth,
                  friction: 0.3,
                  normal: ground.wall.outward,
                  point: center,
              }
            : undefined,
        getWheelWallContact({
            center,
            radius,
            world,
        }),
    ].filter((contact) => contact != undefined);

    if (!isGrounded) {
        return {
            acceleration: tireImpact,
            contacts: wallContacts,
            wheel: {
                ...nextWheel,
                frictionForce: lerpVectors({
                    from: wheel.frictionForce,
                    to: zeroVector,
                    amount: 0.5,
                }),
            },
        };
    }

    const travelVelocity = dotVectors({
        left: getPointVelocity(body, contactPoint),
        right: ground.normal,
    });
    const springForce = scaleVector(
        ground.normal,
        tuning.springForce *
            ((1 - compression) ** Math.max(1, tuning.springExponent) -
                tuning.springDamping * Math.max(-1, Math.min(1, travelVelocity))),
    );
    const burnoutGripFactor =
        inputs.burnout > 0 && targetRpm !== 0 && ebrakeAmount === 0
            ? (1 - inputs.burnout) * (1 - Math.abs(inputs.accel))
            : 1;
    const forwardForce =
        evaluateCurve(forwardFrictionCurve, Math.abs(forwardSlip)) *
        -Math.sign(forwardSlip) *
        grip *
        /**
         * The gas pedal also brakes the car from a standstill, and boosting that would change every
         * launch.
         */
        (inputs.accel === 0 && Math.abs(engineOnlyRpm) < Math.abs(rawRpm)
            ? 1 + (brakeGrip - 1) * inputs.brake
            : 1);
    /** Meters per second the tread slides along the ground beyond where the tire grips best. */
    const spinSpeed =
        (Math.max(0, Math.abs(forwardSlip) - peakGripSlip) / 0.01 / (Math.PI * 100)) *
        circumference;
    /**
     * Randomation gives a spinning tire its full sideways grip, pushing whichever way the car
     * slides however slowly. Here a spinning tire's grip points along the tread's slide, so its
     * sideways share shrinks the faster it spins, the way a real tire's friction circle splits its
     * grip.
     */
    const sidewaysShare =
        spinSpeed > 0 ? Math.abs(sidewaysVelocity) / Math.hypot(sidewaysVelocity, spinSpeed) : 1;
    const isSpinning = spinSpeed > 0 && Math.abs(currentRpm) > Math.abs(rawRpm);
    const sidewaysForce =
        evaluateCurve(tuning.sidewaysFrictionCurve, Math.abs(sidewaysSlip - forwardSlip)) *
        -Math.sign(sidewaysSlip) *
        tuning.sidewaysFriction *
        surfaceGrip *
        burnoutGripFactor *
        sidewaysShare;
    const frictionMultiplier =
        0.5 + (1 - compression) * 0.5 * clamp01(Math.abs(sidewaysVelocity) * 10);
    const frictionForce = lerpVectors({
        from: wheel.frictionForce,
        to: addVectors(
            /**
             * Randomation's multiplier halves a tire's grip while the car isn't sliding sideways.
             * Engine demand, not grip, limits a tire that holds the road, so that only shows on a
             * spinning tire, where halving its push stalls the car's acceleration on a loose
             * surface.
             */
            scaleVector(forward, forwardForce * (isSpinning ? 1 : frictionMultiplier)),
            scaleVector(right, sidewaysForce * frictionMultiplier),
        ),
        amount: 0.5,
    });
    const burnoutSpinForce =
        inputs.burnout > 0 && tuning.isDriven
            ? scaleVector(
                  forward,
                  -side *
                      inputs.steerInput *
                      inputs.burnoutSpin *
                      currentRpm *
                      Math.min(0.1, torque) *
                      0.001 *
                      inputs.burnout,
              )
            : zeroVector;
    const hardContact: BodyContact | undefined =
        contactDistance < 0
            ? {
                  depth: -contactDistance * up.y,
                  friction: bumpStopFriction,
                  normal: normalizeVector(
                      lerpVectors({
                          from: up,
                          to: ground.normal,
                          amount: bumpStopSlopeShare,
                      }),
                  ),
                  point: contactPoint,
              }
            : undefined;

    return {
        acceleration: addAccelerations(
            getAccelerationAtPoint({
                body,
                force: springForce,
                point: contactPoint,
                shape,
            }),
            getAccelerationAtPoint({
                body,
                force: frictionForce,
                point: center,
                shape,
            }),
            getAccelerationAtPoint({
                body,
                force: scaleVector(forward, -forwardVelocity * surfaceTraits[surface].rollingDrag),
                point: contactPoint,
                shape,
            }),
            getAccelerationAtPoint({
                body,
                force: burnoutSpinForce,
                point: pivot,
                shape,
            }),
            tireImpact,
        ),
        contacts: hardContact
            ? [
                  ...wallContacts,
                  hardContact,
              ]
            : wallContacts,
        wheel: {
            ...nextWheel,
            frictionForce,
        },
    };
}

/**
 * Meters a tire's sideways sweep rides above the tire's bottom, so the road it rolls on never
 * counts.
 */
const tireSweepClearance = 0.03;
/**
 * A surface whose normal points up more than this is a slope the suspension rolls the tire up, like
 * a ramp or speed bump, rather than a face it hits.
 */
const maxTireImpactNormalY = 0.8;
/**
 * Share of a tire's speed into a curb's face that the hit takes out. The tire squashes and rides on
 * up over the curb with the rest, rather than stopping against it like a wall.
 */
const tireImpactShare = 0.5;
/** Most speed, in meters per second, that a curb's face takes out of a tire hitting it. */
const tireImpactSpeed = 5;

/**
 * The shove a curb's face gives a tire that hits it. A fast tire moves past a curb in a single
 * step, before the suspension ever finds it, so this sweeps the tire along the step's path instead.
 * Only the tire's sideways motion counts: a tire rolling straight at a curb climbs it on its
 * suspension.
 */
function getTireImpact({
    axle,
    body,
    center,
    dtSeconds,
    radius,
    shape,
    width,
    world,
}: Readonly<{
    body: Readonly<RigidBody>;
    shape: Readonly<BodyShape>;
    world: Readonly<VehicleWorld>;
    center: Readonly<Vector3>;
    axle: Readonly<Vector3>;
    radius: number;
    width: number;
    dtSeconds: number;
}>) {
    const velocity = getPointVelocity(body, center);
    const sideways = scaleVector(
        axle,
        dotVectors({
            left: velocity,
            right: axle,
        }),
    );
    const translation = createVector({
        x: velocity.x * dtSeconds,
        y: 0,
        z: velocity.z * dtSeconds,
    });
    const hit = castBall({
        from: subtractVectors({
            left: createVector({
                ...center,
                y: center.y - radius + tireSweepClearance + width / 2,
            }),
            right: translation,
        }),
        /**
         * The tire's bottom, where it strikes a curb's face square on. A ball the size of the whole
         * tire would only graze the curb's top edge, which looks like a gentle slope.
         */
        radius: width / 2,
        translation,
        world,
    });
    const intoSpeed =
        hit && hit.normal.y < maxTireImpactNormalY
            ? -dotVectors({
                  left: sideways,
                  right: hit.normal,
              })
            : 0;

    return hit && intoSpeed > 0
        ? getAccelerationAtPoint({
              body,
              force: scaleVector(
                  hit.normal,
                  Math.min(intoSpeed * tireImpactShare, tireImpactSpeed) /
                      getImpulseResistance({
                          body,
                          direction: hit.normal,
                          offset: subtractVectors({
                              left: hit.point,
                              right: body.centerOfMass,
                          }),
                          shape,
                      }) /
                      dtSeconds,
              ),
              point: hit.point,
              shape,
          })
        : noAcceleration;
}

/**
 * Keeps the tire itself out of the ground, which the suspension stops doing once the car tips far
 * onto its side or roof.
 */
function getTireGroundContact({
    axle,
    center,
    radius,
    width,
    world,
}: Readonly<{
    axle: Readonly<Vector3>;
    center: Readonly<Vector3>;
    radius: number;
    width: number;
    world: Readonly<VehicleWorld>;
}>): BodyContact | undefined {
    const down = projectOnPlane({
        normal: axle,
        vector: scaleVector(yAxis, -1),
    });
    const downLength = getVectorLength(down);
    const lowest = addVectors(
        addVectors(center, downLength ? scaleVector(down, radius / downLength) : zeroVector),
        scaleVector(axle, (-Math.sign(axle.y) * width) / 2),
    );
    const ground = probeGround({
        bottom: lowest.y,
        point: lowest,
        radius: width / 2,
        world,
    });
    const depth = ground.height - lowest.y;

    return depth > 0
        ? {
              depth: depth * ground.normal.y,
              friction: bumpStopFriction,
              normal: ground.normal,
              point: lowest,
          }
        : undefined;
}

/** Keeps a tire's outside from passing through the garage walls. */
function getWheelWallContact({
    center,
    radius,
    world,
}: Readonly<{
    center: Readonly<Vector3>;
    radius: number;
    world: Readonly<VehicleWorld>;
}>): BodyContact | undefined {
    const penetration = findWallPenetration({
        margin: radius,
        point: center,
        world,
    });

    return penetration
        ? {
              ...penetration,
              friction: 0.3,
              point: center,
          }
        : undefined;
}

/**
 * Each wheel's share of the car's mass. A real wheel and tire is a few percent of a car, enough
 * that spinning them up or braking them in the air tips the car a little.
 */
const wheelMassFraction = 0.015;

/**
 * The twist an airborne car's body gets back from its wheels speeding up or slowing down: throttle
 * lifts the nose and braking spinning wheels drops it. Randomation has no such effect.
 */
export function getWheelSpinReaction({
    body,
    dtSeconds,
    next,
    previous,
    shape,
    tunings,
}: Readonly<{
    body: Readonly<RigidBody>;
    shape: Readonly<BodyShape>;
    previous: Readonly<Record<string, Readonly<WheelState>>>;
    next: Readonly<Record<string, Readonly<WheelState>>>;
    tunings: Readonly<Record<string, Readonly<WheelTuning>>>;
    dtSeconds: number;
}>): BodyAcceleration {
    if (!dtSeconds) {
        return noAcceleration;
    }
    /** Wheel inertia relative to the car's mass, since the body's inertia is per unit mass too. */
    const spinChange = Object.keys(next).reduce((sum, position) => {
        const wheel = next[position];
        const before = previous[position];
        const tuning = tunings[position];
        if (!wheel || !before || !tuning) {
            return sum;
        }
        return (
            sum +
            wheelMassFraction *
                0.5 *
                tuning.tireRadius ** 2 *
                (wheel.currentRpm - before.currentRpm) *
                degreesToRadians
        );
    }, 0);

    return {
        angular: rotateVector(
            body.rotation,
            createVector({
                x: (-spinChange / dtSeconds) * shape.inverseInertia.x,
                y: 0,
                z: 0,
            }),
        ),
        linear: zeroVector,
    };
}
