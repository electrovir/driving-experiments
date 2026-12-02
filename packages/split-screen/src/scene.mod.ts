// cspell:words fxaa prepass
import {defineAnthaMod} from '@antha/engine';
import {type PhysicsWorld3d} from '@antha/entity-3d';
import {type ApplicationOptions, type Container} from '@antha/graphics-2d';
import {
    AmbientLight,
    Camera3D,
    DirectionalLight,
    View3D,
    type Material3D,
    type View3DOptions,
} from '@antha/graphics-3d';
import {actOnBinding, getDirectionalInputVector, InputDeviceKey} from '@antha/input';
import {createArray, getEnumValues, getOrSetFromMap} from '@augment-vir/common';
import {
    createCameraOrbit,
    updateCameraOrbit,
    type CameraOrbit,
} from '@evir/driving-common/src/camera-orbit.js';
import {followCar, type ChaseCamera} from '@evir/driving-common/src/chase-camera.js';
import {DriveBinding} from '@evir/driving-common/src/drive-binding.js';
import {getPhysicsStepSeconds} from '@evir/driving-common/src/physics-step.js';
import {FxaaEffect} from '@pixi/3d/extras';
import {convertDuration, type AnyDuration} from 'date-vir';
import {getBodyBounds, LampKind, wheelPositions} from './car-layout.js';
import {createCarModel, type CarModel} from './car-model.js';
import {
    addCarShade,
    bakeCarShadeField,
    packCarShade,
    setCarShades,
    type CarShadeField,
    type PackedCarShade,
} from './car-shade-field.js';
import {getPlayerPaint} from './car-style.js';
import {CityBinding} from './city-binding.js';
import {cityBoundary, cityLayout} from './city-layout.js';
import {type CityState} from './city-state.js';
import {createCityWorld} from './city-world.js';
import {DepthPrepass} from './depth-prepass.js';
import {DepthShadowEffect, getCappedPixelRatio} from './depth-shadow-effect.js';
import {getHeading, getLampStrengths} from './effect-rates.js';
import {createEffects, resetEffectTrails, updateEffects, type Effects} from './effects.js';
import {clipCameraToCity} from './physics-entities.js';
import {
    addVectors,
    clamp01,
    getVectorLength,
    rotateVector,
    subtractVectors,
    type Vector3,
} from './physics/vector.js';
import {carPresets, type CarPreset} from './physics/vehicle-preset.js';
import {recoveryBlink} from './physics/vehicle-sim.js';
import {getJoinedPlayers} from './player-join.js';
import {getPlayerScreens} from './split-screen-layout.js';
import {type VehicleView} from './vehicle-view.js';

const skyColor = 0x9c_c8_ec;
const groundSize = 2 * Math.max(cityBoundary.x, cityBoundary.z) + 10;

const farChaseDistance = 9;
const farChaseHeight = 3.5;
/** The camera aims at this height above the car's origin, a little ahead of the car. */
const pivotHeight = 1;
const lookAhead = 4;
const restingElevation = Math.atan2(farChaseHeight - pivotHeight, farChaseDistance);
const orbitPitchRange = {
    max: 1.3 - restingElevation,
    min: 0.05 - restingElevation,
};
/** Smooths the car's climb rate before the camera follows it. */
const climbRateSmoothTime = {
    seconds: 0.1,
} as const satisfies AnyDuration;
const heightGapSmoothTime = {
    seconds: 0.3,
} as const satisfies AnyDuration;
/** The most a car's baked shade darkens the ground and walls around it, from 0 (none) to 1 (black). */
const carShadeStrength = 0.85;
/** A jump this long between frames is a respawn, so the chase camera snaps instead of swinging. */
const teleportDistance = 15;

/** The screen-space shade pass, shared by the view's passes and the scene mod that updates it. */
function createCityDepthShadow() {
    return new DepthShadowEffect({
        groundHeight: cityLayout.curbHeight + 0.05,
    });
}

