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
import {type BodyBounds} from './car-layout.js';
import {rotateVector, type Quaternion, type Vector3} from './physics/vector.js';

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
 * Most taps on each side of the center in each blur direction. A blur takes one tap per pixel it
 * spans, up to this. Sparser taps skip pixels, so each building edge they jump over adds a step to
 * the blur, which shows as vertical stripes on far walls.
 */
const maxBlurTaps = 40;
/**
 * Most blur reach, as a fraction of the screen's height, so the reach doesn't blow up for surfaces
 * right in front of the camera.
 */
const maxBlurRadius = 0.1;
/**
 * The blur's reach at a surface `z` meters away, as a fraction of the screen's height: the screen
 * size of the effect's world-space radius at that distance. A fixed screen size would cover meters
 * of a far wall but only centimeters of a near one, turning the shadow into a hard line up close.
 */
const blurRadiusGpu = `
fn blurRadius(z: f32) -> f32 {
  return min(fx.uShadow.x * fxh.uFxClip.w / (2.0 * z), ${maxBlurRadius});
}`;
const blurRadiusGl = `
float blurRadius(float z) {
  return min(uShadow.x * uFxClip.w / (2.0 * z), ${maxBlurRadius});
}`;
/** Taps on each side of the center: one per pixel of the blur's reach. */
const blurTapsGpu = `${blurRadiusGpu}
fn blurTaps(radius: f32) -> f32 {
  return clamp(ceil(radius / texel().y), 1.0, ${maxBlurTaps}.0);
}`;
const blurTapsGl = `${blurRadiusGl}
float blurTaps(float radius) {
  return clamp(ceil(radius / texel().y), 1.0, ${maxBlurTaps}.0);
}`;

/**
 * `worldAt` turns a screen point and its distance into a world position. `uprightShare` is 1 for a
 * wall and 0 for a floor or roof, from the surface's slope across neighboring pixels.
 */
const surfaceHelperGpu = `
fn worldAt(uv: vec2<f32>, z: f32) -> vec3<f32> {
  let ndc = uv * 2.0 - 1.0;
  let position = vec4<f32>(ndc.x * z / fxh.uFxClip.z, ndc.y * z / fxh.uFxClip.w, -z, 1.0);
  return vec3<f32>(dot(position, fx.uWorldX), dot(position, fx.uWorldY), dot(position, fx.uWorldZ));
}
fn uprightShare(uv: vec2<f32>, world: vec3<f32>) -> f32 {
  let rightUv = uv + vec2<f32>(texel().x, 0.0);
  let belowUv = uv + vec2<f32>(0.0, texel().y);
  let right = worldAt(rightUv, linearDepth(sampleDepth(rightUv)));
  let below = worldAt(belowUv, linearDepth(sampleDepth(belowUv)));
  let facing = abs(normalize(cross(right - world, below - world)).y);
  return select(1.0, 0.0, facing > 0.7);
}`;
const surfaceHelperGl = `
vec3 worldAt(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  vec4 position = vec4(ndc.x * z / uFxClip.z, ndc.y * z / uFxClip.w, -z, 1.0);
  return vec3(dot(position, uWorldX), dot(position, uWorldY), dot(position, uWorldZ));
}
float uprightShare(vec2 uv, vec3 world) {
  vec2 rightUv = uv + vec2(texel().x, 0.0);
  vec2 belowUv = uv + vec2(0.0, texel().y);
  vec3 right = worldAt(rightUv, linearDepth(sampleDepth(rightUv)));
  vec3 below = worldAt(belowUv, linearDepth(sampleDepth(belowUv)));
  float facing = abs(normalize(cross(right - world, below - world)).y);
  return facing > 0.7 ? 0.0 : 1.0;
}`;

/**
 * The horizontal blur, plus whether its center pixel is upright for the vertical blur. Each
 * building tap within the building reach of the center pixel adds how much nearer it is, negative
 * when farther, so the two sides of a slanted wall cancel instead of the wall shadowing itself. The
 * ground and sky add nothing. A tap on the car is dropped along with its mirror tap on the other
 * side: counting it as nothing leaves the wall beside the car only its farther side's taps, which
 * lightens a car-shaped box of wall. Whether the center pixel is upright is 0 on the car, so the
 * vertical blur skips the car's rows too.
 */
