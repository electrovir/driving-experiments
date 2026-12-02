import {type Vector3} from './physics/vector.js';

/** Two numbers as half floats, in the bits of one float, the first in the low half. */
export function packHalves({low, high}: Readonly<{low: number; high: number}>) {
    return (
        new Float32Array(
            new Float16Array([
                low,
                high,
            ]).buffer,
        )[0] ?? 0
    );
}

/** Ten bits for each cell count, in the bits of one float. */
export function packCellCounts({x, y, z}: Readonly<Vector3>) {
    return (
        new Float32Array(
            new Uint32Array([
                x | (y << 10) | (z << 20),
            ]).buffer,
        )[0] ?? 0
    );
}
