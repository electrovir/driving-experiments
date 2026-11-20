import {assert} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {
    getHeading,
    getLampStrengths,
    getSparkBursts,
    getTirePuffRate,
    takeEmission,
} from './effect-rates.js';
import {Surface} from './surface.js';
import {type VehicleImpact} from './vehicle-view.js';

const origin = {
    x: 0,
    y: 0,
    z: 0,
};

function createImpact(overrides: Partial<VehicleImpact>): VehicleImpact {
    return {
        isCrash: false,
        normal: origin,
        position: origin,
        speed: 0,
        ...overrides,
    };
}

describe(getHeading.name, () => {
    it('reads yaw from the rotation, with 0 facing +z', () => {
        assert.strictEquals(
            getHeading({
                w: 1,
                x: 0,
                y: 0,
                z: 0,
            }),
            0,
        );
        assert.isAbove(
            getHeading({
                w: Math.SQRT1_2,
                x: 0,
                y: Math.SQRT1_2,
                z: 0,
            }),
            1.5,
        );
    });
});

describe(takeEmission.name, () => {
    it('carries the fraction so slow rates still emit', () => {
        const first = takeEmission({
            carry: 0,
            dtSeconds: 0.1,
            ratePerSecond: 15,
        });
        const second = takeEmission({
            carry: first.carry,
            dtSeconds: 0.1,
            ratePerSecond: 15,
        });

        assert.strictEquals(first.count, 1);
        assert.strictEquals(second.count, 2);
    });
});

describe(getTirePuffRate.name, () => {
    it('is silent below the skid threshold and in the air', () => {
        assert.strictEquals(
            getTirePuffRate({
                isGrounded: true,
                slip: 0.4,
                speed: 0,
                surface: Surface.Asphalt,
            }),
            0,
        );
        assert.strictEquals(
            getTirePuffRate({
                isGrounded: false,
                slip: 1,
                speed: 0,
                surface: Surface.Asphalt,
            }),
            0,
        );
        assert.isAbove(
            getTirePuffRate({
                isGrounded: true,
                slip: 1,
                speed: 0,
                surface: Surface.Asphalt,
            }),
            0,
        );
    });
});

describe(getSparkBursts.name, () => {
    it('keeps crashes and fast scrapes, hardest first', () => {
        const bursts = getSparkBursts([
            createImpact({
                speed: 1,
            }),
            createImpact({
                speed: 5,
            }),
            createImpact({
                isCrash: true,
                speed: 9,
            }),
        ]);

        assert.deepEquals(
            bursts.map(({impact}) => impact.speed),
            [
                9,
                5,
            ],
        );
        assert.isAbove(bursts[0]?.count ?? 0, bursts[1]?.count ?? 0);
    });

    it('caps how many impacts spark in one frame', () => {
        assert.isLengthExactly(
            getSparkBursts(
                createArray(40, () => {
                    return createImpact({
                        speed: 10,
                    });
                }),
            ),
            6,
        );
    });
});

describe(getLampStrengths.name, () => {
    it('brightens the brake lamps with the pedal and lights reverse only while reversing', () => {
        const idle = getLampStrengths({
            areHeadlightsOn: false,
            brake: 0,
            isReversing: false,
        });
        const braking = getLampStrengths({
            areHeadlightsOn: true,
            brake: 1,
            isReversing: true,
        });

        assert.isAbove(braking.brake, idle.brake);
        assert.isAbove(braking.headlight, idle.headlight);
        assert.strictEquals(idle.reverse, 0);
        assert.isAbove(braking.reverse, 0);
    });
});
