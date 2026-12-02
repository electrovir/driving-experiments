// cspell:words bitangent colditz deussen fract luft unorm unsharp
import {type PartialWithUndefined} from '@augment-vir/common';
import {
    FullscreenPass,
    PostEffect,
    type Camera3D,
    type EffectFragment,
    type EffectIO,
    type PostEffectOptions,
    type RenderGraph,
    type SceneOutput,
    type ShaderBit,
} from '@pixi/3d';
import {UniformGroup} from 'pixi.js';

/**
 * Each pixel's share that is the car. The depth shadow needs it, and the car's materials write it
 * through {@link carMaskBit}.
 */
export const carMaskOutput: SceneOutput = {
    format: 'r8unorm',
    name: 'carMask',
};

/** Give every material on the car this bit, so the depth shadow can tell the car's pixels apart. */
export const carMaskBit: ShaderBit = {
    gl: {
        fragment: {
            end: 'outputs.carMask = 1.0;',
        },
    },
    gpu: {
        fragment: {
            end: 'outputs.carMask = 1.0;',
        },
    },
    name: 'carMaskOutput',
    outputs: {
        carMask: 'f32',
    },
};

/**
 * A surface counts as flat (floor or roof) when the squared cosine of the angle between its normal
 * and straight up is above this.
 */
const flatSurfaceCosineSquared = 0.49;
/**
 * Variance of the vertical blur's distance weight, as a fraction of the squared distance of the
 * pixel being blurred.
 */
const relativeGapVariance = 0.01;
/** Converts a natural exponent to the base-2 exponent `exp2` takes. */
const log2OfE = 1.442695;
/**
 * Most taps on each side of the center in each blur direction. A blur takes one tap per pixel it
 * spans, up to this. A wider blur reads a copy of its input at half the size instead, whose pixels
 * each average two of the input's on each side, so it covers the same reach with half the taps.
 * Sparser taps skip pixels, so each building edge they jump over adds a step to the blur, which
 * shows as vertical stripes on far walls.
 */
const maxBlurTaps = 20;
/**
 * Most blur reach, as a fraction of the screen's height, so the reach doesn't blow up for surfaces
 * right in front of the camera.
 */
const maxBlurRadius = 0.1;
/**
 * The blur's reach at a surface `z` meters away, as a fraction of the screen's height: the screen
 * size of the effect's world-space radius at that distance. A fixed screen size would cover meters
 * of a far wall but only centimeters of a near one, turning the shadow into a hard line up close.
 * WebGPU gets `uFxClip.w` negated, which would make the reach negative and collapse the blur to one
 * tap a side: a flat band with a hard end instead of a fade.
 */
const blurRadiusGpu = `
fn blurRadius(z: f32) -> f32 {
  return min(abs(fx.uShadow.x * fxh.uFxClip.w) / (2.0 * z), ${maxBlurRadius});
}
fn isWideBlur(radius: f32) -> bool {
  return radius / texel().y > ${maxBlurTaps}.0;
}`;
const blurRadiusGl = `
float blurRadius(float z) {
  return min(uShadow.x * uFxClip.w / (2.0 * z), ${maxBlurRadius});
}
bool isWideBlur(float radius) {
  return radius / texel().y > ${maxBlurTaps}.0;
}`;

/**
 * `worldAt` turns a screen point and its distance into a world position, and `viewAt` into a
 * position relative to the camera. `uprightShare` is 1 for a wall and 0 for a floor or roof, from
 * the surface's slope across neighboring pixels. It finds that slope relative to the camera and
 * turns only its height into the world, which holds because the camera's world matrix only rotates
 * and moves, never scales.
 */
