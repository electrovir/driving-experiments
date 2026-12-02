import {clamp} from '@augment-vir/common';
import {convertDuration} from 'date-vir';
import {evaluateCurve, getCurveEndTime} from './animation-curve.js';
import {clamp01, lerpNumber} from './vector.js';
import {type GasMotorTuning, type GearTuning, type TransmissionTuning} from './vehicle-preset.js';

/** What the driver and the car's motion tell the drivetrain on one physics step. */
export type DriveSituation = {
    accel: number;
    brake: number;
    isReversing: boolean;
    /** From 0 to 1. See Randomation Vehicle Physics' `VehicleParent.burnout`. */
    burnout: number;
    isBoostPushing: boolean;
    /** Extra power while boosting, from the preset's boost curve. */
    boostPower: number;
    /** Meters per second along the car's nose. */
    forwardSpeed: number;
    groundedWheelCount: number;
};

/** What a motor or transmission hands down the line. Same as Randomation's `DriveForce`. */
export type DriveForce = {
    rpm: number;
    torque: number;
};

export type MotorState = DriveForce & {
    /** The throttle the engine is actually given, which a burnout or reversing changes. */
    throttle: number;
};

export type TransmissionState = {
    gearIndex: number;
    /** Seconds left in the current shift. */
    shiftSeconds: number;
    /** The ratio driving the wheels right now: the gear's ratio. */
    ratio: number;
    /**
     * From 0 with the clutch pedal down to 1 fully engaged. It opens for each shift and closes
     * again after, so the engine's speed and drive blend into the new gear instead of jumping.
     */
    clutch: number;
};

/** How the gearbox picks its gear. */
export type ShiftRequest = {
    isManual: boolean;
    /** 1 to shift up a gear this step, -1 to shift down, 0 to hold. Only read while manual. */
    gearChange: number;
    /** From 0 released to 1 fully pressed. Only read while manual. */
    clutchPedal: number;
};

/** Engine speed at rest, as a fraction of the redline. */
const idleFraction = 0.1;
/**
 * How high a slipping clutch lets the engine rev at full throttle while the wheels are too slow to
 * hold it, as a fraction of the redline.
 */
const launchFraction = 0.4;
/** Time constant of a free-revving engine chasing its throttle. */
const freeRevSeconds = 0.15;
/** How long the clutch takes to close after a shift or after the pedal comes up. */
const clutchEngageSeconds = 0.25;
/**
 * The automatic's upshift point, as a fraction of the redline, with the throttle released and
 * floored. It shifts down once the lower gear would land the engine below the upshift point.
 */
const upshiftFractions = {
    released: 0.35,
    floored: 0.8,
};
/** How far below the upshift point the lower gear must land the engine before a downshift. */
const downshiftMargin = 0.8;
/**
 * Extra drive, per redline of engine speed above the wheels' speed, while the clutch closes. A
 * spinning engine dumps its speed into the wheels, which is what makes a clutch kick break the rear
 * tires loose.
 */
const clutchKickGain = 2;

export function kiloRpmToRpm(kiloRpm: number) {
    return kiloRpm * 1000;
}

export function rpmToKiloRpm(rpm: number) {
    return rpm * 0.001;
}

export function createMotorState(): MotorState {
    return {
        rpm: 0,
        throttle: 0,
        torque: 0,
    };
}

export function createTransmissionState(tuning: Readonly<TransmissionTuning>): TransmissionState {
    return {
        gearIndex: tuning.startGear,
        clutch: 1,
        ratio: tuning.gears[tuning.startGear]?.ratio ?? 1,
        shiftSeconds: 0,
    };
}

/**
 * Same as Randomation Vehicle Physics' `GasMotor.FixedUpdate`, without its sound pitch: the
 * engine's own speed comes from {@link stepEngineRpm}.
 */
