import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {packCellCounts, packHalves} from './float-packing.js';

/** The float's bits as the shaders read them with `floatBitsToUint`. */
function getBits(value: number) {
    return new Uint32Array(new Float32Array([value]).buffer)[0] ?? 0;
}

function unpackHalves(value: number) {
    return [
        ...new Float16Array(new Uint32Array([getBits(value)]).buffer),
    ];
}

function unpackCellCounts(value: number) {
    const bits = getBits(value);

    return {
        x: bits & 1023,
        y: (bits >> 10) & 1023,
        z: bits >> 20,
    };
}

describe(packHalves.name, () => {
    it('keeps the first value in the low half and the second in the high half', () => {
        assert.deepEquals(
            unpackHalves(
                packHalves({
                    high: -2,
                    low: 1.5,
                }),
            ),
            [
                1.5,
                -2,
            ],
        );
    });

    it('rounds a value a half float cannot hold exactly', () => {
        assert.deepEquals(
            unpackHalves(
                packHalves({
                    high: 0,
                    low: 0.1,
                }),
            ),
            [
                Math.f16round(0.1),
                0,
            ],
        );
    });
});

describe(packCellCounts.name, () => {
    it('keeps each count', () => {
        const counts = {
            x: 5,
            y: 300,
            z: 40,
        };

        assert.deepEquals(unpackCellCounts(packCellCounts(counts)), counts);
    });

    it('keeps the largest count of every axis', () => {
        const counts = {
            x: 1023,
            y: 1023,
            z: 1023,
        };

        assert.deepEquals(unpackCellCounts(packCellCounts(counts)), counts);
    });
});