const surfaceHelperGpu = `
fn worldAt(uv: vec2<f32>, z: f32) -> vec3<f32> {
  let ndc = uv * 2.0 - 1.0;
  let position = vec4<f32>(ndc.x * z / fxh.uFxClip.z, ndc.y * z / fxh.uFxClip.w, -z, 1.0);
  return vec3<f32>(dot(position, fx.uWorldX), dot(position, fx.uWorldY), dot(position, fx.uWorldZ));
}
fn viewAt(uv: vec2<f32>, z: f32) -> vec3<f32> {
  let ndc = uv * 2.0 - 1.0;
  return vec3<f32>(ndc.x * z / fxh.uFxClip.z, ndc.y * z / fxh.uFxClip.w, -z);
}
fn uprightShare(uv: vec2<f32>, z: f32) -> f32 {
  let center = viewAt(uv, z);
  let rightUv = uv + vec2<f32>(texel().x, 0.0);
  let belowUv = uv + vec2<f32>(0.0, texel().y);
  let normal = cross(viewAt(rightUv, linearDepth(sampleDepth(rightUv))) - center, viewAt(belowUv, linearDepth(sampleDepth(belowUv))) - center);
  let up = dot(fx.uWorldY.xyz, normal);
  return select(1.0, 0.0, up * up > ${flatSurfaceCosineSquared} * dot(normal, normal));
}`;
const surfaceHelperGl = `
vec3 worldAt(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  vec4 position = vec4(ndc.x * z / uFxClip.z, ndc.y * z / uFxClip.w, -z, 1.0);
  return vec3(dot(position, uWorldX), dot(position, uWorldY), dot(position, uWorldZ));
}
vec3 viewAt(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3(ndc.x * z / uFxClip.z, ndc.y * z / uFxClip.w, -z);
}
float uprightShare(vec2 uv, float z) {
  vec3 center = viewAt(uv, z);
  vec2 rightUv = uv + vec2(texel().x, 0.0);
  vec2 belowUv = uv + vec2(0.0, texel().y);
  vec3 normal = cross(viewAt(rightUv, linearDepth(sampleDepth(rightUv))) - center, viewAt(belowUv, linearDepth(sampleDepth(belowUv))) - center);
  float up = dot(uWorldY.xyz, normal);
  return up * up > ${flatSurfaceCosineSquared} * dot(normal, normal) ? 0.0 : 1.0;
}`;

/**
 * What each of the horizontal blur's taps needs from a pixel: red is the distance, green whether
 * the pixel is building, not ground, sky, or car, blue whether it isn't the car, and alpha whether
 * it's an upright face that isn't the car. One read per tap instead of a depth read, a car mask
 * read, and the math between them keeps the blur from halving the frame rate when a wall fills the
 * screen.
 */
const tapSourceFragment: EffectFragment = {
    gpu: `${surfaceHelperGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let d = sampleDepth(uv);
  let z = linearDepth(d);
  let isCar = sampleColor(uv).r;
  if (d >= 1.0) { return vec4<f32>(z, 0.0, 1.0 - isCar, 0.0); }
  let world = worldAt(uv, z);
  let isAboveGround = select(0.0, 1.0, world.y > fx.uShadow.w);
  return vec4<f32>(z, isAboveGround * (1.0 - isCar), 1.0 - isCar, uprightShare(uv, z) * (1.0 - isCar));
}
`,
    gl: `${surfaceHelperGl}
vec4 effect(vec2 uv) {
  float d = sampleDepth(uv);
  float z = linearDepth(d);
  float isCar = sampleColor(uv).r;
  if (d >= 1.0) { return vec4(z, 0.0, 1.0 - isCar, 0.0); }
  vec3 world = worldAt(uv, z);
  float isAboveGround = world.y > uShadow.w ? 1.0 : 0.0;
  return vec4(z, isAboveGround * (1.0 - isCar), 1.0 - isCar, uprightShare(uv, z) * (1.0 - isCar));
}
`,
};

/**
 * Reads the pixel at `coord` (in pixels), held inside the part of `source` the effect's input
 * occupies.
 */
