import {defineDrivingElement} from '@evir/driving-core';
import {css, html} from 'element-vir';
import {cityControls} from './city-binding.js';
import {joinInputLabels} from './player-join.js';

const splitScreenControls = [
    ...cityControls,
    {
        ...joinInputLabels,
        action: 'Join',
    },
];

/** Every control, shown in the bottom right corner. */
export const ControlsTable = defineDrivingElement()({
    tagName: 'driving-controls-table',
    styles: css`
        :host {
            bottom: 8px;
            color: white;
            font-family: sans-serif;
            font-size: 11px;
            pointer-events: none;
            position: absolute;
            right: 8px;
            text-shadow: 0 0 4px black;
            z-index: 1;
        }

        table {
            border-collapse: collapse;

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
    render() {
        return html`
            <table>
                <tr>
                    <th></th>
                    <th>Keyboard</th>
                    <th>Gamepad</th>
                </tr>
                ${splitScreenControls.map((control) => {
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
