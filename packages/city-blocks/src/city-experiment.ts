import {type DrivingExperiment} from '@evir/driving-core';
import {createUtcFullDate} from 'date-vir';

export const cityBlocksExperiment: DrivingExperiment = {
    experimentName: 'City Blocks',
    pathId: 'city-blocks',
    startDate: createUtcFullDate('2026-11-20T00:00:00.000Z'),
    async loadElement() {
        return (await import('./city.element.js')).CityBlocksGame;
    },
};
