import {defineAnthaMod} from '@antha/engine';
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
import {defineShape} from 'object-shape-tester';
import {createBox, createCityPhysicsShapes} from './city-physics-shapes.js';
import {type CityExtraState, type CityPlayer, type CityState} from './city-state.js';
import {getPointVelocity, type RigidBody} from './physics/rigid-body.js';
import {getRigidBodyBoxes} from './physics/skirt.js';
import {
    addVectors,
    clampVectorLength,
    createVector,
    dotVectors,
    getVectorLength,
    mirrorAngularVelocity,
    mirrorQuaternion,
    mirrorVector,
    normalizeVector,
    rotateVector,
    scaleVector,
    subtractVectors,
    type Quaternion,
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
/**
 * A car axis that flattens to less than this length is nearly vertical, so it has no ground
 * direction.
 */
const minGroundAxisLength = 0.1;
/** Cars overlapping each other less than this are left to Box3D's contacts. */
const carOverlapSlop = 0.05;
/** Meters per second that a car moves out of another car it is stuck inside. */
const carPushOutSpeed = 10;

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
        return {
            ...createBox({
                center: mirrorVector(box.center),
                size: scaleVector(box.halfSize, 2),
            }),
            enablePreSolve: true,
        };
    });
}

const boxCornerSigns = [
    -1,
    1,
];

/** A car's pose in Box3D's world, with the corners of its collision boxes. */
type CarOutline = {
    corners: Vector3[];
    rotation: Quaternion;
};

function getCarOutline({
    position,
    preset,
    rotation,
}: Readonly<{position: Vector3; preset: CarPreset; rotation: Quaternion}>): CarOutline {
    return {
        corners: getRigidBodyBoxes(carPresets[preset].bodyBoxes).flatMap((box) => {
            return boxCornerSigns.flatMap((xSign) => {
                return boxCornerSigns.flatMap((ySign) => {
                    return boxCornerSigns.map((zSign) => {
                        return addVectors(
                            position,
                            rotateVector(
                                rotation,
                                mirrorVector({
                                    x: box.center.x + xSign * box.halfSize.x,
                                    y: box.center.y + ySign * box.halfSize.y,
                                    z: box.center.z + zSign * box.halfSize.z,
                                }),
                            ),
                        );
                    });
                });
            });
        }),
        rotation,
    };
}

function getSpan({axis, corners}: Readonly<{axis: Vector3; corners: ReadonlyArray<Vector3>}>) {
    const projections = corners.map((corner) => {
        return dotVectors({
            left: corner,
            right: axis,
        });
    });

    return {
        max: Math.max(...projections),
        min: Math.min(...projections),
    };
}

/** The car's sideways and forward directions, flattened onto the ground. */
function getGroundAxes(rotation: Readonly<Quaternion>) {
    return [
        {
            x: 1,
            y: 0,
            z: 0,
        },
        {
            x: 0,
            y: 0,
            z: 1,
        },
    ]
        .map((localAxis) => {
            const axis = rotateVector(rotation, localAxis);
            const flat = {
                ...axis,
                y: 0,
            };
            const length = getVectorLength(flat);

            return length > minGroundAxisLength ? scaleVector(flat, 1 / length) : undefined;
        })
        .filter((axis) => axis != undefined);
}

/**
 * The shortest move along the ground that takes `car` out of `other`, or undefined when they don't
 * overlap by more than {@link carOverlapSlop}. Boxes around both cars' collision boxes stand in for
 * the boxes themselves.
 */
