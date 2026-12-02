import {type createAnthaAudioMod} from '@antha/audio';
import {type AnthaModsState} from '@antha/engine';
import {type AnthaEntity3dModState} from '@antha/entity-3d';
import {
    type createAnthaInputBindingsMod,
    type createAnthaMenuMod,
    type createAnthaReadRawInputMod,
    type MenuNavBinding,
} from '@antha/input';
import {type DriveBinding} from '@evir/driving-common/src/drive-binding.js';
import {type CityBinding} from './city-binding.js';
import {type VehicleInputs, type VehicleSimulation} from './physics/vehicle-sim.js';
import {type VehicleView} from './vehicle-view.js';

/** The raw input consumers this experiment switches between. */
export enum CityInputConsumer {
    Menu = 'menu',
}

/** The menus this experiment can show. */
export enum CityMenuKey {
    Pause = 'pause',
}

/** One local player's car. */
export type CityPlayer = {
    /** The physics' own state. Everything else should read {@link CityPlayer.vehicleView}. */
    vehicle: VehicleSimulation;
    vehicleView: VehicleView;
    /**
     * What the car's physics steps with until the next frame. A gear shift stays here until a step
     * uses it.
     */
    vehicleInputs: VehicleInputs;
};

/** Everything in {@link CityState} that this experiment's own mods add. */
export type CityExtraState = AnthaModsState<
    [
        ReturnType<typeof createAnthaAudioMod>,
        ReturnType<typeof createAnthaReadRawInputMod>,
        ReturnType<typeof createAnthaInputBindingsMod<DriveBinding | CityBinding | MenuNavBinding>>,
        ReturnType<typeof createAnthaMenuMod<CityMenuKey, CityInputConsumer>>,
    ]
> & {
    /** Keyed by each player's position in the input bindings mod's `devicePlayerMap`. */
    players: Record<number, CityPlayer>;
};

export type CityState = AnthaEntity3dModState<CityExtraState>;