/** The `viewOptions` for `createAnthaGraphics3dMod`, so the scene starts with this sky and camera. */
function createCityViewOptions(depthShadow: DepthShadowEffect) {
    return {
        background: skyColor,
        camera: new Camera3D({
            far: 800,
            fov: baseFieldOfView,
            near: 0.3,
        }),
        /**
         * Paler than the visible sky: in shade this is nearly all the light, so the sky's full blue
         * here turns shaded walls and roof edges blue.
         */
        environment: {
            groundColor: 0x75_75_75,
            intensity: 0.6,
            skyColor: 0xb2_c2_d2,
        },
        fog: {
            color: skyColor,
            far: 1.6 * groundSize,
            near: groundSize / 2,
            type: 'linear',
        },
        passes: [
            new DepthPrepass(),
            depthShadow,
            new FxaaEffect({
                edgeSharpness: 2,
                edgeThreshold: 0.0625,
                edgeThresholdMin: 0.0312,
            }),
        ],
        shadowFilter: 'hard',
        /** 'ultra' maps keep a docked Steam Deck under 60fps at 1440p. */
        shadowQuality: 'high',
    } satisfies View3DOptions;
}

/** The `pixiOptions` for `createAnthaGraphics2dMod`. */
export const cityPixiOptions = {
    antialias: false,
    autoDensity: true,
    background: skyColor,
    preference: 'webgpu',
    resolution: getCappedPixelRatio(),
} satisfies Partial<ApplicationOptions>;

/** A car as one player's view draws it. */
type CarScene = {
    model: CarModel;
    shadeField: CarShadeField;
    preset: CarPreset;
    effects: Effects;
    lastPosition: VehicleView['position'] | undefined;
};

/** Everything one player's part of the screen draws, from their own camera. */
type PlayerView = {
    view: View3D;
    depthShadow: DepthShadowEffect;
    orbit: CameraOrbit;
    cameraView: CameraView;
    chase: ChaseCamera | undefined;
    /** The car's heading when a wheel last touched the ground. */
    groundHeading: number | undefined;
    /** Keyed by the position of the player who drives each car. */
    cars: Map<number, CarScene>;
    /** The city's materials, which darken around every car by its {@link CarShadeField}. */
    shadedMaterials: Material3D[];
    sun: DirectionalLight;
};

/**
 * Which of the sun's cascades redraw on each frame of a repeating cycle, 1 to redraw and 0 to skip:
 * the nearest every frame, the next every 2nd frame, then every 4th, then every 8th. Each view
 * draws its own shadow maps, so redrawing all of them every frame is most of a weak GPU's work with
 * several players. Farther cascades cover more ground per texel, so drawing them a few frames late
 * doesn't show.
 *
 * Pixi 3D's own rates redraw a cascade on frames divisible by its rate, so every 8th frame would
 * redraw all four at once and miss the display's refresh. These are staggered so no frame redraws
 * more than two.
 */
const cascadeSchedule = createArray(8, (frame) => {
    return [
        1,
        frame % 2 === 0 ? 1 : 0,
        frame % 4 === 1 ? 1 : 0,
        frame === 3 ? 1 : 0,
    ];
});

/** Each gamepad player looks around with their right stick, so their camera has no drag listeners. */
function createStickOrbit(): CameraOrbit {
    return {
        destroy() {},
        isDragging: false,
        isStickAiming: false,
        pendingDrag: {
            x: 0,
            y: 0,
        },
        pitch: 0,
        secondsSinceRelease: 0,
        yaw: 0,
    };
}

function createPlayerView(stage: Readonly<Container>): PlayerView {
    const depthShadow = createCityDepthShadow();
    const view = new View3D({
        ...createCityViewOptions(depthShadow),
        autoResize: false,
    });
    const sun = new DirectionalLight({
        castShadow: true,
        intensity: 2.5,
        shadow: {
            cascades: 4,
            /** Replaced every frame from {@link cascadeSchedule}. */
            update: 'manual',
            /**
             * Reaches the far end of the city's longest view. Where shadows stop short of that,
             * distant road past the cutoff is wrongly sunlit, and the cutoff's edge flickers as the
             * camera moves.
             */
            maxDistance: 500,
            /**
             * Keeps the nearest cascade short, so the car's shadow stays sharp despite the long
             * reach.
             */
            lambda: 0.9,
            /**
             * The default depth bias is deep enough at these cascades' depth ranges that a small
             * part close to the surface behind it, like a tailpipe in front of the bumper, casts
             * only the outline of its shadow.
             */
            bias: 0.0001,
        },
    });

    sun.rotation.set(-Math.PI / 3, Math.PI / 5, 0);

    const world = createCityWorld();
    view.root.addChild(
        sun,
        new AmbientLight({
            intensity: 0.2,
        }),
        world,
    );
    stage.addChild(view);

    return {
        cameraView: CameraView.Chase,
        cars: new Map(),
        chase: undefined,
        depthShadow,
        groundHeading: undefined,
        orbit: createStickOrbit(),
        shadedMaterials: addCarShade(world),
        sun,
        view,
    };
}

