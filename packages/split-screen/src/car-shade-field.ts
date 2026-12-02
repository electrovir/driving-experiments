// cspell:words unorm bitcast
import {assertWrap, check} from '@augment-vir/assert';
import {createArray, mapObjectValues, typedObjectFromEntries} from '@augment-vir/common';
import {Material3D, Mesh3D, type BaseMaterial3D, type Container3D, type ShaderBit} from '@pixi/3d';
import {BufferImageSource, Texture} from 'pixi.js';
import {packCellCounts, packHalves} from './float-packing.js';
import {clamp01, type Quaternion, type Vector3} from './physics/vector.js';
import {maxPlayerCount} from './player-join.js';

/** The shader languages a `ShaderBit` carries code for, each valued as its `ShaderBit` field. */
export enum ShaderLanguage {
    Gl = 'gl',
    Gpu = 'gpu',
}

/** The pieces of shader code that differ between the shader languages. */
export const shaderLanguages: Record<
    ShaderLanguage,
    {
        types: Record<'bool' | 'float' | 'vec2' | 'vec3' | 'vec4', string>;
        declare: (args: Readonly<{type: string; name: string}>) => string;
        position: string;
    }
> = {
    [ShaderLanguage.Gl]: {
        types: {
            bool: 'bool',
            float: 'float',
            vec2: 'vec2',
            vec3: 'vec3',
            vec4: 'vec4',
        },
        declare({type, name}) {
            return `${type} ${name}`;
        },
        position: 'vPosition',
    },
    [ShaderLanguage.Gpu]: {
        types: {
            bool: 'bool',
            float: 'f32',
            vec2: 'vec2<f32>',
            vec3: 'vec3<f32>',
            vec4: 'vec4<f32>',
        },
        declare({type, name}) {
            return `var ${name}: ${type}`;
        },
        position: 'input.vPosition',
    },
};

const axes = [
    'x',
    'y',
    'z',
] as const;
type Axis = (typeof axes)[number];

/**
 * How much a car darkens each point around it, from each direction, baked once from the car's own
 * meshes, so drawing its shade costs a couple of texture reads per pixel whatever the car's shape.
 */
export type CarShadeField = {
    texture: Texture;
    /** The corner of the first cell, in the car's frame. */
    origin: Vector3;
    cellCounts: Record<Axis, number>;
};

/** Meters across each cell of the baked shade. The shade is soft, so coarse cells look the same. */
const fieldCellSize = 0.15;
/** Meters across each cell of the car's outline that the bake casts rays against. */
const outlineCellSize = 0.05;
/** Meters the shade reaches past the car's sides. */
const sideReach = 1.5;
/** Meters the shade reaches below the car, so it fades as the car leaves the ground. */
const belowReach = 1.2;
/** Meters the shade reaches above the car's roof. */
const aboveReach = 0.6;
/** A ray from a point that reaches the car within this many meters counts as blocked. */
const rayReach = 1.5;
const rayCount = 64;
/** Cells on each side that the baked shade is blurred over, so its edges are very soft. */
const blurCells = 2;
/**
 * Cells at each face of the field over which its shade fades out, so the field's edge never shows
 * as a line.
 */
const edgeFadeCells = 3;
/** Scales the baked shade up, since even right under the car some rays slip out past its sides. */
const shadeGain = 1.3;
/**
 * {@link blurCells} for the car's footprint, kept tighter so the ground's shadow ends close to the
 * car.
 */
const footprintBlurCells = 1;
/**
 * {@link shadeGain} for ground facing straight up, which takes its shade from the car's footprint.
 * High enough that the shade under the car flattens out at {@link floorShadeLimit}.
 */
const floorShadeGain = 0.9;
/** Most shade the car's footprint puts on ground facing straight up, before the shade strength. */
const floorShadeLimit = 0.65;
/**
 * Cosine of the widest angle from straight up that a ray still counts toward the car's footprint on
 * the ground. Narrower keeps the ground's shadow tighter to the car and squarer at its corners.
 */
const overheadConeCosine = 0.97;
const overheadRayCount = 24;
/** Radians between neighboring points of an even spiral over a sphere. */
const goldenAngle = 2.399963229728653;

