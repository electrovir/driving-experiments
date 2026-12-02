// cspell:words fract
import {createArray, mapObjectValues} from '@augment-vir/common';
import {type WheelPosition} from '@evir/driving-common/src/car-pose.js';
import {
    Container3D,
    CubeGeometry,
    CylinderGeometry,
    Material3D,
    Mesh3D,
    SpotLight,
    TorusGeometry,
    type BaseMaterial3D,
    type Geometry3D,
    type ShaderBit,
} from '@pixi/3d';
import {
    getBodyBounds,
    getSceneBoxCenter,
    LampKind,
    mapWheelPositions,
    wheelPositions,
} from './car-layout.js';
import {ShaderLanguage, shaderLanguages} from './car-shade-field.js';
import {CarMaterial, carStyles, getCarDecorations, getLampPositions} from './car-style.js';
import {carMaskBit} from './depth-shadow-effect.js';
import {getLampStrengths} from './effect-rates.js';
import {type Vector3} from './physics/vector.js';
import {carPresets, type BodyBox, type CarPreset} from './physics/vehicle-preset.js';

export type CarModel = {
    /** Holds everything for this preset. */
    group: Container3D;
    /** Follows the body's pose. */
    body: Container3D;
    wheels: Record<WheelPosition, Container3D>;
    lamps: Record<LampKind, Material3D>;
    headlights: SpotLight[];
    /**
     * Every material on the car, for setting {@link carFadeBit}'s `carFade` and the car's pose on
     * all of them.
     */
    materials: BaseMaterial3D[];
    /** In the car frame. */
    engineBay: Vector3;
    exhausts: Vector3[];
};

/**
 * Fades the car out by its material's `carFade`, from 0 (solid) to 1 (gone), by dropping that share
 * of its pixels. Which pixels drop depends only on the screen position, so every surface of the car
 * drops the same ones and a gap shows what's behind the car, never the car's own far side, as
 * blending would.
 */
const carFadeBit: ShaderBit = {
    bindings: {
        material: {
            carFade: 'f32',
        },
    },
    gl: {
        fragment: {
            material: `{
  float carFadeNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (carFadeNoise < material.carFade) discard;
}`,
        },
    },
    gpu: {
        fragment: {
            material: `{
  let carFadeNoise = fract(52.9829189 * fract(dot(input.position.xy, vec2<f32>(0.06711056, 0.00583715))));
  if (carFadeNoise < material.carFade) {
    discard;
  }
}`,
        },
    },
    name: 'carFade',
};

/** Meters each body box shrinks by, so the body's own surface isn't inside a box and dark. */
const bodyLightBlockInset = 0.01;

/** The pieces of the body light block's shader code that differ between the shader languages. */
const bodyLightBlockLanguages: Record<
    ShaderLanguage,
    {
        lightKindField: string;
        nudgeFromZero: (args: Readonly<{vector: string; tiny: string}>) => string;
    }
> = {
    [ShaderLanguage.Gl]: {
        lightKindField: 'type',
        nudgeFromZero({vector, tiny}) {
            return `mix(${vector}, ${tiny}, lessThan(abs(${vector}), ${tiny}))`;
        },
    },
    [ShaderLanguage.Gpu]: {
        lightKindField: 'kind',
        nudgeFromZero({vector, tiny}) {
            return `select(${vector}, ${tiny}, abs(${vector}) < ${tiny})`;
        },
    },
};