/** Each preset's shade is baked once, from the first of its cars, and shared by every view. */
const carShadeFields = new Map<CarPreset, CarShadeField>();

function createCarScene({
    playerPosition,
    preset,
    view,
}: Readonly<{
    playerPosition: number;
    preset: CarPreset;
    view: View3D;
}>): CarScene {
    const model = createCarModel({
        paint: getPlayerPaint(playerPosition),
        preset,
    });
    const effects = createEffects();
    const shadeField = getOrSetFromMap(carShadeFields, preset, () => bakeCarShadeField(model.body));

    view.root.addChild(model.group, effects.root);

    return {
        effects,
        lastPosition: undefined,
        model,
        shadeField,
        preset,
    };
}

function destroyCarScene(carScene: Readonly<CarScene>) {
    carScene.model.group.destroy(true);
    carScene.effects.root.destroy(true);
}

function setEmissive(material: Material3D, strength: number) {
    const {emissive} = material;

    if (emissive && emissive.strength !== strength) {
        emissive.strength = strength;
    }
}

/** Times a car pulses after being set back on its wheels. */
const recoveryPulseCount = 6;
/** The most a pulsing car fades, from 0 (not at all) to 1 (gone). */
const recoveryFadeDepth = 0.7;

/** How faded the car is, from 0 (solid) to 1 (gone). Starts and ends solid. */
function getCarFade(vehicleView: Readonly<VehicleView>) {
    const pulses = (vehicleView.blinkSeconds / recoveryBlink.seconds) * recoveryPulseCount;

    return recoveryFadeDepth * (0.5 - 0.5 * Math.cos(2 * Math.PI * pulses));
}

function poseCar({model, vehicleView}: Readonly<{model: CarModel; vehicleView: VehicleView}>) {
    const carFade = getCarFade(vehicleView);

    /** A material's data copies these arrays, so every material of the car can share them. */
    const carPosition = [
        vehicleView.position.x,
        vehicleView.position.y,
        vehicleView.position.z,
    ];
    const carRotation = [
        vehicleView.rotation.x,
        vehicleView.rotation.y,
        vehicleView.rotation.z,
        vehicleView.rotation.w,
    ];

    model.materials.forEach((material) => {
        material.data.carFade = carFade;
        material.data.carPosition = carPosition;
        material.data.carRotation = carRotation;
    });
    model.body.position.set(vehicleView.position.x, vehicleView.position.y, vehicleView.position.z);
    model.body.quaternion.set(
        vehicleView.rotation.x,
        vehicleView.rotation.y,
        vehicleView.rotation.z,
        vehicleView.rotation.w,
    );

    wheelPositions.forEach((position) => {
        const wheel = vehicleView.wheels[position];
        const node = model.wheels[position];

        node.position.set(wheel.position.x, wheel.position.y, wheel.position.z);
        node.quaternion.set(wheel.rotation.x, wheel.rotation.y, wheel.rotation.z, wheel.rotation.w);
    });
}

function updateLights({model, vehicleView}: Readonly<{model: CarModel; vehicleView: VehicleView}>) {
    const strengths = getLampStrengths(vehicleView.lights);

    getEnumValues(LampKind).forEach((kind) => {
        setEmissive(model.lamps[kind], strengths[kind]);
    });
    model.headlights.forEach((light) => {
        light.visible = vehicleView.lights.areHeadlightsOn;
    });
}

/** The views the camera cycles through. */
enum CameraView {
    Chase = 'chase',
    FarChase = 'far-chase',
    Roof = 'roof',
    Bumper = 'bumper',
}

const cameraViews = getEnumValues(CameraView);