/** Which of the baked field's per-cell values a channel holds, in the order they're baked. */
enum ShadeChannel {
    Blocked,
    DirectionX,
    DirectionY,
    DirectionZ,
    Footprint,
}
const shadeChannelCount = ShadeChannel.Footprint + 1;

/** Every triangle of every mesh under `root`, in `root`'s frame. */
function collectTriangles(root: Readonly<Container3D>) {
    const meshes: Mesh3D[] = [];

    root.traverse((node) => {
        if (node instanceof Mesh3D) {
            meshes.push(node);
        }
    });

    return meshes.flatMap((node) => {
        const {indices, positions} = node.geometry;
        const vertices = createArray(positions.length / 3, (index) => {
            const local = root.toLocal(
                {
                    x: positions[index * 3] ?? 0,
                    y: positions[index * 3 + 1] ?? 0,
                    z: positions[index * 3 + 2] ?? 0,
                },
                node,
            );

            return {
                x: local.x,
                y: local.y,
                z: local.z,
            };
        });

        return createArray(indices.length / 3, (triangle) => {
            return [
                ...indices.slice(triangle * 3, triangle * 3 + 3),
            ]
                .map((vertexIndex) => vertices[vertexIndex])
                .filter(check.isDefined);
        });
    });
}

/** Which cell along each axis the `index`th cell of a field with `cellCounts` is. */
function getCellCoordinates({
    cellCounts,
    index,
}: Readonly<{
    index: number;
    cellCounts: Readonly<Record<Axis, number>>;
}>) {
    return {
        x: index % cellCounts.x,
        y: Math.floor(index / cellCounts.x) % cellCounts.y,
        z: Math.floor(index / (cellCounts.x * cellCounts.y)),
    };
}

/** Marks every outline cell a triangle passes through. */
function buildOutline(triangles: ReadonlyArray<ReadonlyArray<Vector3>>) {
    const corners = triangles.flat();
    const extents = typedObjectFromEntries(
        axes.map((axis) => {
            const values = corners.map((corner) => corner[axis]);

            return [
                axis,
                {
                    max: values.reduce((max, value) => Math.max(max, value), -Infinity),
                    min: values.reduce((min, value) => Math.min(min, value), Infinity),
                },
            ] as const;
        }),
    );
    const min = mapObjectValues(extents, (_axis, extent) => extent.min - outlineCellSize);
    const counts = mapObjectValues(extents, (axis, extent) => {
        return Math.ceil((extent.max - min[axis]) / outlineCellSize) + 2;
    });
    const cells = new Uint8Array(counts.x * counts.y * counts.z);

    triangles.forEach(
        ([
            first,
            second,
            third,
        ]) => {
            if (!first || !second || !third) {
                return;
            }
            const longestEdge = Math.max(
                Math.hypot(second.x - first.x, second.y - first.y, second.z - first.z),
                Math.hypot(third.x - first.x, third.y - first.y, third.z - first.z),
                Math.hypot(third.x - second.x, third.y - second.y, third.z - second.z),
            );
            /** Half a cell apart, so no cell the triangle crosses is skipped. */
            const steps = Math.max(1, Math.ceil(longestEdge / (outlineCellSize / 2)));

            createArray(steps + 1, (step) => step).forEach((secondStep) => {
                createArray(steps + 1 - secondStep, (step) => step).forEach((thirdStep) => {
                    const secondWeight = secondStep / steps;
                    const thirdWeight = thirdStep / steps;
                    const x = Math.floor(
                        (first.x +
                            (second.x - first.x) * secondWeight +
                            (third.x - first.x) * thirdWeight -
                            min.x) /
                            outlineCellSize,
                    );
                    const y = Math.floor(
                        (first.y +
                            (second.y - first.y) * secondWeight +
                            (third.y - first.y) * thirdWeight -
                            min.y) /
                            outlineCellSize,
                    );
                    const z = Math.floor(
                        (first.z +
                            (second.z - first.z) * secondWeight +
                            (third.z - first.z) * thirdWeight -
                            min.z) /
                            outlineCellSize,
                    );

                    cells[(z * counts.y + y) * counts.x + x] = 1;
                });
            });
        },
    );

    return {
        cells,
        counts,
        min,
    };
}

