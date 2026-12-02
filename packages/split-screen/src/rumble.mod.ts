import {defineAnthaMod} from '@antha/engine';
import {check} from '@augment-vir/assert';
import {type AnyDuration} from 'date-vir';
import {type CityState} from './city-state.js';
import {isCityPaused} from './pause-menu.mod.js';
import {getJoinedPlayers} from './player-join.js';
import {getRumble, silentRumble, type Rumble, type RumbleSnapshot} from './rumble-targets.js';

/**
 * Each effect outlasts a frame, so a dropped frame doesn't leave a gap; the next frame's effect
 * replaces it.
 */
const effectDuration = {
    milliseconds: 100,
} as const satisfies AnyDuration;

/**
 * While nothing should rumble, a silent effect is still sent this often. Motors have been seen
 * stuck on after switching apps and back, and this clears them whatever the cause.
 */
const quietResendInterval = {
    milliseconds: 250,
} as const satisfies AnyDuration;

/** Every connected gamepad's motors, or only those of the gamepads `isPlayerGamepad` accepts. */
function getActuators(isPlayerGamepad: (gamepad: Readonly<Gamepad>) => boolean = () => true) {
    return navigator
        .getGamepads()
        .filter(check.isTruthy)
        .filter(isPlayerGamepad)
        .map(
            /** Some browsers leave this out even though the DOM types say it's always there. */
            (gamepad) => {
                return gamepad.vibrationActuator satisfies GamepadHapticActuator as
                    | GamepadHapticActuator
                    | undefined;
            },
        )
        .filter(check.isTruthy);
}

/** Stops every gamepad's motors. */
function resetActuators() {
    getActuators().forEach((actuator) => {
        actuator
            .reset()
            /** The page may not be allowed to touch the gamepad right now; nothing to do then. */
            .catch(() => undefined);
    });
}

function listenForFocusChanges() {
    globalThis.addEventListener('blur', resetActuators);
    globalThis.addEventListener('focus', resetActuators);
    globalThis.document.addEventListener('visibilitychange', resetActuators);
}

function stopListeningForFocusChanges() {
    globalThis.removeEventListener('blur', resetActuators);
    globalThis.removeEventListener('focus', resetActuators);
    globalThis.document.removeEventListener('visibilitychange', resetActuators);
}

/** One player's rumble from one frame to the next. */
type PlayerRumble = {
    previous: RumbleSnapshot | undefined;
    isRumbling: boolean;
    msSinceLastPlay: number;
};

/** Rumbles each player's gamepads from their own car alone. */
export function createCityRumbleMod() {
    const runtime: {
        isListening: boolean;
        players: Map<number, PlayerRumble>;
    } = {
        isListening: false,
        players: new Map(),
    };

    function play({
        actuators,
        playerRumble,
        rumble,
    }: Readonly<{
        actuators: ReadonlyArray<GamepadHapticActuator>;
        playerRumble: PlayerRumble;
        rumble: Rumble;
    }>) {
        playerRumble.msSinceLastPlay = 0;
        actuators.forEach((actuator) => {
            actuator
                .playEffect('dual-rumble', {
                    duration: effectDuration.milliseconds,
                    strongMagnitude: rumble.strong,
                    weakMagnitude: rumble.weak,
                })
                /** A missed rumble isn't worth interrupting the frame over. */
                .catch(() => undefined);
        });
    }

    return defineAnthaMod<CityState>({
        modName: 'city-rumble',
        cleanup() {
            resetActuators();
            stopListeningForFocusChanges();
            runtime.isListening = false;
            runtime.players.clear();
        },
        execute({msSinceLastExecute, state}) {
            if (!runtime.isListening) {
                listenForFocusChanges();
                runtime.isListening = true;
            }

            const {players} = state;

            if (!players) {
                return;
            }

            [...runtime.players.keys()]
                .filter((playerPosition) => !players[playerPosition])
                .forEach((playerPosition) => runtime.players.delete(playerPosition));

            getJoinedPlayers(state).forEach(({player, playerPosition}) => {
                const playerRumble = runtime.players.get(playerPosition) ?? {
                    isRumbling: false,
                    msSinceLastPlay: 0,
                    previous: undefined,
                };
                const actuators = getActuators(
                    (gamepad) => state.devicePlayerMap?.[gamepad.index] === playerPosition,
                );
                const {rumble, snapshot} = getRumble({
                    msSinceLastFrame: msSinceLastExecute,
                    previous: playerRumble.previous,
                    view: player.vehicleView,
                });

                runtime.players.set(playerPosition, playerRumble);
                playerRumble.previous = snapshot;
                playerRumble.msSinceLastPlay += msSinceLastExecute;

                const isRumbling =
                    !isCityPaused(state) && (rumble.strong > 0.01 || rumble.weak > 0.01);
                if (isRumbling) {
                    play({
                        actuators,
                        playerRumble,
                        rumble,
                    });
                } else if (
                    playerRumble.isRumbling ||
                    playerRumble.msSinceLastPlay >= quietResendInterval.milliseconds
                ) {
                    play({
                        actuators,
                        playerRumble,
                        rumble: silentRumble,
                    });
                }
                playerRumble.isRumbling = isRumbling;
            });
        },
    });
}