const fetchClampedGpu = `
fn fetchClamped(source: texture_2d<f32>, clampRect: vec4<f32>, coord: vec2<f32>) -> vec4<f32> {
  let size = vec2<f32>(textureDimensions(source, 0));
  return textureLoad(source, vec2<i32>(clamp(coord, clampRect.xy * size, clampRect.zw * size)), 0);
}`;
const fetchClampedGl = `
vec4 fetchClamped(sampler2D source, vec4 clampRect, vec2 coord) {
  vec2 size = vec2(textureSize(source, 0));
  return texelFetch(source, ivec2(clamp(coord, clampRect.xy * size, clampRect.zw * size)), 0);
}`;

/**
 * The horizontal blur, plus whether its center pixel is upright for the vertical blur. Each
 * building tap within the building reach of the center pixel adds how much nearer it is, negative
 * when farther, so the two sides of a slanted wall cancel instead of the wall shadowing itself. The
 * ground and sky add nothing. A tap on the car is dropped along with its mirror tap on the other
 * side: counting it as nothing leaves the wall beside the car only its farther side's taps, which
 * lightens a car-shaped box of wall. Whether the center pixel is upright is 0 on the car, so the
 * vertical blur skips the car's rows too. Blue carries the car mask on to the vertical blur, and
 * alpha the center pixel's distance, so the vertical blur's taps need no depth reads.
 *
 * The vertical blur weights each row by whether it's upright, and samples between two rows, so a
 * pixel's blur only matters when it or a row next to it is upright. Every other pixel skips it.
 */