export function stepGasMotor({
    feedbackRpm,
    motor,
    situation,
    tuning,
}: Readonly<{
    motor: Readonly<MotorState>;
    tuning: Readonly<GasMotorTuning>;
    situation: Readonly<DriveSituation>;
    /** Engine-side RPM coming back from the wheels. */
    feedbackRpm: number;
}>): MotorState {
    const throttle = lerpNumber({
        from: situation.isReversing && situation.accel <= 0 ? situation.brake : situation.accel,
        to: Math.max(situation.accel, situation.burnout),
        amount: situation.burnout,
    });
    const input = clamp01(throttle);
    const maxKiloRpm = getCurveEndTime(tuning.torqueCurve);
    const boostMultiplier = situation.isBoostPushing ? 1 + situation.boostPower : 1;
    const rpm = lerpNumber({
        from: motor.rpm,
        to: kiloRpmToRpm(input * maxKiloRpm) * boostMultiplier,
        amount: 1 - tuning.inertia,
    });
    const torque =
        feedbackRpm > rpm
            ? 0
            : evaluateCurve(
                  tuning.torqueCurve,
                  rpmToKiloRpm(feedbackRpm) - (situation.isBoostPushing ? situation.boostPower : 0),
              ) *
              lerpNumber({
                  from: motor.torque,
                  to: tuning.power * Math.abs(Math.sign(input)),
                  amount: 1 - tuning.inertia,
              }) *
              boostMultiplier;

    return {
        rpm,
        throttle,
        torque,
    };
}

/**
 * The engine's own speed. Randomation has none: its tachometer reads the wheels' speed through the
 * gear, which jumps on every shift and reads 0 at a stop. Here a clutch sits between the two. Fully
 * engaged, the engine turns with the wheels, though a slipping clutch keeps it at idle or above
 * while launching. In neutral, the engine revs freely toward its throttle.
 */
export function stepEngineRpm({
    clutchPedal,
    dtSeconds,
    engineRpm,
    maxKiloRpm,
    throttle,
    transmission,
    wheelRpm,
}: Readonly<{
    engineRpm: number;
    /** Engine-side RPM coming back from the wheels. */
    wheelRpm: number;
    throttle: number;
    transmission: Readonly<TransmissionState>;
    clutchPedal: number;
    maxKiloRpm: number;
    dtSeconds: number;
}>) {
    const redline = kiloRpmToRpm(maxKiloRpm);
    const idle = redline * idleFraction;
    const input = clamp01(throttle);
    const launchRpm = lerpNumber({
        from: idle,
        to: redline * launchFraction,
        amount: input,
    });
    const wheelSpeed = Math.abs(wheelRpm);
    /**
     * Below the launch speed the clutch slips, holding the engine up. The slip fades as the wheels
     * catch up instead of cutting off, so the engine dips a little as the clutch bites, but a car
     * lugging along in a tall gear isn't held at launch speed.
     */
    const coupledTarget =
        wheelSpeed < launchRpm
            ? wheelSpeed + (launchRpm - wheelSpeed) ** 2 / launchRpm
            : wheelSpeed;
    const isNeutral = transmission.ratio === 0;
    const freeTarget = lerpNumber({
        from: idle,
        to: redline,
        amount: input,
    });

    return lerpNumber({
        from: engineRpm,
        to: Math.min(
            redline,
            isNeutral
                ? freeTarget
                : lerpNumber({
                      from: coupledTarget,
                      to: freeTarget,
                      amount: clutchPedal,
                  }),
        ),
        /**
         * An open clutch lets the engine glide to the new gear's speed instead of snapping to it,
         * the way a rev-matching automatic clutch does.
         */
        amount: lerpNumber({
            from: clamp01(dtSeconds / freeRevSeconds),
            to: 1,
            amount: isNeutral ? 0 : transmission.clutch,
        }),
    });
}

function getGear(gears: ReadonlyArray<Readonly<GearTuning>>, index: number): Readonly<GearTuning> {
    const gear =
        gears[
            clamp(index, {
                max: gears.length - 1,
                min: 0,
            })
        ];

    if (!gear) {
        throw new Error('A gearbox needs at least one gear.');
    }

    return gear;
}

/** Steps past neutral, the way an automatic gearbox does. */
function findNextGear({
    direction,
    fromIndex,
    gears,
}: Readonly<{
    gears: ReadonlyArray<Readonly<GearTuning>>;
    fromIndex: number;
    direction: 1 | -1;
}>): number {
    /** The return type is annotated because the function is recursive. */
    const next = fromIndex + direction;
    return getGear(gears, next).ratio === 0 && next > 0 && next < gears.length - 1
        ? findNextGear({
              direction,
              fromIndex: next,
              gears,
          })
        : clamp(next, {
              max: gears.length - 1,
              min: 0,
          });
}