/** Directions spread evenly over a sphere's band, with each one's height from `getY`. */
function createSpiralDirections({
    count,
    getY,
}: Readonly<{
    count: number;
    getY: (index: number) => number;
}>) {
    return createArray(count, (index) => {
        const y = getY(index);
        const ring = Math.sqrt(1 - y * y);
        const angle = index * goldenAngle;

        return {
            x: Math.cos(angle) * ring,
            y,
            z: Math.sin(angle) * ring,
        };
    });
}

/** Directions spread evenly over a cap around straight up, within {@link overheadConeCosine}. */
const overheadRayDirections = createSpiralDirections({
    count: overheadRayCount,
    getY(index) {
        return 1 - ((1 - overheadConeCosine) * (index + 0.5)) / overheadRayCount;
    },
});

/** Directions spread evenly over a sphere. */
const rayDirections = createSpiralDirections({
    count: rayCount,
    getY(index) {
        return 1 - (2 * (index + 0.5)) / rayCount;
    },
});

/**
 * Blurs `values` along one axis of a grid with `counts` cells, averaging `radius` cells on each
 * side.
 */
function blurAxis({
    axis,
    counts,
    values,
    radius,
}: Readonly<{
    radius: number;
    values: Float32Array;
    counts: Readonly<Record<Axis, number>>;
    axis: Axis;
}>) {
    const stride = {
        x: 1,
        y: counts.x,
        z: counts.x * counts.y,
    }[axis];

    return values.map((_value, index) => {
        const position = Math.floor(index / stride) % counts[axis];
        const taps = createArray(radius * 2 + 1, (tap) => tap - radius).filter(
            (offset) => position + offset >= 0 && position + offset < counts[axis],
        );

        return (
            taps.reduce((sum, offset) => sum + (values[index + offset * stride] ?? 0), 0) /
            (radius * 2 + 1)
        );
    });
}

/**
 * Bakes how much `body` darkens each point around it, for any direction a surface there faces: the
 * share of the half of the world in front of that surface, out to {@link rayReach}, that the body
 * hides. A point right under the body, facing up, is fully dark.
 *
 * Each cell stores the average of its blocked rays (`red`) and the average of their directions
 * (`green`, `blue`, `alpha` for x, y, z). Together those give a surface facing `normal` a shade of
 * `average + 2 * dot(direction, normal)`, which is exact for a half of the world blocked evenly and
 * soft in between.
 */