const blurXFragment: EffectFragment = {
    gpu: `${surfaceHelperGpu}${blurTapsGpu}
fn tapGap(uv: vec2<f32>, center: f32) -> vec2<f32> {
  let d = sampleDepth(uv);
  if (d >= 1.0) { return vec2<f32>(0.0, 1.0); }
  let z = linearDepth(d);
  let gap = center - z;
  let nearness = 1.0 - smoothstep(fx.uReach.x * 0.5, fx.uReach.x, abs(gap));
  let world = worldAt(uv, z);
  let isAboveGround = select(0.0, 1.0, world.y > fx.uShadow.w);
  let isCar = sampleColor(uv).r;
  return vec2<f32>(gap * nearness * isAboveGround * (1.0 - isCar), 1.0 - isCar);
}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let center = linearDepth(sampleDepth(uv));
  let radius = blurRadius(center);
  let taps = blurTaps(radius);
  let count = i32(taps);
  let stride = vec2<f32>(radius * texel().x / texel().y, 0.0) / taps;
  let sigma = taps / 2.0;
  let middle = tapGap(uv, center);
  var sum = middle.x * middle.y;
  var weight = middle.y;
  for (var i = 1; i <= count; i = i + 1) {
    let fi = f32(i);
    let w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    let ahead = tapGap(uv + stride * fi, center);
    let behind = tapGap(uv - stride * fi, center);
    let pairWeight = w * ahead.y * behind.y;
    sum += (ahead.x + behind.x) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  let world = worldAt(uv, center);
  return vec4<f32>(sum / max(weight, 1e-6), uprightShare(uv, world) * (1.0 - sampleColor(uv).r), 0.0, 1.0);
}
`,
    gl: `${surfaceHelperGl}${blurTapsGl}
vec2 tapGap(vec2 uv, float center) {
  float d = sampleDepth(uv);
  if (d >= 1.0) { return vec2(0.0, 1.0); }
  float z = linearDepth(d);
  float gap = center - z;
  float nearness = 1.0 - smoothstep(uReach.x * 0.5, uReach.x, abs(gap));
  vec3 world = worldAt(uv, z);
  float isAboveGround = world.y > uShadow.w ? 1.0 : 0.0;
  float isCar = sampleColor(uv).r;
  return vec2(gap * nearness * isAboveGround * (1.0 - isCar), 1.0 - isCar);
}
vec4 effect(vec2 uv) {
  float center = linearDepth(sampleDepth(uv));
  float radius = blurRadius(center);
  float taps = blurTaps(radius);
  int count = int(taps);
  vec2 stride = vec2(radius * texel().x / texel().y, 0.0) / taps;
  float sigma = taps / 2.0;
  vec2 middle = tapGap(uv, center);
  float sum = middle.x * middle.y;
  float weight = middle.y;
  for (int i = 1; i <= count; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    vec2 ahead = tapGap(uv + stride * fi, center);
    vec2 behind = tapGap(uv - stride * fi, center);
    float pairWeight = w * ahead.y * behind.y;
    sum += (ahead.x + behind.x) * pairWeight;
    weight += 2.0 * pairWeight;
  }
  vec3 world = worldAt(uv, center);
  return vec4(sum / max(weight, 1e-6), uprightShare(uv, world) * (1.0 - sampleColor(uv).r), 0.0, 1.0);
}
`,
};

/**
 * The vertical blur of the horizontal result. Each row's gaps were measured from that row's center
 * pixel, so rows at a different distance than this pixel (another surface) are weighted down, and
 * floor rows are skipped. The floor at a wall's foot is about as far as the wall, but it nears the
 * camera row by row, so its smaller gaps would fade the wall's shadow toward the floor.
 */
