import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {getOvalPoint} from './arena-layout.js';
import {getSurface, getSurfaceGrip, Surface, surfaceTraits} from './surface.js';

describe(getSurface.name, () => {
    it('finds each section in the middle of its stretch of oval', () => {
        assert.deepEquals(
            [
                0.4,
                1,
                1.8,
            ].map((halfTurns) => getSurface(getOvalPoint(halfTurns * Math.PI))),
            [
                Surface.Water,
                Surface.Dirt,
                Surface.Ice,
            ],
        );
    });
    it('falls back to road, then sidewalk, then grass', () => {
        const roadPoint = getOvalPoint(0);

        assert.deepEquals(
            [
                0,
                9,
                20,
            ].map((offset) => {
                return getSurface({
                    x: roadPoint.x + offset,
                    z: roadPoint.z,
                });
            }),
            [
                Surface.Asphalt,
                Surface.Concrete,
                Surface.Grass,
            ],
        );
    });
});

describe(getSurfaceGrip.name, () => {
    it('fades water from its standing grip to its aquaplaning grip', () => {
        assert.isApproximately(
            getSurfaceGrip({
                speed: 0,
                surface: Surface.Water,
            }),
            surfaceTraits[Surface.Water].grip,
            0.001,
        );
        assert.isApproximately(
            getSurfaceGrip({
                speed: 1000,
                surface: Surface.Water,
            }),
            surfaceTraits[Surface.Water].fastGrip,
            0.001,
        );
    });
});