export function bakeCarShadeField(body: Readonly<Container3D>): CarShadeField {
    const outline = buildOutline(collectTriangles(body));
    const outlineMax = {
        x: outline.min.x + outline.counts.x * outlineCellSize,
        y: outline.min.y + outline.counts.y * outlineCellSize,
        z: outline.min.z + outline.counts.z * outlineCellSize,
    };
    const origin = {
        x: outline.min.x - sideReach,
        y: outline.min.y - belowReach,
        z: outline.min.z - sideReach,
    };
    const cellCounts = {
        x: Math.ceil((outlineMax.x + sideReach - origin.x) / fieldCellSize),
        y: Math.ceil((outlineMax.y + aboveReach - origin.y) / fieldCellSize),
        z: Math.ceil((outlineMax.z + sideReach - origin.z) / fieldCellSize),
    };
    const rayStep = outlineCellSize * 0.8;
    const rayStepCount = Math.ceil(rayReach / rayStep);

    function isOutline(point: Readonly<Vector3>) {
        const x = Math.floor((point.x - outline.min.x) / outlineCellSize);
        const y = Math.floor((point.y - outline.min.y) / outlineCellSize);
        const z = Math.floor((point.z - outline.min.z) / outlineCellSize);

        return (
            x >= 0 &&
            y >= 0 &&
            z >= 0 &&
            x < outline.counts.x &&
            y < outline.counts.y &&
            z < outline.counts.z &&
            outline.cells[(z * outline.counts.y + y) * outline.counts.x + x] === 1
        );
    }

    /** How much of a ray from `point` the body blocks: nearer hits block more. */
    function getBlocked({
        point,
        direction,
    }: Readonly<{point: Readonly<Vector3>; direction: Readonly<Vector3>}>) {
        /**
         * A plain loop: the bake runs this millions of times, and an array per ray makes it several
         * times slower.
         */
        for (let step = 1; step <= rayStepCount; step++) {
            if (
                isOutline({
                    x: point.x + direction.x * step * rayStep,
                    y: point.y + direction.y * step * rayStep,
                    z: point.z + direction.z * step * rayStep,
                })
            ) {
                return 1 - ((step * rayStep) / rayReach) ** 2;
            }
        }

        return 0;
    }

    const cellCount = cellCounts.x * cellCounts.y * cellCounts.z;
    const channels = createArray(shadeChannelCount, () => new Float32Array(cellCount));
    const footprint = assertWrap.isDefined(channels[ShadeChannel.Footprint]);

    function addRayValue({
        channel,
        index,
        value,
    }: Readonly<{
        channel: ShadeChannel;
        index: number;
        value: number;
    }>) {
        const values = channels[channel];

        if (values) {
            values[index] = (values[index] ?? 0) + value / rayCount;
        }
    }

    createArray(cellCount, (index) => {
        const cell = getCellCoordinates({
            cellCounts,
            index,
        });
        const point = {
            x: origin.x + (cell.x + 0.5) * fieldCellSize,
            y: origin.y + (cell.y + 0.5) * fieldCellSize,
            z: origin.z + (cell.z + 0.5) * fieldCellSize,
        };

        rayDirections.forEach((direction) => {
            const blocked = getBlocked({
                point,
                direction,
            });

            addRayValue({
                channel: ShadeChannel.Blocked,
                index,
                value: blocked,
            });
            addRayValue({
                channel: ShadeChannel.DirectionX,
                index,
                value: blocked * direction.x,
            });
            addRayValue({
                channel: ShadeChannel.DirectionY,
                index,
                value: blocked * direction.y,
            });
            addRayValue({
                channel: ShadeChannel.DirectionZ,
                index,
                value: blocked * direction.z,
            });
        });

        footprint[index] =
            overheadRayDirections.reduce((sum, direction) => {
                return (
                    sum +
                    getBlocked({
                        point,
                        direction,
                    })
                );
            }, 0) / overheadRayCount;
    });

    const blurred = channels.map((values, channel) => {
        return axes.reduce((current, axis) => {
            return blurAxis({
                axis,
                counts: cellCounts,
                values: current,
                radius: channel === ShadeChannel.Footprint ? footprintBlurCells : blurCells,
            });
        }, values);
    });

    return {
        cellCounts,
        origin,
        texture: createFieldTexture({
            cellCounts,
            channels: blurred,
        }),
    };
}

/** From 0 at a face of the field to 1 once {@link edgeFadeCells} in, along every axis. */
function getEdgeFade({
    cellCounts,
    index,
}: Readonly<{
    index: number;
    cellCounts: Readonly<Record<Axis, number>>;
}>) {
    const cell = getCellCoordinates({
        cellCounts,
        index,
    });

    return axes.reduce((fade, axis) => {
        const position = cell[axis];
        const fromEdge =
            Math.min(position + 0.5, cellCounts[axis] - position - 0.5) / edgeFadeCells;
        const clamped = clamp01(fromEdge);

        return fade * clamped * clamped * (3 - 2 * clamped);
    }, 1);
}

/**
 * Lays the field's horizontal slices side by side, lowest first, as one image. Directions are
 * stored shifted by a half so they fit between 0 and 1. The footprint gets its own copy of the
 * slices, in the red channel of the image's bottom half.
 */