const blurYFragment: EffectFragment = {
    gpu: `${blurTapsGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let center = linearDepth(sampleDepth(uv));
  let radius = blurRadius(center);
  let taps = blurTaps(radius);
  let count = i32(taps);
  let stride = vec2<f32>(0.0, radius) / taps;
  let sigma = taps / 2.0;
  var sum = 0.0;
  var weight = 0.0;
  for (var i = -count; i <= count; i = i + 1) {
    let fi = f32(i);
    let sampleUv = uv + stride * fi;
    let offset = (linearDepth(sampleDepth(sampleUv)) - center) / (center * 0.1);
    let tap = sampleColor(sampleUv);
    let w = exp(-(fi * fi) / (2.0 * sigma * sigma)) * exp(-0.5 * offset * offset) * tap.g;
    sum += tap.r * w;
    weight += w;
  }
  return vec4<f32>(sum / max(weight, 1e-6), 0.0, 0.0, 1.0);
}
`,
    gl: `${blurTapsGl}
vec4 effect(vec2 uv) {
  float center = linearDepth(sampleDepth(uv));
  float radius = blurRadius(center);
  float taps = blurTaps(radius);
  int count = int(taps);
  vec2 stride = vec2(0.0, radius) / taps;
  float sigma = taps / 2.0;
  float sum = 0.0;
  float weight = 0.0;
  for (int i = -count; i <= count; i++) {
    float fi = float(i);
    vec2 sampleUv = uv + stride * fi;
    float offset = (linearDepth(sampleDepth(sampleUv)) - center) / (center * 0.1);
    vec4 tap = sampleColor(sampleUv);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma)) * exp(-0.5 * offset * offset) * tap.g;
    sum += tap.r * w;
    weight += w;
  }
  return vec4(sum / max(weight, 1e-6), 0.0, 0.0, 1.0);
}
`,
};

/** Samples per pixel for the car's ambient occlusion. */
const carShadeSamples = 16;

/**
 * Whether a world position is close enough to the car for its ambient occlusion to reach, from the
 * body's footprint. Skips the work everywhere else on screen.
 */
const nearCarHelperGpu = `
fn isNearCar(world: vec3<f32>) -> bool {
  return distance(world, fx.uCar.xyz) < fx.uCar.w + fx.uReach.z;
}`;
const nearCarHelperGl = `
bool isNearCar(vec3 world) {
  return distance(world, uCar.xyz) < uCar.w + uReach.z;
}`;

/**
 * Screen-space ambient occlusion that only the car casts, at full resolution, packed with the
 * blurred shadow and the car mask for the merge, which can read only one texture besides the scene.
 * Red is the blurred shadow, green the car mask, and blue the share of samples the car covers.
 * Nothing else can occlude, so no sample needs a bias against the surface shading itself. The
 * samples are rotated per pixel, and the merge blurs the noise that leaves.
 */