function createBodyLightBlockCode({
    boxes,
    language,
}: Readonly<{
    boxes: ReadonlyArray<Readonly<BodyBox>>;
    language: ShaderLanguage;
}>) {
    const {types, position} = shaderLanguages[language];
    const {lightKindField, nudgeFromZero} = bodyLightBlockLanguages[language];
    function declare({type, name}: Readonly<{type: keyof typeof types; name: string}>) {
        return shaderLanguages[language].declare({
            name,
            type: types[type],
        });
    }
    function vector({x, y, z}: Readonly<Vector3>) {
        return `${types.vec3}(${[
            x,
            y,
            z,
        ]
            .map((value) => value.toFixed(4))
            .join(', ')})`;
    }
    function toCarFrame(name: string) {
        return `${name} + 2.0 * cross(carAxis, cross(carAxis, ${name}) + material.carRotation.w * ${name})`;
    }
    const tiny = `${types.vec3}(1e-6)`;
    const boxTests = boxes.map((box) => {
        const center = getSceneBoxCenter(box);
        const halfSize = {
            x: box.halfSize.x - bodyLightBlockInset,
            y: box.halfSize.y - bodyLightBlockInset,
            z: box.halfSize.z - bodyLightBlockInset,
        };
        const low = vector({
            x: center.x - halfSize.x,
            y: center.y - halfSize.y,
            z: center.z - halfSize.z,
        });
        const high = vector({
            x: center.x + halfSize.x,
            y: center.y + halfSize.y,
            z: center.z + halfSize.z,
        });

        return `{
      ${declare({
          name: 'carNear',
          type: 'vec3',
      })} = (${low} - carFrom) / carStep;
      ${declare({
          name: 'carFar',
          type: 'vec3',
      })} = (${high} - carFrom) / carStep;
      ${declare({
          name: 'carEnters',
          type: 'vec3',
      })} = min(carNear, carFar);
      ${declare({
          name: 'carLeaves',
          type: 'vec3',
      })} = max(carNear, carFar);
      ${declare({
          name: 'carEnter',
          type: 'float',
      })} = max(max(carEnters.x, carEnters.y), carEnters.z);
      ${declare({
          name: 'carLeave',
          type: 'float',
      })} = min(min(carLeaves.x, carLeaves.y), carLeaves.z);
      isCarBlocked = isCarBlocked || (carEnter < carLeave && carLeave > 0.0 && carEnter < 1.0);
    }`;
    });

    return `{
  if (light.${lightKindField} != LIGHT_DIRECTIONAL) {
    ${declare({
        name: 'carAxis',
        type: 'vec3',
    })} = -material.carRotation.xyz;
    ${declare({
        name: 'carFromWorld',
        type: 'vec3',
    })} = ${position} - material.carPosition.xyz;
    ${declare({
        name: 'carToWorld',
        type: 'vec3',
    })} = light.position - material.carPosition.xyz;
    ${declare({
        name: 'carFrom',
        type: 'vec3',
    })} = ${toCarFrame('carFromWorld')};
    ${declare({
        name: 'carDelta',
        type: 'vec3',
    })} = ${toCarFrame('carToWorld')} - carFrom;
    ${declare({
        name: 'carStep',
        type: 'vec3',
    })} = ${nudgeFromZero({
        tiny,
        vector: 'carDelta',
    })};
    ${declare({
        name: 'isCarBlocked',
        type: 'bool',
    })} = false;
    ${boxTests.join('\n    ')}
    if (isCarBlocked) {
      directLight -= (diffuseWeight * albedoOverPI + specular) * radiance * nDotL * shadow;
    }
  }
}`;
}

/**
 * Takes each point or spot light back off the car's surface wherever the line from the surface to
 * the light passes through the car's own body, which its shadow doesn't do this close to the light:
 * another car's headlights pressed against this car's nose would light its windshield through its
 * hood. The car's pose comes from its material's `carPosition` and `carRotation`.
 */
function createBodyLightBlockBit({
    boxes,
    preset,
}: Readonly<{
    boxes: ReadonlyArray<Readonly<BodyBox>>;
    preset: CarPreset;
}>): ShaderBit {
    return {
        bindings: {
            material: {
                carPosition: 'vec4<f32>',
                carRotation: 'vec4<f32>',
            },
        },
        /**
         * `lobePerLight` runs after the PBR lighting has added the light, so this subtracts the
         * same amount using that lighting's own locals.
         */
        gl: {
            fragment: {
                lobePerLight: createBodyLightBlockCode({
                    boxes,
                    language: ShaderLanguage.Gl,
                }),
            },
        },
        gpu: {
            fragment: {
                lobePerLight: createBodyLightBlockCode({
                    boxes,
                    language: ShaderLanguage.Gpu,
                }),
            },
        },
        name: `carBodyLightBlock-${preset}`,
    };
}

const carExtraBits = mapObjectValues(carPresets, (preset, tuning) => {
    return [
        carMaskBit,
        carFadeBit,
        createBodyLightBlockBit({
            boxes: tuning.bodyBoxes,
            preset,
        }),
    ];
});

const tireLugCount = 12;
const tireLugHeight = 0.08;
const exhaustPipeRadius = 0.05;
/** Meters from the pipe's open end forward into the body. */
const exhaustPipeLength = 0.3;
/** Meters the pipe's dark inside sits back from its open end. */
const exhaustPipeDepth = 0.05;
const exhaustPipeWall = 0.014;

