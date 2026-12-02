import {defineAnthaMod} from '@antha/engine';
import {getGamepadInputIcons, keyboardInputIcons} from '@antha/gamepad-type';
import {
    getUnclaimedDevices,
    type InputDeviceKeyMap,
    InputDeviceType,
    InputDirection,
    type RawInput,
    readGamepadMatcher,
} from '@antha/input';
import {getObjectTypedValues, removeDuplicates} from '@augment-vir/common';
import {type AnyDuration} from 'date-vir';
import {html} from 'element-vir';
import {type ViraIconSvg} from 'vira';
import {type CityState} from './city-state.js';
import {JoinPrompt} from './join-prompt.element.js';
import {
    getJoinedPlayerPositions,
    joinGamepadInput,
    joinKeyboardInput,
    maxPlayerCount,
} from './player-join.js';

/**
 * The join button's icons for each device that can still join, so a player sees their own
 * controller's button. Identical devices share one icon set.
 */
export function getJoinIconSets(
    state: Readonly<
        Pick<Partial<CityState>, 'currentInputDevices' | 'devicePlayerMap' | 'gamepadMatcher'>
    >,
) {
    return removeDuplicates(
        getUnclaimedDevices(state)
            .map((device): ReadonlyArray<ViraIconSvg> => {
                if (device.deviceType === InputDeviceType.Keyboard) {
                    return keyboardInputIcons[joinKeyboardInput] || [];
                }

                return getGamepadInputIcons({
                    ...readGamepadMatcher(state).findModel(device),
                    input: joinGamepadInput,
                });
            })
            .filter((iconSet) => iconSet.length),
        (iconSet) => iconSet.map((icon) => icon.name).join(' '),
    );
}

/**
 * Whether a device that hasn't joined yet started pressing something this frame. The mouse doesn't
 * count, since moving it isn't an attempt to join.
 */
export function hasUnclaimedDevicePress(
    state: Readonly<
        Pick<Partial<CityState>, 'currentInputDevices' | 'devicePlayerMap'> & {
            rawInputs?:
                | InputDeviceKeyMap<Record<string, Pick<RawInput, 'direction' | 'duration'>>>
                | undefined;
        }
    >,
) {
    return getUnclaimedDevices(state).some((device) => {
        return getObjectTypedValues(state.rawInputs?.[device.deviceKey] || {}).some((rawInput) => {
            return rawInput.direction !== InputDirection.Flat && !rawInput.duration.milliseconds;
        });
    });
}

/** How long the prompt stays up, once someone has joined, while no unjoined device presses anything. */
const joinPromptIdleLimit = {
    milliseconds: 8000,
} as const satisfies AnyDuration;

/**
 * How long no unjoined device has pressed anything. A new player joining counts as activity too, so
 * the prompt gets its full time again.
 */
export function getJoinPromptIdleMilliseconds({
    hasPress,
    idleMilliseconds,
    joinedCount,
    msSinceLastExecute,
    previousJoinedCount,
}: Readonly<{
    hasPress: boolean;
    idleMilliseconds: number;
    joinedCount: number;
    msSinceLastExecute: number;
    previousJoinedCount: number;
}>) {
    return joinedCount !== previousJoinedCount || hasPress
        ? 0
        : idleMilliseconds + msSinceLastExecute;
}

/**
 * Whether the join prompt is hidden: always once the screen is full, and before that only after
 * someone has joined and the idle limit has passed. Until then it never hides.
 */
export function isJoinPromptHidden({
    idleMilliseconds,
    joinedCount,
}: Readonly<{
    idleMilliseconds: number;
    joinedCount: number;
}>) {
    return (
        joinedCount >= maxPlayerCount ||
        (!!joinedCount && idleMilliseconds > joinPromptIdleLimit.milliseconds)
    );
}

/**
 * Shows the join prompt while any device can still join and the screen has room for another player.
 * Once someone has joined, the prompt hides after a while without any unjoined device pressing
 * anything, and comes back when one does.
 */
export function createJoinPromptMod() {
    const idle = {
        milliseconds: 0,
        lastJoinedCount: 0,
    };

    return defineAnthaMod<CityState>({
        modName: 'join-prompt',
        execute({msSinceLastExecute, state}) {
            const joinedCount = getJoinedPlayerPositions(state).length;

            idle.milliseconds = getJoinPromptIdleMilliseconds({
                hasPress: hasUnclaimedDevicePress(state),
                idleMilliseconds: idle.milliseconds,
                joinedCount,
                msSinceLastExecute,
                previousJoinedCount: idle.lastJoinedCount,
            });
            idle.lastJoinedCount = joinedCount;

            const isHidden = isJoinPromptHidden({
                idleMilliseconds: idle.milliseconds,
                joinedCount,
            });
            const iconSets = isHidden ? [] : getJoinIconSets(state);

            if (!iconSets.length) {
                return undefined;
            }

            return html`
                <${JoinPrompt.assign({
                    iconSets,
                    isLarge: !joinedCount,
                })}></${JoinPrompt}>
            `;
        },
    });
}