const blurXFragment: EffectFragment = {
    gpu: `${blurRadiusGpu}${fetchClampedGpu}
fn blurAcross(source: texture_2d<f32>, clampRect: vec4<f32>, uv: vec2<f32>, radius: f32, center: f32) -> vec2<f32> {
  let size = vec2<f32>(textureDimensions(source, 0));
  let coord = uv * (clampRect.xy + clampRect.zw) * size;
  let reach = radius * texel().x / texel().y * (clampRect.x + clampRect.z) * size.x;
  let taps = clamp(ceil(reach), 1.0, ${maxBlurTaps}.0);
  let count = i32(taps);
  let stride = reach / taps;
  let sigma = taps / 2.0;
  let farGap = fx.uReach.x;
  var sum = 0.0;
  var weight = 0.0;
  var w = 1.0;
  var ratio = exp(-1.0 / (2.0 * sigma * sigma));
  let ratioStep = ratio * ratio;
  for (var i = 1; i <= count; i = i + 1) {
    w *= ratio;
    ratio *= ratioStep;
    let offset = vec2<f32>(stride * f32(i), 0.0);
    let ahead = fetchClamped(source, clampRect, coord + offset);
    let behind = fetchClamped(source, clampRect, coord - offset);
    let aheadGap = center - ahead.r;
    let behindGap = center - behind.r;
    let aheadNear = 1.0 - smoothstep(farGap * 0.5, farGap, abs(aheadGap));
    let behindNear = 1.0 - smoothstep(farGap * 0.5, farGap, abs(behindGap));
    let pairWeight = w * ahead.b * behind.b;
    sum += (aheadGap * aheadNear * ahead.g + behindGap * behindNear * behind.g) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  return vec2<f32>(sum, weight);
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let size = vec2<f32>(textureDimensions(uTexture, 0));
  let coord = uv * (fxh.uFxInputClamp.xy + fxh.uFxInputClamp.zw) * size;
  let rowStep = vec2<f32>(0.0, texel().y * (fxh.uFxInputClamp.y + fxh.uFxInputClamp.w) * size.y);
  let middle = fetchClamped(uTexture, fxh.uFxInputClamp, coord);
  let center = middle.r;
  let isCar = 1.0 - middle.b;
  if (middle.a == 0.0
    && fetchClamped(uTexture, fxh.uFxInputClamp, coord - rowStep).a == 0.0
    && fetchClamped(uTexture, fxh.uFxInputClamp, coord + rowStep).a == 0.0) {
    return vec4<f32>(0.0, 0.0, isCar, center);
  }
  let radius = blurRadius(center);
  var blur: vec2<f32>;
  if (isWideBlur(radius)) {
    blur = blurAcross(uTexture2, fxh.uFxInput2Clamp, uv, radius, center);
  } else {
    blur = blurAcross(uTexture, fxh.uFxInputClamp, uv, radius, center);
  }
  return vec4<f32>(blur.x / max(blur.y + middle.b, 1e-6), middle.a, isCar, center);
}
`,
    gl: `${blurRadiusGl}${fetchClampedGl}
vec2 blurAcross(sampler2D source, vec4 clampRect, vec2 uv, float radius, float center) {
  vec2 size = vec2(textureSize(source, 0));
  vec2 coord = uv * (clampRect.xy + clampRect.zw) * size;
  float reach = radius * texel().x / texel().y * (clampRect.x + clampRect.z) * size.x;
  float taps = clamp(ceil(reach), 1.0, ${maxBlurTaps}.0);
  int count = int(taps);
  float stride = reach / taps;
  float sigma = taps / 2.0;
  float farGap = uReach.x;
  float sum = 0.0;
  float weight = 0.0;
  float w = 1.0;
  float ratio = exp(-1.0 / (2.0 * sigma * sigma));
  float ratioStep = ratio * ratio;
  for (int i = 1; i <= count; i++) {
    w *= ratio;
    ratio *= ratioStep;
    vec2 offset = vec2(stride * float(i), 0.0);
    vec4 ahead = fetchClamped(source, clampRect, coord + offset);
    vec4 behind = fetchClamped(source, clampRect, coord - offset);
    float aheadGap = center - ahead.r;
    float behindGap = center - behind.r;
    float aheadNear = 1.0 - smoothstep(farGap * 0.5, farGap, abs(aheadGap));
    float behindNear = 1.0 - smoothstep(farGap * 0.5, farGap, abs(behindGap));
    float pairWeight = w * ahead.b * behind.b;
    sum += (aheadGap * aheadNear * ahead.g + behindGap * behindNear * behind.g) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  return vec2(sum, weight);
}
vec4 effect(vec2 uv) {
  vec2 size = vec2(textureSize(uTexture, 0));
  vec2 coord = uv * (uFxInputClamp.xy + uFxInputClamp.zw) * size;
  vec2 rowStep = vec2(0.0, texel().y * (uFxInputClamp.y + uFxInputClamp.w) * size.y);
  vec4 middle = fetchClamped(uTexture, uFxInputClamp, coord);
  float center = middle.r;
  float isCar = 1.0 - middle.b;
  if (middle.a == 0.0
    && fetchClamped(uTexture, uFxInputClamp, coord - rowStep).a == 0.0
    && fetchClamped(uTexture, uFxInputClamp, coord + rowStep).a == 0.0) {
    return vec4(0.0, 0.0, isCar, center);
  }
  float radius = blurRadius(center);
  vec2 blur;
  if (isWideBlur(radius)) {
    blur = blurAcross(uTexture2, uFxInput2Clamp, uv, radius, center);
  } else {
    blur = blurAcross(uTexture, uFxInputClamp, uv, radius, center);
  }
  return vec4(blur.x / max(blur.y + middle.b, 1e-6), middle.a, isCar, center);
}
`,
};

/**
 * The vertical blur of the horizontal result. Each row's gaps were measured from that row's center
 * pixel, so rows at a different distance than this pixel (another surface) are weighted down, and
 * floor rows are skipped. The floor at a wall's foot is about as far as the wall, but it nears the
 * camera row by row, so its smaller gaps would fade the wall's shadow toward the floor. Green is
 * the car mask where the car covers most of the pixel, so the merge can read it.
 */
