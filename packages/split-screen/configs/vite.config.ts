import {defineConfig} from '@virmator/frontend/configs/vite.config.base.js';
import {resolve} from 'node:path';

export default defineConfig(
    {
        forGitHubPages: true,
        packageDirPath: resolve(import.meta.dirname, '..'),
    },
    (baseConfig) => {
        return {
            ...baseConfig,
            build: {
                ...baseConfig.build,
                /** `dist` holds this package's compiled TypeScript, which a web build would wipe. */
                outDir: resolve(import.meta.dirname, '..', 'dist-web'),
            },
        };
    },
);
