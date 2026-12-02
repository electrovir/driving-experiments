import {createArray, SeededRandom} from '@augment-vir/common';
import {type GroundPoint} from '@evir/driving-common/src/track-layout.js';
import {cityBlocks, type GroundRect} from './city-layout.js';

/** One rounded-rectangle prism of a building. Tall buildings stack narrower tiers on their base. */
export type BuildingTier = GroundRect & {
    /** Meters of rounding on each upright edge. */
    cornerRadius: number;
    bottom: number;
    top: number;
};

/** A building's tiers, bottom first. */
export type Building = {
    tiers: ReadonlyArray<Readonly<BuildingTier>>;
};

type WeightedRange = Readonly<{
    min: number;
    max: number;
    weight: number;
}>;

/** Meters along the block's frontage. Most lots are walk-up sized, with the odd wide one. */
const frontageWidths: ReadonlyArray<WeightedRange> = [
    {
        max: 28,
        min: 18,
        weight: 4,
    },
    {
        max: 40,
        min: 28,
        weight: 3,
    },
    {
        max: 60,
        min: 40,
        weight: 1,
    },
];
/** Meters along the avenue for the lots across each end of a block. */
const endLotDepth = {
    max: 40,
    min: 26,
};
const buildingHeights: ReadonlyArray<WeightedRange> = [
    {
        max: 35,
        min: 20,
        weight: 5,
    },
    {
        max: 70,
        min: 35,
        weight: 4,
    },
    {
        max: 140,
        min: 70,
        weight: 1.5,
    },
    {
        max: 230,
        min: 140,
        weight: 0.4,
    },
];
/** Lots across a block's ends, which face streets, get this much taller. */
const blockEndHeightBoost = 1.4;
/**
 * Meters of rounding over a roof's edge, at most. Setbacks step in at least this far, so an upper
 * tier always stands on the flat of the roof below.
 */
export const maxRoofEdgeRadius = 1.5;
/** A building is never taller than this many times its footprint's narrower side. */
const maxSlenderness = 6;
const cornerRadii: ReadonlyArray<WeightedRange> = [
    {
        max: 1.5,
        min: 0.5,
        weight: 4,
    },
    {
        max: 4,
        min: 1.5,
        weight: 2,
    },
    {
        max: 12,
        min: 4,
        weight: 1,
    },
];
/** Meters across an alley: room for a car, narrow enough to stay an alley. */
const alleyWidth = {
    max: 7,
    min: 5,
};
/** Buildings at least this tall may step back as they rise. */
const minSetbackHeight = 45;
const setbackChance = 0.6;
/**
 * A tier's shorter half-size never gets smaller than this many meters, so towers don't end in a
 * needle.
 */
const minTierHalfSize = 7;

function getRandomBetween({
    max,
    min,
    random,
}: Readonly<{random: SeededRandom; min: number; max: number}>) {
    return min + (max - min) * random.next();
}

function pickWeightedRange({
    random,
    ranges,
}: Readonly<{random: SeededRandom; ranges: ReadonlyArray<WeightedRange>}>) {
    const target = random.next() * ranges.reduce((sum, range) => sum + range.weight, 0);
    const picked = ranges.reduce<{remaining: number; range: WeightedRange | undefined}>(
        (result, range) => {
            return result.range
                ? result
                : {
                      range: result.remaining < range.weight ? range : undefined,
                      remaining: result.remaining - range.weight,
                  };
        },
        {
            range: undefined,
            remaining: target,
        },
    ).range;

    return getRandomBetween({
        ...(picked ??
            ranges[0] ?? {
                max: 0,
                min: 0,
            }),
        random,
    });
}

/** A stretch of frontage: a lot, or an alley left empty between two lots. */
type FrontagePiece = {
    width: number;
    isAlley: boolean;
};

/**
 * Cuts `length` meters into lot widths drawn from {@link frontageWidths}, with an alley between
 * every two lots. A leftover too narrow for its own lot widens the last one instead.
 *
 * Annotated because it's recursive.
 */
function splitFrontage({
    length,
    random,
}: Readonly<{length: number; random: SeededRandom}>): FrontagePiece[] {
    const minWidth = frontageWidths[0]?.min ?? 0;
    const width = pickWeightedRange({
        random,
        ranges: frontageWidths,
    });
    const alley = getRandomBetween({
        ...alleyWidth,
        random,
    });
    const rest = length - width - alley;

    return rest < minWidth
        ? [
              {
                  isAlley: false,
                  width: length,
              },
          ]
        : [
              {
                  isAlley: false,
                  width,
              },
              {
                  isAlley: true,
                  width: alley,
              },
              ...splitFrontage({
                  length: rest,
                  random,
              }),
          ];
}

