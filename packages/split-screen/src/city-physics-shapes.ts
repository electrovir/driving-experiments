import {type PhysicsShapeDefinition, ShapeType} from '@antha/entity-3d';
import {assertWrap} from '@augment-vir/assert';
import {getRoadNetworkPolygons, RoadSurfaceLayer} from '@evir/driving-common/src/track-mesh.js';
import {cityBuildings, getRoundedRectOutline} from './city-buildings.js';
import {cityBlocks, cityBoundary, cityLayout} from './city-layout.js';
import {crossVectors, dotVectors, subtractVectors, type Vector3} from './physics/vector.js';

/** Sheet metal and glass scraping on any surface the car's body touches. */
export const surfaceMaterial = {
    friction: 0.3,
    restitution: 0,
};
const boundaryThickness = 5;
const boundaryHeight = 50;
/**
 * Straight pieces around each rounded corner of a building. Box3D refuses a hull with more than 255
 * half edges, which caps a prism at 42 sides, so four corners get at most nine pieces each.
 */
const buildingCornerSegments = 5;
export function createBox({
    center,
    size,
}: Readonly<{center: Vector3; size: Vector3}>): PhysicsShapeDefinition {
    return {
        depth: size.z,
        height: size.y,
        material: surfaceMaterial,
        offset: center,
        type: ShapeType.Box,
        width: size.x,
    };
}

function createBoundaryShapes() {
    return [
        -1,
        1,
    ].flatMap((side) => {
        return [
            {
                center: {
                    x: 0,
                    z: side * (cityBoundary.z + boundaryThickness / 2),
                },
                size: {
                    x: 2 * (cityBoundary.x + boundaryThickness),
                    z: boundaryThickness,
                },
            },
            {
                center: {
                    x: side * (cityBoundary.x + boundaryThickness / 2),
                    z: 0,
                },
                size: {
                    x: boundaryThickness,
                    z: 2 * (cityBoundary.z + boundaryThickness),
                },
            },
        ].map(({center, size}) => {
            return createBox({
                center: {
                    ...center,
                    y: boundaryHeight / 2,
                },
                size: {
                    ...size,
                    y: boundaryHeight,
                },
            });
        });
    });
}

/** Each building tier as a rounded prism. */
function createBuildingShapes() {
    return cityBuildings.flatMap((building) => {
        return building.tiers.map((tier): PhysicsShapeDefinition => {
            return {
                material: surfaceMaterial,
                offset: {
                    x: tier.center.x,
                    y: 0,
                    z: tier.center.z,
                },
                points: getRoundedRectOutline({
                    segmentsPerCorner: buildingCornerSegments,
                    tier: {
                        ...tier,
                        center: {
                            x: 0,
                            z: 0,
                        },
                    },
                }).flatMap(({point}) => {
                    return [
                        tier.bottom,
                        tier.top,
                    ].map((y) => {
                        return {
                            ...point,
                            y,
                        };
                    });
                }),
                type: ShapeType.Hull,
            };
        });
    });
}

/** The road, curbs, and sidewalks, where they're drawn above the grass, as one triangle mesh. */
function createRaisedGroundMesh(): PhysicsShapeDefinition {
    const polygons = getRoadNetworkPolygons(cityLayout).filter(({normal, surface}) => {
        return (
            surface === RoadSurfaceLayer.Curb ||
            ((surface === RoadSurfaceLayer.Asphalt || surface === RoadSurfaceLayer.Sidewalk) &&
                normal.y > 0.5)
        );
    });
    /**
     * Appends in place: the road network has enough polygons that copying the list for each one
     * blocked the page for seconds.
     */
    const offsets = polygons.reduce<number[]>(
        (starts, polygon, index) => {
            starts.push(assertWrap.isDefined(starts[index]) + polygon.corners.length);
            return starts;
        },
        [
            0,
        ],
    );

    return {
        material: surfaceMaterial,
        triangles: polygons.flatMap(({corners, normal}, polygonIndex) => {
            const start = assertWrap.isDefined(offsets[polygonIndex]);

            const first = assertWrap.isDefined(corners[0]);

            return corners.slice(2).map((corner, index) => {
                const second = assertWrap.isDefined(corners[index + 1]);
                const facing = dotVectors({
                    left: crossVectors({
                        left: subtractVectors({
                            left: second,
                            right: first,
                        }),
                        right: subtractVectors({
                            left: corner,
                            right: first,
                        }),
                    }),
                    right: normal,
                });

                return facing >= 0
                    ? ([
                          start,
                          start + index + 1,
                          start + index + 2,
                      ] as const)
                    : ([
                          start,
                          start + index + 2,
                          start + index + 1,
                      ] as const);
            });
        }),
        type: ShapeType.Mesh,
        vertices: polygons.flatMap(({corners}) => corners),
    };
}

const groundSize = 2 * (Math.max(cityBoundary.x, cityBoundary.z) + boundaryThickness) + 20;

/** Everything in the city a car's body or wheels can hit, as static Box3D shapes. */
export function createCityPhysicsShapes(): PhysicsShapeDefinition[] {
    return [
        createBox({
            center: {
                x: 0,
                y: -1,
                z: 0,
            },
            size: {
                x: groundSize,
                y: 2,
                z: groundSize,
            },
        }),
        ...createBoundaryShapes(),
        ...cityBlocks.map((block) => {
            return createBox({
                center: {
                    ...block.center,
                    y: cityLayout.curbHeight / 2,
                },
                size: {
                    x: 2 * block.halfSize.x,
                    y: cityLayout.curbHeight,
                    z: 2 * block.halfSize.z,
                },
            });
        }),
        ...createBuildingShapes(),
        createRaisedGroundMesh(),
    ];
}
