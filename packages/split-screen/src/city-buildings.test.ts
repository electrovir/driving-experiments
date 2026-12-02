import {assert, assertWrap} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {generateBuildings, getRoundedRectOutline, type BuildingTier} from './city-buildings.js';
import {cityBlocks, type GroundRect} from './city-layout.js';

function isInside({
    inner,
    outer,
}: Readonly<{inner: Readonly<GroundRect>; outer: Readonly<GroundRect>}>) {
    const tolerance = 1e-6;

    return (
        [
            'x',
            'z',
        ] as const
    ).every((axis) => {
        return (
            Math.abs(inner.center[axis] - outer.center[axis]) + inner.halfSize[axis] <=
            outer.halfSize[axis] + tolerance
        );
    });
}

/** Whether two rects come closer than `gap` meters apart along both axes. */
function areCloserThan({
    first,
    gap,
    second,
}: Readonly<{first: Readonly<GroundRect>; second: Readonly<GroundRect>; gap: number}>) {
    return (
        [
            'x',
            'z',
        ] as const
    ).every((axis) => {
        return (
            Math.abs(first.center[axis] - second.center[axis]) <
            first.halfSize[axis] + second.halfSize[axis] + gap - 1e-6
        );
    });
}

describe(generateBuildings.name, () => {
    const buildings = generateBuildings({
        blocks: cityBlocks,
        seed: 'test',
    });

    it('makes the same city from the same seed and a different one from another', () => {
        assert.deepEquals(
            generateBuildings({
                blocks: cityBlocks,
                seed: 'test',
            }),
            buildings,
        );
        assert.notDeepEquals(
            generateBuildings({
                blocks: cityBlocks,
                seed: 'other',
            }),
            buildings,
        );
    });
    it('keeps every building inside a block with at least an alley between it and its neighbors', () => {
        const bases = buildings.map((building) => assertWrap.isDefined(building.tiers[0]));

        assert.isTrue(
            bases.every((base) => {
                return cityBlocks.some((block) => {
                    return isInside({
                        inner: base,
                        outer: block,
                    });
                });
            }),
        );
        assert.isTrue(
            bases.every((base, index) => {
                return bases.slice(index + 1).every((other) => {
                    return !areCloserThan({
                        first: base,
                        gap: 5,
                        second: other,
                    });
                });
            }),
        );
    });
    it('stacks each tier on top of and inside the one below', () => {
        assert.isTrue(
            buildings.every(({tiers}) => {
                return tiers.slice(1).every((tier, index) => {
                    const below = assertWrap.isDefined(tiers[index]);

                    return (
                        tier.bottom === below.top &&
                        tier.top > tier.bottom &&
                        isInside({
                            inner: tier,
                            outer: below,
                        })
                    );
                });
            }),
        );
    });
});

describe(getRoundedRectOutline.name, () => {
    const tier: BuildingTier = {
        bottom: 0,
        center: {
            x: 10,
            z: -5,
        },
        cornerRadius: 2,
        halfSize: {
            x: 6,
            z: 3,
        },
        top: 20,
    };

    it('traces the rect with rounded corners and outward normals', () => {
        const outline = getRoundedRectOutline({
            segmentsPerCorner: 4,
            tier,
        });

        assert.isLengthExactly(outline, 20);
        assert.isTrue(
            outline.every(({normal, point}) => {
                const innerX = point.x - normal.x * tier.cornerRadius - tier.center.x;
                const innerZ = point.z - normal.z * tier.cornerRadius - tier.center.z;

                return (
                    Math.abs(Math.abs(innerX) - (tier.halfSize.x - tier.cornerRadius)) < 1e-9 &&
                    Math.abs(Math.abs(innerZ) - (tier.halfSize.z - tier.cornerRadius)) < 1e-9
                );
            }),
        );
    });
    it('winds counterclockwise seen from above', () => {
        const outline = getRoundedRectOutline({
            segmentsPerCorner: 4,
            tier,
        });
        const doubleArea = outline.reduce((sum, {point}, index) => {
            const next = assertWrap.isDefined(outline[(index + 1) % outline.length]).point;

            return sum + point.x * next.z - next.x * point.z;
        }, 0);

        assert.isAbove(doubleArea, 0);
    });
    it('keeps a corner radius wider than the rect within the rect', () => {
        const outline = getRoundedRectOutline({
            segmentsPerCorner: 4,
            tier: {
                ...tier,
                cornerRadius: 5,
            },
        });

        assert.isTrue(
            outline.every(({point}) => {
                return (
                    Math.abs(point.x - tier.center.x) <= tier.halfSize.x + 1e-9 &&
                    Math.abs(point.z - tier.center.z) <= tier.halfSize.z + 1e-9
                );
            }),
        );
    });
});
