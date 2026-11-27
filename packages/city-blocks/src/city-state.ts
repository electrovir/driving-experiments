import {type AnthaModsState} from '@antha/engine';
import {type AnthaEntity3dModState} from '@antha/entity-3d';
import {type createAnthaInputBindingsMod, type createAnthaReadRawInputMod} from '@antha/input';
import {type CarControls} from '@evir/driving-common/src/car-controls.js';
import {type DriveBinding} from '@evir/driving-common/src/drive-binding.js';
import {type CityBinding} from './city-binding.js';
import {type VehicleInputs, type VehicleSimulation} from './physics/vehicle-sim.js';
import {type VehicleView} from './vehicle-view.js';

/** Everything in {@link CityState} that this experiment's own mods add. */
export type CityExtraState = AnthaModsState<
    [
        ReturnType<typeof createAnthaReadRawInputMod>,
        ReturnType<typeof createAnthaInputBindingsMod<DriveBinding | CityBinding>>,
    ]
> & {
    /** The physics' own state. Everything else should read {@link CityState.vehicleView}. */
    vehicle: VehicleSimulation;
    vehicleView: VehicleView;
    /** The controls the car moved with this frame, after clamping. */
    carControls: CarControls;
    /**
     * What the car's physics steps with until the next frame. A gear shift stays here until a step
     * uses it.
     */
    vehicleInputs: VehicleInputs;
    /** Whether the driver shifts gears themselves. */
    isManualShifting: boolean;
};

export type CityState = AnthaEntity3dModState<CityExtraState>;
