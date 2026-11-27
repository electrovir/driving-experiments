import {defineAnthaMod} from '@antha/engine';
import {check} from '@augment-vir/assert';
import {type AnyDuration} from 'date-vir';
import {type CityState} from './city-state.js';
import {getRumble, type Rumble, type RumbleSnapshot} from './rumble-targets.js';

/**
 * Each effect outlasts a frame, so a dropped frame doesn't leave a gap; the next frame's effect
 * replaces it.
 */
const effectMilliseconds = 100;

/**
 * While nothing should rumble, a silent effect is still sent this often. Motors have been seen
 * stuck on after switching apps and back, and this clears them whatever the cause.
 */
const quietResendInterval = {
    milliseconds: 250,
} as const satisfies AnyDuration;

const silent: Rumble = {
    strong: 0,
    weak: 0,
};

function getActuators() {
    return navigator
        .getGamepads()
        .filter(check.isTruthy)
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

/** Rumbles every connected gamepad from `state.vehicleView`. */
export function createCityRumbleMod() {
    const runtime: {
        previous: RumbleSnapshot | undefined;
        isRumbling: boolean;
        isListening: boolean;
        msSinceLastPlay: number;
    } = {
        isListening: false,
        isRumbling: false,
        msSinceLastPlay: 0,
        previous: undefined,
    };

    function play(rumble: Readonly<Rumble>) {
        runtime.msSinceLastPlay = 0;
        getActuators().forEach((actuator) => {
            actuator
                .playEffect('dual-rumble', {
                    duration: effectMilliseconds,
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
            if (runtime.isRumbling) {
                play(silent);
            }
            stopListeningForFocusChanges();
            runtime.isListening = false;
            runtime.previous = undefined;
            runtime.isRumbling = false;
            runtime.msSinceLastPlay = 0;
        },
        execute({msSinceLastExecute, state}) {
            if (!runtime.isListening) {
                listenForFocusChanges();
                runtime.isListening = true;
            }

            if (!state.vehicleView) {
                return;
            }

            const {rumble, snapshot} = getRumble({
                msSinceLastFrame: msSinceLastExecute,
                previous: runtime.previous,
                view: state.vehicleView,
            });
            runtime.previous = snapshot;
            runtime.msSinceLastPlay += msSinceLastExecute;

            const isRumbling = rumble.strong > 0.01 || rumble.weak > 0.01;
            if (isRumbling) {
                play(rumble);
            } else if (
                runtime.isRumbling ||
                runtime.msSinceLastPlay >= quietResendInterval.milliseconds
            ) {
                play(silent);
            }
            runtime.isRumbling = isRumbling;
        },
    });
}