/**
 * Lays a row of frontage along `axis`, from the low end of `span`, and returns its lots, each
 * spanning the rest of `span` across.
 */
function layLots({
    axis,
    pieces,
    span,
}: Readonly<{
    span: Readonly<GroundRect>;
    axis: keyof GroundPoint;
    pieces: ReadonlyArray<Readonly<FrontagePiece>>;
}>) {
    const start = span.center[axis] - span.halfSize[axis];

    return pieces.flatMap(({isAlley, width}, index) => {
        const offset = pieces.slice(0, index).reduce((sum, previous) => sum + previous.width, 0);
        const middle = start + offset + width / 2;

        if (isAlley) {
            return [];
        }

        return [
            axis === 'x'
                ? {
                      center: {
                          x: middle,
                          z: span.center.z,
                      },
                      halfSize: {
                          x: width / 2,
                          z: span.halfSize.z,
                      },
                  }
                : {
                      center: {
                          x: span.center.x,
                          z: middle,
                      },
                      halfSize: {
                          x: span.halfSize.x,
                          z: width / 2,
                      },
                  },
        ];
    });
}

/**
 * Splits a block into lots the way a Manhattan block is: a row of lots across each end facing the
 * street there, and between them two rows of narrow lots back to back, each facing its avenue.
 * Alleys separate the end rows from the middle and run between the two middle rows.
 */
function splitBlock({
    block,
    random,
}: Readonly<{block: Readonly<GroundRect>; random: SeededRandom}>) {
    const southDepth = getRandomBetween({
        ...endLotDepth,
        random,
    });
    const northDepth = getRandomBetween({
        ...endLotDepth,
        random,
    });
    const alley = getRandomBetween({
        ...alleyWidth,
        random,
    });
    const minZ = block.center.z - block.halfSize.z;
    const maxZ = block.center.z + block.halfSize.z;
    const endStrips = [
        {
            from: minZ,
            to: minZ + southDepth,
        },
        {
            from: maxZ - northDepth,
            to: maxZ,
        },
    ].map(({from, to}): GroundRect => {
        return {
            center: {
                x: block.center.x,
                z: (from + to) / 2,
            },
            halfSize: {
                x: block.halfSize.x,
                z: (to - from) / 2,
            },
        };
    });
    const middleHalfLength = block.halfSize.z - (southDepth + northDepth) / 2 - alley;
    const middleCenterZ = minZ + southDepth + alley + middleHalfLength;
    const middleRowHalfWidth = (block.halfSize.x - alley / 2) / 2;
    const middleRows = [
        -1,
        1,
    ].map((side): GroundRect => {
        return {
            center: {
                x: block.center.x + side * (alley / 2 + middleRowHalfWidth),
                z: middleCenterZ,
            },
            halfSize: {
                x: middleRowHalfWidth,
                z: middleHalfLength,
            },
        };
    });

    return [
        ...endStrips.flatMap((strip) => {
            return layLots({
                axis: 'x',
                span: strip,
                pieces: splitFrontage({
                    length: strip.halfSize.x * 2,
                    random,
                }),
            }).map((lot) => {
                return {
                    isBlockEnd: true,
                    lot,
                };
            });
        }),
        ...middleRows.flatMap((row) => {
            return layLots({
                axis: 'z',
                span: row,
                pieces: splitFrontage({
                    length: row.halfSize.z * 2,
                    random,
                }),
            }).map((lot) => {
                return {
                    isBlockEnd: false,
                    lot,
                };
            });
        }),
    ];
}

function insetRect({
    inset,
    rect,
}: Readonly<{rect: Readonly<GroundRect>; inset: number}>): GroundRect {
    return {
        center: rect.center,
        halfSize: {
            x: Math.max(0, rect.halfSize.x - inset),
            z: Math.max(0, rect.halfSize.z - inset),
        },
    };
}

/** Caps a corner radius so it never takes up more than most of the rect's shorter half-size. */
function fitCornerRadius({radius, rect}: Readonly<{rect: Readonly<GroundRect>; radius: number}>) {
    return Math.min(radius, 0.9 * Math.min(rect.halfSize.x, rect.halfSize.z));
}

