import {createAnthaAssetMod} from '@antha/asset';
import {AnthaEngine, AnthaUi} from '@antha/engine';
import {createAnthaGraphics2dMod} from '@antha/graphics-2d';
import {createAnthaGraphics3dMod} from '@antha/graphics-3d';
import {createAnthaInputBindingsMod, createAnthaReadRawInputMod} from '@antha/input';
import {
    createDriveBindingAssignments,
    driveGamepadInputs,
    driveKeyboardKeys,
    type DriveBinding,
} from '@evir/driving-common/src/drive-binding.js';
import {defineDrivingElement} from '@evir/driving-core';
import {css, html} from 'element-vir';
import {
    cityControls,
    cityGamepadInputs,
    cityKeyboardKeys,
    type CityBinding,
} from './city-binding.js';
import {citySpawn} from './city-layout.js';
import {type CityState} from './city-state.js';
import {createDriveMod} from './drive.mod.js';
import {createCityHudMod} from './hud.mod.js';
import {createSpawnMod, updateEntitiesMod} from './physics-entities.js';
import {CarPreset} from './physics/vehicle-preset.js';
import {createVehicleSimulation, getVehicleView} from './physics/vehicle-sim.js';
import {createCityRumbleMod} from './rumble.mod.js';
import {
    cityPixiOptions,
    createCityDepthShadow,
    createCitySceneMod,
    createCityViewOptions,
} from './scene.mod.js';
import {createCitySoundMod} from './sound.mod.js';

const vehicle = createVehicleSimulation({
    ...citySpawn,
    preset: CarPreset.Sedan,
});

export const CityBlocksGame = defineDrivingElement()({
    tagName: 'driving-city-blocks-game',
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

        .controls {
            border-collapse: collapse;
            bottom: 8px;
            color: white;
            font-family: sans-serif;
            font-size: 11px;
            pointer-events: none;
            position: absolute;
            right: 8px;
            text-shadow: 0 0 4px black;
            z-index: 1;

            & th,
            & td {
                padding: 1px 6px;
                text-align: left;
            }

            & th {
                opacity: 0.7;
            }
        }
    `,
    state() {
        const depthShadow = createCityDepthShadow();

        return {
            engine: new AnthaEngine<CityState>({
                initState: {
                    bindingAssignments: createDriveBindingAssignments({
                        gamepadInputs: {
                            ...driveGamepadInputs,
                            ...cityGamepadInputs,
                        },
                        keyboardKeys: {
                            ...driveKeyboardKeys,
                            ...cityKeyboardKeys,
                        },
                    }),
                    isManualShifting: false,
                    vehicle,
                    vehicleInputs: vehicle.lastInputs,
                    vehicleView: getVehicleView(vehicle),
                },
                mods: [
                    createAnthaReadRawInputMod(),
                    createAnthaInputBindingsMod<DriveBinding | CityBinding>(),
                    createAnthaGraphics2dMod({
                        extraCanvasWrapperStyles: 'z-index: auto;',
                        pixiOptions: cityPixiOptions,
                    }),
                    createAnthaGraphics3dMod({
                        viewOptions: createCityViewOptions(depthShadow),
                    }),
                    createAnthaAssetMod(),
                    createSpawnMod(),
                    createDriveMod(),
                    updateEntitiesMod,
                    createCitySceneMod(depthShadow),
                    createCityHudMod(),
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
            <table class="controls">
                <tr>
                    <th></th>
                    <th>Keyboard</th>
                    <th>Gamepad</th>
                </tr>
                ${cityControls.map((control) => {
                    return html`
                        <tr>
                            <td>${control.action}</td>
                            <td>${control.keyboard}</td>
                            <td>${control.gamepad}</td>
                        </tr>
                    `;
                })}
            </table>
        `;
    },
});