function getShiftSeconds(tuning: Readonly<TransmissionTuning>) {
    return convertDuration(tuning.shiftDuration, {
        seconds: true,
    }).seconds;
}

/**
 * Same as Randomation Vehicle Physics' automatic `GearboxTransmission.FixedUpdate`, except for when
 * it shifts between forward gears. Randomation compares the wheels' speed to a speed range per
 * gear, which upshifts early and at the same engine speed however hard the throttle is pressed.
 * This shifts at an engine speed that rises with the throttle instead.
 */
function stepGearbox({
    dtSeconds,
    engineFeedbackRpm,
    maxKiloRpm,
    situation,
    transmission,
    tuning,
}: Readonly<{
    transmission: Readonly<TransmissionState>;
    tuning: Readonly<TransmissionTuning>;
    situation: Readonly<DriveSituation>;
    engineFeedbackRpm: number;
    maxKiloRpm: number;
    dtSeconds: number;
}>): Omit<TransmissionState, 'clutch'> {
    const gears = tuning.gears;
    const shiftSeconds = Math.max(0, transmission.shiftSeconds - dtSeconds);
    const gearIndex = transmission.gearIndex;
    const currentGear = getGear(gears, gearIndex);
    const ratio = currentGear.ratio;
    const upperIndex = findNextGear({
        direction: 1,
        fromIndex: gearIndex,
        gears,
    });
    const lowerIndex = findNextGear({
        direction: -1,
        fromIndex: gearIndex,
        gears,
    });
    const upperGear = getGear(gears, upperIndex);
    const lowerGear = getGear(gears, lowerIndex);
    const upshiftRpm =
        kiloRpmToRpm(maxKiloRpm) *
        lerpNumber({
            from: upshiftFractions.released,
            to: upshiftFractions.floored,
            amount: clamp01(situation.accel),
        });
    /**
     * Randomation's speed ranges make reverse and neutral always ready to shift up, and make first
     * gear ready to shift down into reverse once the wheels stop or roll backward. The checks after
     * these decide whether they actually do.
     */
    const isPastUpshiftPoint =
        ratio > 0
            ? Math.abs(engineFeedbackRpm) >= upshiftRpm
            : ratio === 0 || engineFeedbackRpm >= 0;
    const isPastDownshiftPoint =
        lowerGear.ratio > 0 && ratio > 0
            ? (Math.abs(engineFeedbackRpm) * lowerGear.ratio) / ratio < upshiftRpm * downshiftMargin
            : engineFeedbackRpm <= 0;
    const firstGearIndex = Math.max(
        0,
        gears.findIndex((gear) => gear.ratio > 0),
    );

    function shiftTo(index: number): Omit<TransmissionState, 'clutch'> {
        return {
            gearIndex: index,
            ratio: getGear(gears, index).ratio,
            shiftSeconds: getShiftSeconds(tuning),
        };
    }

    const unchanged: Omit<TransmissionState, 'clutch'> = {
        gearIndex,
        ratio,
        shiftSeconds,
    };

    if (shiftSeconds > 0 || situation.groundedWheelCount === 0) {
        return unchanged;
    } else if (situation.burnout > 0) {
        return gearIndex === firstGearIndex ? unchanged : shiftTo(firstGearIndex);
    } else if (
        !(Math.abs(situation.forwardSpeed) > 1 || situation.accel > 0 || situation.brake > 0)
    ) {
        return unchanged;
    }

    const shouldUpshift =
        gearIndex < gears.length - 1 &&
        (isPastUpshiftPoint ||
            (ratio <= 0 &&
                upperGear.ratio > 0 &&
                (!situation.isReversing ||
                    (situation.accel > 0 && situation.forwardSpeed > ratio * 10)))) &&
        !(situation.brake > 0 && upperGear.ratio >= 0) &&
        !(situation.forwardSpeed < 0 && situation.accel === 0);
    const shouldDownshift =
        gearIndex > 0 &&
        (isPastDownshiftPoint ||
            (ratio >= 0 &&
                lowerGear.ratio < 0 &&
                (situation.isReversing ||
                    ((situation.accel < 0 || situation.brake > 0) &&
                        situation.forwardSpeed < ratio * 10)))) &&
        !(situation.accel > 0 && lowerGear.ratio <= 0) &&
        (lowerGear.ratio > 0 || situation.forwardSpeed < 1);

    return shouldUpshift ? shiftTo(upperIndex) : shouldDownshift ? shiftTo(lowerIndex) : unchanged;
}

