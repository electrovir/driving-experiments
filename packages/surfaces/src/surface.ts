import {createArray} from '@augment-vir/common';
import {
    sampleTrack,
    type GroundPoint,
    type TrackLayout,
} from '@evir/driving-common/src/track-layout.js';
import {
    arenaLayout,
    arenaRoadSurface,
    garageInterior,
    garageLaneWidth,
    getOvalPoint,
    ovalWidth,
} from './arena-layout.js';

/** What a tire rolls on. */
export enum Surface {
    Asphalt = 'asphalt',
    Concrete = 'concrete',
    Grass = 'grass',
    Dirt = 'dirt',
    Ice = 'ice',
    Water = 'water',
}

/** How a surface changes a tire's behavior. */
export type SurfaceTraits = {
    /** Scales the tire's grip, both forward and sideways. */
    grip: number;
    /**
     * Grip at and above {@link aquaplaneSpeed}, for surfaces a tire floats over. Grip fades from
     * `grip` toward this as the tire speeds up.
     */
    fastGrip: number;
    /** Meters per second squared of drag on each grounded wheel, per meter per second it rolls. */
    rollingDrag: number;
    /** Color of a section of road paved with this surface. */
    sectionColor: number;
    /** Opacity of a section of this surface, so a flood shows the road under it. */
    sectionAlpha: number;
    /** Low for slick surfaces, so ice and puddles catch the light. */
    sectionRoughness: number;
    /** Color of the marks a skidding tire leaves, or `undefined` for a surface that takes none. */
    markColor: number | undefined;
    /**
     * Color of the cloud a skidding tire throws: smoke on pavement, dust or torn turf off it.
     * `undefined` throws nothing.
     */
    puffColor: number | undefined;
    /** Puffs each tire throws per meter it rolls, skidding or not. */
    puffsPerMeter: number;
    /** Water droplets each tire throws per meter it rolls. */
    sprayPerMeter: number;
    /** Whether a skidding tire screeches here. Elsewhere it makes its rolling noise instead. */
    screeches: boolean;
    /**
     * The rumble, swish, or hiss of a tire rolling here: its volume at full speed, from 0 to 1, and
     * the pitch it centers on.
     */
    rollNoise: {
        gain: number;
        filterHz: number;
    };
};

export const surfaceTraits: Readonly<Record<Surface, Readonly<SurfaceTraits>>> = {
    [Surface.Asphalt]: {
        fastGrip: 1,
        grip: 1,
        markColor: 0x08_08_08,
        sectionAlpha: 1,
        sectionColor: 0x3a_3c_40,
        sectionRoughness: 0.9,
        puffColor: 0xc8_c8_c8,
        puffsPerMeter: 0,
        sprayPerMeter: 0,
        rollingDrag: 0,
        rollNoise: {
            filterHz: 500,
            gain: 0,
        },
        screeches: true,
    },
    [Surface.Concrete]: {
        fastGrip: 0.95,
        grip: 0.95,
        markColor: 0x18_18_18,
        sectionAlpha: 1,
        sectionColor: 0xa8_a6_a0,
        sectionRoughness: 0.9,
        puffColor: 0xc8_c8_c8,
        puffsPerMeter: 0,
        sprayPerMeter: 0,
        rollingDrag: 0,
        rollNoise: {
            filterHz: 500,
            gain: 0,
        },
        screeches: true,
    },
    [Surface.Grass]: {
        fastGrip: 0.25,
        grip: 0.25,
        markColor: 0x3a_32_18,
        sectionAlpha: 1,
        sectionColor: 0x6a_8c_4a,
        sectionRoughness: 1,
        puffColor: 0x8a_74_4c,
        puffsPerMeter: 0,
        sprayPerMeter: 0,
        rollingDrag: 0.01,
        rollNoise: {
            filterHz: 350,
            gain: 0.35,
        },
        screeches: false,
    },
    [Surface.Dirt]: {
        fastGrip: 0.65,
        grip: 0.65,
        markColor: 0x4a_34_20,
        sectionAlpha: 1,
        sectionColor: 0x9a_7a_52,
        sectionRoughness: 1,
        puffColor: 0xb8_9c_74,
        puffsPerMeter: 0.6,
        sprayPerMeter: 0,
        rollingDrag: 0.015,
        rollNoise: {
            filterHz: 700,
            gain: 0.5,
        },
        screeches: false,
    },
    [Surface.Ice]: {
        fastGrip: 0.2,
        grip: 0.2,
        markColor: undefined,
        sectionAlpha: 0.85,
        sectionColor: 0xd8_ee_ff,
        sectionRoughness: 0.15,
        puffColor: 0xf0_f8_ff,
        puffsPerMeter: 0,
        sprayPerMeter: 0,
        rollingDrag: 0,
        rollNoise: {
            filterHz: 1800,
            gain: 0,
        },
        screeches: false,
    },
    [Surface.Water]: {
        fastGrip: 0.2,
        grip: 0.8,
        markColor: undefined,
        sectionAlpha: 0.7,
        sectionColor: 0x2a_3a_4a,
        sectionRoughness: 0.05,
        puffColor: undefined,
        puffsPerMeter: 0,
        sprayPerMeter: 6,
        rollingDrag: 0.06,
        rollNoise: {
            filterHz: 2500,
            gain: 0.6,
        },
        screeches: false,
    },
};

