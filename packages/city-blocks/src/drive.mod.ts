import {defineAnthaMod} from '@antha/engine';
import {actOnBinding} from '@antha/input';
import {LocalPlayerPosition} from '@antha/util';
import {readCarControls} from '@evir/driving-common/src/drive-binding.js';
import {getPhysicsStepSeconds} from '@evir/driving-common/src/physics-step.js';
import {CityBinding} from './city-binding.js';
import {citySpawn} from './city-layout.js';
import {type CityState} from './city-state.js';
import {createCityVehicleWorld} from './physics-entities.js';
import {
    createVehicleSimulation,
    recoverVehicle,
    stepVehicleRecovery,
    toggleHeadlights,
    type VehicleSimulation,
} from './physics/vehicle-sim.js';

/** Reads player one's inputs. The car's entity moves it. */
export function createDriveMod() {
    return defineAnthaMod<CityState>({
        modName: 'city-drive',
        execute({msSinceLastExecute, state}) {
            if (!state.vehicle || !state.entityStore) {
                return;
            }

            const world = createCityVehicleWorld(state.entityStore.physicsWorld);

            const activeBindings = state.activeBindings?.[LocalPlayerPosition.One];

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
                        ? createVehicleSimulation({
                              ...citySpawn,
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
                state.vehicle,
            );
            if (isPressed(CityBinding.ToggleManualShifting)) {
                state.isManualShifting = !state.isManualShifting;
            }
            const controls = readCarControls(activeBindings);
            const rollLeft = activeBindings?.[CityBinding.RollLeft]?.value ?? 0;
            const rollRight = activeBindings?.[CityBinding.RollRight]?.value ?? 0;

            const inputs = {
                ...controls,
                gearChange:
                    (isPressed(CityBinding.ShiftUp) ? 1 : 0) -
                    (isPressed(CityBinding.ShiftDown) ? 1 : 0) +
                    (state.vehicleInputs?.gearChange ?? 0),
                isManual: state.isManualShifting,
                isBoostHeld: (activeBindings?.[CityBinding.Boost]?.value ?? 0) > 0,
                clutchPedal: activeBindings?.[CityBinding.Clutch]?.value ?? 0,
                roll: Math.max(-1, Math.min(1, rollLeft - rollRight)),
            };

            state.carControls = controls;
            state.vehicleInputs = inputs;
            state.vehicle = stepVehicleRecovery({
                dtSeconds: getPhysicsStepSeconds(msSinceLastExecute),
                vehicle: {
                    ...vehicle,
                    impacts: [],
                    lastInputs: inputs,
                },
                world,
            });
        },
    });
}
