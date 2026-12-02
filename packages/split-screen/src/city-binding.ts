import {KnownInput} from '@antha/gamepad-type';
import {InputDirection} from '@antha/input';
import {type GamepadInputs, type KeyboardKeys} from '@evir/driving-common/src/drive-binding.js';

export enum CityBinding {
    Boost = 'boost',
    /** Only does anything while shifting manually. */
    Clutch = 'clutch',
    CycleCamera = 'cycle-camera',
    /** In the air, rolls the car. Pitch and yaw come from the throttle, brake, and steering. */
    RollLeft = 'roll-left',
    RollRight = 'roll-right',
    Recover = 'recover',
    Respawn = 'respawn',
    ShiftDown = 'shift-down',
    ShiftUp = 'shift-up',
    ToggleHeadlights = 'toggle-headlights',
    ToggleManualShifting = 'toggle-manual-shifting',
}

export const cityKeyboardKeys: KeyboardKeys<CityBinding> = {
    [CityBinding.Boost]: [
        'KeyF',
    ],
    [CityBinding.Clutch]: [
        'KeyV',
    ],
    [CityBinding.CycleCamera]: [
        'KeyC',
    ],
    [CityBinding.RollLeft]: [
        'KeyQ',
    ],
    [CityBinding.RollRight]: [
        'KeyE',
    ],
    [CityBinding.Recover]: [
        'KeyR',
    ],
    [CityBinding.Respawn]: [
        'KeyG',
    ],
    [CityBinding.ShiftDown]: [
        'KeyZ',
    ],
    [CityBinding.ShiftUp]: [
        'KeyX',
    ],
    [CityBinding.ToggleHeadlights]: [
        'KeyH',
    ],
    [CityBinding.ToggleManualShifting]: [
        'KeyT',
    ],
};

export const cityGamepadInputs: GamepadInputs<CityBinding> = {
    [CityBinding.Boost]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.FaceAlt1,
        },
    ],
    [CityBinding.Clutch]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.FaceCancel,
        },
    ],
    [CityBinding.CycleCamera]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.FaceAlt2,
        },
    ],
    [CityBinding.RollLeft]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.L1,
        },
    ],
    [CityBinding.RollRight]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.R1,
        },
    ],
    [CityBinding.Recover]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.Select,
        },
    ],
    /** Gamepads go back to the start from the pause menu, since Start opens it. */
    [CityBinding.Respawn]: [],
    [CityBinding.ShiftDown]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.DPadLeft,
        },
    ],
    [CityBinding.ShiftUp]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.DPadRight,
        },
    ],
    [CityBinding.ToggleHeadlights]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.DPadUp,
        },
    ],
    [CityBinding.ToggleManualShifting]: [
        {
            direction: InputDirection.Positive,
            inputName: KnownInput.DPadDown,
        },
    ],
};

/** On-screen table of every control. Update it with the key and gamepad maps. */
export const cityControls: ReadonlyArray<
    Readonly<{
        action: string;
        keyboard: string;
        gamepad: string;
    }>
> = [
    {
        action: 'Drive',
        gamepad: 'R2 / L2, left stick',
        keyboard: 'WASD / arrows',
    },
    {
        action: 'Handbrake',
        gamepad: 'A',
        keyboard: 'Space / Shift',
    },
    {
        action: 'Boost',
        gamepad: 'X',
        keyboard: 'F',
    },
    {
        action: 'Roll in the air',
        gamepad: 'L1 / R1',
        keyboard: 'Q / E',
    },
    {
        action: 'Look around',
        gamepad: 'right stick',
        keyboard: 'drag',
    },
    {
        action: 'Camera',
        gamepad: 'Y',
        keyboard: 'C',
    },
    {
        action: 'Manual / automatic',
        gamepad: 'D-pad down',
        keyboard: 'T',
    },
    {
        action: 'Shift down / up (manual)',
        gamepad: 'D-pad left / right',
        keyboard: 'Z / X',
    },
    {
        action: 'Clutch (manual)',
        gamepad: 'B',
        keyboard: 'V',
    },
    {
        action: 'Headlights',
        gamepad: 'D-pad up',
        keyboard: 'H',
    },
    {
        action: 'Back on wheels',
        gamepad: 'Select',
        keyboard: 'R',
    },
    {
        action: 'Back to start',
        gamepad: 'pause menu',
        keyboard: 'G',
    },
    {
        action: 'Pause',
        gamepad: 'Start',
        keyboard: 'Esc',
    },
];