const carShadeFragment: EffectFragment = {
    gpu: `${surfaceHelperGpu}${nearCarHelperGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let shadow = sampleColor2(uv).r;
  let isCar = sampleColor(uv).r;
  let d = sampleDepth(uv);
  if (d >= 1.0 || isCar > 0.5) { return vec4<f32>(shadow, isCar, 0.0, 1.0); }
  let P = viewPos(uv);
  if (!isNearCar(worldAt(uv, -P.z))) { return vec4<f32>(shadow, 0.0, 0.0, 1.0); }
  let t = max(texel(), depthTexel());
  let pl = viewPos(uv - vec2<f32>(t.x, 0.0));
  let pr = viewPos(uv + vec2<f32>(t.x, 0.0));
  let pd = viewPos(uv - vec2<f32>(0.0, t.y));
  let pu = viewPos(uv + vec2<f32>(0.0, t.y));
  let ddx = select(pr - P, P - pl, abs(pl.z - P.z) < abs(pr.z - P.z));
  let ddy = select(pu - P, P - pd, abs(pd.z - P.z) < abs(pu.z - P.z));
  var N = normalize(cross(ddx, ddy));
  if (dot(N, -P) < 0.0) { N = -N; }
  let pixel = uv / texel();
  let spin = fract(52.9829189 * fract(dot(pixel, vec2<f32>(0.06711056, 0.00583715)))) * 6.2831853;
  var up = vec3<f32>(0.0, 1.0, 0.0);
  if (abs(N.y) > 0.95) { up = vec3<f32>(1.0, 0.0, 0.0); }
  let tangent = normalize(cross(up, N));
  let bitangent = cross(N, tangent);
  let radius = fx.uReach.z;
  var covered = 0.0;
  for (var i = 0; i < ${carShadeSamples}; i = i + 1) {
    let fi = f32(i);
    let angle = fi * 2.3999632 + spin;
    let r = sqrt((fi + 0.5) / ${carShadeSamples.toFixed(1)});
    let dir = tangent * (cos(angle) * r) + bitangent * (sin(angle) * r) + N * sqrt(max(1.0 - r * r, 0.0));
    let samplePos = P + dir * (radius * (0.2 + 0.8 * fi / ${carShadeSamples.toFixed(1)}));
    let sampleUv = vec2<f32>(samplePos.x * fxh.uFxClip.z, samplePos.y * fxh.uFxClip.w) / (-samplePos.z) * 0.5 + 0.5;
    let sceneZ = -linearDepth(sampleDepth(sampleUv));
    let inRange = 1.0 - smoothstep(radius, 2.0 * radius, abs(P.z - sceneZ));
    covered += select(0.0, inRange * sampleColor(sampleUv).r, sceneZ >= samplePos.z);
  }
  return vec4<f32>(shadow, 0.0, covered / ${carShadeSamples.toFixed(1)}, 1.0);
}
`,
    gl: `${surfaceHelperGl}${nearCarHelperGl}
vec4 effect(vec2 uv) {
  float shadow = sampleColor2(uv).r;
  float isCar = sampleColor(uv).r;
  float d = sampleDepth(uv);
  if (d >= 1.0 || isCar > 0.5) { return vec4(shadow, isCar, 0.0, 1.0); }
  vec3 P = viewPos(uv);
  if (!isNearCar(worldAt(uv, -P.z))) { return vec4(shadow, 0.0, 0.0, 1.0); }
  vec2 t = max(texel(), depthTexel());
  vec3 pl = viewPos(uv - vec2(t.x, 0.0));
  vec3 pr = viewPos(uv + vec2(t.x, 0.0));
  vec3 pd = viewPos(uv - vec2(0.0, t.y));
  vec3 pu = viewPos(uv + vec2(0.0, t.y));
  vec3 ddx = abs(pl.z - P.z) < abs(pr.z - P.z) ? (P - pl) : (pr - P);
  vec3 ddy = abs(pd.z - P.z) < abs(pu.z - P.z) ? (P - pd) : (pu - P);
  vec3 N = normalize(cross(ddx, ddy));
  if (dot(N, -P) < 0.0) { N = -N; }
  vec2 pixel = uv / texel();
  float spin = fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec3 up = abs(N.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(up, N));
  vec3 bitangent = cross(N, tangent);
  float radius = uReach.z;
  float covered = 0.0;
  for (int i = 0; i < ${carShadeSamples}; i++) {
    float fi = float(i);
    float angle = fi * 2.3999632 + spin;
    float r = sqrt((fi + 0.5) / ${carShadeSamples.toFixed(1)});
    vec3 dir = tangent * (cos(angle) * r) + bitangent * (sin(angle) * r) + N * sqrt(max(1.0 - r * r, 0.0));
    vec3 samplePos = P + dir * (radius * (0.2 + 0.8 * fi / ${carShadeSamples.toFixed(1)}));
    vec2 sampleUv = vec2(samplePos.x * uFxClip.z, samplePos.y * uFxClip.w) / (-samplePos.z) * 0.5 + 0.5;
    float sceneZ = -linearDepth(sampleDepth(sampleUv));
    float inRange = 1.0 - smoothstep(radius, 2.0 * radius, abs(P.z - sceneZ));
    covered += sceneZ >= samplePos.z ? inRange * sampleColor(sampleUv).r : 0.0;
  }
  return vec4(shadow, 0.0, covered / ${carShadeSamples.toFixed(1)}, 1.0);
}
`,
};

/**
 * How much the car's body darkens the surface under it, from the surface's own position relative to
 * the body's bounds. The camera never sees the car's underside, so screen-space occlusion can only
 * darken the floor beside the car's visible edges. Each pixel uses only its own position, not a
 * shared floor height or a reference brightness from other pixels, so a curb or a passing wall
 * can't make the whole shade jump. Its edge softens the farther the surface is below the body.
 */
