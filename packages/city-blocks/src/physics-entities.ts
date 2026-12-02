import {defineAnthaMod, type ModExecuteParams} from '@antha/engine';
import {
    BodyType,
    createAnthaEntity3dSuite,
    ShapeType,
    type BaseEntity3d,
    type Hit3d,
    type PhysicsWorld3d,
} from '@antha/entity-3d';
import {assertWrap} from '@augment-vir/assert';
import {type WheelContact} from '@evir/driving-common/src/road-network.js';
import {type AnyDuration} from 'date-vir';
import {createBox, createCityPhysicsShapes} from './city-physics-shapes.js';
import {type CityExtraState, type CityState} from './city-state.js';
import {getPointVelocity, type RigidBody} from './physics/rigid-body.js';
import {getRigidBodyBoxes} from './physics/skirt.js';
import {
    addVectors,
    createVector,
    mirrorAngularVelocity,
    mirrorQuaternion,
    mirrorVector,
    rotateVector,
    scaleVector,
    subtractVectors,
    type Vector3,
} from './physics/vector.js';
import {carPresets, type CarPreset} from './physics/vehicle-preset.js';
import {
    accelerateVehicle,
    applyHit,
    getVehicleView,
    minHitSpeed,
    type VehicleSimulation,
} from './physics/vehicle-sim.js';
import {type VehicleWorld} from './physics/vehicle-world.js';

/** The car's own physics was tuned at about this rate, so Box3D steps at it too. */
const physicsStep = {
    seconds: 1 / 120,
} as const satisfies AnyDuration;
/**
 * Box3D only uses the car's mass against other moving bodies, and every force the car's physics
 * makes is already an acceleration, so any reasonable mass works.
 */
const carMass = 1200;
/** Box3D also reports contacts that are about to touch. Closer than this counts as touching. */
const touchingSeparation = 0.02;
/** Meters below the ground that a wheel's sweep down gives up at. */
const wheelSweepFloor = -1;
/** Meters around the thin sweep from a wheel's center, for when the wheel's own sweep is blocked. */
const centerSweepRadius = 0.01;
/** A surface whose normal points up more than this holds a wheel up rather than walling it in. */
const minGroundNormalY = 0.5;

const {defineEntity, updateEntitiesMod} = createAnthaEntity3dSuite<CityExtraState>({
    physics: {
        stepDuration: physicsStep,
    },
});

export {updateEntitiesMod};

/** Everything in the city the car's body or wheels can hit. */
export class CityEntity extends defineEntity({
    key: 'city',
    physics() {
        return {
            shapes: createCityPhysicsShapes(),
            type: BodyType.Static,
        };
    },
}) {}

function getCarShapes(preset: CarPreset) {
    return getRigidBodyBoxes(carPresets[preset].bodyBoxes).map((box) => {
        return createBox({
            center: mirrorVector(box.center),
            size: scaleVector(box.halfSize, 2),
        });
    });
}

/** The scene's pose of the body's origin, from where the car's physics has its center of mass. */
function getSceneOrigin(vehicle: Readonly<VehicleSimulation>) {
    return mirrorVector(
        subtractVectors({
            left: vehicle.body.centerOfMass,
            right: rotateVector(vehicle.body.rotation, vehicle.shape.centerOfMassOffset),
        }),
    );
}

/**
 * The car being driven. Box3D moves its body and pushes it out of everything it hits; the car's own
 * physics adds the wheel, engine, and assist forces before each step.
 */
