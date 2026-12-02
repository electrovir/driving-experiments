import {createAnthaAssetMod} from '@antha/asset';
import {createAnthaAudioMod} from '@antha/audio';
import {AnthaEngine, AnthaUi} from '@antha/engine';
import {createAnthaGraphics2dMod} from '@antha/graphics-2d';
import {createAnthaGraphics3dMod} from '@antha/graphics-3d';
import {
    createAnthaInputBindingsMod,
    createAnthaReadRawInputMod,
    defaultMenuNavBindings,
    InputDeviceType,
    type MenuNavBinding,
} from '@antha/input';
import {
    createDriveBindingAssignments,
    driveGamepadInputs,
    driveKeyboardKeys,
    type DriveBinding,
} from '@evir/driving-common/src/drive-binding.js';
import {defineDrivingElement} from '@evir/driving-core';
import {css, html} from 'element-vir';
import {cityGamepadInputs, cityKeyboardKeys, type CityBinding} from './city-binding.js';
import {type CityState} from './city-state.js';
import {createDriveMod} from './drive.mod.js';
import {createCityHudMod} from './hud.mod.js';
import {createJoinPromptMod} from './join-prompt.mod.js';
import {cityMenuNavMod, pauseMenuMod} from './pause-menu.mod.js';
import {createSpawnMod, updateEntitiesMod} from './physics-entities.js';
import {createPlayersMod} from './players.mod.js';
import {createCityRumbleMod} from './rumble.mod.js';
import {cityPixiOptions, createCitySceneMod} from './scene.mod.js';
import {createCitySoundMod} from './sound.mod.js';

export const SplitScreenGame = defineDrivingElement()({
    tagName: 'driving-split-screen-game',
    styles: css`
        :host {
            display: block;
            height: 100%;
            overflow: hidden;
            position: relative;
            width: 100%;
        }

        ${AnthaUi} {
            display: block;
            height: 100%;
            padding: 0;
            position: relative;
            width: 100%;
        }
    `,
    state() {
        const driveBindings = createDriveBindingAssignments({
            gamepadInputs: {
                ...driveGamepadInputs,
                ...cityGamepadInputs,
            },
            keyboardKeys: {
                ...driveKeyboardKeys,
                ...cityKeyboardKeys,
            },
        });

        return {
            engine: new AnthaEngine<CityState>({
                initState: {
                    bindingAssignments: {
                        [InputDeviceType.Gamepad]: {
                            ...defaultMenuNavBindings[InputDeviceType.Gamepad],
                            ...driveBindings[InputDeviceType.Gamepad],
                        },
                        [InputDeviceType.Keyboard]: {
                            ...defaultMenuNavBindings[InputDeviceType.Keyboard],
                            ...driveBindings[InputDeviceType.Keyboard],
                        },
                    },
                    players: {},
                },
                mods: [
                    createAnthaReadRawInputMod(),
                    createAnthaInputBindingsMod<DriveBinding | CityBinding | MenuNavBinding>({
                        /** Empty instead of unset, so no device drives a car until it joins. */
                        devicePlayerMap: {},
                    }),
                    createAnthaGraphics2dMod({
                        extraCanvasWrapperStyles: 'z-index: auto;',
                        pixiOptions: cityPixiOptions,
                    }),
                    /** Each player's view is the scene mod's, but the entity store needs this one. */
                    createAnthaGraphics3dMod(),
                    createAnthaAssetMod(),
                    createSpawnMod(),
                    createPlayersMod(),
                    createDriveMod(),
                    updateEntitiesMod,
                    createCitySceneMod(),
                    createCityHudMod(),
                    createJoinPromptMod(),
                    cityMenuNavMod,
                    pauseMenuMod,
                    createAnthaAudioMod(),
                    createCitySoundMod(),
                    createCityRumbleMod(),
                ],
            }),
        };
    },
    render({state}) {
        return html`
            <${AnthaUi.assign({
                engine: state.engine,
            })}></${AnthaUi}>
        `;
    },
});