const blurYFragment: EffectFragment = {
    gpu: `${blurRadiusGpu}${fetchClampedGpu}
fn blurDown(source: texture_2d<f32>, clampRect: vec4<f32>, uv: vec2<f32>, radius: f32, center: f32) -> vec2<f32> {
  let size = vec2<f32>(textureDimensions(source, 0));
  let coord = uv * (clampRect.xy + clampRect.zw) * size;
  let reach = radius * (clampRect.y + clampRect.w) * size.y;
  let taps = clamp(ceil(reach), 1.0, ${maxBlurTaps}.0);
  let count = i32(taps);
  let stride = vec2<f32>(0.0, reach / taps);
  let sigma = taps / 2.0;
  let rowScale = -${log2OfE} / (2.0 * sigma * sigma);
  let gapScale = -0.5 * ${log2OfE} / (${relativeGapVariance} * center * center);
  var sum = 0.0;
  var weight = 0.0;
  var rowExponent = 0.0;
  var rowStep = rowScale;
  for (var i = 1; i <= count; i = i + 1) {
    rowExponent += rowStep;
    rowStep += 2.0 * rowScale;
    let offset = stride * f32(i);
    let ahead = fetchClamped(source, clampRect, coord + offset);
    let behind = fetchClamped(source, clampRect, coord - offset);
    let aheadGap = ahead.a - center;
    let behindGap = behind.a - center;
    let aheadWeight = select(exp2(rowExponent + aheadGap * aheadGap * gapScale) * ahead.g, 0.0, ahead.g == 0.0);
    let behindWeight = select(exp2(rowExponent + behindGap * behindGap * gapScale) * behind.g, 0.0, behind.g == 0.0);
    sum += ahead.r * aheadWeight + behind.r * behindWeight;
    weight += aheadWeight + behindWeight;
  }
  return vec2<f32>(sum, weight);
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let size = vec2<f32>(textureDimensions(uTexture, 0));
  let coord = uv * (fxh.uFxInputClamp.xy + fxh.uFxInputClamp.zw) * size;
  let middle = fetchClamped(uTexture, fxh.uFxInputClamp, coord);
  let center = middle.a;
  let radius = blurRadius(center);
  var blur: vec2<f32>;
  if (isWideBlur(radius)) {
    blur = blurDown(uTexture2, fxh.uFxInput2Clamp, uv, radius, center);
  } else {
    blur = blurDown(uTexture, fxh.uFxInputClamp, uv, radius, center);
  }
  let isCar = middle.b;
  return vec4<f32>((blur.x + middle.r * middle.g) / max(blur.y + middle.g, 1e-6), select(0.0, isCar, isCar > 0.5), 0.0, 1.0);
}
`,
    gl: `${blurRadiusGl}${fetchClampedGl}
vec2 blurDown(sampler2D source, vec4 clampRect, vec2 uv, float radius, float center) {
  vec2 size = vec2(textureSize(source, 0));
  vec2 coord = uv * (clampRect.xy + clampRect.zw) * size;
  float reach = radius * (clampRect.y + clampRect.w) * size.y;
  float taps = clamp(ceil(reach), 1.0, ${maxBlurTaps}.0);
  int count = int(taps);
  vec2 stride = vec2(0.0, reach / taps);
  float sigma = taps / 2.0;
  float rowScale = -${log2OfE} / (2.0 * sigma * sigma);
  float gapScale = -0.5 * ${log2OfE} / (${relativeGapVariance} * center * center);
  float sum = 0.0;
  float weight = 0.0;
  float rowExponent = 0.0;
  float rowStep = rowScale;
  for (int i = 1; i <= count; i++) {
    rowExponent += rowStep;
    rowStep += 2.0 * rowScale;
    vec2 offset = stride * float(i);
    vec4 ahead = fetchClamped(source, clampRect, coord + offset);
    vec4 behind = fetchClamped(source, clampRect, coord - offset);
    float aheadGap = ahead.a - center;
    float behindGap = behind.a - center;
    float aheadWeight = ahead.g == 0.0 ? 0.0 : exp2(rowExponent + aheadGap * aheadGap * gapScale) * ahead.g;
    float behindWeight = behind.g == 0.0 ? 0.0 : exp2(rowExponent + behindGap * behindGap * gapScale) * behind.g;
    sum += ahead.r * aheadWeight + behind.r * behindWeight;
    weight += aheadWeight + behindWeight;
  }
  return vec2(sum, weight);
}
vec4 effect(vec2 uv) {
  vec2 size = vec2(textureSize(uTexture, 0));
  vec2 coord = uv * (uFxInputClamp.xy + uFxInputClamp.zw) * size;
  vec4 middle = fetchClamped(uTexture, uFxInputClamp, coord);
  float center = middle.a;
  float radius = blurRadius(center);
  vec2 blur;
  if (isWideBlur(radius)) {
    blur = blurDown(uTexture2, uFxInput2Clamp, uv, radius, center);
  } else {
    blur = blurDown(uTexture, uFxInputClamp, uv, radius, center);
  }
  float isCar = middle.b;
  return vec4((blur.x + middle.r * middle.g) / max(blur.y + middle.g, 1e-6), isCar > 0.5 ? isCar : 0.0, 0.0, 1.0);
}
`,
};

