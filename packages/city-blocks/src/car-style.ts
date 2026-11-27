import {getBodyBounds, getSceneBoxCenter} from './car-layout.js';
import {type Vector3} from './physics/vector.js';
import {CarPreset, carPresets} from './physics/vehicle-preset.js';

export enum CarMaterial {
    Paint = 'paint',
    Accent = 'accent',
    Glass = 'glass',
    Chrome = 'chrome',
    Dark = 'dark',
}

/** A box added to a body, in the scene's car frame (+x left). */
export type CarDecoration = {
    material: CarMaterial;
    center: Vector3;
    halfSize: Vector3;
};

/** Each preset's own colors for its {@link CarMaterial}s, plus its tires and rims. */
export type CarStyle = Record<CarMaterial, number> & {
    rim: number;
    tire: number;
};

export const carStyles: Readonly<Record<CarPreset, Readonly<CarStyle>>> = {
    [CarPreset.Sedan]: {
        [CarMaterial.Accent]: 0xe8_e8_e8,
        [CarMaterial.Chrome]: 0xd8_dc_e0,
        [CarMaterial.Dark]: 0x1c_1c_20,
        [CarMaterial.Glass]: 0x20_2c_38,
        [CarMaterial.Paint]: 0x2e_5f_b8,
        rim: 0xc8_cc_d0,
        tire: 0x18_18_18,
    },
};

type BodyFacts = ReturnType<typeof getBodyFacts>;

/** The measurements every decoration is placed from, so they follow the preset's own boxes. */
function getBodyFacts(preset: CarPreset) {
    const boxes = carPresets[preset].bodyBoxes;
    const bounds = getBodyBounds(boxes);
    const lower = boxes[0];
    const cabin = boxes[1] ?? boxes[0];

    if (!lower || !cabin) {
        throw new Error(`The ${preset} preset has no body boxes.`);
    }

    return {
        bounds,
        cabinCenter: getSceneBoxCenter(cabin),
        cabinHalfSize: cabin.halfSize,
        lowerBottom: lower.center.y - lower.halfSize.y,
        lowerCenter: getSceneBoxCenter(lower),
        lowerHalfSize: lower.halfSize,
        lowerTop: lower.center.y + lower.halfSize.y,
    };
}

function box({
    material,
    center,
    halfSize,
}: Readonly<{
    material: CarMaterial;
    center: Readonly<Vector3>;
    halfSize: Readonly<Vector3>;
}>): CarDecoration {
    return {
        center,
        halfSize,
        material,
    };
}

function mirrorX(decoration: Readonly<CarDecoration>) {
    return [
        decoration,
        {
            ...decoration,
            center: {
                ...decoration.center,
                x: -decoration.center.x,
            },
        },
    ];
}

function bumpers(facts: Readonly<BodyFacts>, material: CarMaterial) {
    const height = (facts.lowerTop - facts.lowerBottom) * 0.22;

    return [
        facts.bounds.maxZ,
        facts.bounds.minZ,
    ].map((z) => {
        return box({
            material,
            center: {
                x: 0,
                y: facts.lowerBottom + height + 0.02,
                z: z + Math.sign(z) * 0.04,
            },
            halfSize: {
                x: facts.lowerHalfSize.x + 0.02,
                y: height,
                z: 0.06,
            },
        });
    });
}

function sideMirrors(facts: Readonly<BodyFacts>) {
    return mirrorX(
        box({
            material: CarMaterial.Dark,
            center: {
                x: facts.cabinHalfSize.x + 0.12,
                y: facts.lowerTop + 0.12,
                z: facts.cabinCenter.z + facts.cabinHalfSize.z - 0.15,
            },
            halfSize: {
                x: 0.1,
                y: 0.06,
                z: 0.07,
            },
        }),
    );
}

const decorators: Readonly<Record<CarPreset, (facts: Readonly<BodyFacts>) => CarDecoration[]>> = {
    [CarPreset.Sedan](facts) {
        return [
            ...bumpers(facts, CarMaterial.Dark),
            ...sideMirrors(facts),
        ];
    },
};

/** Everything added on top of a preset's body boxes. */
export function getCarDecorations(preset: CarPreset): CarDecoration[] {
    return decorators[preset](getBodyFacts(preset));
}

/** Where the lamps sit, from the body's own extent. Positions are for the left lamp. */
export function getLampPositions(preset: CarPreset) {
    const {bounds, lowerBottom, lowerTop} = getBodyFacts(preset);
    const lampHeight = lowerBottom + (lowerTop - lowerBottom) * 0.62;
    const lampX = bounds.maxX * 0.68;

    return {
        brake: {
            x: lampX,
            y: lampHeight,
            z: bounds.minZ,
        },
        headlight: {
            x: lampX,
            y: lampHeight,
            z: bounds.maxZ,
        },
        reverse: {
            x: lampX * 0.45,
            y: lampHeight,
            z: bounds.minZ,
        },
    };
}
