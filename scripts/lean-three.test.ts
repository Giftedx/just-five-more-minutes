import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leanCore, leanThree, prune } from './lean-three';

it('omits unused scene serialization only on the expected Three build', () => {
  const core = readFileSync('node_modules/three/build/three.core.js', 'utf8');
  const lean = leanCore(core);
  expect(lean).not.toContain('Object3D.toJSON');
  expect(lean).toContain('this.userData = JSON.parse( JSON.stringify( source.userData ) )');
  expect(() => leanCore(core.replace('toJSON() {', 'newName() {'))).toThrow(/JSON methods/);
});

describe('prune', () => {
  it('drops the branches nobody takes and keeps the ones somebody might', () => {
    expect(prune('a\n#ifdef USE_CLEARCOAT\n\tb\n#else\n\tc\n#endif\n#ifdef USE_MAP\n\td\n#endif')).toBe('a\nc\n#ifdef USE_MAP\nd\n#endif');
    expect(prune('#ifndef USE_FOG\na\n#else\nb\n#endif')).toBe('a');
    expect(prune('#if defined( USE_SHEEN )\na\n#endif\nb')).toBe('b');
  });

  it('keeps its place when they are nested', () => {
    expect(prune('#ifdef USE_ENVMAP\n#ifdef USE_MAP\na\n#else\nb\n#endif\nc\n#endif\nd')).toBe('d');
    expect(prune('#ifdef USE_MAP\n#ifdef USE_FOG\na\n#else\nb\n#endif\n#else\nc\n#endif')).toBe('#ifdef USE_MAP\nb\n#else\nc\n#endif');
  });

  it('leaves an #elif chain, and anything with an "or" in it, well alone', () => {
    for (const glsl of ['#ifdef USE_BUMPMAP\na\n#elif defined( USE_MAP )\nb\n#endif', '#if defined( USE_FOG ) || defined( USE_MAP )\na\n#endif']) expect(prune(glsl)).toBe(glsl);
  });
});

describe('leanThree', () => {
  const three = readFileSync('node_modules/three/build/three.module.js', 'utf8');

  it('fits the three.js that is installed, and is a good deal lighter', () => {
    const lean = leanThree(three);
    expect(lean.length).toBeLessThan(three.length * 0.85);
    expect(lean).not.toContain('XRWebGLLayer');
    expect(lean).not.toContain('vec3 AgXToneMapping(');
    expect(lean).toContain('RE_Direct_Physical');
  });

  it('would sooner stop the build than guess', () => {
    expect(() => leanThree(three.replace('class WebXRManager', 'class Goggles'))).toThrow(/WebXRManager/);
    expect(() => leanThree(three.replace('sprite_vert:', 'pixie_vert:'))).toThrow(/sprite_vert/);
  });

  it('drops unused clipping, normal maps and area lights while retaining spot lights', () => {
    const lean = leanThree(three);
    expect(/LTC_Evaluate\(|void RE_Direct_RectArea_Physical\(|vec3 getTangentFrame\(|UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES/.test(lean)).toBe(false);
    expect(lean).toContain('void getSpotLightInfo(');
  });
});
