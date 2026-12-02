import {defineAnthaMod} from '@antha/engine';
import {actOnBinding} from '@antha/input';
import {clamp} from '@augment-vir/common';
import {readCarControls} from '@evir/driving-common/src/drive-binding.js';
import {getPhysicsStepSeconds} from '@evir/driving-common/src/physics-step.js';
import {CityBinding} from './city-binding.js';
import {type CityState} from './city-state.js';
import {isCityPaused} from './pause-menu.mod.js';
import {createCityVehicleWorld} from './physics-entities.js';
import {
    recoverVehicle,
    stepVehicleRecovery,
    toggleHeadlights,
    type VehicleSimulation,
} from './physics/vehicle-sim.js';
import {getJoinedPlayers} from './player-join.js';
import {spawnVehicle} from './players.mod.js';

/** Reads each player's inputs. Each car's entity moves it. */
export function createDriveMod() {
    return defineAnthaMod<CityState>({
        modName: 'city-drive',
        execute({msSinceLastExecute, state}) {
            if (!state.players || !state.entityStore || isCityPaused(state)) {
                return;
            }

            const world = createCityVehicleWorld(state.entityStore.physicsWorld);

            getJoinedPlayers(state).forEach(({player, playerPosition}) => {
                const activeBindings = state.activeBindings?.[playerPosition];

                function isPressed(binding: CityBinding) {
                    return actOnBinding({
                        activeBinding: activeBindings?.[binding],
                    });
                }

                const actions: ReadonlyArray<
                    (vehicle: Readonly<VehicleSimulation>) => VehicleSimulation | undefined
                > = [
                    (vehicle) => {
                        return isPressed(CityBinding.Respawn)
                            ? spawnVehicle({
                                  playerPosition,
                                  preset: vehicle.preset,
                              })
                            : undefined;
                    },
                    (vehicle) => {
                        return isPressed(CityBinding.Recover)
                            ? recoverVehicle({
                                  vehicle,
                                  world,
                              })
                            : undefined;
                    },
                    (vehicle) => {
                        return isPressed(CityBinding.ToggleHeadlights)
                            ? toggleHeadlights(vehicle)
                            : undefined;
                    },
                ];
                const vehicle = actions.reduce<VehicleSimulation>(
                    (current, action) => action(current) ?? current,
                    player.vehicle,
                );
                const isManual = isPressed(CityBinding.ToggleManualShifting)
                    ? !player.vehicleInputs.isManual
                    : !!player.vehicleInputs.isManual;
                const controls = readCarControls(activeBindings);
                const rollLeft = activeBindings?.[CityBinding.RollLeft]?.value ?? 0;
                const rollRight = activeBindings?.[CityBinding.RollRight]?.value ?? 0;

                const inputs = {
                    ...controls,
                    gearChange:
                        (isPressed(CityBinding.ShiftUp) ? 1 : 0) -
                        (isPressed(CityBinding.ShiftDown) ? 1 : 0) +
                        (player.vehicleInputs.gearChange ?? 0),
                    isManual,
                    isBoostHeld: (activeBindings?.[CityBinding.Boost]?.value ?? 0) > 0,
                    clutchPedal: activeBindings?.[CityBinding.Clutch]?.value ?? 0,
                    roll: clamp(rollLeft - rollRight, {
                        max: 1,
                        min: -1,
                    }),
                };

                player.vehicleInputs = inputs;
                player.vehicle = stepVehicleRecovery({
                    dtSeconds: getPhysicsStepSeconds(msSinceLastExecute),
                    vehicle: {
                        ...vehicle,
                        impacts: [],
                        lastInputs: inputs,
                    },
                    world,
                });
            });
        },
    });
}
