import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {cityBlocks, cityBoundary, citySpawn} from './city-layout.js';

describe('city layout', () => {
    it('spawns the car on a road, clear of every block', () => {
        assert.isFalse(
            cityBlocks.some(({center, halfSize}) => {
                return (
                    Math.abs(citySpawn.point.x - center.x) < halfSize.x &&
                    Math.abs(citySpawn.point.z - center.z) < halfSize.z
                );
            }),
        );
    });
    it('keeps every block inside the boundary', () => {
        assert.isTrue(
            cityBlocks.every(({center, halfSize}) => {
                return (
                    Math.abs(center.x) + halfSize.x < cityBoundary.x &&
                    Math.abs(center.z) + halfSize.z < cityBoundary.z
                );
            }),
        );
    });
});
