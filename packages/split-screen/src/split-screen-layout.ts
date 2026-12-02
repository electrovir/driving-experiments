import {createArray} from '@augment-vir/common';
import {type CityState} from './city-state.js';
import {getJoinedPlayers} from './player-join.js';

/** A part of the screen, as fractions of the whole screen's width and height. */
export type ScreenRect = {
    x: number;
    y: number;
    width: number;
    height: number;
};

const fullScreen: ScreenRect = {
    height: 1,
    width: 1,
    x: 0,
    y: 0,
};

/**
 * Each player's part of the screen, ordered by player position. Two players stack top and bottom,
 * so each keeps the full width to see down the road. A third player's arrival gives the first
 * player the whole top half and splits the bottom half between the other two.
 */
export function getSplitScreenRects(playerCount: number) {
    if (playerCount <= 1) {
        return [
            fullScreen,
        ];
    }

    const topRowCount = playerCount >= 4 ? 2 : 1;
    const bottomRowCount = playerCount - topRowCount;

    return [
        ...splitRow({
            count: topRowCount,
            y: 0,
        }),
        ...splitRow({
            count: bottomRowCount,
            y: 0.5,
        }),
    ];
}

/** Every joined player with their part of the screen, ordered by player position. */
export function getPlayerScreens(state: Readonly<Pick<Partial<CityState>, 'players'>>) {
    const joinedPlayers = getJoinedPlayers(state);
    const rects = getSplitScreenRects(joinedPlayers.length);

    return joinedPlayers.flatMap((joinedPlayer, index) => {
        const rect = rects[index];

        return rect
            ? [
                  {
                      ...joinedPlayer,
                      rect,
                  },
              ]
            : [];
    });
}

function splitRow({count, y}: Readonly<{count: number; y: number}>) {
    return createArray(count, (index): ScreenRect => {
        return {
            height: 0.5,
            width: 1 / count,
            x: index / count,
            y,
        };
    });
}