/** Meters per second a tire rolls at before water fully lifts it off the road. */
const aquaplaneSpeed = 30;

/** How much of its grip a tire keeps on `surface` while rolling at `speed` meters per second. */
export function getSurfaceGrip({surface, speed}: Readonly<{surface: Surface; speed: number}>) {
    const traits = surfaceTraits[surface];

    return (
        traits.grip +
        (traits.fastGrip - traits.grip) * Math.min(1, Math.abs(speed) / aquaplaneSpeed)
    );
}

/** A stretch of road paved with one surface from edge to edge. */
export type SurfaceSection = {
    surface: Surface;
    road: TrackLayout;
};

/** Control points along the oval road between two angles, in half turns like {@link getOvalPoint}. */
function getOvalSectionRoad({from, to}: Readonly<{from: number; to: number}>): TrackLayout {
    const count = Math.max(2, Math.ceil((to - from) / 0.025) + 1);

    return {
        controlPoints: createArray(count, (index) => {
            return getOvalPoint((from + ((to - from) * index) / (count - 1)) * Math.PI);
        }),
        isOpen: true,
        width: ovalWidth,
    };
}

/**
 * Stretches of road near the garage paved with something else, in the scene's world coordinates: a
 * flooded stretch of the lane to the oval, and on the oval a dirt bend at its west end, an icy bend
 * at its south-east, and a flooded stretch along its north side.
 */
export const surfaceSections: ReadonlyArray<Readonly<SurfaceSection>> = [
    {
        road: {
            controlPoints: [
                {
                    x: garageInterior.center.x,
                    z: -48,
                },
                {
                    x: garageInterior.center.x,
                    z: -38,
                },
            ],
            isOpen: true,
            width: garageLaneWidth,
        },
        surface: Surface.Water,
    },
    {
        road: getOvalSectionRoad({
            from: 0.85,
            to: 1.15,
        }),
        surface: Surface.Dirt,
    },
    {
        road: getOvalSectionRoad({
            from: 1.7,
            to: 1.9,
        }),
        surface: Surface.Ice,
    },
    {
        road: getOvalSectionRoad({
            from: 0.35,
            to: 0.45,
        }),
        surface: Surface.Water,
    },
];

/** Each section with its center line sampled the way its road mesh is drawn. */
const sampledSections = surfaceSections.map((section) => {
    return {
        halfWidth: section.road.width / 2,
        samples: sampleTrack(section.road),
        surface: section.surface,
    };
});

/**
 * Whether `point` is on the section's road, between its square ends. The center line is sampled
 * finely, so its straight pieces stand in for the curve.
 */
function isInSection(
    point: Readonly<GroundPoint>,
    {halfWidth, samples}: Readonly<(typeof sampledSections)[number]>,
) {
    return samples.slice(1).some((end, index) => {
        const start = samples[index] ?? end;
        const alongX = end.x - start.x;
        const alongZ = end.z - start.z;
        const lengthSquared = alongX ** 2 + alongZ ** 2 || 1;
        const progress =
            ((point.x - start.x) * alongX + (point.z - start.z) * alongZ) / lengthSquared;

        return (
            progress >= 0 &&
            progress <= 1 &&
            Math.hypot(
                point.x - start.x - alongX * progress,
                point.z - start.z - alongZ * progress,
            ) < halfWidth
        );
    });
}

/** The surface at `point`, in the scene's world coordinates. */
export function getSurface(point: Readonly<GroundPoint>) {
    const section = sampledSections.findLast((candidate) => isInSection(point, candidate));

    if (section) {
        return section.surface;
    }

    const edgeDistance = arenaRoadSurface.getRoadEdge(point).distance;

    return edgeDistance < 0
        ? Surface.Asphalt
        : edgeDistance < arenaLayout.sidewalkWidth
          ? Surface.Concrete
          : Surface.Grass;
}