type CameraPlacement = {
    position: Vector3;
    target: Vector3;
};

type CameraInputs = Readonly<{
    chase: Readonly<ChaseCamera>;
    orbit: Readonly<CameraOrbit>;
    physicsWorld: Readonly<PhysicsWorld3d>;
    vehicleView: Readonly<VehicleView>;
}>;

function placeChaseCamera({
    chase,
    distance,
    height,
    orbit,
    physicsWorld,
    vehicleView,
}: CameraInputs &
    Readonly<{
        distance: number;
        height: number;
    }>): CameraPlacement {
    const cameraYaw = chase.heading + orbit.yaw;
    const cameraElevation = Math.atan2(height - pivotHeight, distance) + orbit.pitch;
    const radius = Math.hypot(distance, height - pivotHeight);
    const horizontal = radius * Math.cos(cameraElevation);
    const pivot = {
        x: vehicleView.position.x,
        y: chase.height + pivotHeight,
        z: vehicleView.position.z,
    };
    const rawCamera = {
        x: pivot.x - Math.sin(cameraYaw) * horizontal,
        y: pivot.y + radius * Math.sin(cameraElevation),
        z: pivot.z - Math.cos(cameraYaw) * horizontal,
    };

    return {
        position: clipCameraToCity({
            camera: rawCamera,
            physicsWorld,
            pivot,
        }),
        target: {
            x: pivot.x + Math.sin(cameraYaw) * lookAhead,
            y: pivot.y,
            z: pivot.z + Math.cos(cameraYaw) * lookAhead,
        },
    };
}

/** A camera fixed to the car at `mount`, in the car's frame, looking where the car points. */
function placeMountedCamera({
    mount,
    orbit,
    vehicleView,
}: CameraInputs &
    Readonly<{
        mount: Readonly<Vector3>;
    }>): CameraPlacement {
    const position = addVectors(vehicleView.position, rotateVector(vehicleView.rotation, mount));

    return {
        position,
        target: addVectors(
            position,
            rotateVector(vehicleView.rotation, {
                x: Math.sin(orbit.yaw) * Math.cos(orbit.pitch),
                y: -Math.sin(orbit.pitch),
                z: Math.cos(orbit.yaw) * Math.cos(orbit.pitch),
            }),
        ),
    };
}

const cameraPlacers: Record<CameraView, (inputs: CameraInputs) => CameraPlacement> = {
    [CameraView.FarChase](inputs) {
        return placeChaseCamera({
            ...inputs,
            distance: farChaseDistance,
            height: farChaseHeight,
        });
    },
    [CameraView.Chase](inputs) {
        return placeChaseCamera({
            ...inputs,
            distance: 5.5,
            height: 2.2,
        });
    },
    [CameraView.Roof](inputs) {
        return placeMountedCamera({
            ...inputs,
            mount: {
                x: 0,
                y: getBodyBounds(carPresets[inputs.vehicleView.preset].bodyBoxes).maxY + 0.4,
                z: 0,
            },
        });
    },
    [CameraView.Bumper](inputs) {
        const bounds = getBodyBounds(carPresets[inputs.vehicleView.preset].bodyBoxes);

        return placeMountedCamera({
            ...inputs,
            mount: {
                x: 0,
                y: bounds.minY + 0.4,
                z: bounds.maxZ + 0.1,
            },
        });
    },
};

/** Vertical field of view in degrees while parked. It widens with speed. */
const baseFieldOfView = 60;
const speedFieldOfView = {
    /** Meters per second where the view starts to widen, and where it stops. */
    startSpeed: 10,
    fullSpeed: 50,
    /** Degrees added at `fullSpeed`. */
    extraDegrees: 12,
};
const speedShake = {
    /** Meters per second where the camera starts to shake, and where it shakes fully. */
    startSpeed: 45,
    fullSpeed: 80,
    /** Meters the camera wanders at most, at `fullSpeed`. */
    maxOffset: 0.012,
};

function getSpeedAmount(
    speed: number,
    {startSpeed, fullSpeed}: Readonly<{startSpeed: number; fullSpeed: number}>,
) {
    return clamp01((speed - startSpeed) / (fullSpeed - startSpeed));
}

