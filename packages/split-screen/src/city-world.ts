// cspell:words prepass
import {assertWrap} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {createRoadNetworkMesh} from '@evir/driving-common/src/track-mesh.js';
import {Container3D, CubeGeometry, Geometry3D, Material3D, Mesh3D, PlaneGeometry} from '@pixi/3d';
import {Texture} from 'pixi.js';
import {
    cityBuildings,
    getRoundedRectOutline,
    maxRoofEdgeRadius,
    type BuildingTier,
} from './city-buildings.js';
import {cityBlocks, cityBoundary, cityLayout} from './city-layout.js';
import {depthPrepassName} from './depth-prepass.js';

const outerWallHeight = 3.5;
const outerWallThickness = 1;
/** Straight pieces around each rounded corner. More than the physics uses, so corners look smooth. */
const cornerSegments = 8;

/** Meters the darkened strip around each building's base reaches out across the sidewalk. */
const baseShadeWidth = 0.4;

/** Rings of vertices bending over each roof's edge, from the wall to the roof. */
const roofEdgeSegments = 4;

/**
 * Vertices for one tier: its side walls and a roof edge that rounds over onto a flat roof, all with
 * smooth normals.
 */
function getTierMesh(tier: Readonly<BuildingTier>) {
    const outline = getRoundedRectOutline({
        segmentsPerCorner: cornerSegments,
        tier,
    });
    const edgeRadius = Math.min(tier.cornerRadius, maxRoofEdgeRadius, (tier.top - tier.bottom) / 2);
    /** The wall's foot, then the roof edge bending over. */
    const rings = [
        {
            angle: 0,
            y: tier.bottom,
        },
        ...createArray(roofEdgeSegments + 1, (index) => {
            const angle = (index / roofEdgeSegments) * (Math.PI / 2);

            return {
                angle,
                y: tier.top - edgeRadius * (1 - Math.sin(angle)),
            };
        }),
    ];
    const vertices = rings.flatMap((ring) => {
        const pullIn = edgeRadius * (1 - Math.cos(ring.angle));

        return outline.map(({normal, point}) => {
            return {
                normal: {
                    x: normal.x * Math.cos(ring.angle),
                    y: Math.sin(ring.angle),
                    z: normal.z * Math.cos(ring.angle),
                },
                position: {
                    x: point.x - normal.x * pullIn,
                    y: ring.y,
                    z: point.z - normal.z * pullIn,
                },
            };
        });
    });
    const sideTriangles = rings.slice(1).flatMap((ring, ringIndex) => {
        const lower = ringIndex * outline.length;
        const upper = lower + outline.length;

        return outline.flatMap((corner, index) => {
            const next = (index + 1) % outline.length;

            return [
                lower + index,
                upper + index,
                lower + next,
                lower + next,
                upper + index,
                upper + next,
            ];
        });
    });
    /** The last ring faces straight up, so the roof shares it. A fan works since it's convex. */
    const roofStart = vertices.length - outline.length;
    const roofTriangles = outline.slice(2).flatMap((corner, index) => {
        return [
            roofStart,
            roofStart + index + 2,
            roofStart + index + 1,
        ];
    });

    return {
        triangles: [
            ...sideTriangles,
            ...roofTriangles,
        ],
        vertices,
    };
}

/** Every building's tiers as one mesh, since they all share the one plain white material. */
function createBuildingsMesh() {
    const tierMeshes = cityBuildings.flatMap((building) => building.tiers.map(getTierMesh));
    const vertexStarts = tierMeshes.reduce<number[]>(
        (starts, mesh) => {
            return [
                ...starts,
                (starts.at(-1) ?? 0) + mesh.vertices.length,
            ];
        },
        [
            0,
        ],
    );
    const vertices = tierMeshes.flatMap((mesh) => mesh.vertices);

    return new Mesh3D({
        geometry: new Geometry3D({
            indices: new Uint32Array(
                tierMeshes.flatMap((mesh, index) => {
                    const start = vertexStarts[index] ?? 0;

                    return mesh.triangles.map((vertex) => start + vertex);
                }),
            ),
            normals: new Float32Array(
                vertices.flatMap(({normal}) => {
                    return [
                        normal.x,
                        normal.y,
                        normal.z,
                    ];
                }),
            ),
            positions: new Float32Array(
                vertices.flatMap(({position}) => {
                    return [
                        position.x,
                        position.y,
                        position.z,
                    ];
                }),
            ),
        }),
        material: new Material3D({
            baseColor: 0xff_ff_ff,
            passes: {
                [depthPrepassName]: true,
            },
            roughness: 0.85,
        }),
    });
}

/** Fades from a light shade at the wall to clear at the strip's outer edge. */
function createBaseShadeTexture() {
    const canvas = globalThis.document.createElement('canvas');

    canvas.width = 1;
    canvas.height = 64;

    const context = assertWrap.isDefined(canvas.getContext('2d'));
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);

    gradient.addColorStop(0, 'rgba(0,0,0,0.4)');
    gradient.addColorStop(0.5, 'rgba(0,0,0,0.1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    return Texture.from(canvas);
}

/**
 * A strip of shade on the sidewalk around each building's base, following its rounded outline.
 * Screen-space ambient occlusion can't stand in for it: from the low chase camera, its shade bulges
 * out at rounded corners.
 */