/**
 * Steps one gear at a time, neutral included, when the driver asks. It refuses reverse while
 * rolling forward.
 */
function stepManualGearbox({
    dtSeconds,
    gearChange,
    situation,
    transmission,
    tuning,
}: Readonly<{
    transmission: Readonly<TransmissionState>;
    tuning: Readonly<TransmissionTuning>;
    situation: Readonly<DriveSituation>;
    gearChange: number;
    dtSeconds: number;
}>): Omit<TransmissionState, 'clutch'> {
    const targetIndex = clamp(transmission.gearIndex + Math.sign(gearChange), {
        max: tuning.gears.length - 1,
        min: 0,
    });
    const targetRatio = getGear(tuning.gears, targetIndex).ratio;

    return targetIndex === transmission.gearIndex || (targetRatio < 0 && situation.forwardSpeed > 1)
        ? {
              ...transmission,
              shiftSeconds: Math.max(0, transmission.shiftSeconds - dtSeconds),
          }
        : {
              gearIndex: targetIndex,
              ratio: targetRatio,
              shiftSeconds: getShiftSeconds(tuning),
          };
}

/**
 * Shifts gear, then splits the engine's drive across the driven wheels. Same as Randomation Vehicle
 * Physics' transmissions and their `SetOutputDrives`, plus a clutch that eases the drive back in
 * after each shift or when its pedal comes up.
 */
export function stepTransmission({
    drivenWheelCount,
    dtSeconds,
    engineFeedbackRpm,
    engineRpm,
    maxKiloRpm,
    motor,
    shiftRequest,
    situation,
    transmission,
    tuning,
}: Readonly<{
    transmission: Readonly<TransmissionState>;
    tuning: Readonly<TransmissionTuning>;
    motor: Readonly<DriveForce>;
    situation: Readonly<DriveSituation>;
    shiftRequest: Readonly<ShiftRequest>;
    engineFeedbackRpm: number;
    /** The engine's own speed. See {@link stepEngineRpm}. */
    engineRpm: number;
    maxKiloRpm: number;
    drivenWheelCount: number;
    dtSeconds: number;
}>): {transmission: TransmissionState; wheelDrive: DriveForce} {
    const isNeutralOrShifting = transmission.ratio === 0 || transmission.shiftSeconds > 0;
    const clutchKick =
        1 +
        (clutchKickGain * Math.max(0, engineRpm - Math.abs(engineFeedbackRpm))) /
            kiloRpmToRpm(maxKiloRpm);
    const wheelDrive: DriveForce = isNeutralOrShifting
        ? {
              rpm: 0,
              torque: 0,
          }
        : {
              rpm: motor.rpm / transmission.ratio,
              torque:
                  Math.abs(transmission.ratio) *
                  motor.torque *
                  transmission.clutch *
                  clutchKick *
                  (1 / Math.max(1, drivenWheelCount)) ** tuning.driveDividePower,
          };
    const next = shiftRequest.isManual
        ? stepManualGearbox({
              dtSeconds,
              gearChange: shiftRequest.gearChange,
              situation,
              transmission,
              tuning,
          })
        : stepGearbox({
              dtSeconds,
              engineFeedbackRpm,
              maxKiloRpm,
              situation,
              transmission,
              tuning,
          });

    return {
        transmission: {
            ...next,
            clutch:
                next.shiftSeconds > 0
                    ? 0
                    : Math.min(
                          1 - shiftRequest.clutchPedal,
                          transmission.clutch + dtSeconds / clutchEngageSeconds,
                      ),
        },
        wheelDrive,
    };
}

/** The gear's name for the HUD. */
export function getGearLabel({
    transmission,
    tuning,
}: Readonly<{
    transmission: Readonly<TransmissionState>;
    tuning: Readonly<TransmissionTuning>;
}>) {
    if (transmission.ratio < 0) {
        return 'R';
    }

    const firstGearIndex = tuning.gears.findIndex((gear) => gear.ratio > 0);

    return transmission.ratio === 0 ? 'N' : `${transmission.gearIndex - firstGearIndex + 1}`;
}