function updateCamera({
    playerView,
    timeSeconds,
    ...inputs
}: CameraInputs &
    Readonly<{
        playerView: PlayerView;
        timeSeconds: number;
    }>) {
    const {position, target} = cameraPlacers[playerView.cameraView](inputs);
    /**
     * Not the speed along the car's nose, which swings to zero and back with every turn of a car
     * flipping through the air, and the view would zoom in and out along with it.
     */
    const speed = Math.hypot(inputs.vehicleView.velocity.x, inputs.vehicleView.velocity.z);
    const shake = getSpeedAmount(speed, speedShake) * speedShake.maxOffset;

    playerView.view.camera.fov =
        baseFieldOfView + getSpeedAmount(speed, speedFieldOfView) * speedFieldOfView.extraDegrees;
    /** Sines at unrelated rates, so the shake doesn't settle into a visible rhythm. */
    playerView.view.camera.position.set(
        position.x + shake * Math.sin(timeSeconds * 37) * Math.sin(timeSeconds * 11.3),
        position.y + shake * Math.sin(timeSeconds * 43.7) * Math.sin(timeSeconds * 7.9),
        position.z + shake * Math.sin(timeSeconds * 31.1) * Math.sin(timeSeconds * 13.7),
    );
    playerView.view.camera.lookAt(target);
    playerView.depthShadow.updateFrame({
        camera: playerView.view.camera,
    });
}

/**
 * Poses a car in one player's view and lays its effects.
 *
 * @returns Whether the car teleported.
 */
function drawCar({
    carScene,
    msSinceLastExecute,
    timeSeconds,
    vehicleView,
}: Readonly<{
    carScene: CarScene;
    msSinceLastExecute: number;
    timeSeconds: number;
    vehicleView: VehicleView;
}>) {
    poseCar({
        model: carScene.model,
        vehicleView,
    });
    updateLights({
        model: carScene.model,
        vehicleView,
    });

    const didTeleport =
        !!carScene.lastPosition &&
        getVectorLength(
            subtractVectors({
                left: vehicleView.position,
                right: carScene.lastPosition,
            }),
        ) > teleportDistance;

    if (didTeleport) {
        resetEffectTrails(carScene.effects);
    }

    carScene.lastPosition = vehicleView.position;
    updateEffects({
        /**
         * The car only advances a capped step per run, so the first run after loading, or after a
         * stall, would otherwise dump all the smoke for that whole gap at one spot.
         */
        dtSeconds: getPhysicsStepSeconds(msSinceLastExecute),
        effects: carScene.effects,
        model: carScene.model,
        timeSeconds,
        view: vehicleView,
    });

    return didTeleport;
}

/** Points one player's camera at their own car. */
function followPlayerCar({
    didTeleport,
    dtSeconds,
    physicsWorld,
    playerView,
    timeSeconds,
    vehicleView,
}: Readonly<{
    didTeleport: boolean;
    dtSeconds: number;
    physicsWorld: Readonly<PhysicsWorld3d>;
    playerView: PlayerView;
    timeSeconds: number;
    vehicleView: VehicleView;
}>) {
    /**
     * A car tumbling through the air points its nose up or down, where its heading swings wildly,
     * so the camera keeps the heading it had on the ground until a wheel touches down again.
     */
    const heading =
        vehicleView.groundedWheelCount || playerView.groundHeading == undefined || didTeleport
            ? getHeading(vehicleView.rotation)
            : playerView.groundHeading;

    playerView.groundHeading = heading;

    const previous: ChaseCamera =
        !playerView.chase || didTeleport
            ? {
                  climbRate: 0,
                  heading,
                  height: vehicleView.position.y,
                  turnRate: 0,
              }
            : playerView.chase;
    /**
     * The shared chase camera's height spring trails a ramp launch or a jump's arc by meters, and
     * then surges to catch up. Here the camera instead climbs at the car's own lightly smoothed
     * climb rate and only eases out the gap left over, so it keeps up with a jump without a jolt.
     */
    const climbRate =
        previous.climbRate +
        (vehicleView.velocity.y - previous.climbRate) *
            (1 - Math.exp(-dtSeconds / climbRateSmoothTime.seconds));
    const movedHeight = previous.height + climbRate * dtSeconds;

    playerView.chase = {
        ...followCar({
            bodyHeight: vehicleView.position.y,
            car: {
                heading,
            },
            chase: previous,
            dtSeconds,
        }),
        climbRate,
        height:
            vehicleView.position.y +
            (movedHeight - vehicleView.position.y) *
                Math.exp(-dtSeconds / heightGapSmoothTime.seconds),
    };
    updateCamera({
        chase: playerView.chase,
        orbit: playerView.orbit,
        physicsWorld,
        playerView,
        timeSeconds,
        vehicleView,
    });
}