export class CarEntity extends defineEntity({
    key: 'car',
    physics: {
        enableHitEvents: true,
        gravityScale: 0,
        isBullet: true,
        type: BodyType.Dynamic,
    },
    touches: [
        CityEntity,
    ],
}) {
    /** The body the car's physics last saw, so a new one means the game moved the car itself. */
    protected syncedBody: Readonly<RigidBody> | undefined;
    protected syncedPreset: CarPreset | undefined;
    /**
     * Velocity added only to lift the car out of the ground. Box3D keeps it until the next write,
     * so every read until then takes it back out.
     */
    protected correctionVelocity: Vector3 = {
        x: 0,
        y: 0,
        z: 0,
    };
    /** The body before Box3D's latest step, for how fast the car was going into what it hit. */
    protected preStepBody: Readonly<RigidBody> | undefined;
    protected world: VehicleWorld | undefined;

    public override async initInstance() {
        await super.initInstance();
        this.world = createCityVehicleWorld(this.state.entityStore.physicsWorld);
        this.physics.setSleepEnabled(false);
        this.state.entityStore.physicsWorld.setHitEventThreshold(minHitSpeed);
    }

    /** Brings the car's physics and Box3D's body back in line, and returns the up-to-date car. */
    protected sync({
        state,
        vehicle,
    }: Readonly<{state: Partial<CityState>; vehicle: Readonly<VehicleSimulation>}>) {
        if (vehicle.preset !== this.syncedPreset) {
            this.physics.setShapes(getCarShapes(vehicle.preset));
            this.physics.setMassData({
                center: mirrorVector(vehicle.shape.centerOfMassOffset),
                mass: carMass,
                rotationalInertia: {
                    x: {
                        x: carMass / vehicle.shape.inverseInertia.x,
                        y: 0,
                        z: 0,
                    },
                    y: {
                        x: 0,
                        y: carMass / vehicle.shape.inverseInertia.y,
                        z: 0,
                    },
                    z: {
                        x: 0,
                        y: 0,
                        z: carMass / vehicle.shape.inverseInertia.z,
                    },
                },
            });
            this.syncedPreset = vehicle.preset;
        }

        if (vehicle.body !== this.syncedBody) {
            this.physics.setRotation(mirrorQuaternion(vehicle.body.rotation));
            this.physics.setPosition(getSceneOrigin(vehicle));
            this.correctionVelocity = {
                x: 0,
                y: 0,
                z: 0,
            };
            this.writeVelocity(vehicle.body);
            this.syncedBody = vehicle.body;

            return vehicle;
        }

        const rotation = mirrorQuaternion(this.physics.getRotation());
        const body: RigidBody = {
            angularVelocity: mirrorAngularVelocity(this.physics.getAngularVelocity()),
            centerOfMass: addVectors(
                mirrorVector(this.physics.getPosition()),
                rotateVector(rotation, vehicle.shape.centerOfMassOffset),
            ),
            rotation,
            velocity: subtractVectors({
                left: mirrorVector(this.physics.getVelocity()),
                right: this.correctionVelocity,
            }),
        };
        const synced = {
            ...vehicle,
            body,
        };

        state.vehicle = synced;
        this.syncedBody = body;

        return synced;
    }

    protected writeVelocity(body: Readonly<RigidBody>) {
        this.physics.setVelocity(mirrorVector(addVectors(body.velocity, this.correctionVelocity)));
        this.physics.setAngularVelocity(mirrorAngularVelocity(body.angularVelocity));
    }

    public override update({state}: Readonly<ModExecuteParams<CityState>>) {
        if (!state.vehicle || !state.vehicleInputs) {
            return;
        }

        const vehicle = this.sync({
            state,
            vehicle: state.vehicle,
        });
        const isBodyTouching = this.physics
            .getContacts()
            .some((contact) => contact.separation < touchingSeparation);
        const accelerated = accelerateVehicle({
            dtSeconds: physicsStep.seconds,
            inputs: state.vehicleInputs,
            isBodyTouching,
            vehicle,
            world: assertWrap.isDefined(this.world),
        });

        /** Box3D moves the body, so all the car's physics can do is ask for the push out. */
        this.correctionVelocity = scaleVector(
            subtractVectors({
                left: accelerated.body.centerOfMass,
                right: vehicle.body.centerOfMass,
            }),
            1 / physicsStep.seconds,
        );
        this.preStepBody = accelerated.body;
        this.writeVelocity(accelerated.body);
        state.vehicle = accelerated;
        this.syncedBody = accelerated.body;
        /** A shift press is one gear, not one per step. */
        state.vehicleInputs = {
            ...state.vehicleInputs,
            gearChange: 0,
        };
    }

    public override contactHit(otherEntity: BaseEntity3d, hit: Hit3d) {
        const vehicle = this.sync({
            state: this.state,
            vehicle: this.state.vehicle,
        });
        const point = mirrorVector(hit.point);

        this.state.vehicle = applyHit({
            contact: {
                normal: mirrorVector(hit.normal),
                point,
            },
            hitVelocity: scaleVector(getPointVelocity(this.preStepBody ?? vehicle.body, point), -1),
            vehicle,
        });
    }

    public override render({state}: Readonly<ModExecuteParams<CityState>>) {
        if (!state.vehicle) {
            return;
        }

        const vehicle = this.sync({
            state,
            vehicle: state.vehicle,
        });
        /** Where the view sits between Box3D's last two steps, so the car moves smoothly. */
        const rotation = mirrorQuaternion(this.view.quaternion);

        state.vehicleView = getVehicleView({
            ...vehicle,
            body: {
                ...vehicle.body,
                centerOfMass: addVectors(
                    mirrorVector(this.view.position),
                    rotateVector(rotation, vehicle.shape.centerOfMassOffset),
                ),
                rotation,
            },
        });
    }
}

/**
 * The car's wheels resting on the same city shapes that its body hits. Each wheel is swept down as
 * a ball from as high as it can roll up a step, so a taller step walls it in instead.
 */
