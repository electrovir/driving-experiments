import {defineAnthaMod} from '@antha/engine';
import {mapObjectValues} from '@augment-vir/common';
import {type CarControls} from '@evir/driving-common/src/car-controls.js';
import {
    renderDial,
    renderDialFace,
    renderParkingBrakeLight,
} from '@evir/driving-common/src/dial.js';
import {css, html, nothing, svg} from 'element-vir';
import {type CityPlayer, type CityState} from './city-state.js';
import {ControlsTable} from './controls-table.element.js';
import {getPresetGauges, toKph} from './hud-format.js';
import {carPresets} from './physics/vehicle-preset.js';
import {getPlayerScreens, type ScreenRect} from './split-screen-layout.js';

const speedometerFace = renderDialFace({
    max: 240,
    tickStep: 20,
    unit: 'km/h',
});

const tachometerFaces = mapObjectValues(carPresets, (preset) => {
    const {redlineKiloRpm} = getPresetGauges(preset);

    return renderDialFace({
        max: Math.ceil(redlineKiloRpm) + 1,
        redlineStart: redlineKiloRpm,
        tickStep: 1,
        unit: '×1000 rpm',
    });
});

const pedalBarHeight = 44;
const steerBarHalfWidth = 14;

function renderPedalBar({
    color,
    label,
    value,
    x,
}: Readonly<{
    color: string;
    label: string;
    value: number;
    x: number;
}>) {
    const fillHeight = pedalBarHeight * value;

    return svg`
        <rect x=${x} y="4" width="10" height=${pedalBarHeight} fill="rgba(0, 0, 0, 0.55)" stroke="white" stroke-width="0.5"></rect>
        <rect x=${x} y=${4 + pedalBarHeight - fillHeight} width="10" height=${fillHeight} fill=${color}></rect>
        <text x=${x + 5} y="56" fill="white" font-size="5" text-anchor="middle">${label}</text>
    `;
}

/** Brake and gas strength as filling bars, and steering as a bar growing out from the center. */
function renderControlIndicators(controls: Readonly<CarControls>) {
    const steerOffset = controls.steer * steerBarHalfWidth;

    return html`
        <svg viewBox="0 0 32 72" width="56" font-family="sans-serif">
            ${renderPedalBar({
                color: '#ff4030',
                label: 'BRK',
                value: controls.brake,
                x: 3,
            })}
            ${renderPedalBar({
                color: '#40d060',
                label: 'GAS',
                value: controls.throttle,
                x: 19,
            })}
            <rect
                x="2"
                y="62"
                width=${steerBarHalfWidth * 2}
                height="6"
                fill="rgba(0, 0, 0, 0.55)"
                stroke="white"
                stroke-width="0.5"
            ></rect>
            <rect
                x=${16 + Math.min(0, steerOffset)}
                y="62"
                width=${Math.abs(steerOffset)}
                height="6"
                fill="#40a0ff"
            ></rect>
            <line x1="16" y1="61" x2="16" y2="69" stroke="white" stroke-width="0.5"></line>
        </svg>
    `;
}

function renderGauges(player: Readonly<Pick<CityPlayer, 'vehicleInputs' | 'vehicleView'>>) {
    const {engine, preset} = player.vehicleView;
    const gearReadout = svg`
        <text y="38" fill="white" font-size="11" font-weight="bold" text-anchor="middle">
            ${engine.gearLabel}
        </text>
        <text x="-16" y="38" fill="#bbbbbb" font-size="7" text-anchor="middle">
            ${engine.shiftModeLabel}
        </text>
    `;

    return html`
        <div
            style=${css`
                align-items: flex-end;
                bottom: 16px;
                display: flex;
                gap: 8px;
                left: 16px;
                pointer-events: none;
                position: absolute;
            `}
        >
            ${renderDial({
                extras: [
                    renderParkingBrakeLight(!!player.vehicleInputs.handbrake),
                ],
                face: speedometerFace,
                value: toKph(player.vehicleView.forwardSpeed),
            })}
            ${renderDial({
                extras: gearReadout,
                face: tachometerFaces[preset],
                value: engine.kiloRpm,
            })}
            ${renderControlIndicators(player.vehicleInputs)}
        </div>
    `;
}

/** The car's scene position, so a spot can be shared for debugging. */
function renderCoordinates(vehicleView: Readonly<CityPlayer['vehicleView']>) {
    return html`
        <div
            style=${css`
                color: white;
                font-family: monospace;
                font-size: 12px;
                pointer-events: none;
                position: absolute;
                right: 16px;
                text-shadow: 0 0 4px black;
                top: 40px;
            `}
        >
            x ${vehicleView.position.x.toFixed(2)} y ${vehicleView.position.y.toFixed(2)} z
            ${vehicleView.position.z.toFixed(2)}
        </div>
    `;
}

/** The smallest share of the screen's width and height that still shows full-size gauges. */
const fullSizeGaugeViewFraction = 5 / 6;

/** One player's part of the screen, outlined so the split between players is easy to see. */
function renderPlayerHud({
    player,
    rect,
}: Readonly<{
    player: CityPlayer;
    rect: ScreenRect;
}>) {
    /** A split view keeps its gauges in proportion, so they don't cover the player's own car. */
    const gaugeScale = Math.min(1, Math.min(rect.width, rect.height) / fullSizeGaugeViewFraction);

    return html`
        <div
            style=${css`
                box-shadow: inset 0 0 0 1px black;
                box-sizing: border-box;
                height: ${rect.height * 100}%;
                left: ${rect.x * 100}%;
                pointer-events: none;
                position: absolute;
                top: ${rect.y * 100}%;
                width: ${rect.width * 100}%;
            `}
        >
            <div
                style=${css`
                    bottom: 0;
                    left: 0;
                    position: absolute;
                    transform: scale(${gaugeScale});
                    transform-origin: bottom left;
                `}
            >
                ${renderGauges(player)}
            </div>
            ${renderCoordinates(player.vehicleView)}
        </div>
    `;
}

/** Frames drawn over the last second, refreshed once a second so it stays readable. */
function renderFps(fps: number) {
    return html`
        <div
            style=${css`
                color: white;
                font-family: monospace;
                font-size: 12px;
                left: 16px;
                pointer-events: none;
                position: absolute;
                text-shadow: 0 0 4px black;
                top: 40px;
            `}
        >
            ${fps} fps
        </div>
    `;
}

/**
 * Draws a frame-rate counter, and in each player's part of the screen their speedometer and
 * tachometer with brake, gas, and steering indicators.
 */
export function createCityHudMod() {
    /** Mutated each frame rather than rebuilt, since it updates on every render. */
    const frameRate = {
        elapsedMs: 0,
        fps: 0,
        frames: 0,
    };

    return defineAnthaMod<CityState>({
        modName: 'city-hud',
        execute({msSinceLastExecute, state}) {
            frameRate.frames++;
            frameRate.elapsedMs += msSinceLastExecute;

            if (frameRate.elapsedMs >= 1000) {
                frameRate.fps = Math.round((frameRate.frames * 1000) / frameRate.elapsedMs);
                frameRate.frames = 0;
                frameRate.elapsedMs = 0;
            }

            if (!state.players) {
                return;
            }

            const playerScreens = getPlayerScreens(state);

            return html`
                ${playerScreens.map(({player, rect}) => {
                    return renderPlayerHud({
                        player,
                        rect,
                    });
                })}
                ${renderFps(frameRate.fps)}
                ${playerScreens.length
                    ? nothing
                    : html`
                          <${ControlsTable}></${ControlsTable}>
                      `}
            `;
        },
    });
}