/** A building filling `lot` right up to its neighbors, stepping back in narrower tiers if it's tall. */
function createBuilding({
    isBlockEnd,
    lot,
    random,
}: Readonly<{lot: Readonly<GroundRect>; isBlockEnd: boolean; random: SeededRandom}>): Building {
    const height = Math.min(
        pickWeightedRange({
            random,
            ranges: buildingHeights,
        }) * (isBlockEnd ? blockEndHeightBoost : 1),
        2 * maxSlenderness * Math.min(lot.halfSize.x, lot.halfSize.z),
    );
    const cornerRadius = pickWeightedRange({
        random,
        ranges: cornerRadii,
    });
    const setbackCount =
        height >= minSetbackHeight && random.next() < setbackChance
            ? 1 + Math.floor(random.next() * 3)
            : 0;
    /** Each tier's share of the height, the base the biggest. */
    const tierShares = createArray(setbackCount + 1, (index) => {
        return index
            ? getRandomBetween({
                  max: 1,
                  min: 0.4,
                  random,
              })
            : 1.5;
    });
    const shareTotal = tierShares.reduce((sum, share) => sum + share, 0);

    const tiers = tierShares.reduce<BuildingTier[]>((stacked, share) => {
        const below = stacked.at(-1);
        const rect = below
            ? insetRect({
                  inset: getRandomBetween({
                      max: 0.25 * Math.min(below.halfSize.x, below.halfSize.z),
                      min: maxRoofEdgeRadius,
                      random,
                  }),
                  rect: below,
              })
            : lot;
        const bottom = below?.top ?? 0;

        return below && Math.min(rect.halfSize.x, rect.halfSize.z) < minTierHalfSize
            ? stacked
            : [
                  ...stacked,
                  {
                      ...rect,
                      bottom,
                      cornerRadius: fitCornerRadius({
                          radius: cornerRadius,
                          rect,
                      }),
                      top: bottom + (height * share) / shareTotal,
                  },
              ];
    }, []);

    return {
        tiers,
    };
}

/**
 * Fills each block with buildings. The same `seed` always makes the same city, and each block draws
 * from its own stream, so changing one block leaves the rest alone.
 */
export function generateBuildings({
    blocks,
    seed,
}: Readonly<{blocks: ReadonlyArray<Readonly<GroundRect>>; seed: string}>) {
    return blocks.flatMap((block, blockIndex) => {
        const random = SeededRandom.fromSeed(`${seed}:block-${blockIndex}`);

        return splitBlock({
            block,
            random,
        }).map(({isBlockEnd, lot}) => {
            return createBuilding({
                isBlockEnd,
                lot,
                random,
            });
        });
    });
}

/**
 * The outline of a tier's rounded rectangle, counterclockwise seen from above (from +x toward +z),
 * with `segmentsPerCorner` straight pieces around each corner. Each point comes with its outward
 * normal, for smooth shading around the corners.
 */
export function getRoundedRectOutline({
    segmentsPerCorner,
    tier,
}: Readonly<{
    tier: Readonly<GroundRect & Pick<BuildingTier, 'cornerRadius'>>;
    segmentsPerCorner: number;
}>) {
    const radius = Math.min(tier.cornerRadius, tier.halfSize.x, tier.halfSize.z);
    const corners = [
        {
            x: 1,
            z: 1,
        },
        {
            x: -1,
            z: 1,
        },
        {
            x: -1,
            z: -1,
        },
        {
            x: 1,
            z: -1,
        },
    ];

    return corners.flatMap((corner, cornerIndex) => {
        const startAngle = (cornerIndex * Math.PI) / 2;

        return createArray(segmentsPerCorner + 1, (step) => {
            const angle = startAngle + (step / segmentsPerCorner) * (Math.PI / 2);
            const normal = {
                x: Math.cos(angle),
                z: Math.sin(angle),
            };

            return {
                normal,
                point: {
                    x: tier.center.x + corner.x * (tier.halfSize.x - radius) + normal.x * radius,
                    z: tier.center.z + corner.z * (tier.halfSize.z - radius) + normal.z * radius,
                },
            };
        });
    });
}

/** Every building in the city. Change the seed for a different skyline. */
export const cityBuildings = generateBuildings({
    blocks: cityBlocks,
    seed: 'city-blocks',
});