/**
 * Halves a blur input on each side for a wide blur's taps, averaging each 2x2 block. Distances
 * average over the block's pixels that count toward the blur, since a building's distance averaged
 * with the sky behind it is a distance nothing is at. `coarseTapSourceFragment` shrinks the tap
 * source for the horizontal blur, and `coarseBlurXFragment` the horizontal result for the vertical
 * blur.
 */
const coarseBlockGpu = `${fetchClampedGpu}
fn blockTexel(offset: vec2<f32>, uv: vec2<f32>) -> vec4<f32> {
  let size = vec2<f32>(textureDimensions(uTexture, 0));
  let coord = uv * (fxh.uFxInputClamp.xy + fxh.uFxInputClamp.zw) * size + offset;
  return fetchClamped(uTexture, fxh.uFxInputClamp, coord);
}
fn weightedAverage(values: vec4<f32>, weights: vec4<f32>) -> f32 {
  let total = dot(weights, vec4<f32>(1.0));
  return select(dot(values, vec4<f32>(0.25)), dot(values, weights) / total, total > 0.0);
}`;
const coarseBlockGl = `${fetchClampedGl}
vec4 blockTexel(vec2 offset, vec2 uv) {
  vec2 size = vec2(textureSize(uTexture, 0));
  vec2 coord = uv * (uFxInputClamp.xy + uFxInputClamp.zw) * size + offset;
  return fetchClamped(uTexture, uFxInputClamp, coord);
}
float weightedAverage(vec4 values, vec4 weights) {
  float total = dot(weights, vec4(1.0));
  return total > 0.0 ? dot(values, weights) / total : dot(values, vec4(0.25));
}`;
const coarseTapSourceFragment: EffectFragment = {
    gpu: `${coarseBlockGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let a = blockTexel(vec2<f32>(-0.5, -0.5), uv);
  let b = blockTexel(vec2<f32>(0.5, -0.5), uv);
  let c = blockTexel(vec2<f32>(-0.5, 0.5), uv);
  let d = blockTexel(vec2<f32>(0.5, 0.5), uv);
  let building = vec4<f32>(a.g, b.g, c.g, d.g);
  return vec4<f32>(weightedAverage(vec4<f32>(a.r, b.r, c.r, d.r), building), dot(building, vec4<f32>(0.25)), (a.b + b.b + c.b + d.b) * 0.25, 0.0);
}
`,
    gl: `${coarseBlockGl}
vec4 effect(vec2 uv) {
  vec4 a = blockTexel(vec2(-0.5, -0.5), uv);
  vec4 b = blockTexel(vec2(0.5, -0.5), uv);
  vec4 c = blockTexel(vec2(-0.5, 0.5), uv);
  vec4 d = blockTexel(vec2(0.5, 0.5), uv);
  vec4 building = vec4(a.g, b.g, c.g, d.g);
  return vec4(weightedAverage(vec4(a.r, b.r, c.r, d.r), building), dot(building, vec4(0.25)), (a.b + b.b + c.b + d.b) * 0.25, 0.0);
}
`,
};
const coarseBlurXFragment: EffectFragment = {
    gpu: `${coarseBlockGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let a = blockTexel(vec2<f32>(-0.5, -0.5), uv);
  let b = blockTexel(vec2<f32>(0.5, -0.5), uv);
  let c = blockTexel(vec2<f32>(-0.5, 0.5), uv);
  let d = blockTexel(vec2<f32>(0.5, 0.5), uv);
  let upright = vec4<f32>(a.g, b.g, c.g, d.g);
  return vec4<f32>(weightedAverage(vec4<f32>(a.r, b.r, c.r, d.r), upright), dot(upright, vec4<f32>(0.25)), 0.0, weightedAverage(vec4<f32>(a.a, b.a, c.a, d.a), upright));
}
`,
    gl: `${coarseBlockGl}
vec4 effect(vec2 uv) {
  vec4 a = blockTexel(vec2(-0.5, -0.5), uv);
  vec4 b = blockTexel(vec2(0.5, -0.5), uv);
  vec4 c = blockTexel(vec2(-0.5, 0.5), uv);
  vec4 d = blockTexel(vec2(0.5, 0.5), uv);
  vec4 upright = vec4(a.g, b.g, c.g, d.g);
  return vec4(weightedAverage(vec4(a.r, b.r, c.r, d.r), upright), dot(upright, vec4(0.25)), 0.0, weightedAverage(vec4(a.a, b.a, c.a, d.a), upright));
}
`,
};

