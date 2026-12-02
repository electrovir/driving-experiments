import {nav, navAttribute, releasePlayerDevices} from '@antha/input';
import {anthaDesktop} from '@antha/util';
import {defineDrivingElement} from '@evir/driving-core';
import {NavValue} from 'device-navigation';
import {css, html, testId} from 'element-vir';
import {noNativeSpacing} from 'vira';
import {type CityState} from './city-state.js';
import {getJoinedPlayerPositions} from './player-join.js';
import {spawnVehicle} from './players.mod.js';

/** A player can drop out only while somebody else stays. */
const minPlayerCountToDropOut = 2;

/**
 * The pause menu. "Back to start" puts the car of the player who paused back at their spawn. "Drop
 * out" removes the player who paused from the game, and only appears while someone else is still
 * playing. "Quit" only appears in the desktop app.
 */
export const PauseMenu = defineDrivingElement<{
    state: Partial<CityState>;
}>()({
    tagName: 'driving-pause-menu',
    testIds: [
        'dropOutButton',
        'quitButton',
        'resumeButton',
        'startButton',
    ],
    styles: css`
        :host {
            align-items: center;
            backdrop-filter: blur(3px);
            background: rgba(0, 0, 0, 0.4);
            color: white;
            display: flex;
            flex-direction: column;
            gap: 24px;
            inset: 0;
            justify-content: center;
            position: absolute;
            z-index: 3;
        }

        h1,
        ul {
            ${noNativeSpacing}
        }

        h1 {
            font-size: 48px;
        }

        ul {
            display: flex;
            flex-direction: column;
            gap: 12px;
            list-style: none;
            min-width: 240px;
        }

        .menu-button {
            background: rgba(0, 0, 0, 0.6);
            border: 1px solid currentColor;
            border-radius: 8px;
            cursor: pointer;
            font-size: 24px;
            padding: 12px 16px;
            text-align: center;

            &${navAttribute.css({
                    navValue: NavValue.Focused,
                })},
                &${navAttribute.css({
                    navValue: NavValue.Active,
                })} {
                background: #2a5bd7;
                box-shadow: inset 0 0 0 3px currentColor;
            }
        }
    `,
    render({inputs, testIds}) {
        const navController = inputs.state.navController;

        if (!navController) {
            return html``;
        }

        const pausedBy = inputs.state.menuState?.openedBy?.playerPosition;
        const pausedPlayer = pausedBy == undefined ? undefined : inputs.state.players?.[pausedBy];

        const buttons: ReadonlyArray<
            Readonly<{
                label: string;
                testId: string;
                onActivate: () => void;
            }>
        > = [
            {
                label: 'Resume',
                testId: testIds.resumeButton,
                onActivate() {
                    inputs.state.menuState = undefined;
                },
            },
            ...(pausedBy == undefined || !pausedPlayer
                ? []
                : [
                      {
                          label: 'Back to start',
                          testId: testIds.startButton,
                          onActivate() {
                              pausedPlayer.vehicle = spawnVehicle({
                                  playerPosition: pausedBy,
                                  preset: pausedPlayer.vehicle.preset,
                              });
                              inputs.state.menuState = undefined;
                          },
                      },
                      ...(getJoinedPlayerPositions(inputs.state).length < minPlayerCountToDropOut
                          ? []
                          : [
                                {
                                    label: 'Drop out',
                                    testId: testIds.dropOutButton,
                                    onActivate() {
                                        releasePlayerDevices({
                                            playerPositions: [
                                                pausedBy,
                                            ],
                                            state: inputs.state,
                                        });
                                        inputs.state.menuState = undefined;
                                    },
                                },
                            ]),
                  ]),
            ...(anthaDesktop
                ? [
                      {
                          label: 'Quit',
                          testId: testIds.quitButton,
                          onActivate() {
                              anthaDesktop?.quit();
                          },
                      },
                  ]
                : []),
        ];

        return html`
            <h1>Paused</h1>
            <ul>
                ${buttons.map((button, index) => {
                    return html`
                        <li
                            class="menu-button"
                            ${testId(button.testId)}
                            ${nav(navController, {
                                autoFocus: !index,
                                listeners: {
                                    activate({enabled}) {
                                        if (enabled) {
                                            button.onActivate();
                                        }
                                    },
                                },
                                y: index,
                            })}
                        >
                            ${button.label}
                        </li>
                    `;
                })}
            </ul>
        `;
    },
});