function createMaterials({paint, preset}: Readonly<{paint: number; preset: CarPreset}>) {
    const style = carStyles[preset];
    const materials: Record<CarMaterial, Material3D> = {
        [CarMaterial.Accent]: new Material3D({
            extraBits: carExtraBits[preset],
            baseColor: style[CarMaterial.Accent],
            roughness: 0.4,
        }),
        [CarMaterial.Chrome]: new Material3D({
            extraBits: carExtraBits[preset],
            baseColor: style[CarMaterial.Chrome],
            metallic: 1,
            roughness: 0.15,
        }),
        [CarMaterial.Dark]: new Material3D({
            extraBits: carExtraBits[preset],
            baseColor: style[CarMaterial.Dark],
            roughness: 0.8,
        }),
        [CarMaterial.Glass]: new Material3D({
            extraBits: carExtraBits[preset],
            baseColor: style[CarMaterial.Glass],
            metallic: 0.5,
            roughness: 0.1,
        }),
        [CarMaterial.Paint]: new Material3D({
            extraBits: carExtraBits[preset],
            baseColor: paint,
            metallic: 0.3,
            roughness: 0.35,
        }),
    };

    return materials;
}

function createLampMaterial({
    color,
    preset,
    strength,
}: Readonly<{color: number; preset: CarPreset; strength: number}>) {
    return new Material3D({
        extraBits: carExtraBits[preset],
        baseColor: color,
        emissive: {
            color,
            strength,
        },
        roughness: 0.3,
    });
}

function createBoxGeometry({halfSize}: Readonly<{halfSize: Readonly<Vector3>}>) {
    return new CubeGeometry({
        depth: halfSize.z * 2,
        height: halfSize.y * 2,
        width: halfSize.x * 2,
    });
}

/** The two sides of the car, which its lamps, headlights, and exhausts mirror across. */
const sides = [
    -1,
    1,
];

function createBoxMesh({
    center,
    geometry,
    material,
}: Readonly<{
    geometry: Geometry3D;
    material: Material3D;
    center: Readonly<Vector3>;
}>) {
    const mesh = new Mesh3D({
        geometry,
        material,
    });

    mesh.position.set(center.x, center.y, center.z);

    return mesh;
}

function createWheel({
    preset,
    position,
}: Readonly<{
    preset: CarPreset;
    position: WheelPosition;
}>) {
    const {vehicle} = carPresets[preset];
    const root = new Container3D();

    const wheel = vehicle.wheels[position];
    const style = carStyles[preset];
    const tireMaterial = new Material3D({
        extraBits: carExtraBits[preset],
        baseColor: style.tire,
        roughness: 0.95,
    });
    const rimMaterial = new Material3D({
        extraBits: carExtraBits[preset],
        baseColor: style.rim,
        metallic: 0.8,
        roughness: 0.25,
    });
    const tire = new Container3D();
    const tread = new Mesh3D({
        geometry: new CylinderGeometry({
            height: wheel.tireWidth,
            radialSegments: 20,
            radiusBottom: wheel.tireRadius,
            radiusTop: wheel.tireRadius,
        }),
        material: tireMaterial,
    });
    const lugGeometry = new CubeGeometry({
        depth: wheel.tireRadius * 0.28,
        height: tireLugHeight,
        width: wheel.tireWidth * 1.04,
    });
    const rim = new Mesh3D({
        geometry: new CylinderGeometry({
            height: wheel.tireWidth * 1.02,
            radialSegments: 16,
            radiusBottom: wheel.rimRadius,
            radiusTop: wheel.rimRadius,
        }),
        material: rimMaterial,
    });
    const spokeGeometry = new CubeGeometry({
        depth: 0.05,
        height: wheel.rimRadius * 1.9,
        width: wheel.tireWidth * 1.08,
    });

    /** The cylinder's axis is y, and the wheel's axle is x. */
    tread.rotation.z = Math.PI / 2;
    rim.rotation.z = Math.PI / 2;
    tire.addChild(
        tread,
        ...createArray(tireLugCount, (index) => {
            const angle = (index / tireLugCount) * Math.PI * 2;
            const lug = createBoxMesh({
                center: {
                    x: 0,
                    y: Math.cos(angle) * (wheel.tireRadius - tireLugHeight / 2),
                    z: Math.sin(angle) * (wheel.tireRadius - tireLugHeight / 2),
                },
                geometry: lugGeometry,
                material: tireMaterial,
            });

            lug.rotation.x = angle;

            return lug;
        }),
    );
    root.addChild(
        tire,
        rim,
        ...createArray(2, (index) => {
            const spoke = new Mesh3D({
                geometry: spokeGeometry,
                material: rimMaterial,
            });

            spoke.rotation.x = (index * Math.PI) / 2;

            return spoke;
        }),
    );

    return root;
}

