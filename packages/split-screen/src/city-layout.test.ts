import {assert} from '@augment-vir/assert';
import {createArray, removeDuplicates} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {playerOnePosition} from '@evir/driving-common/src/drive-binding.js';
import {cityBlocks, cityBoundary, citySpawn, getPlayerSpawn} from './city-layout.js';
import {maxPlayerCount} from './player-join.js';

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

describe(getPlayerSpawn.name, () => {
    const spawns = createArray(maxPlayerCount, (index) => {
        return getPlayerSpawn(playerOnePosition + index);
    });

    it('puts the first player at the city spawn', () => {
        assert.deepEquals(spawns[0], {
            heading: citySpawn.heading,
            point: citySpawn.point,
        });
    });

    it('spawns every player on a road, clear of every block', () => {
        assert.isFalse(
            spawns.some(({point}) => {
                return cityBlocks.some(({center, halfSize}) => {
                    return (
                        Math.abs(point.x - center.x) < halfSize.x &&
                        Math.abs(point.z - center.z) < halfSize.z
                    );
                });
            }),
        );
    });

    it('gives every player their own spot', () => {
        assert.isLengthExactly(
            removeDuplicates(
                spawns.map(({point}) => {
                    return `${point.x},${point.z}`;
                }),
            ),
            maxPlayerCount,
        );
    });
});