const underCarHelperGpu = `
fn underCarShade(world: vec3<f32>) -> f32 {
  let offset = world - fx.uCar.xyz;
  let local = vec3<f32>(dot(offset, fx.uCarAxisX.xyz), dot(offset, fx.uCarAxisY.xyz), dot(offset, fx.uCarAxisZ.xyz));
  let gap = fx.uUnderCar.x - local.y;
  let middle = vec2<f32>(fx.uCarFootprint.x + fx.uCarFootprint.y, fx.uCarFootprint.z + fx.uCarFootprint.w) * 0.5;
  let extent = vec2<f32>(fx.uCarFootprint.y - fx.uCarFootprint.x, fx.uCarFootprint.w - fx.uCarFootprint.z) * 0.5;
  let q = abs(local.xz - middle) - extent;
  let edgeDistance = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
  let penumbra = fx.uUnderCar.z * (0.25 + max(gap, 0.0));
  let coverage = 1.0 - smoothstep(-penumbra, penumbra, edgeDistance);
  let heightFade = smoothstep(-0.1, 0.0, gap) * (1.0 - smoothstep(0.0, fx.uUnderCar.w, gap));
  return fx.uUnderCar.y * coverage * heightFade;
}`;
const underCarHelperGl = `
float underCarShade(vec3 world) {
  vec3 offset = world - uCar.xyz;
  vec3 local = vec3(dot(offset, uCarAxisX.xyz), dot(offset, uCarAxisY.xyz), dot(offset, uCarAxisZ.xyz));
  float gap = uUnderCar.x - local.y;
  vec2 middle = vec2(uCarFootprint.x + uCarFootprint.y, uCarFootprint.z + uCarFootprint.w) * 0.5;
  vec2 extent = vec2(uCarFootprint.y - uCarFootprint.x, uCarFootprint.w - uCarFootprint.z) * 0.5;
  vec2 q = abs(local.xz - middle) - extent;
  float edgeDistance = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0);
  float penumbra = uUnderCar.z * (0.25 + max(gap, 0.0));
  float coverage = 1.0 - smoothstep(-penumbra, penumbra, edgeDistance);
  float heightFade = smoothstep(-0.1, 0.0, gap) * (1.0 - smoothstep(0.0, uUnderCar.w, gap));
  return uUnderCar.y * coverage * heightFade;
}`;

/**
 * The car's ambient occlusion around a pixel, averaged over its neighbors to smooth the sampling
 * noise. Neighbors on the car or at another distance are left out, so it doesn't bleed across the
 * car's outline.
 */
const carOcclusionHelperGpu = `
fn carOcclusion(uv: vec2<f32>, z: f32) -> f32 {
  var sum = 0.0;
  var weight = 0.0;
  for (var x = -2; x <= 2; x = x + 1) {
    for (var y = -2; y <= 2; y = y + 1) {
      let tapUv = uv + vec2<f32>(f32(x), f32(y)) * texel();
      let tap = sampleColor2(tapUv);
      let offset = (linearDepth(sampleDepth(tapUv)) - z) / (z * 0.05);
      let w = (1.0 - tap.g) * exp(-0.5 * offset * offset);
      sum += tap.b * w;
      weight += w;
    }
  }
  return sum / max(weight, 1e-6);
}`;
const carOcclusionHelperGl = `
float carOcclusion(vec2 uv, float z) {
  float sum = 0.0;
  float weight = 0.0;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      vec2 tapUv = uv + vec2(float(x), float(y)) * texel();
      vec4 tap = sampleColor2(tapUv);
      float offset = (linearDepth(sampleDepth(tapUv)) - z) / (z * 0.05);
      float w = (1.0 - tap.g) * exp(-0.5 * offset * offset);
      sum += tap.b * w;
      weight += w;
    }
  }
  return sum / max(weight, 1e-6);
}`;

/**
 * Darkens a pixel by how much nearer its blurred surroundings are, relative to its own distance
 * (but never less than `minDepth`), so far walls keep their shadow. Only upright building faces
 * take shadow. Facing, not height, finds them: a height cutoff that clears the floor also clears
 * the strip of wall just above it.
 *
 * Walls near the car also darken by the car's ambient occlusion, instead of by the car's taps in
 * the blur: those stair-step along the car's slanted edges. The surface under the car darkens by
 * `underCarShade`.
 */
