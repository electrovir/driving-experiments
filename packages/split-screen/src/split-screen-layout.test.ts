import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {createMockPlayer} from './city-player.mock.js';
import {getPlayerScreens, getSplitScreenRects} from './split-screen-layout.js';

describe(getSplitScreenRects.name, () => {
    it('gives the first of three players the whole top half', () => {
        assert.deepEquals(getSplitScreenRects(3), [
            {
                height: 0.5,
                width: 1,
                x: 0,
                y: 0,
            },
            {
                height: 0.5,
                width: 0.5,
                x: 0,
                y: 0.5,
            },
            {
                height: 0.5,
                width: 0.5,
                x: 0.5,
                y: 0.5,
            },
        ]);
    });

    it('splits four players into quadrants', () => {
        assert.deepEquals(getSplitScreenRects(4), [
            {
                height: 0.5,
                width: 0.5,
                x: 0,
                y: 0,
            },
            {
                height: 0.5,
                width: 0.5,
                x: 0.5,
                y: 0,
            },
            {
                height: 0.5,
                width: 0.5,
                x: 0,
                y: 0.5,
            },
            {
                height: 0.5,
                width: 0.5,
                x: 0.5,
                y: 0.5,
            },
        ]);
    });

    it('gives one player the whole screen', () => {
        assert.deepEquals(getSplitScreenRects(1), [
            {
                height: 1,
                width: 1,
                x: 0,
                y: 0,
            },
        ]);
    });

    it('stacks two players top and bottom at full width', () => {
        assert.deepEquals(getSplitScreenRects(2), [
            {
                height: 0.5,
                width: 1,
                x: 0,
                y: 0,
            },
            {
                height: 0.5,
                width: 1,
                x: 0,
                y: 0.5,
            },
        ]);
    });
});

describe(getPlayerScreens.name, () => {
    it('gives each player the rect at their place in position order', () => {
        assert.deepEquals(
            getPlayerScreens({
                players: {
                    [4]: createMockPlayer(4),
                    [2]: createMockPlayer(2),
                },
            }).map(({playerPosition, rect}) => {
                return {
                    playerPosition,
                    rect,
                };
            }),
            [
                {
                    playerPosition: 2,
                    rect: {
                        height: 0.5,
                        width: 1,
                        x: 0,
                        y: 0,
                    },
                },
                {
                    playerPosition: 4,
                    rect: {
                        height: 0.5,
                        width: 1,
                        x: 0,
                        y: 0.5,
                    },
                },
            ],
        );
    });
});