export function createCityVehicleWorld(physicsWorld: Readonly<PhysicsWorld3d>): VehicleWorld {
    const filter = {
        category: CarEntity.collision.category,
        mask: CityEntity.collision.category,
    };

    function sweepDown({
        point,
        radius,
        startY,
    }: Readonly<{point: Readonly<{x: number; z: number}>; radius: number; startY: number}>) {
        const hit = physicsWorld.castShape({
            filter,
            position: {
                x: point.x,
                y: startY,
                z: point.z,
            },
            shape: {
                radius,
                type: ShapeType.Sphere,
            },
            translation: {
                x: 0,
                y: wheelSweepFloor - startY,
                z: 0,
            },
        });

        /** A sweep that starts inside a shape stops at once with no normal. */
        return hit && hit.normal.y > 0 ? hit : undefined;
    }

    function findWall({
        center,
        radius,
    }: Readonly<{center: Readonly<{x: number; y: number; z: number}>; radius: number}>) {
        return physicsWorld
            .collideMover({
                capsule: {
                    center1: {
                        x: 0,
                        y: 0,
                        z: 0,
                    },
                    center2: {
                        x: 0,
                        y: 0,
                        z: 0,
                    },
                    radius,
                },
                filter,
                position: center,
            })
            .reduce<WheelContact['wall']>((deepest, plane) => {
                const across = Math.hypot(plane.normal.x, plane.normal.z);

                return plane.normal.y < minGroundNormalY &&
                    across > 0 &&
                    plane.offset > (deepest?.depth ?? 0)
                    ? {
                          depth: plane.offset,
                          outward: {
                              x: plane.normal.x / across,
                              z: plane.normal.z / across,
                          },
                      }
                    : deepest;
            }, undefined);
    }

    return {
        castBall({from, radius, translation}) {
            const hit = physicsWorld.castShape({
                filter,
                position: from,
                shape: {
                    radius,
                    type: ShapeType.Sphere,
                },
                translation,
            });

            /** A sweep that starts inside a shape stops at once with no normal. */
            return hit && (hit.normal.x || hit.normal.y || hit.normal.z)
                ? {
                      normal: createVector(hit.normal),
                      point: createVector(hit.point),
                  }
                : undefined;
        },
        getWheelContact({point, radius, wheelBottom}) {
            const climbHit = sweepDown({
                point,
                radius,
                startY: wheelBottom + 2 * radius,
            });
            /** Something too tall to roll up onto stands over the wheel. */
            const blockedHit = climbHit
                ? undefined
                : sweepDown({
                      point,
                      radius,
                      startY: wheelBottom + radius,
                  });
            /**
             * A wheel pressed against a building starts both sweeps inside it, so they find
             * nothing. A thin sweep from the wheel's center, which the wall push keeps outside the
             * building, still finds the ground under it.
             */
            const centerHit =
                climbHit || blockedHit
                    ? undefined
                    : sweepDown({
                          point,
                          radius: centerSweepRadius,
                          startY: wheelBottom + radius,
                      });
            const hit = climbHit ?? blockedHit ?? centerHit;

            return {
                height: hit ? hit.point.y + hit.normal.y * radius - radius : wheelSweepFloor,
                push: hit
                    ? {
                          x: hit.normal.x / hit.normal.y,
                          z: hit.normal.z / hit.normal.y,
                      }
                    : {
                          x: 0,
                          z: 0,
                      },
                wall: climbHit
                    ? undefined
                    : findWall({
                          center: {
                              x: point.x,
                              y: wheelBottom + radius,
                              z: point.z,
                          },
                          radius,
                      }),
            };
        },
    };
}

/**
 * Clears the corners of the camera's near plane, so a camera stopped against a wall doesn't show
 * through it.
 */
const cameraClearance = 0.5;

/**
 * Pulls the camera in along its line from `pivot` to just short of the first building, wall, or
 * ground it would end up in, so the view isn't blocked by them. A camera with a clear line stays
 * put.
 */
export function clipCameraToCity({
    camera,
    physicsWorld,
    pivot,
}: Readonly<{
    camera: Readonly<Vector3>;
    physicsWorld: Readonly<PhysicsWorld3d>;
    pivot: Readonly<Vector3>;
}>) {
    const translation = subtractVectors({
        left: camera,
        right: pivot,
    });
    const hit = physicsWorld.castShape({
        filter: {
            category: CarEntity.collision.category,
            mask: CityEntity.collision.category,
        },
        position: pivot,
        shape: {
            radius: cameraClearance,
            type: ShapeType.Sphere,
        },
        translation,
    });

    /** A sweep that starts inside a shape stops at once with no normal, and blocks nothing. */
    return hit && (hit.normal.x || hit.normal.y || hit.normal.z)
        ? addVectors(pivot, scaleVector(translation, hit.fraction))
        : createVector(camera);
}

/** Adds the city and the car to each new entity store. */
export function createSpawnMod() {
    const spawnedStores = new WeakSet<object>();

    return defineAnthaMod<CityState>({
        modName: 'city-spawn',
        async execute({state}) {
            if (!state.entityStore || spawnedStores.has(state.entityStore)) {
                return;
            }
            spawnedStores.add(state.entityStore);
            await state.entityStore.addEntity(CityEntity);
            await state.entityStore.addEntity(CarEntity);
        },
    });
}
