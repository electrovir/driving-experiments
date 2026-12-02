import {KeyboardReturnIcon} from '@antha/gamepad-type';
import {InputDeviceKey, InputDeviceType, InputDirection} from '@antha/input';
import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {
    getJoinIconSets,
    getJoinPromptIdleMilliseconds,
    hasUnclaimedDevicePress,
    isJoinPromptHidden,
} from './join-prompt.mod.js';
import {maxPlayerCount} from './player-join.js';

const xboxName = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';

const currentInputDevices = {
    [0]: {
        deviceKey: 0,
        deviceName: xboxName,
        deviceType: InputDeviceType.Gamepad,
    },
    [1]: {
        deviceKey: 1,
        deviceName: xboxName,
        deviceType: InputDeviceType.Gamepad,
    },
    [2]: {
        deviceKey: 2,
        deviceName: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
        deviceType: InputDeviceType.Gamepad,
    },
    [InputDeviceKey.Keyboard]: {
        deviceKey: InputDeviceKey.Keyboard,
        deviceName: 'keyboard',
        deviceType: InputDeviceType.Keyboard,
    },
    [InputDeviceKey.Mouse]: {
        deviceKey: InputDeviceKey.Mouse,
        deviceName: 'mouse',
        deviceType: InputDeviceType.Mouse,
    },
};

describe(getJoinIconSets.name, () => {
    it('shows one icon set per controller brand and the keyboard as Return', () => {
        const iconSets = getJoinIconSets({
            currentInputDevices,
            devicePlayerMap: {},
        });

        assert.deepEquals(
            {
                count: iconSets.length,
                keyboardIcons: iconSets.at(-1),
            },
            {
                count: 3,
                keyboardIcons: [
                    KeyboardReturnIcon,
                ],
            },
        );
    });

    it('leaves out devices that already joined', () => {
        assert.deepEquals(
            getJoinIconSets({
                currentInputDevices,
                devicePlayerMap: {
                    [0]: 2,
                    [1]: 3,
                    [2]: 4,
                    [InputDeviceKey.Keyboard]: 1,
                    [InputDeviceKey.Mouse]: 1,
                },
            }),
            [],
        );
    });
});

describe(hasUnclaimedDevicePress.name, () => {
    function createPress(milliseconds: number) {
        return {
            direction: InputDirection.Positive,
            duration: {
                milliseconds,
            },
        };
    }

    it('counts a fresh press from a device that has not joined', () => {
        assert.isTrue(
            hasUnclaimedDevicePress({
                currentInputDevices,
                devicePlayerMap: {
                    [0]: 1,
                },
                rawInputs: {
                    [1]: {
                        'button-0': createPress(0),
                    },
                },
            }),
        );
    });

    it('ignores held inputs and presses from joined devices', () => {
        assert.isFalse(
            hasUnclaimedDevicePress({
                currentInputDevices,
                devicePlayerMap: {
                    [0]: 1,
                },
                rawInputs: {
                    [0]: {
                        'button-0': createPress(0),
                    },
                    [1]: {
                        'button-0': createPress(500),
                    },
                },
            }),
        );
    });
});

describe(getJoinPromptIdleMilliseconds.name, () => {
    const idleBase = {
        hasPress: false,
        idleMilliseconds: 3000,
        joinedCount: 1,
        msSinceLastExecute: 16,
        previousJoinedCount: 1,
    };

    it('adds the elapsed time while nothing happens', () => {
        assert.strictEquals(getJoinPromptIdleMilliseconds(idleBase), 3016);
    });

    it('starts over on a press or when the joined count changes', () => {
        assert.deepEquals(
            [
                getJoinPromptIdleMilliseconds({
                    ...idleBase,
                    hasPress: true,
                }),
                getJoinPromptIdleMilliseconds({
                    ...idleBase,
                    joinedCount: 2,
                }),
            ],
            [
                0,
                0,
            ],
        );
    });
});

describe(isJoinPromptHidden.name, () => {
    it('never hides before anyone joins, however long it idles', () => {
        assert.isFalse(
            isJoinPromptHidden({
                idleMilliseconds: 1_000_000,
                joinedCount: 0,
            }),
        );
    });

    it('hides after the idle limit once someone has joined', () => {
        assert.deepEquals(
            [
                isJoinPromptHidden({
                    idleMilliseconds: 1000,
                    joinedCount: 1,
                }),
                isJoinPromptHidden({
                    idleMilliseconds: 1_000_000,
                    joinedCount: 1,
                }),
            ],
            [
                false,
                true,
            ],
        );
    });

    it('hides when the screen is full', () => {
        assert.isTrue(
            isJoinPromptHidden({
                idleMilliseconds: 0,
                joinedCount: maxPlayerCount,
            }),
        );
    });
});
