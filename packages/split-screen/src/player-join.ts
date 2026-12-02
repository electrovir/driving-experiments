import {KnownInput} from '@antha/gamepad-type';
import {InputDeviceType, InputDirection} from '@antha/input';
import {getObjectTypedKeys, getObjectTypedValues, removeDuplicates} from '@augment-vir/common';
import {type CityState} from './city-state.js';

/** The most players the screen splits between. */
export const maxPlayerCount = 4;

/** The gamepad button that joins a new local player. */
export const joinGamepadInput = KnownInput.FaceAccept;
/** The keyboard key that joins a new local player. */
export const joinKeyboardInput = 'button-Enter';
/** How the controls table names {@link joinGamepadInput} and {@link joinKeyboardInput}. */
export const joinInputLabels = {
    gamepad: 'A',
    keyboard: joinKeyboardInput.replace('button-', ''),
};

/** Every device type's input that joins a new local player. */
export const joinInputs = {
    [InputDeviceType.Gamepad]: [
        {
            direction: InputDirection.Positive,
            inputName: joinGamepadInput,
        },
    ],
    [InputDeviceType.Keyboard]: [
        {
            direction: InputDirection.Positive,
            inputName: joinKeyboardInput,
        },
    ],
};

/** Every player position some device has joined as, lowest first. */
export function getClaimedPositions(state: Readonly<Pick<Partial<CityState>, 'devicePlayerMap'>>) {
    return removeDuplicates(getObjectTypedValues(state.devicePlayerMap || {})).toSorted(
        (left, right) => left - right,
    );
}

/**
 * Which player positions to release, remove, and add, given the positions some device has claimed
 * and the positions that already have a player. Devices past {@link maxPlayerCount} (the highest
 * positions, since claimed positions are sorted) don't get a player. Players whose position isn't
 * claimed any more have left.
 */
export function planPlayerChanges({
    claimedPositions,
    joinedPositions,
}: Readonly<{
    claimedPositions: ReadonlyArray<number>;
    joinedPositions: ReadonlyArray<number>;
}>) {
    const keptPositions = claimedPositions.slice(0, maxPlayerCount);

    return {
        joining: keptPositions.filter((position) => !joinedPositions.includes(position)),
        leaving: joinedPositions.filter((position) => !keptPositions.includes(position)),
        overflow: claimedPositions.slice(maxPlayerCount),
    };
}

/** The positions of every player who has joined, lowest first. */
export function getJoinedPlayerPositions(state: Readonly<Pick<Partial<CityState>, 'players'>>) {
    return getObjectTypedKeys(state.players || {})
        .map(Number)
        .toSorted((left, right) => left - right);
}

/**
 * Every joined player with their position, lowest first. Use this instead of
 * `getObjectTypedEntries(players)`, whose keys are strings at runtime and so never equal a position
 * from `devicePlayerMap`.
 */
export function getJoinedPlayers(state: Readonly<Pick<Partial<CityState>, 'players'>>) {
    return getJoinedPlayerPositions(state).flatMap((playerPosition) => {
        const player = state.players?.[playerPosition];

        return player
            ? [
                  {
                      player,
                      playerPosition,
                  },
              ]
            : [];
    });
}