function createBaseShadeMesh() {
    /** Just above the sidewalk, so the two don't flicker through each other. */
    const y = cityLayout.curbHeight + 0.004;
    const outlines = cityBuildings.map((building) => {
        return getRoundedRectOutline({
            segmentsPerCorner: cornerSegments,
            tier: assertWrap.isDefined(building.tiers[0]),
        });
    });
    const vertexStarts = outlines.reduce<number[]>(
        (starts, outline) => {
            return [
                ...starts,
                (starts.at(-1) ?? 0) + 2 * outline.length,
            ];
        },
        [
            0,
        ],
    );

    return new Mesh3D({
        castShadow: false,
        geometry: new Geometry3D({
            indices: new Uint32Array(
                outlines.flatMap((outline, outlineIndex) => {
                    const start = vertexStarts[outlineIndex] ?? 0;

                    return outline.flatMap((corner, index) => {
                        const inner = start + 2 * index;
                        const nextInner = start + 2 * ((index + 1) % outline.length);

                        return [
                            inner,
                            nextInner,
                            inner + 1,
                            inner + 1,
                            nextInner,
                            nextInner + 1,
                        ];
                    });
                }),
            ),
            normals: new Float32Array(
                outlines.flatMap((outline) => {
                    return outline.flatMap(() => {
                        return [
                            0,
                            1,
                            0,
                            0,
                            1,
                            0,
                        ];
                    });
                }),
            ),
            positions: new Float32Array(
                outlines.flatMap((outline) => {
                    return outline.flatMap(({normal, point}) => {
                        return [
                            point.x,
                            y,
                            point.z,
                            point.x + normal.x * baseShadeWidth,
                            y,
                            point.z + normal.z * baseShadeWidth,
                        ];
                    });
                }),
            ),
            uvs: new Float32Array(
                outlines.flatMap((outline) => {
                    return outline.flatMap(() => {
                        return [
                            0.5,
                            0,
                            0.5,
                            1,
                        ];
                    });
                }),
            ),
        }),
        material: new Material3D({
            alphaMode: 'blend',
            baseColorTexture: createBaseShadeTexture(),
            roughness: 1,
        }),
    });
}

function createGround() {
    const ground = new Container3D();
    const plane = new Mesh3D({
        geometry: new PlaneGeometry({
            height: 2 * cityBoundary.z + 10,
            width: 2 * cityBoundary.x + 10,
        }),
        material: new Material3D({
            /**
             * Nothing here is see-through. Pixi 3D draws cutouts after every opaque mesh, so the
             * buildings, streets, and slabs fill the depth buffer first and the GPU skips shading
             * the ground hidden under and behind them. Opaque, it draws first and gets shaded
             * across most of the screen.
             */
            alphaMode: 'mask',
            baseColor: 0xa8_a5_9e,
            roughness: 1,
        }),
    });
    const wallMaterial = new Material3D({
        baseColor: 0xf2_f2_f0,
        passes: {
            [depthPrepassName]: true,
        },
        roughness: 0.9,
    });

    plane.rotation.x = -Math.PI / 2;
    ground.addChild(plane);

    const blockMaterial = new Material3D({
        /** A cutout like the ground, so buildings hide the slab under them before it shades. */
        alphaMode: 'mask',
        baseColor: 0xb8_b4_aa,
        roughness: 0.95,
    });

    /** Raises each block to the sidewalk's top so the sidewalk runs flat into the buildings. */
    cityBlocks.forEach((block) => {
        const slab = new Mesh3D({
            geometry: new CubeGeometry({
                depth: 2 * block.halfSize.z,
                height: cityLayout.curbHeight,
                width: 2 * block.halfSize.x,
            }),
            material: blockMaterial,
        });

        slab.position.set(block.center.x, cityLayout.curbHeight / 2, block.center.z);
        ground.addChild(slab);
    });

    [
        -1,
        1,
    ].forEach((side) => {
        const alongX = new Mesh3D({
            /**
             * From down the road, the wall's shadow is a strip only a few pixels tall at its foot,
             * and its long, nearly flat edge stair-steps in a way the anti-aliasing pass can't
             * smooth.
             */
            castShadow: false,
            geometry: new CubeGeometry({
                depth: outerWallThickness,
                height: outerWallHeight,
                width: 2 * (cityBoundary.x + outerWallThickness),
            }),
            material: wallMaterial,
        });
        const alongZ = new Mesh3D({
            castShadow: false,
            geometry: new CubeGeometry({
                depth: 2 * (cityBoundary.z + outerWallThickness),
                height: outerWallHeight,
                width: outerWallThickness,
            }),
            material: wallMaterial,
        });

        alongX.position.set(
            0,
            outerWallHeight / 2,
            side * (cityBoundary.z + outerWallThickness / 2),
        );
        alongZ.position.set(
            side * (cityBoundary.x + outerWallThickness / 2),
            outerWallHeight / 2,
            0,
        );
        ground.addChild(alongX, alongZ);
    });

    return ground;
}

/** Everything that stays put: ground, boundary walls, streets, and buildings. */
export function createCityWorld() {
    const world = new Container3D();

    world.addChild(
        createGround(),
        createBaseShadeMesh(),
        createRoadNetworkMesh(cityLayout),
        createBuildingsMesh(),
    );

    return world;
}
