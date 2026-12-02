import {defineAnthaMod} from '@antha/engine';
import {claimPlayerDevices, releasePlayerDevices} from '@antha/input';
import {getPlayerSpawn} from './city-layout.js';
import {type CityState} from './city-state.js';
import {CarEntity} from './physics-entities.js';
import {CarPreset} from './physics/vehicle-preset.js';
import {createVehicleSimulation, getVehicleView} from './physics/vehicle-sim.js';
import {
    getClaimedPositions,
    getJoinedPlayerPositions,
    joinInputs,
    planPlayerChanges,
} from './player-join.js';

/** A new car of the given preset at the player's spawn point. */
export function spawnVehicle({
    playerPosition,
    preset,
}: Readonly<{
    playerPosition: number;
    preset: CarPreset;
}>) {
    return createVehicleSimulation({
        ...getPlayerSpawn(playerPosition),
        preset,
    });
}

function createPlayer(playerPosition: number) {
    const vehicle = spawnVehicle({
        playerPosition,
        preset: CarPreset.Sedan,
    });

    return {
        vehicle,
        vehicleInputs: vehicle.lastInputs,
        vehicleView: getVehicleView(vehicle),
    };
}

/**
 * Lets each unclaimed device join as a new player with its join button, up to `maxPlayerCount`, and
 * gives each player a car. A player whose device disconnects leaves and their car goes with them.
 */
export function createPlayersMod() {
    const carEntities = new Map<number, CarEntity>();

    return defineAnthaMod<CityState>({
        modName: 'city-players',
        cleanup() {
            carEntities.clear();
        },
        async execute({state}) {
            const {entityStore, players} = state;

            if (!entityStore || !players) {
                return;
            }

            /**
             * Runs even when every slot is taken, because it is also what removes devices that
             * disconnected and frees their positions.
             */
            claimPlayerDevices({
                joinInputs,
                state,
            });

            const plan = planPlayerChanges({
                claimedPositions: getClaimedPositions(state),
                joinedPositions: getJoinedPlayerPositions(state),
            });

            /** A device that joins while every slot is taken gets a position past the limit. */
            releasePlayerDevices({
                playerPositions: plan.overflow,
                state,
            });

            plan.leaving.forEach((playerPosition) => {
                const carEntity = carEntities.get(playerPosition);

                if (carEntity) {
                    entityStore.removeEntity(carEntity);
                    carEntities.delete(playerPosition);
                }

                delete players[playerPosition];
            });

            await Promise.all(
                plan.joining.map(async (playerPosition) => {
                    players[playerPosition] = createPlayer(playerPosition);
                    carEntities.set(
                        playerPosition,
                        await entityStore.addEntity(CarEntity, {
                            params: {
                                playerPosition,
                            },
                        }),
                    );
                }),
            );
        },
    });
}
