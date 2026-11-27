import {defineAnthaMod} from '@antha/engine';
import {actOnBinding} from '@antha/input';
import {LocalPlayerPosition} from '@antha/util';
import {getEnumValues} from '@augment-vir/common';
import {
    getKeyboardSteerBinding,
    getPhysicsStepSeconds,
    readCarControls,
} from '@evir/driving-common';
import {ShiftDirection, shiftGear, toggleAutomatic, type DrivetrainState} from './drivetrain.js';
import {GearBinding} from './gear-binding.js';
import {type TiresAndGearsState} from './tires-and-gears-state.js';
import {getBodyLean, stepVehicle} from './vehicle.js';

const gearActions: Readonly<
    Record<
        GearBinding,
        (params: Readonly<{drivetrain: DrivetrainState; forwardSpeed: number}>) => DrivetrainState
    >
> = {
    [GearBinding.ShiftUp]({drivetrain, forwardSpeed}) {
        return shiftGear({
            direction: ShiftDirection.Up,
            drivetrain,
            forwardSpeed,
        });
    },
    [GearBinding.ShiftDown]({drivetrain, forwardSpeed}) {
        return shiftGear({
            direction: ShiftDirection.Down,
            drivetrain,
            forwardSpeed,
        });
    },
    [GearBinding.ToggleAutomatic]({drivetrain}) {
        return toggleAutomatic(drivetrain);
    },
};

/** Turns player one's inputs into car controls and gear changes, then moves the car. */
export function createDriveMod() {
    return defineAnthaMod<TiresAndGearsState>({
        modName: 'tires-and-gears-drive',
        execute({msSinceLastExecute, state}) {
            if (!state.car) {
                return;
            }

            const activeBindings = state.activeBindings?.[LocalPlayerPosition.One];
            const car = state.car;

            const controls = readCarControls(activeBindings);

            state.carControls = {
                ...controls,
                /**
                 * A stick's whole throw stands in for a steering wheel's full turn, so small stick
                 * movements get finer steering.
                 */
                steer: getKeyboardSteerBinding({
                    activeBindings,
                    steer: controls.steer,
                })
                    ? controls.steer
                    : Math.sign(controls.steer) * controls.steer ** 2,
            };
            state.car = stepVehicle({
                controls: state.carControls,
                dtSeconds: getPhysicsStepSeconds(msSinceLastExecute),
                vehicle: {
                    ...car,
                    drivetrain: getEnumValues(GearBinding).reduce((drivetrain, binding) => {
                        return actOnBinding({
                            activeBinding: activeBindings?.[binding],
                        })
                            ? gearActions[binding]({
                                  drivetrain,
                                  forwardSpeed: car.speed,
                              })
                            : drivetrain;
                    }, car.drivetrain),
                },
            });
            state.carBodyLean = getBodyLean(state.car);
        },
    });
}
