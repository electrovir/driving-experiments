import {defineAnthaMod} from '@antha/engine';
import {createArray, getEnumValues, mapObjectValues} from '@augment-vir/common';
import {convertDuration, type AnyDuration} from 'date-vir';
import {type CityState} from './city-state.js';
import {isCityPaused} from './pause-menu.mod.js';
import {getJoinedPlayers} from './player-join.js';
import {
    EngineRecording,
    engineVoices,
    getEngineTargets,
    getScreechTargets,
    getSoundEvents,
    getWindTargets,
    oneShotRecipes,
    OneShotSound,
    type OneShotEvent,
    type SoundSnapshot,
} from './sound-targets.js';
import {type VehicleView} from './vehicle-view.js';

/**
 * Gains and frequencies ramp toward each new target with this time constant, so per-frame jumps
 * don't click.
 */
const smoothing = {
    seconds: 0.04,
} as const satisfies AnyDuration;
/**
 * Engine loudness dips to this fraction at the start of a gear shift and recovers over
 * `shiftDipDuration`.
 */
const shiftDipFloor = 0.45;
const shiftDipDuration = {
    seconds: 0.15,
} as const satisfies AnyDuration;
/** One-shot envelopes rise over this long so they don't click on. */
const oneShotAttack = {
    seconds: 0.005,
} as const satisfies AnyDuration;
/** RVP's own skid recording. */
const screechRecordingUrl = new URL('audio/tire-screech.mp3', import.meta.url);
/** RVP's engine recordings, each a steady run at one speed that playback rate bends. */
const engineRecordingUrls: Readonly<Record<EngineRecording, URL>> = {
    [EngineRecording.Gas]: new URL('audio/engine.mp3', import.meta.url),
};

type LoopTrims = {
    /** Skipped at the recording's start. */
    start: AnyDuration;
    /** Skipped at the recording's end. */
    end: AnyDuration;
    /** The loop's end blends into its start over this long, so the seam isn't heard. */
    crossfade: AnyDuration;
};

/** The screech recordings fade in and out at their ends, so the loop skips those. */
const screechTrims: Readonly<LoopTrims> = {
    crossfade: {
        milliseconds: 300,
    },
    end: {
        milliseconds: 500,
    },
    start: {
        milliseconds: 600,
    },
};
/** The engine recordings are steady throughout; the trims only skip the mp3 encoder's padding. */
const engineTrims: Readonly<LoopTrims> = {
    crossfade: {
        milliseconds: 150,
    },
    end: {
        milliseconds: 50,
    },
    start: {
        milliseconds: 50,
    },
};
/**
 * How fast the screech swells in, fades out, and follows slip in pitch. RVP eases both much slower
 * than the engine, which keeps a twitchy slip value from making the screech stutter.
 */
const screechRise = {
    seconds: 0.25,
} as const satisfies AnyDuration;
const screechFall = {
    seconds: 0.1,
} as const satisfies AnyDuration;
const screechPitch = {
    seconds: 0.5,
} as const satisfies AnyDuration;
/** The floor an exponential ramp decays to, since it can't reach 0. */
const silentGain = 0.0001;

type RecordingLoop = {
    gain: GainNode;
    /** Set once the recording has loaded. */
    source: AudioBufferSourceNode | undefined;
};

type CarSound = {
    context: AudioContext;
    noise: AudioBuffer;
    /** Where every sound ends up, so one volume knob exists. */
    master: GainNode;
    /** Sits after every engine voice to duck the engine during a shift. */
    engineDip: GainNode;
    /** Sits before the shift dip to dull the engine off throttle. */
    engineFilter: BiquadFilterNode;
    engineLoops: Readonly<Record<EngineRecording, RecordingLoop>>;
    screechLoop: RecordingLoop;
    windGain: GainNode;
    windFilter: BiquadFilterNode;
    boostGain: GainNode;
};

function createNoiseBuffer(context: Readonly<AudioContext>) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    buffer.copyToChannel(
        // eslint-disable-next-line sonarjs/pseudo-random
        Float32Array.from(createArray(buffer.length, () => Math.random() * 2 - 1)),
        0,
    );

    return buffer;
}

function startLoopingNoise({
    context,
    noise,
    destination,
}: Readonly<{
    context: AudioContext;
    noise: AudioBuffer;
    destination: AudioNode;
}>) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(destination);
    source.start();
}

function toSampleCount(context: Readonly<AudioContext>, duration: Readonly<AnyDuration>) {
    return Math.round(
        convertDuration(duration, {
            seconds: true,
        }).seconds * context.sampleRate,
    );
}

/**
 * The recording's steady middle, with its last moments blended into its first, so it loops forever
 * without a dip or a click.
 */
