import {type PartialWithUndefined} from '@augment-vir/common';
import {WheelPosition} from '@evir/driving-common/src/car-pose.js';
import {type AnyDuration} from 'date-vir';
import {curveKey, type AnimationCurve} from './animation-curve.js';
import {type Vector3} from './vector.js';

/** Every car in the city. `Sedan` is tuned from Randomation Vehicle Physics' "Car RWD" prefab. */
export enum CarPreset {
    Sedan = 'sedan',
}

/**
 * A box the car's body is built from, in the physics' car frame: +x right, +y up, +z forward, in
 * meters from the body's origin.
 */
export type BodyBox = {
    center: Vector3;
    halfSize: Vector3;
};

export type GearTuning = {
    ratio: number;
};

export type TransmissionTuning = {
    /** In order: reverse, neutral, then each forward gear. */
    gears: ReadonlyArray<Readonly<GearTuning>>;
    /** How long the wheels go without drive while the gearbox changes gear. */
    shiftDuration: AnyDuration;
    startGear: number;
    driveDividePower: number;
};

export type GasMotorTuning = {
    power: number;
    /** Torque over thousands of RPM. Its last key's time is the redline. */
    torqueCurve: AnimationCurve;
    inertia: number;
    driveDividePower: number;
};

/** One wheel on its spring. */
export type WheelTuning = {
    /** Where the spring hangs from, in the car frame. */
    pivot: Vector3;
    brakeForce: number;
    ebrakeForce: number;
    /** Degrees each way. */
    steerRange: number;
    /** Negative steers against the front wheels. */
    steerFactor: number;
    ackermannFactor: number;
    suspensionDistance: number;
    springForce: number;
    springExponent: number;
    springDamping: number;
    extendSpeed: number;
    hardContactForce: number;
    forwardFriction: number;
    /**
     * How hard the engine has to drive the wheel before its tire breaks loose and spins, as the
     * slip the engine alone would give it. Infinite never spins under power.
     */
    breakLooseSlip: number;
    sidewaysFriction: number;
    sidewaysFrictionCurve: AnimationCurve;
    tireRadius: number;
    rimRadius: number;
    tireWidth: number;
    feedbackRpmBias: number;
    isDriven: boolean;
};

export type WheeledTuning = {
    motor: GasMotorTuning;
    transmission: TransmissionTuning;
    wheels: Readonly<Record<WheelPosition, Readonly<WheelTuning>>>;
    steerRate: number;
    steerCurve: AnimationCurve;
    burnoutThreshold: number;
    burnoutSpin: number;
};

export type AssistTuning = {
    driftSpinAssist: number;
    driftSpinSpeed: number;
    driftSpinExponent: number;
    driftPush: number;
    straightenAssist: number;
    downforce: number;
};

export type FlipTuning = {
    /** Torque from the air controls about the car's own x (pitch), y (yaw), and z (roll). */
    flipPower: Vector3;
};

export type CarPresetTuning = {
    label: string;
    description: string;
    mass: number;
    linearDrag: number;
    centerOfMassOffset: Vector3;
    bodyBoxes: ReadonlyArray<Readonly<BodyBox>>;
    vehicle: Readonly<WheeledTuning>;
    assist: AssistTuning;
    flip: FlipTuning;
    boostPowerCurve: AnimationCurve;
    /**
     * Straight forward push while boosting, on top of the extra engine power. Randomation's boost
     * only adds engine power, which a car with a gearbox barely feels.
     */
    boostThrust: number;
} & PartialWithUndefined<{
    hasHeadlights: boolean;
}>;

const carWheelX = 0.7;
const carFrontZ = 1.023;
const carRearZ = -1.043;
const carPivotY = -0.201;

const frontFrictionCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 0.304,
        inTangent: 8.827,
    }),
    curveKey({
        time: 0.193,
        value: 1.209,
    }),
    curveKey({
        time: 1,
        value: 1.052,
    }),
];

const rearFrictionCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 0.304,
        inTangent: 8.827,
    }),
    curveKey({
        time: 0.193,
        value: 1.999,
    }),
    curveKey({
        time: 1,
        value: 1.052,
    }),
];

/** Randomation Vehicle Physics gives every wheel this forward friction curve. */
export const forwardFrictionCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 0.307,
        inTangent: 8.81,
    }),
    curveKey({
        time: 0.201,
        value: 0.998,
    }),
    curveKey({
        time: 0.396,
        value: 0.859,
        inTangent: -0.265,
    }),
    curveKey({
        time: 1,
        value: 0.802,
    }),
];

const defaultSteerCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 1,
        inTangent: -0.079,
    }),
    curveKey({
        time: 30,
        value: 0.198,
        inTangent: -0.002,
    }),
];

const defaultBoostCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 0.1,
    }),
    curveKey({
        time: 50,
        value: 0.2,
    }),
];

const defaultTorqueCurve: AnimationCurve = [
    curveKey({
        time: 0,
        value: 0.87,
        inTangent: 0.062,
    }),
    curveKey({
        time: 4.181,
        value: 0.999,
    }),
    curveKey({
        time: 8.043,
        value: 0.004,
        inTangent: -0.329,
    }),
];