/** Adds and removes each view's cars so every view shows every player's car, and nobody else's. */
function syncCarScenes({
    playerView,
    players,
}: Readonly<{
    playerView: PlayerView;
    players: Readonly<CityState['players']>;
}>) {
    [...playerView.cars.entries()].forEach(
        ([
            playerPosition,
            carScene,
        ]) => {
            const preset = players[playerPosition]?.vehicleView.preset;

            if (preset !== carScene.preset) {
                destroyCarScene(carScene);
                playerView.cars.delete(playerPosition);
            }
        },
    );

    getJoinedPlayers({
        players,
    }).forEach(({player, playerPosition}) => {
        if (!playerView.cars.has(playerPosition)) {
            playerView.cars.set(
                playerPosition,
                createCarScene({
                    playerPosition,
                    preset: player.vehicleView.preset,
                    view: playerView.view,
                }),
            );
        }
    });
}

/**
 * Splits the screen between every player who has joined, each with their own camera following their
 * own car, and draws every car in every player's part of the screen.
 */
export function createCitySceneMod() {
    const runtime: {
        playerViews: Map<number, PlayerView>;
        timeSeconds: number;
        frameCount: number;
        /** Dragging anywhere on the canvas moves the camera of whoever plays on the keyboard. */
        mouseOrbit: CameraOrbit | undefined;
    } = {
        mouseOrbit: undefined,
        playerViews: new Map(),
        timeSeconds: 0,
        frameCount: 0,
    };

    function removePlayerView(playerPosition: number) {
        const playerView = runtime.playerViews.get(playerPosition);

        if (playerView) {
            playerView.orbit.destroy();
            /**
             * Their car shade textures are shared with every other view, so they're destroyed first
             * without their textures, before destroying the view takes everything it reaches.
             */
            playerView.shadedMaterials.forEach((material) => {
                material.destroy();
            });
            playerView.view.destroy(true);
            runtime.playerViews.delete(playerPosition);
        }
    }

    return defineAnthaMod<CityState>({
        modName: 'city-scene',
        cleanup() {
            [...runtime.playerViews.keys()].forEach(removePlayerView);
            runtime.mouseOrbit?.destroy();
            runtime.mouseOrbit = undefined;
        },
        execute({msSinceLastExecute, state}) {
            const pixiApplication = state.pixi?.pixiApplication;

            const {entityStore, players} = state;

            if (!pixiApplication || !players || !entityStore) {
                return;
            }

            /** The entity store needs this view, but every player's view is drawn separately. */
            if (state.graphics3d?.view) {
                state.graphics3d.view.visible = false;
            }

            const dtSeconds = convertDuration(
                {
                    milliseconds: msSinceLastExecute,
                },
                {
                    seconds: true,
                },
            ).seconds;
            const playerScreens = getPlayerScreens(state);
            const joinedPlayers = getJoinedPlayers(state);
            const keyboardPlayerPosition = state.devicePlayerMap?.[InputDeviceKey.Keyboard];
            const mouseOrbit = (runtime.mouseOrbit ??= createCameraOrbit(pixiApplication.canvas));

            runtime.timeSeconds += dtSeconds;
            runtime.frameCount += 1;

            [...runtime.playerViews.keys()]
                .filter((playerPosition) => {
                    return !playerScreens.some((playerScreen) => {
                        return playerScreen.playerPosition === playerPosition;
                    });
                })
                .forEach(removePlayerView);

            /** Each car's packed shade, shared by every view's materials. */
            const packedShades = new Map<number, PackedCarShade>();

            playerScreens.forEach(({player, playerPosition, rect}, index) => {
                const playerView =
                    runtime.playerViews.get(playerPosition) ??
                    createPlayerView(pixiApplication.stage);

                runtime.playerViews.set(playerPosition, playerView);

                const pixelRect = {
                    height: Math.round(rect.height * pixiApplication.screen.height),
                    width: Math.round(rect.width * pixiApplication.screen.width),
                    x: Math.round(rect.x * pixiApplication.screen.width),
                    y: Math.round(rect.y * pixiApplication.screen.height),
                };

                playerView.view.position.set(pixelRect.x, pixelRect.y);
                /** Offset by view, so the views' farther cascades redraw on different frames. */
                playerView.sun.shadow.update =
                    cascadeSchedule[(runtime.frameCount + index) % cascadeSchedule.length] ?? 1;
                if (
                    playerView.view.width !== pixelRect.width ||
                    playerView.view.height !== pixelRect.height
                ) {
                    playerView.view.setSize(pixelRect.width, pixelRect.height);
                }

                const activeBindings = state.activeBindings?.[playerPosition];

                if (
                    actOnBinding({
                        activeBinding: activeBindings?.[CityBinding.CycleCamera],
                    })
                ) {
                    playerView.cameraView =
                        cameraViews[
                            (cameraViews.indexOf(playerView.cameraView) + 1) % cameraViews.length
                        ] ?? CameraView.Chase;
                    playerView.orbit.yaw = 0;
                    playerView.orbit.pitch = 0;
                }

                if (playerPosition === keyboardPlayerPosition) {
                    playerView.orbit.pendingDrag = mouseOrbit.pendingDrag;
                    playerView.orbit.isDragging = mouseOrbit.isDragging;
                    /** The camera waits to swing back until the mouse button has been up a while. */
                    if (mouseOrbit.isDragging) {
                        playerView.orbit.secondsSinceRelease = 0;
                    }
                }

                updateCameraOrbit({
                    dtSeconds,
                    lookStick: getDirectionalInputVector({
                        activeBindings,
                        bindingNames: {
                            down: DriveBinding.LookDown,
                            left: DriveBinding.LookLeft,
                            right: DriveBinding.LookRight,
                            up: DriveBinding.LookUp,
                        },
                    }),
                    orbit: playerView.orbit,
                    pitchRange: orbitPitchRange,
                });

                syncCarScenes({
                    playerView,
                    players,
                });

                const drawnCars = joinedPlayers.map(
                    ({player: otherPlayer, playerPosition: otherPosition}) => {
                        const carScene = playerView.cars.get(otherPosition);

                        return {
                            didTeleport:
                                !!carScene &&
                                drawCar({
                                    carScene,
                                    msSinceLastExecute,
                                    timeSeconds: runtime.timeSeconds,
                                    vehicleView: otherPlayer.vehicleView,
                                }),
                            playerPosition: otherPosition,
                        };
                    },
                );

                setCarShades({
                    cars: joinedPlayers.flatMap(
                        ({player: otherPlayer, playerPosition: otherPosition}) => {
                            const carScene = playerView.cars.get(otherPosition);
                            if (!carScene) {
                                return [];
                            }

                            return [
                                getOrSetFromMap(packedShades, otherPosition, () => {
                                    return packCarShade({
                                        field: carScene.shadeField,
                                        position: otherPlayer.vehicleView.position,
                                        rotation: otherPlayer.vehicleView.rotation,
                                        strength:
                                            carShadeStrength *
                                            (1 - getCarFade(otherPlayer.vehicleView)),
                                    });
                                }),
                            ];
                        },
                    ),
                    materials: playerView.shadedMaterials,
                });
                followPlayerCar({
                    didTeleport: drawnCars.some((drawnCar) => {
                        return drawnCar.didTeleport && drawnCar.playerPosition === playerPosition;
                    }),
                    dtSeconds,
                    physicsWorld: entityStore.physicsWorld,
                    playerView,
                    timeSeconds: runtime.timeSeconds,
                    vehicleView: player.vehicleView,
                });
            });

            /**
             * Also drops a drag made while nobody plays on the keyboard, which would otherwise jump
             * the camera of whoever joins on the keyboard next.
             */
            mouseOrbit.pendingDrag = {
                x: 0,
                y: 0,
            };
        },
    });
}