function createSeamlessLoop({
    context,
    recording,
    trims,
}: Readonly<{
    context: AudioContext;
    recording: AudioBuffer;
    trims: Readonly<LoopTrims>;
}>) {
    const samples = recording.getChannelData(0);
    const start = toSampleCount(context, trims.start);
    const end = recording.length - toSampleCount(context, trims.end);
    const crossfade = toSampleCount(context, trims.crossfade);
    const loop = context.createBuffer(1, end - start - crossfade, context.sampleRate);
    loop.copyToChannel(
        Float32Array.from(
            createArray(loop.length, (index) => {
                const sample = samples[start + index] ?? 0;
                if (index >= crossfade) {
                    return sample;
                }
                const blend = index / crossfade;
                /** Equal-power, since the two ends aren't the same waveform. */
                return (
                    sample * Math.sqrt(blend) +
                    (samples[end - crossfade + index] ?? 0) * Math.sqrt(1 - blend)
                );
            }),
        ),
        0,
    );

    return loop;
}

function createRecordingLoop({
    context,
    destination,
}: Readonly<{
    context: AudioContext;
    destination: AudioNode;
}>): RecordingLoop {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(destination);

    return {
        gain,
        source: undefined,
    };
}

/** Fetches a recording and starts it looping, silent until its gain is raised. */
async function startRecordingLoop({
    context,
    loop,
    trims,
    url,
}: Readonly<{
    context: AudioContext;
    loop: RecordingLoop;
    trims: Readonly<LoopTrims>;
    url: URL;
}>) {
    const response = await fetch(url);
    const recording = await context.decodeAudioData(await response.arrayBuffer());
    const source = context.createBufferSource();
    source.buffer = createSeamlessLoop({
        context,
        recording,
        trims,
    });
    source.loop = true;
    source.connect(loop.gain);
    source.start();
    loop.source = source;
}

/** A recording that fails to load leaves its loop silent; the rest still plays. */
async function startRecordingLoops(sound: Readonly<CarSound>) {
    await Promise.allSettled([
        startRecordingLoop({
            context: sound.context,
            loop: sound.screechLoop,
            trims: screechTrims,
            url: screechRecordingUrl,
        }),
        ...getEnumValues(EngineRecording).map(async (recording) => {
            await startRecordingLoop({
                context: sound.context,
                loop: sound.engineLoops[recording],
                trims: engineTrims,
                url: engineRecordingUrls[recording],
            });
        }),
    ]);
}

function createCarSound() {
    const context = new AudioContext();
    const noise = createNoiseBuffer(context);
    const master = context.createGain();
    master.gain.value = 0.3;
    master.connect(context.destination);

    const engineDip = context.createGain();
    engineDip.connect(master);
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.connect(engineDip);

    const screechLoop = createRecordingLoop({
        context,
        destination: master,
    });
    const engineLoops = mapObjectValues(engineRecordingUrls, () => {
        return createRecordingLoop({
            context,
            destination: engineFilter,
        });
    });

    const windGain = context.createGain();
    windGain.gain.value = 0;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.connect(windGain).connect(master);
    startLoopingNoise({
        context,
        destination: windFilter,
        noise,
    });

    const boostGain = context.createGain();
    boostGain.gain.value = 0;
    const boostFilter = context.createBiquadFilter();
    boostFilter.type = 'lowpass';
    boostFilter.frequency.value = 900;
    boostFilter.connect(boostGain).connect(master);
    startLoopingNoise({
        context,
        destination: boostFilter,
        noise,
    });

    return {
        boostGain,
        context,
        engineDip,
        engineFilter,
        engineLoops,
        master,
        noise,
        screechLoop,
        windFilter,
        windGain,
    };
}

function playOneShot({
    sound,
    event,
}: Readonly<{
    sound: CarSound;
    event: Readonly<OneShotEvent>;
}>) {
    if (!event.volume) {
        return;
    }
    const {context} = sound;
    const now = context.currentTime;
    const recipe = oneShotRecipes[event.sound];

    function shapeEnvelope(peakGain: number, duration: AnyDuration) {
        const gain = context.createGain();
        const durationSeconds = convertDuration(duration, {
            seconds: true,
        }).seconds;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(peakGain * event.volume, now + oneShotAttack.seconds);
        gain.gain.exponentialRampToValueAtTime(silentGain, now + durationSeconds);
        gain.connect(sound.master);

        return {
            durationSeconds,
            gain,
        };
    }

    if (recipe.noise) {
        const envelope = shapeEnvelope(recipe.noise.peakGain, recipe.noise.duration);
        const filter = context.createBiquadFilter();
        filter.type = recipe.noise.filterType;
        filter.Q.value = recipe.noise.q;
        filter.frequency.setValueAtTime(recipe.noise.startHz, now);
        filter.frequency.exponentialRampToValueAtTime(
            recipe.noise.endHz,
            now + envelope.durationSeconds,
        );
        const source = context.createBufferSource();
        source.buffer = sound.noise;
        source.connect(filter).connect(envelope.gain);
        source.start(now);
        source.stop(now + envelope.durationSeconds);
    }
    if (recipe.tone) {
        const envelope = shapeEnvelope(recipe.tone.peakGain, recipe.tone.duration);
        const oscillator = context.createOscillator();
        oscillator.type = recipe.tone.type;
        oscillator.frequency.setValueAtTime(recipe.tone.startHz, now);
        oscillator.frequency.exponentialRampToValueAtTime(
            recipe.tone.endHz,
            now + envelope.durationSeconds,
        );
        oscillator.connect(envelope.gain);
        oscillator.start(now);
        oscillator.stop(now + envelope.durationSeconds);
    }
}

