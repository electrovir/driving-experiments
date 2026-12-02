import {assertWrap} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {playerOnePosition} from '@evir/driving-common/src/drive-binding.js';
import {type RoadNetwork} from '@evir/driving-common/src/road-network.js';
import {type GroundPoint} from '@evir/driving-common/src/track-layout.js';

/** A rectangle on the ground, in the scene's world coordinates. */
export type GroundRect = {
    center: GroundPoint;
    halfSize: GroundPoint;
};

/** Meters across an avenue, curb to curb. Avenues run along z, down the blocks' long sides. */
const avenueWidth = 24;
/** Meters across a street, curb to curb. Streets run along x, across the blocks' short ends. */
const streetWidth = 18;
const sidewalkWidth = 4;
/** Each block's ground inside its sidewalks, where buildings stand. Long along z, like Manhattan. */
const blockLotSize = {
    x: 64,
    z: 170,
} as const satisfies GroundPoint;
const blockCount = {
    x: 2,
    z: 2,
} as const satisfies GroundPoint;
/** Meters of open pavement between the outer sidewalks and the wall around the world. */
const boundaryMargin = 25;

/** Meters between neighboring road center lines along `axis`. */
function getRoadSpacing(axis: keyof GroundPoint) {
    return blockLotSize[axis] + 2 * sidewalkWidth + (axis === 'x' ? avenueWidth : streetWidth);
}

/** Center lines of the roads crossing `axis`, centered on the world's origin. */
function getRoadCenters(axis: keyof GroundPoint) {
    return createArray(blockCount[axis] + 1, (index) => {
        return (index - blockCount[axis] / 2) * getRoadSpacing(axis);
    });
}

const avenueXs = getRoadCenters('x');
const streetZs = getRoadCenters('z');
const firstAvenueX = assertWrap.isDefined(avenueXs[0]);
const lastAvenueX = assertWrap.isDefined(avenueXs.at(-1));
const firstStreetZ = assertWrap.isDefined(streetZs[0]);
const lastStreetZ = assertWrap.isDefined(streetZs.at(-1));

/** Each block's buildable ground, inside its sidewalks. */
export const cityBlocks: ReadonlyArray<Readonly<GroundRect>> = createArray(
    blockCount.x * blockCount.z,
    (index) => {
        const column = index % blockCount.x;
        const row = Math.floor(index / blockCount.x);

        return {
            center: {
                x: firstAvenueX + (column + 0.5) * getRoadSpacing('x'),
                z: firstStreetZ + (row + 0.5) * getRoadSpacing('z'),
            },
            halfSize: {
                x: blockLotSize.x / 2,
                z: blockLotSize.z / 2,
            },
        };
    },
);

/** Meters from the world's center to the inner face of the wall around it. */
export const cityBoundary = {
    x: lastAvenueX + avenueWidth / 2 + sidewalkWidth + boundaryMargin,
    z: lastStreetZ + streetWidth / 2 + sidewalkWidth + boundaryMargin,
} as const satisfies GroundPoint;

/**
 * A grid of avenues and streets around the blocks. Each road runs past the outer cross roads by
 * half their width, so the outer corners are paved all the way.
 */
export const cityLayout: RoadNetwork = {
    curbHeight: 0.17,
    roads: [
        ...avenueXs.map((x) => {
            return {
                controlPoints: [
                    {
                        x,
                        z: firstStreetZ - streetWidth / 2,
                    },
                    {
                        x,
                        z: lastStreetZ + streetWidth / 2,
                    },
                ],
                isOpen: true,
                width: avenueWidth,
            };
        }),
        ...streetZs.map((z) => {
            return {
                controlPoints: [
                    {
                        x: firstAvenueX - avenueWidth / 2,
                        z,
                    },
                    {
                        x: lastAvenueX + avenueWidth / 2,
                        z,
                    },
                ],
                isOpen: true,
                width: streetWidth,
            };
        }),
    ],
    sidewalkWidth,
};

/** Where the first player's car appears: in the right lane of the middle avenue, heading up it. */
export const citySpawn = {
    heading: 0,
    point: {
        x: assertWrap.isDefined(avenueXs[Math.floor(avenueXs.length / 2)]) - avenueWidth / 4,
        z: firstStreetZ + streetWidth,
    },
} as const;

/** Meters between the rows of a grid of spawning cars. */
const spawnRowSpacing = 10;
/** How many cars spawn side by side across the avenue. */
const spawnColumnCount = 2;

/**
 * Where the player at `playerPosition` (counted from {@link playerOnePosition}) starts, in a grid
 * with two cars abreast across the avenue so no two players start on top of each other. Later rows
 * line up behind the first, so nobody starts facing another player's tail.
 */
export function getPlayerSpawn(playerPosition: number) {
    const index = playerPosition - playerOnePosition;

    return {
        heading: citySpawn.heading,
        point: {
            x: citySpawn.point.x + (index % spawnColumnCount) * (avenueWidth / spawnColumnCount),
            z: citySpawn.point.z - Math.floor(index / spawnColumnCount) * spawnRowSpacing,
        },
    };
}