/**
 * Darkens a pixel by how much nearer its blurred surroundings are, relative to its own distance
 * (but never less than `minDepth`), so far walls keep their shadow. Only upright building faces
 * take shadow. Facing, not height, finds them: a height cutoff that clears the floor also clears
 * the strip of wall just above it.
 */
const mergeFragment: EffectFragment = {
    gpu: `${surfaceHelperGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let base = sampleColor(uv);
  let d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  let z = linearDepth(d);
  let packed = sampleColor2(uv);
  var upright = 0.0;
  if (packed.r != 0.0) {
    upright = uprightShare(uv, z);
  }
  let wall = (1.0 - packed.g) * upright;
  let gap = packed.r * wall;
  let shadow = clamp(gap / max(z, fx.uReach.y) * fx.uShadow.z, 0.0, 1.0);
  return vec4<f32>(base.rgb * (1.0 - fx.uShadow.y * shadow), base.a);
}
`,
    gl: `${surfaceHelperGl}
vec4 effect(vec2 uv) {
  vec4 base = sampleColor(uv);
  float d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  float z = linearDepth(d);
  vec4 packed = sampleColor2(uv);
  float upright = packed.r != 0.0
    ? uprightShare(uv, z)
    : 0.0;
  float wall = (1.0 - packed.g) * upright;
  float gap = packed.r * wall;
  float shadow = clamp(gap / max(z, uReach.y) * uShadow.z, 0.0, 1.0);
  return vec4(base.rgb * (1.0 - uShadow.y * shadow), base.a);
}
`,
};

/** The device's pixel ratio, capped so a dense display doesn't pay for pixels it can't show. */
export function getCappedPixelRatio() {
    return Math.min(globalThis.devicePixelRatio || 1, 2);
}

export type DepthShadowEffectOptions = PostEffectOptions &
    PartialWithUndefined<{
        /** How far the shadow reaches from a near edge across the surface behind it, in meters. */
        radius: number;
        /** The most a fully shadowed pixel darkens, from 0 (none) to 1 (black). */
        strength: number;
        /**
         * Multiplies the relative depth gap before it saturates, so smaller gaps reach full
         * strength.
         */
        gain: number;
        /** Surfaces at or below this world height, in meters, count as ground and cast no shadow. */
        groundHeight: number;
        /**
         * Meters behind a building beyond which it casts no shadow, fading out over the second half
         * of the distance.
         */
        buildingReach: number;
        /**
         * Surfaces nearer than this, in meters, shade as if they were this far. The shadow is
         * relative to the surface's distance, so without it near walls go fully dark.
         */
        minDepth: number;
    }>;

