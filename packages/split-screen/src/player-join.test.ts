import {InputDeviceKey} from '@antha/input';
import {assert} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {createMockPlayer} from './city-player.mock.js';
import {
    getClaimedPositions,
    getJoinedPlayers,
    maxPlayerCount,
    planPlayerChanges,
} from './player-join.js';

describe(getClaimedPositions.name, () => {
    it('counts a keyboard player once even though the mouse shares their position', () => {
        assert.deepEquals(
            getClaimedPositions({
                devicePlayerMap: {
                    [2]: 1,
                    [0]: 3,
                    [InputDeviceKey.Keyboard]: 2,
                    [InputDeviceKey.Mouse]: 2,
                },
            }),
            [
                1,
                2,
                3,
            ],
        );
    });
    it('gives no positions before anyone joins', () => {
        assert.deepEquals(getClaimedPositions({}), []);
    });
});

describe(getJoinedPlayers.name, () => {
    it('pairs each player with its numeric position, lowest first', () => {
        const players = {
            [3]: createMockPlayer(3),
            [1]: createMockPlayer(1),
        };

        assert.deepEquals(
            getJoinedPlayers({
                players,
            }),
            [
                {
                    player: players[1],
                    playerPosition: 1,
                },
                {
                    player: players[3],
                    playerPosition: 3,
                },
            ],
        );
    });
    it('gives nothing before anyone joins', () => {
        assert.deepEquals(getJoinedPlayers({}), []);
    });
});

describe(planPlayerChanges.name, () => {
    it('adds claimed positions that have no player and removes players whose position is gone', () => {
        assert.deepEquals(
            planPlayerChanges({
                claimedPositions: [
                    1,
                    3,
                ],
                joinedPositions: [
                    1,
                    2,
                ],
            }),
            {
                joining: [
                    3,
                ],
                leaving: [
                    2,
                ],
                overflow: [],
            },
        );
    });
    it('turns away devices past the player limit', () => {
        const fittingPositions = createArray(maxPlayerCount, (index) => index + 1);
        const claimedPositions = [
            ...fittingPositions,
            maxPlayerCount + 1,
        ];

        assert.deepEquals(
            planPlayerChanges({
                claimedPositions,
                joinedPositions: [],
            }),
            {
                joining: fittingPositions,
                leaving: [],
                overflow: [
                    maxPlayerCount + 1,
                ],
            },
        );
    });
});