function createFieldTexture({
    cellCounts,
    channels,
}: Readonly<{
    channels: ReadonlyArray<Float32Array>;
    cellCounts: Readonly<Record<Axis, number>>;
}>) {
    const width = cellCounts.x * cellCounts.y;
    const pixels = new Uint8Array(width * cellCounts.z * 2 * 4);

    createArray(cellCounts.x * cellCounts.y * cellCounts.z, (index) => {
        const cell = getCellCoordinates({
            cellCounts,
            index,
        });
        const pixel = (cell.z * width + cell.y * cellCounts.x + cell.x) * 4;
        const fade = getEdgeFade({
            cellCounts,
            index,
        });

        channels.forEach((values, channel) => {
            const isDirection =
                channel !== ShadeChannel.Blocked && channel !== ShadeChannel.Footprint;
            const value = (values[index] ?? 0) * fade + (isDirection ? 0.5 : 0);
            const target =
                channel === ShadeChannel.Footprint
                    ? pixel + width * cellCounts.z * 4
                    : pixel + channel;

            pixels[target] = Math.round(clamp01(value) * 255);
        });
    });

    return new Texture({
        source: new BufferImageSource({
            resource: pixels,
            width,
            height: cellCounts.z * 2,
            format: 'rgba8unorm',
            /** The alpha channel holds a direction, not opacity, so it must not touch the others. */
            alphaMode: 'no-premultiply-alpha',
            scaleMode: 'linear',
            addressMode: 'clamp-to-edge',
            label: 'carShadeField',
        }),
    });
}

function getSlotFieldNames(index: number) {
    return {
        frame: `carFrame${index}`,
        position: `carPosition${index}`,
        texture: `carField${index}`,
    } as const;
}

const slotIndexes = createArray(maxPlayerCount, (index) => index);

/** The pieces of the shade's shader code that differ between the shader languages. */
const shadeLanguages: Record<
    ShaderLanguage,
    {
        unpackHalves: (value: string) => string;
        isInside: (args: Readonly<{cell: string; counts: string}>) => string;
        getCountBits: (frame: string) => string;
        getCounts: (bits: string) => string;
    }
> = {
    [ShaderLanguage.Gl]: {
        unpackHalves(value) {
            return `unpackHalf2x16(floatBitsToUint(${value}))`;
        },
        isInside({cell, counts}) {
            return `all(greaterThan(${cell}, vec3(-0.5))) && all(lessThan(${cell}, ${counts} - 0.5))`;
        },
        getCountBits(frame) {
            return `floatBitsToUint(${frame})`;
        },
        getCounts(bits) {
            return `vec3(float(${bits} & 1023u), float((${bits} >> 10u) & 1023u), float(${bits} >> 20u))`;
        },
    },
    [ShaderLanguage.Gpu]: {
        unpackHalves(value) {
            return `unpack2x16float(bitcast<u32>(${value}))`;
        },
        isInside({cell, counts}) {
            return `all(${cell} > vec3<f32>(-0.5)) && all(${cell} < ${counts} - 0.5)`;
        },
        getCountBits(frame) {
            return `bitcast<u32>(${frame})`;
        },
        getCounts(bits) {
            return `vec3<f32>(f32(${bits} & 1023u), f32((${bits} >> 10u) & 1023u), f32(${bits} >> 20u))`;
        },
    },
};

/**
 * Looks each surface point up in each car's baked field, a little out along the surface's normal,
 * shades it for the way it faces, and darkens the surface by the darkest car's shade.
 */