function getCarPushOut({car, other}: Readonly<{car: CarOutline; other: CarOutline}>) {
    const up = {
        x: 0,
        y: 1,
        z: 0,
    };
    const carHeight = getSpan({
        axis: up,
        corners: car.corners,
    });
    const otherHeight = getSpan({
        axis: up,
        corners: other.corners,
    });
    const heightOverlap =
        Math.min(carHeight.max, otherHeight.max) - Math.max(carHeight.min, otherHeight.min);

    if (heightOverlap <= carOverlapSlop) {
        return undefined;
    }

    const pushes = [
        ...getGroundAxes(car.rotation),
        ...getGroundAxes(other.rotation),
    ].map((axis) => {
        const carSpan = getSpan({
            axis,
            corners: car.corners,
        });
        const otherSpan = getSpan({
            axis,
            corners: other.corners,
        });
        const depthAlongAxis = otherSpan.max - carSpan.min;
        const depthAgainstAxis = carSpan.max - otherSpan.min;

        return depthAlongAxis < depthAgainstAxis
            ? {
                  depth: depthAlongAxis,
                  direction: axis,
              }
            : {
                  depth: depthAgainstAxis,
                  direction: scaleVector(axis, -1),
              };
    });
    const shortest = pushes.reduce<(typeof pushes)[number] | undefined>(
        (best, push) => (best && best.depth <= push.depth ? best : push),
        undefined,
    );

    return shortest && shortest.depth > carOverlapSlop
        ? scaleVector(shortest.direction, shortest.depth - carOverlapSlop)
        : undefined;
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
 * One player's car. Box3D moves its body and pushes it out of everything it hits, other cars
 * included; the car's own physics adds the wheel, engine, and assist forces before each step.
 */
export class CarEntity extends defineEntity({
    key: 'car',
    paramsShape: defineShape({
        playerPosition: 0,
    }),
    touchesSelf: true,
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
    /** How far the car is moving out of other cars it is inside of this step. */
    protected pushOut: Vector3 | undefined;

    public override async initInstance() {
        await super.initInstance();
        this.world = createCityVehicleWorld(this.state.entityStore.physicsWorld);
        this.physics.setSleepEnabled(false);
        this.state.entityStore.physicsWorld.setHitEventThreshold(minHitSpeed);
        this.state.entityStore.physicsWorld.setHooks({
            preSolve: ({entityA, entityB, normal}) => {
                const carA = this.state.entityStore.getEntity(entityA);
                const carB = this.state.entityStore.getEntity(entityB);

                if (!(carA instanceof CarEntity) || !(carB instanceof CarEntity)) {
                    return true;
                }

                const cars = [
                    carA,
                    carB,
                ];

                /**
                 * A car that just recovered drives through other cars until it stops blinking. Cars
                 * being pushed out of each other skip a contact pushing them up and down, whose
                 * friction holds them in.
                 */
                return !(
                    cars.some((car) => car.isBlinking()) ||
                    (Math.abs(normal.y) > minGroundNormalY && cars.some((car) => car.pushOut))
                );
            },
        });
    }

    protected isBlinking() {
        return (this.getPlayer()?.vehicle.blinkSeconds ?? 0) > 0;
    }

    /** Undefined until the car's physics has first given Box3D its shapes. */
    protected getOutline() {
        return this.syncedPreset
            ? getCarOutline({
                  position: this.physics.getPosition(),
                  preset: this.syncedPreset,
                  rotation: this.physics.getRotation(),
              })
            : undefined;
    }

    /** The car's velocity as Box3D moves it, less the push out of the ground. */
    protected getBoxVelocity() {
        return subtractVectors({
            left: mirrorVector(this.physics.getVelocity()),
            right: this.correctionVelocity,
        });
    }

    /**
     * Box3D pushes cars that are deep inside each other apart along the way they overlap least,
     * which for two cars on the ground can be up and down, where the wheels hold them in place. So
     * cars that end up inside each other are also pushed apart along the ground.
     */
    protected pushOutOfCars(body: Readonly<RigidBody>): RigidBody {
        const outline = this.isBlinking() ? undefined : this.getOutline();
        const overlaps = outline
            ? [...this.state.entityStore.getEntities(CarEntity)]
                  .filter((other) => other !== this && !other.isBlinking())
                  .map((other) => {
                      const otherOutline = other.getOutline();
                      const push =
                          otherOutline &&
                          getCarPushOut({
                              car: outline,
                              other: otherOutline,
                          });

                      return push
                          ? {
                                otherVelocity: other.getBoxVelocity(),
                                push: mirrorVector(push),
                            }
                          : undefined;
                  })
                  .filter((overlap) => overlap != undefined)
            : [];

        /** The other car pushes itself out the other half of the way. */
        this.pushOut = overlaps.length
            ? clampVectorLength(
                  scaleVector(addVectors(...overlaps.map(({push}) => push)), 0.5),
                  carPushOutSpeed * physicsStep.seconds,
              )
            : undefined;

        return this.pushOut
            ? {
                  ...body,
                  centerOfMass: addVectors(body.centerOfMass, this.pushOut),
                  /**
                   * Without Box3D's contact, nothing else stops the cars from driving on into each
                   * other, so each takes out half of their speed toward each other.
                   */
                  velocity: overlaps.reduce((velocity, {otherVelocity, push}) => {
                      const direction = normalizeVector(push);
                      const closingSpeed = dotVectors({
                          left: subtractVectors({
                              left: velocity,
                              right: otherVelocity,
                          }),
                          right: direction,
                      });

                      return closingSpeed < 0
                          ? addVectors(velocity, scaleVector(direction, -closingSpeed / 2))
                          : velocity;
                  }, body.velocity),
              }
            : body;
    }

    /** This car's player, until they leave and the car is removed. */
    protected getPlayer() {
        return this.state.players[this.params.playerPosition];
    }

    /** Brings the car's physics and Box3D's body back in line, and returns the up-to-date car. */
    protected sync(player: CityPlayer) {
        if (player.vehicle.preset !== this.syncedPreset) {
            this.physics.setShapes(getCarShapes(player.vehicle.preset));
            this.physics.setMassData({
                center: mirrorVector(player.vehicle.shape.centerOfMassOffset),
                mass: carMass,
                rotationalInertia: {
                    x: {
                        x: carMass / player.vehicle.shape.inverseInertia.x,
                        y: 0,
                        z: 0,
                    },
                    y: {
                        x: 0,
                        y: carMass / player.vehicle.shape.inverseInertia.y,
                        z: 0,
                    },
                    z: {
                        x: 0,
                        y: 0,
                        z: carMass / player.vehicle.shape.inverseInertia.z,
                    },
                },
            });
            this.syncedPreset = player.vehicle.preset;
        }

        if (player.vehicle.body !== this.syncedBody) {
            this.physics.setRotation(mirrorQuaternion(player.vehicle.body.rotation));
            this.physics.setPosition(getSceneOrigin(player.vehicle));
            this.correctionVelocity = {
                x: 0,
                y: 0,
                z: 0,
            };
            this.writeVelocity(player.vehicle.body);
            this.syncedBody = player.vehicle.body;

            return player.vehicle;
        }

        const rotation = mirrorQuaternion(this.physics.getRotation());
        const body: RigidBody = {
            angularVelocity: mirrorAngularVelocity(this.physics.getAngularVelocity()),
            centerOfMass: addVectors(
                mirrorVector(this.physics.getPosition()),
                rotateVector(rotation, player.vehicle.shape.centerOfMassOffset),
            ),
            rotation,
            velocity: this.getBoxVelocity(),
        };
        const synced = {
            ...player.vehicle,
            body,
        };

        player.vehicle = synced;
        this.syncedBody = body;

        return synced;
    }

    protected writeVelocity(body: Readonly<RigidBody>) {
        this.physics.setVelocity(mirrorVector(addVectors(body.velocity, this.correctionVelocity)));
        this.physics.setAngularVelocity(mirrorAngularVelocity(body.angularVelocity));
    }

    public override update() {
        const player = this.getPlayer();

        if (!player) {
            return;
        }

        const vehicle = this.sync(player);
        const isBodyTouching = this.physics
            .getContacts()
            .some((contact) => contact.separation < touchingSeparation);
        const driven = accelerateVehicle({
            dtSeconds: physicsStep.seconds,
            inputs: player.vehicleInputs,
            isBodyTouching,
            vehicle,
            world: assertWrap.isDefined(this.world),
        });
        const accelerated = {
            ...driven,
            body: this.pushOutOfCars(driven.body),
        };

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
        player.vehicle = accelerated;
        this.syncedBody = accelerated.body;
        /** A shift press is one gear, not one per step. */
        player.vehicleInputs = {
            ...player.vehicleInputs,
            gearChange: 0,
        };
    }

    public override contactHit(otherEntity: BaseEntity3d, hit: Hit3d) {
        const player = this.getPlayer();

        if (!player) {
            return;
        }

        const vehicle = this.sync(player);
        const point = mirrorVector(hit.point);
        const normal = mirrorVector(hit.normal);
        const ownHitVelocity = scaleVector(
            getPointVelocity(this.preStepBody ?? vehicle.body, point),
            -1,
        );
        const ownApproachSpeed = dotVectors({
            left: ownHitVelocity,
            right: normal,
        });

        player.vehicle = applyHit({
            contact: {
                normal,
                point,
            },
            /**
             * Box3D's `approachSpeed` is how fast the two shapes closed on each other, while the
             * point velocity is this car's own, so two cars driving the same way would register
             * each other's full speed. Car-to-car hits shrink it to the closing speed.
             */
            hitVelocity:
                otherEntity instanceof CarEntity && ownApproachSpeed > hit.approachSpeed
                    ? scaleVector(ownHitVelocity, hit.approachSpeed / ownApproachSpeed)
                    : ownHitVelocity,
            vehicle,
        });
    }

    public override render() {
        const player = this.getPlayer();

        if (!player) {
            return;
        }

        const vehicle = this.sync(player);
        /** Where the view sits between Box3D's last two steps, so the car moves smoothly. */
        const rotation = mirrorQuaternion(this.view.quaternion);

        player.vehicleView = getVehicleView({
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

/** Adds the city to each new entity store. Players' cars come and go as they join and leave. */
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
        },
    });
}