/**
 * Builds one preset's car (body, decorations, lamps, and wheels) painted `paint` instead of the
 * preset's own paint.
 */
export function createCarModel({
    paint,
    preset,
}: Readonly<{
    paint: number;
    preset: CarPreset;
}>): CarModel {
    const tuning = carPresets[preset];
    const materials = createMaterials({
        paint,
        preset,
    });
    const group = new Container3D();
    const body = new Container3D();
    const bounds = getBodyBounds(tuning.bodyBoxes);

    tuning.bodyBoxes.forEach((bodyBox, index) => {
        const center = getSceneBoxCenter(bodyBox);

        body.addChild(
            createBoxMesh({
                center,
                geometry: createBoxGeometry(bodyBox),
                material: index ? materials[CarMaterial.Glass] : materials[CarMaterial.Paint],
            }),
        );

        if (index) {
            /** The cabin's glass box gets a painted roof. */
            body.addChild(
                createBoxMesh({
                    center: {
                        ...center,
                        y: center.y + bodyBox.halfSize.y + 0.012,
                    },
                    geometry: createBoxGeometry({
                        halfSize: {
                            x: bodyBox.halfSize.x * 0.92,
                            y: 0.012,
                            z: bodyBox.halfSize.z * 0.85,
                        },
                    }),
                    material: materials[CarMaterial.Paint],
                }),
            );
        }
    });

    getCarDecorations(preset).forEach((decoration) => {
        body.addChild(
            createBoxMesh({
                center: decoration.center,
                geometry: createBoxGeometry(decoration),
                material: materials[decoration.material],
            }),
        );
    });

    const idleLampStrengths = getLampStrengths({
        areHeadlightsOn: false,
        brake: 0,
        isReversing: false,
    });
    const lamps: Record<LampKind, Material3D> = {
        [LampKind.Brake]: createLampMaterial({
            preset,
            color: 0xff_10_10,
            strength: idleLampStrengths[LampKind.Brake],
        }),
        [LampKind.Headlight]: createLampMaterial({
            preset,
            color: 0xff_f2_d0,
            strength: idleLampStrengths[LampKind.Headlight],
        }),
        [LampKind.Reverse]: createLampMaterial({
            preset,
            color: 0xff_ff_ff,
            strength: idleLampStrengths[LampKind.Reverse],
        }),
    };
    const lampPositions = getLampPositions(preset);
    const lampGeometry: Record<LampKind, Geometry3D> = {
        [LampKind.Brake]: new CubeGeometry({
            depth: 0.04,
            height: 0.12,
            width: 0.3,
        }),
        [LampKind.Headlight]: new CubeGeometry({
            depth: 0.04,
            height: 0.12,
            width: 0.26,
        }),
        [LampKind.Reverse]: new CubeGeometry({
            depth: 0.04,
            height: 0.08,
            width: 0.12,
        }),
    };
    const lampKinds: ReadonlyArray<LampKind> = tuning.hasHeadlights
        ? [
              LampKind.Brake,
              LampKind.Headlight,
              LampKind.Reverse,
          ]
        : [
              LampKind.Brake,
              LampKind.Reverse,
          ];

    lampKinds.forEach((kind) => {
        sides.forEach((side) => {
            body.addChild(
                createBoxMesh({
                    center: {
                        ...lampPositions[kind],
                        x: lampPositions[kind].x * side,
                    },
                    geometry: lampGeometry[kind],
                    material: lamps[kind],
                }),
            );
        });
    });

    const headlights = tuning.hasHeadlights
        ? sides.map((side) => {
              /** A light shines along its own -z, so the aim container turns it to the car's +z. */
              const aim = new Container3D();
              const light = new SpotLight({
                  color: 0xff_f2_d0,
                  coneAngle: 28,
                  intensity: 30,
                  penumbra: 1,
                  range: 45,
              });

              aim.position.set(
                  lampPositions[LampKind.Headlight].x * side,
                  lampPositions[LampKind.Headlight].y,
                  lampPositions[LampKind.Headlight].z + 0.1,
              );
              aim.rotation.y = Math.PI;
              light.rotation.x = -0.08;
              aim.addChild(light);
              body.addChild(aim);

              return light;
          })
        : [];

    const wheels = mapWheelPositions((position) => {
        return createWheel({
            position,
            preset,
        });
    });

    const exhausts = sides.map((side) => {
        /** Half hidden behind the rear bumper's bottom edge, like a real tailpipe. */
        return {
            x: 0.45 * side,
            y: bounds.minY + 0.02,
            z: bounds.minZ - 0.15,
        };
    });
    const innerRadius = exhaustPipeRadius - exhaustPipeWall;
    const pipeGeometry = new CylinderGeometry({
        height: exhaustPipeLength,
        openEnded: true,
        radialSegments: 16,
        radiusBottom: exhaustPipeRadius,
        radiusTop: exhaustPipeRadius,
    });
    const pipeLinerGeometry = new CylinderGeometry({
        height: exhaustPipeDepth,
        openEnded: true,
        radialSegments: 16,
        radiusBottom: innerRadius,
        radiusTop: innerRadius,
    });
    /** Seen from inside the pipe, through its open end. */
    const pipeLinerMaterial = new Material3D({
        extraBits: carExtraBits[preset],
        baseColor: carStyles[preset][CarMaterial.Chrome],
        doubleSided: true,
        metallic: 1,
        roughness: 0.15,
    });
    /** Rounds over the pipe's end between its outside and its liner. */
    const pipeLipGeometry = new TorusGeometry({
        radialSegments: 8,
        radius: exhaustPipeRadius - exhaustPipeWall / 2,
        tube: exhaustPipeWall / 2,
        tubularSegments: 16,
    });
    const pipeInsideGeometry = new CylinderGeometry({
        height: 0.01,
        radialSegments: 16,
        radiusBottom: innerRadius,
        radiusTop: innerRadius,
    });

    /**
     * Casts the pipe's shadow without being drawn. Shadows skip the open pipe's inside faces, so
     * light into its open end gets out through the far wall and leaves a hole in its shadow.
     */
    const pipeShadowGeometry = new CylinderGeometry({
        height: exhaustPipeLength,
        radialSegments: 16,
        radiusBottom: exhaustPipeRadius,
        radiusTop: exhaustPipeRadius,
    });

    exhausts.forEach((exhaust) => {
        const parts = [
            {
                geometry: pipeGeometry,
                material: materials[CarMaterial.Chrome],
                z: exhaust.z + exhaustPipeLength / 2,
            },
            {
                geometry: pipeLinerGeometry,
                material: pipeLinerMaterial,
                z: exhaust.z + exhaustPipeDepth / 2,
            },
            {
                geometry: pipeLipGeometry,
                material: materials[CarMaterial.Chrome],
                z: exhaust.z,
            },
            {
                geometry: pipeInsideGeometry,
                material: materials[CarMaterial.Dark],
                z: exhaust.z + exhaustPipeDepth,
            },
            {
                geometry: pipeShadowGeometry,
                isShadowOnly: true,
                material: materials[CarMaterial.Chrome],
                z: exhaust.z + exhaustPipeLength / 2,
            },
        ].map(({geometry, isShadowOnly, material, z}) => {
            const part = createBoxMesh({
                center: {
                    ...exhaust,
                    z,
                },
                geometry,
                material,
            });

            /** The cylinder's and torus's axis is y, and a pipe points along the car's z. */
            part.rotation.x = Math.PI / 2;
            if (isShadowOnly) {
                part.disablePass('opaque');
            } else {
                part.castShadow = geometry === pipeLipGeometry;
            }

            return part;
        });

        body.addChild(...parts);
    });

    group.addChild(body, ...wheelPositions.map((position) => wheels[position]));

    const meshMaterials: BaseMaterial3D[] = [];

    group.traverse((node) => {
        if (node instanceof Mesh3D && !meshMaterials.includes(node.material)) {
            meshMaterials.push(node.material);
        }
    });

    return {
        body,
        engineBay: {
            x: 0,
            y: bounds.maxY * 0.4,
            z: bounds.maxZ - 0.6,
        },
        exhausts,
        group,
        headlights,
        lamps,
        materials: meshMaterials,
        wheels,
    };
}