const mergeFragment: EffectFragment = {
    gpu: `${surfaceHelperGpu}${nearCarHelperGpu}${carOcclusionHelperGpu}${underCarHelperGpu}
fn effect(uv: vec2<f32>) -> vec4<f32> {
  let base = sampleColor(uv);
  let d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  let z = linearDepth(d);
  let packed = sampleColor2(uv);
  let world = worldAt(uv, z);
  let wall = (1.0 - packed.g) * uprightShare(uv, world);
  let gap = packed.r * wall;
  let shadow = clamp(gap / max(z, fx.uReach.y) * fx.uShadow.z, 0.0, 1.0);
  var nearCar = 0.0;
  if (isNearCar(world)) {
    nearCar = max(wall * fx.uReach.w * carOcclusion(uv, z), (1.0 - packed.g) * underCarShade(world));
  }
  return vec4<f32>(base.rgb * (1.0 - fx.uShadow.y * shadow) * (1.0 - nearCar), base.a);
}
`,
    gl: `${surfaceHelperGl}${nearCarHelperGl}${carOcclusionHelperGl}${underCarHelperGl}
vec4 effect(vec2 uv) {
  vec4 base = sampleColor(uv);
  float d = sampleDepth(uv);
  if (d >= 1.0) { return base; }
  float z = linearDepth(d);
  vec4 packed = sampleColor2(uv);
  vec3 world = worldAt(uv, z);
  float wall = (1.0 - packed.g) * uprightShare(uv, world);
  float gap = packed.r * wall;
  float shadow = clamp(gap / max(z, uReach.y) * uShadow.z, 0.0, 1.0);
  float nearCar = isNearCar(world)
    ? max(wall * uReach.w * carOcclusion(uv, z), (1.0 - packed.g) * underCarShade(world))
    : 0.0;
  return vec4(base.rgb * (1.0 - uShadow.y * shadow) * (1.0 - nearCar), base.a);
}
`,
};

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
        /** Meters from the car that its ambient occlusion on walls beside it reaches. */
        besideCarReach: number;
        /** The most a wall the car fully surrounds darkens, from 0 (none) to 1 (black). */
        besideCarShade: number;
        /** The most the surface right under the car darkens, from 0 (none) to 1 (black). */
        underCarShade: number;
        /**
         * Meters the shade under the car blurs past the body's edge, per meter the surface is below
         * the body, on top of a quarter of this at contact.
         */
        underCarSpread: number;
        /** Meters below the body at which the shade under it has faded out. */
        underCarHeight: number;
    }>;

/**
 * Unsharp masking of the depth buffer (Luft, Colditz and Deussen, 2006): darkens surfaces just
 * behind a nearer edge, as if the nearer object cast a shadow away from the camera. It adds no
 * light, so a surface's facing doesn't change it.
 */
export class DepthShadowEffect extends PostEffect {
    public override readonly requiredOutputs = [
        carMaskOutput,
    ];
    protected readonly shadowUniforms: UniformGroup;
    protected readonly underCarShade: number;

