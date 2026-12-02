import {carPresets, type CarPreset} from './physics/vehicle-preset.js';

const kphPerMetersPerSecond = 3.6;

/**
 * Km/h of the car's speed along its nose. Reversing reads as positive since a speedometer has no
 * sign.
 */
export function toKph(forwardSpeed: number) {
    return Math.abs(forwardSpeed) * kphPerMetersPerSecond;
}

/** `redlineKiloRpm` is the thousands of RPM where the tachometer's red band starts. */
export function getPresetGauges(preset: CarPreset) {
    const tuning = carPresets[preset];

    return {
        redlineKiloRpm: tuning.vehicle.motor.torqueCurve.at(-1)?.time ?? 0,
    };
}