function createShadeCode(language: ShaderLanguage) {
    const {types, declare, position} = shaderLanguages[language];
    const {unpackHalves, isInside, getCountBits, getCounts} = shadeLanguages[language];

    const slots = slotIndexes.map((index) => {
        const names = getSlotFieldNames(index);
        function sample({y, row}: Readonly<{y: string; row: string}>) {
            return `sampleCarField${index}Direct(${types.vec2}(${y} * counts${index}.x + slice${index}.x, slice${index}.y + ${row}) / size${index})`;
        }
        /** Into the car's frame: the inverse of the car's rotation, whose axis is `axis${index}`. */
        function toCarFrame(vector: string) {
            return `${vector} - 2.0 * cross(axis${index}, cross(-axis${index}, ${vector}) + strengthAndW${index}.y * ${vector})`;
        }
        const countBits = getCountBits(`material.${names.frame}.w`);
        const counts = getCounts(countBits);

        return `${declare({
            type: types.vec2,
            name: `strengthAndW${index}`,
        })} = ${unpackHalves(`material.${names.position}.w`)};
  if (strengthAndW${index}.x > 0.0) {
    ${declare({
        type: types.vec2,
        name: `frameXy${index}`,
    })} = ${unpackHalves(`material.${names.frame}.x`)};
    ${declare({
        type: types.vec2,
        name: `frameZx${index}`,
    })} = ${unpackHalves(`material.${names.frame}.y`)};
    ${declare({
        type: types.vec3,
        name: `axis${index}`,
    })} = ${types.vec3}(frameXy${index}, frameZx${index}.x);
    ${declare({
        type: types.vec3,
        name: `facing${index}`,
    })} = ${toCarFrame('normal')};
    ${declare({
        type: types.float,
        name: `floor${index}`,
    })} = max(facing${index}.y, 0.0);
    ${declare({
        type: types.vec3,
        name: `offset${index}`,
    })} = ${position} + normal * 0.1 - material.${names.position}.xyz;
    ${declare({
        type: types.vec3,
        name: `local${index}`,
    })} = ${toCarFrame(`offset${index}`)};
    ${declare({
        type: types.vec3,
        name: `cell${index}`,
    })} = (local${index} - ${types.vec3}(frameZx${index}.y, ${unpackHalves(`material.${names.frame}.z`)})) / ${fieldCellSize.toFixed(3)} - 0.5;
    ${declare({
        type: types.vec3,
        name: `counts${index}`,
    })} = ${counts};
    if (${isInside({
        cell: `cell${index}`,
        counts: `counts${index}`,
    })}) {
      ${declare({
          type: types.float,
          name: `lowY${index}`,
      })} = clamp(floor(cell${index}.y), 0.0, counts${index}.y - 1.0);
      ${declare({
          type: types.float,
          name: `highY${index}`,
      })} = min(lowY${index} + 1.0, counts${index}.y - 1.0);
      ${declare({
          type: types.vec2,
          name: `slice${index}`,
      })} = clamp(cell${index}.xz, ${types.vec2}(0.0), counts${index}.xz - 1.0) + 0.5;
      ${declare({
          type: types.vec2,
          name: `size${index}`,
      })} = ${types.vec2}(counts${index}.x * counts${index}.y, counts${index}.z * 2.0);
      ${declare({
          type: types.vec4,
          name: `low${index}`,
      })} = ${sample({
          y: `lowY${index}`,
          row: '0.0',
      })};
      ${declare({
          type: types.vec4,
          name: `high${index}`,
      })} = ${sample({
          y: `highY${index}`,
          row: '0.0',
      })};
      ${declare({
          type: types.vec4,
          name: `baked${index}`,
      })} = mix(low${index}, high${index}, clamp(cell${index}.y - lowY${index}, 0.0, 1.0));
      ${declare({
          type: types.float,
          name: `footprint${index}`,
      })} = mix(${sample({
          y: `lowY${index}`,
          row: `counts${index}.z`,
      })}.r, ${sample({
          y: `highY${index}`,
          row: `counts${index}.z`,
      })}.r, clamp(cell${index}.y - lowY${index}, 0.0, 1.0));
      ${declare({
          type: types.float,
          name: `around${index}`,
      })} = ${shadeGain.toFixed(3)} * (baked${index}.r + 2.0 * dot(baked${index}.gba - 0.5, facing${index}));
      carShade = max(carShade, clamp(mix(around${index}, min(${floorShadeGain.toFixed(3)} * footprint${index}, ${floorShadeLimit.toFixed(3)}), floor${index}), 0.0, 1.0) * strengthAndW${index}.x);
    }
  }`;
    });

    return `{
  ${declare({
      type: types.float,
      name: 'carShade',
  })} = 0.0;
  ${slots.join('\n  ')}
  albedo = albedo * (1.0 - carShade);
}`;
}

/**
 * Darkens a city surface by every nearby car's baked {@link CarShadeField}. Set each car's place
 * with {@link setCarShades}.
 */
