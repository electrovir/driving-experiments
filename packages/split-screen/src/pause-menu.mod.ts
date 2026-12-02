import {defineAnthaMod} from '@antha/engine';
import {createAnthaMenuMod} from '@antha/input';
import {html} from 'element-vir';
import {CityInputConsumer, CityMenuKey, type CityState} from './city-state.js';
import {PauseMenu} from './pause-menu.element.js';

/** Opens the pause menu on each device's pause button and moves through its buttons. */
export const cityMenuNavMod = createAnthaMenuMod<CityMenuKey, CityInputConsumer>({
    allowWrapping: true,
    alwaysRequireFocused: true,
    blockPerpendicularNavigation: true,
    menuState: {
        menuInputConsumerName: CityInputConsumer.Menu,
        pauseMenuKey: CityMenuKey.Pause,
    },
});

/** Whether a menu is open, which freezes every car. */
export function isCityPaused(state: Readonly<Pick<Partial<CityState>, 'menuState'>>) {
    return !!state.menuState;
}

/**
 * Freezes the cars while the pause menu is open, and shows it. Only the player who paused can use
 * it, since its buttons act on their car.
 */
export const pauseMenuMod = defineAnthaMod<CityState>({
    modName: 'city-pause-menu',
    execute({state}) {
        state.disableEntityUpdate = isCityPaused(state);

        const pausedBy = state.menuState?.openedBy?.playerPosition;
        /** If the player who paused has left, anyone can close the menu. */
        state.allowedPlayerMenuNavigation =
            pausedBy == undefined || !state.players?.[pausedBy]
                ? undefined
                : {
                      [pausedBy]: true,
                  };

        if (!state.navController || !isCityPaused(state)) {
            return undefined;
        }

        return html`
            <${PauseMenu.assign({
                state,
            })}></${PauseMenu}>
        `;
    },
});