    constructor({
        radius,
        strength,
        gain,
        groundHeight,
        buildingReach,
        minDepth,
        besideCarReach,
        besideCarShade,
        underCarShade,
        underCarSpread,
        underCarHeight,
        ...options
    }: Readonly<DepthShadowEffectOptions> = {}) {
        super(options);
        this.underCarShade = underCarShade ?? 0;
        this.shadowUniforms = new UniformGroup({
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
            uReach: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    buildingReach ?? 15,
                    minDepth ?? 15,
                    besideCarReach ?? 1,
                    besideCarShade ?? 0,
                ]),
            },
            /** The car's world position, then its radius. */
            uCar: {
                type: 'vec4<f32>',
                value: new Float32Array(4),
            },
            /** Each of the car's axes in world space. */
            uCarAxisX: {
                type: 'vec4<f32>',
                value: new Float32Array(4),
            },
            uCarAxisY: {
                type: 'vec4<f32>',
                value: new Float32Array(4),
            },
            uCarAxisZ: {
                type: 'vec4<f32>',
                value: new Float32Array(4),
            },
            /** The body's minimum and maximum x, then z, in the car's frame. */
            uCarFootprint: {
                type: 'vec4<f32>',
                value: new Float32Array(4),
            },
            /** The body's bottom in the car's frame, then the shade, spread, and height options. */
            uUnderCar: {
                type: 'vec4<f32>',
                value: new Float32Array([
                    0,
                    this.underCarShade,
                    underCarSpread ?? 0.4,
                    underCarHeight ?? 1,
                ]),
            },
        });
    }

    /**
     * Call once per frame after moving the camera and the car, so the effect can tell buildings,
     * ground, and the car apart.
     */
    public updateFrame({
        camera,
        carPosition,
        carRotation,
        carBounds,
        carFade,
    }: Readonly<{
        camera: Readonly<Camera3D>;
        /** How faded the car is, from 0 (solid) to 1 (gone). Fades the shade under it to match. */
        carFade: number;
        carPosition: Readonly<Vector3>;
        carRotation: Readonly<Quaternion>;
        /** The body's extent in the car's frame. */
        carBounds: Readonly<BodyBounds>;
    }>) {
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
        [
            carPosition.x,
            carPosition.y,
            carPosition.z,
            Math.hypot(
                Math.max(-carBounds.minX, carBounds.maxX),
                Math.max(-carBounds.minY, carBounds.maxY),
                Math.max(-carBounds.minZ, carBounds.maxZ),
            ),
        ].forEach((value, lane) => {
            this.writeLane(this.shadowUniforms, 'uCar', lane, value);
        });
        (
            [
                {
                    axis: 'x',
                    name: 'uCarAxisX',
                },
                {
                    axis: 'y',
                    name: 'uCarAxisY',
                },
                {
                    axis: 'z',
                    name: 'uCarAxisZ',
                },
            ] as const
        ).forEach(({axis, name}) => {
            const direction = rotateVector(carRotation, {
                x: 0,
                y: 0,
                z: 0,
                [axis]: 1,
            });

            [
                direction.x,
                direction.y,
                direction.z,
            ].forEach((value, lane) => {
                this.writeLane(this.shadowUniforms, name, lane, value);
            });
        });
        [
            carBounds.minX,
            carBounds.maxX,
            carBounds.minZ,
            carBounds.maxZ,
        ].forEach((value, lane) => {
            this.writeLane(this.shadowUniforms, 'uCarFootprint', lane, value);
        });
        this.writeLane(this.shadowUniforms, 'uUnderCar', 0, carBounds.minY);
        this.writeLane(this.shadowUniforms, 'uUnderCar', 1, this.underCarShade * (1 - carFade));
    }

    public override build(graph: RenderGraph, io: EffectIO) {
        /**
         * The blur is soft, so it runs at one texel per logical pixel: a quarter of the work on a
         * high-DPI screen, where the blur passes otherwise cost more than the rest of the frame.
         */
        const blurredAcross = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowBlurX',
            resolution: 1,
        });
        const blurred = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowBlur',
            resolution: 1,
        });
        const packed = graph.createColor({
            format: 'rgba16float',
            label: 'depthShadowCarShade',
        });
        const carMask = graph.getSceneOutput(carMaskOutput);

        graph.addPass(
            new FullscreenPass({
                fragment: blurXFragment,
                label: 'depthShadow:blurX',
                reads: {
                    color: carMask,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: blurredAcross,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: blurYFragment,
                label: 'depthShadow:blurY',
                reads: {
                    color: blurredAcross,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: blurred,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: carShadeFragment,
                label: 'depthShadow:carShade',
                reads: {
                    color: carMask,
                    color2: blurred,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: packed,
            }),
        );
        graph.addPass(
            new FullscreenPass({
                fragment: mergeFragment,
                label: 'depthShadow:merge',
                reads: {
                    color: io.input,
                    color2: packed,
                    depth: graph.sceneDepth,
                },
                renderer: io.renderer,
                uniforms: this.shadowUniforms,
                writes: io.output,
            }),
        );
    }
}
