import {getPlayerSpawn} from './city-layout.js';
import {CarPreset} from './physics/vehicle-preset.js';
import {createVehicleSimulation, getVehicleView} from './physics/vehicle-sim.js';

export function createMockPlayer(playerPosition: number) {
    const vehicle = createVehicleSimulation({
        ...getPlayerSpawn(playerPosition),
        preset: CarPreset.Sedan,
    });

    return {
        vehicle,
        vehicleInputs: vehicle.lastInputs,
        vehicleView: getVehicleView(vehicle),
    };
}