/**
 * Unsharp masking of the depth buffer (Luft, Colditz and Deussen, 2006): darkens surfaces just
 * behind a nearer edge, as if the nearer object cast a shadow away from the camera. It adds no
 * light, so which way a wall faces makes no difference, though only upright faces (not floors or
 * roofs) take the shadow.
 */
export class DepthShadowEffect extends PostEffect {
    public override readonly requiredOutputs = [
        carMaskOutput,
    ];
    protected readonly shadowUniforms: UniformGroup;

    constructor({
        radius,
        strength,
        gain,
        groundHeight,
        buildingReach,
        minDepth,
        ...options
    }: Readonly<DepthShadowEffectOptions> = {}) {
        super(options);
        this.shadowUniforms = new UniformGroup({
            /** Lanes, in order: radius, strength, gain, ground height. */
            uShadow: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    radius ?? 0.5,
                    strength ?? 0.5,
                    gain ?? 3,
                    groundHeight ?? 0,
                ]),
            },
            /** Rows of the camera's world transform, turning view space into world space. */
            uWorldX: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    1,
                    0,
                    0,
                    0,
                ]),
            },
            uWorldY: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    0,
                    1,
                    0,
                    0,
                ]),
            },
            uWorldZ: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    0,
                    0,
                    1,
                    0,
                ]),
            },
            /** Lanes, in order: building reach, minimum depth. */
            uReach: {
                type: 'vec2<f32>',
                value: new Float32Array([
                    buildingReach ?? 15,
                    minDepth ?? 15,
                ]),
            },
        });
    }

    /**
     * Call once per frame after moving the camera, so the effect can tell buildings and ground
     * apart.
     */
    public updateFrame({camera}: Readonly<{camera: Readonly<Camera3D>}>) {
        /** Column-major, so row `row` of the matrix is every fourth entry starting at `row`. */
        const elements = camera.getGlobalTransform().elements;

        (
            [
                'uWorldX',
                'uWorldY',
                'uWorldZ',
            ] as const
        ).forEach((name, row) => {
            [
                0,
                1,
                2,
                3,
            ].forEach((column) => {
                this.writeLane(this.shadowUniforms, name, column, elements[column * 4 + row] ?? 0);
            });
        });
    }

    public override build(graph: RenderGraph, io: EffectIO) {
        /**
         * The blur is soft, so it runs at half the screen's resolution on each side: a quarter of
         * the work. At full size the blur costs more than the rest of the frame.
         */
        const halfResolution = getCappedPixelRatio() / 2;
        const blurredAcross = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowBlurX',
            resolution: halfResolution,
        });
        const coarseBlurredAcross = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowCoarseBlurX',
            resolution: halfResolution / 2,
        });
        const blurred = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowBlur',
            resolution: halfResolution,
        });
        const carMask = graph.getSceneOutput(carMaskOutput);
        const tapSource = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowTapSource',
            resolution: halfResolution,
        });
        const coarseTapSource = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowCoarseTapSource',
            resolution: halfResolution / 2,
        });

        graph.addPass(
            new FullscreenPass({
                fragment: tapSourceFragment,
                label: 'depthShadow:tapSource',
                reads: {
                    color: carMask,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: tapSource,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: coarseTapSourceFragment,
                label: 'depthShadow:coarseTapSource',
                reads: {
                    color: tapSource,
                },
                renderer: io.renderer,
                writes: coarseTapSource,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: blurXFragment,
                label: 'depthShadow:blurX',
                reads: {
                    color: tapSource,
                    color2: coarseTapSource,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: blurredAcross,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: coarseBlurXFragment,
                label: 'depthShadow:coarseBlurX',
                reads: {
                    color: blurredAcross,
                },
                renderer: io.renderer,
                writes: coarseBlurredAcross,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: blurYFragment,
                label: 'depthShadow:blurY',
                reads: {
                    color: blurredAcross,
                    color2: coarseBlurredAcross,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: blurred,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: mergeFragment,
                label: 'depthShadow:merge',
                reads: {
                    color: io.input,
                    color2: blurred,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: io.output,
            }),
        );
    }
}