export const carShadeBit: ShaderBit = {
    bindings: {
        material: typedObjectFromEntries(
            slotIndexes.flatMap((index) => {
                const names = getSlotFieldNames(index);

                return [
                    names.position,
                    names.frame,
                ].map((name) => {
                    return [
                        name,
                        'vec4<f32>' as const,
                    ];
                });
            }),
        ),
    },
    gl: {
        fragment: {
            material: createShadeCode(ShaderLanguage.Gl),
        },
    },
    gpu: {
        fragment: {
            material: createShadeCode(ShaderLanguage.Gpu),
        },
    },
    name: 'carShadeField',
    textures: slotIndexes.map((index) => getSlotFieldNames(index).texture),
};

/** One car's values for {@link setCarShades}, packed by {@link packCarShade}. */
export type PackedCarShade = Readonly<{
    frame: ReadonlyArray<number>;
    position: ReadonlyArray<number>;
    texture: Texture;
}>;

/**
 * Packs a car's place and its baked field into the values a material's car slot holds. Pack each
 * car once per frame and hand the result to every view's {@link setCarShades}.
 *
 * Every pixel of every shaded material reads every slot, whether or not a car is near, so a slot is
 * packed into as few `material` fields as hold it: `position` is the car's position, then its
 * strength and its rotation's `w` as two halves, and `frame` its rotation's `x` and `y`, its `z`
 * and the field's origin `x`, the origin's `y` and `z`, each as two halves, then the field's cell
 * counts as ten bits each.
 */
export function packCarShade({
    field,
    position,
    rotation,
    strength,
}: Readonly<{
    field: Readonly<CarShadeField>;
    position: Readonly<Vector3>;
    rotation: Readonly<Quaternion>;
    /** From 0 (no shade) to 1. */
    strength: number;
}>): PackedCarShade {
    /** `q` and `-q` are the same rotation; the one with a non-negative `w` packs consistently. */
    const sign = rotation.w < 0 ? -1 : 1;

    return {
        frame: [
            packHalves({
                high: sign * rotation.y,
                low: sign * rotation.x,
            }),
            packHalves({
                high: field.origin.x,
                low: sign * rotation.z,
            }),
            packHalves({
                high: field.origin.z,
                low: field.origin.y,
            }),
            packCellCounts(field.cellCounts),
        ],
        position: [
            position.x,
            position.y,
            position.z,
            packHalves({
                high: sign * rotation.w,
                low: strength,
            }),
        ],
        texture: field.texture,
    };
}

/** A slot with no car, which the shade code skips. */
const emptyCarPosition = [
    0,
    0,
    0,
    0,
];

/** Points each material's car slots at `cars`, and turns the slots past them off. */
export function setCarShades({
    cars,
    materials,
}: Readonly<{
    materials: ReadonlyArray<Material3D>;
    cars: ReadonlyArray<PackedCarShade>;
}>) {
    materials.forEach((material) => {
        slotIndexes.forEach((index) => {
            const names = getSlotFieldNames(index);
            const car = cars[index];

            if (!car) {
                material.data[names.position] = emptyCarPosition;
                return;
            }

            material.data[names.position] = car.position;
            material.data[names.frame] = car.frame;
            if (material.textures[names.texture] !== car.texture) {
                material.textures[names.texture] = car.texture;
            }
        });
    });
}

/**
 * Gives every lit material under `root` that isn't see-through {@link carShadeBit}, as copies so
 * materials shared with other views stay as they were. Returns the copies, for
 * {@link setCarShades}.
 */
export function addCarShade(root: Readonly<Container3D>) {
    const copies = new Map<BaseMaterial3D, Material3D>();

    root.traverse((node) => {
        if (
            node instanceof Mesh3D &&
            node.material instanceof Material3D &&
            node.material.alphaMode !== 'blend'
        ) {
            const copy =
                copies.get(node.material) ??
                node.material.clone({
                    extraBits: [
                        carShadeBit,
                    ],
                });

            copies.set(node.material, copy);
            node.material = copy;
        }
    });

    return [
        ...copies.values(),
    ];
}
