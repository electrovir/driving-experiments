import {type DesktopMainProcessModule} from '@antha/desktop';
import {app} from 'electron';

/** Turns on WebGPU over Vulkan for Chromium on Linux, which is the platform the Steam Deck runs. */
if (process.platform === 'linux') {
    app.commandLine.appendSwitch('enable-unsafe-webgpu');
    app.commandLine.appendSwitch('enable-features', 'Vulkan,WebGPU');
}

export default {} satisfies DesktopMainProcessModule;
