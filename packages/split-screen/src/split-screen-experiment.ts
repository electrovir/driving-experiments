import {type DrivingExperiment} from '@evir/driving-core';
import {createUtcFullDate} from 'date-vir';

export const splitScreenExperiment: DrivingExperiment = {
    experimentName: 'Split Screen',
    pathId: 'split-screen',
    startDate: createUtcFullDate('2026-11-28T00:00:00.000Z'),
    async loadElement() {
        return (await import('./split-screen.element.js')).SplitScreenGame;
    },
};