/** One player's car sound, each in its own audio context so leaving closes only theirs. */
type PlayerSound = {
    sound: CarSound;
    previous: SoundSnapshot | undefined;
};

function playCarSound({
    playerSound,
    view,
}: Readonly<{
    playerSound: PlayerSound;
    view: VehicleView;
}>) {
    const now = playerSound.sound.context.currentTime;
    const engine = getEngineTargets({
        timeSeconds: now,
        view,
    });

    playerSound.sound.engineFilter.frequency.setTargetAtTime(
        engine.filterFrequency,
        now,
        smoothing.seconds,
    );
    const engineLoop = playerSound.sound.engineLoops[engineVoices[view.preset].recording];
    engineLoop.source?.playbackRate.setTargetAtTime(engine.playbackRate, now, smoothing.seconds);
    engineLoop.gain.gain.setTargetAtTime(engine.gain, now, smoothing.seconds);

    const screech = getScreechTargets({
        view,
    });
    const screechGain = playerSound.sound.screechLoop.gain.gain;
    const screechTarget = screech.gain * 0.8;
    screechGain.setTargetAtTime(
        screechTarget,
        now,
        screechTarget > screechGain.value ? screechRise.seconds : screechFall.seconds,
    );
    if (screech.gain) {
        playerSound.sound.screechLoop.source?.playbackRate.setTargetAtTime(
            screech.playbackRate,
            now,
            screechPitch.seconds,
        );
    }

    const wind = getWindTargets({
        view,
    });
    playerSound.sound.windFilter.frequency.setTargetAtTime(
        wind.filterFrequency,
        now,
        smoothing.seconds,
    );
    playerSound.sound.windGain.gain.setTargetAtTime(wind.gain, now, smoothing.seconds);

    playerSound.sound.boostGain.gain.setTargetAtTime(
        view.boost.isBoosting ? 0.35 : 0,
        now,
        smoothing.seconds,
    );

    const events = getSoundEvents({
        previous: playerSound.previous,
        view,
    });
    playerSound.previous = events.snapshot;
    events.oneShots.forEach((event) => {
        playOneShot({
            event,
            sound: playerSound.sound,
        });
    });
    if (events.oneShots.some((event) => event.sound === OneShotSound.ShiftBlip)) {
        playerSound.sound.engineDip.gain.cancelScheduledValues(now);
        playerSound.sound.engineDip.gain.setValueAtTime(shiftDipFloor, now);
        playerSound.sound.engineDip.gain.linearRampToValueAtTime(1, now + shiftDipDuration.seconds);
    }
}

/**
 * Plays each player's car sound from their own `vehicleView`: RVP's engine recording bent in pitch,
 * shift blips, tire screech, boost, crashes, and wind.
 */
export function createCitySoundMod() {
    const playerSounds = new Map<number, PlayerSound>();

    async function removePlayerSound(playerPosition: number) {
        const playerSound = playerSounds.get(playerPosition);

        playerSounds.delete(playerPosition);
        await playerSound?.sound.context.close();
    }

    return defineAnthaMod<CityState>({
        modName: 'city-sound',
        async cleanup() {
            await Promise.all([...playerSounds.keys()].map(removePlayerSound));
        },
        async execute({state}) {
            const {players} = state;

            if (!players) {
                return;
            }

            await Promise.all(
                [...playerSounds.keys()]
                    .filter((playerPosition) => !players[playerPosition])
                    .map(removePlayerSound),
            );

            /**
             * The audio mod's context runs once the browser allows audio: at once in the desktop
             * app, otherwise after a click or key press.
             */
            if (state.audioPlayer?.audioContext.state !== 'running') {
                return;
            }

            getJoinedPlayers(state).forEach(({player, playerPosition}) => {
                const existingSound = playerSounds.get(playerPosition);
                const playerSound = existingSound ?? {
                    previous: undefined,
                    sound: createCarSound(),
                };

                if (!existingSound) {
                    playerSounds.set(playerPosition, playerSound);
                    void startRecordingLoops(playerSound.sound);
                }

                if (isCityPaused(state)) {
                    if (playerSound.sound.context.state === 'running') {
                        void playerSound.sound.context.suspend();
                    }
                    return;
                } else if (playerSound.sound.context.state === 'suspended') {
                    void playerSound.sound.context.resume();
                }

                playCarSound({
                    playerSound,
                    view: player.vehicleView,
                });
            });
        },
    });
}