const defaultAssist: AssistTuning = {
    downforce: 2,
    driftPush: 2,
    driftSpinAssist: 2,
    driftSpinExponent: 2,
    driftSpinSpeed: 3,
    straightenAssist: 1,
};

const defaultFlip: FlipTuning = {
    flipPower: {
        x: 0,
        y: 0,
        z: 0,
    },
};

const carBodyBoxes: ReadonlyArray<Readonly<BodyBox>> = [
    {
        center: {
            x: 0,
            y: -0.05,
            z: 0,
        },
        halfSize: {
            x: 0.85,
            y: 0.28,
            z: 1.9,
        },
    },
    {
        center: {
            x: 0,
            y: 0.45,
            z: -0.25,
        },
        halfSize: {
            x: 0.72,
            y: 0.24,
            z: 0.95,
        },
    },
];

function createWheels({
    front,
    rear,
    shared,
}: Readonly<{
    shared: Readonly<Omit<WheelTuning, 'pivot'>>;
    front: Readonly<Partial<WheelTuning> & Pick<WheelTuning, 'pivot'>>;
    rear: Readonly<Partial<WheelTuning> & Pick<WheelTuning, 'pivot'>>;
}>): Record<WheelPosition, WheelTuning> {
    function mirrorToLeft(pivot: Readonly<Vector3>): Vector3 {
        return {
            ...pivot,
            x: -pivot.x,
        };
    }

    return {
        [WheelPosition.FrontLeft]: {
            ...shared,
            ...front,
            pivot: mirrorToLeft(front.pivot),
        },
        [WheelPosition.FrontRight]: {
            ...shared,
            ...front,
        },
        [WheelPosition.RearLeft]: {
            ...shared,
            ...rear,
            pivot: mirrorToLeft(rear.pivot),
        },
        [WheelPosition.RearRight]: {
            ...shared,
            ...rear,
        },
    };
}

const carWheelShared: Omit<WheelTuning, 'pivot'> = {
    ackermannFactor: 0.1,
    brakeForce: 0.5,
    breakLooseSlip: Infinity,
    ebrakeForce: 0,
    extendSpeed: 20,
    feedbackRpmBias: 0,
    forwardFriction: 5,
    hardContactForce: 50,
    isDriven: false,
    rimRadius: 0.22,
    sidewaysFriction: 5,
    sidewaysFrictionCurve: frontFrictionCurve,
    springDamping: 0.5,
    springExponent: 1.5,
    springForce: 5,
    steerFactor: 1,
    steerRange: 40,
    suspensionDistance: 0.2,
    tireRadius: 0.296,
    tireWidth: 0.11,
};

const carRearWheel: Partial<WheelTuning> = {
    ackermannFactor: 0.2,
    ebrakeForce: 1,
    isDriven: true,
    sidewaysFriction: 4,
    sidewaysFrictionCurve: rearFrictionCurve,
    steerFactor: 0,
    steerRange: 50,
};

const carFrontPivot: Vector3 = {
    x: carWheelX,
    y: carPivotY,
    z: carFrontZ,
};

const carRearPivot: Vector3 = {
    x: carWheelX,
    y: carPivotY,
    z: carRearZ,
};

/** Reverse, neutral, then the forward gears with these ratios. */
function createGears(forwardRatios: ReadonlyArray<number>): GearTuning[] {
    return [
        -3.5,
        0,
        ...forwardRatios,
    ].map((ratio) => {
        return {
            ratio,
        };
    });
}

const sedanVehicle: WheeledTuning = {
    burnoutSpin: 5,
    burnoutThreshold: 0.9,
    motor: {
        driveDividePower: 3,
        inertia: 0.8,
        power: 1,
        torqueCurve: defaultTorqueCurve,
    },
    steerCurve: defaultSteerCurve,
    steerRate: 0.1,
    transmission: {
        driveDividePower: 3,
        gears: createGears([
            3,
            2,
            1.6,
            1.2,
            0.9,
            0.7,
        ]),
        shiftDuration: {
            milliseconds: 170,
        },
        startGear: 2,
    },
    wheels: createWheels({
        front: {
            pivot: carFrontPivot,
        },
        rear: {
            ...carRearWheel,
            pivot: carRearPivot,
        },
        shared: carWheelShared,
    }),
};

const sedanTuning: CarPresetTuning = {
    assist: defaultAssist,
    bodyBoxes: carBodyBoxes,
    boostThrust: 10,
    boostPowerCurve: defaultBoostCurve,
    centerOfMassOffset: {
        x: 0,
        y: -0.1,
        z: 0,
    },
    description: 'Rear-wheel drive with a six-speed automatic. Holds the road and forgives.',
    flip: defaultFlip,
    hasHeadlights: true,
    label: 'Sedan',
    linearDrag: 0,
    mass: 1,
    vehicle: sedanVehicle,
};

export const carPresets: Readonly<Record<CarPreset, Readonly<CarPresetTuning>>> = {
    [CarPreset.Sedan]: sedanTuning,
};
