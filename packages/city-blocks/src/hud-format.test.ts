import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {getPresetGauges, toKph} from './hud-format.js';
import {CarPreset} from './physics/vehicle-preset.js';

describe(toKph.name, () => {
    it('converts meters per second and drops the sign', () => {
        assert.strictEquals(toKph(10), 36);
        assert.strictEquals(toKph(-10), 36);
    });
});

describe(getPresetGauges.name, () => {
    it('reads the redline from the engine', () => {
        assert.isAbove(getPresetGauges(CarPreset.Sedan).redlineKiloRpm, 0);
    });
});
