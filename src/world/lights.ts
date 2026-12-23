/**
 * There are ten lights in the bedroom and most of them are off. Out of the
 * box every pixel works every one of them out regardless, including whether
 * the sun is in shadow at ten to seven. Here, a light that is contributing
 * nothing is asked for nothing.
 */
import * as THREE from 'three';

let done = false;

const swap = (chunk: 'lights_fragment_begin' | 'lights_pars_begin', from: string, to: string): void => {
  const source = THREE.ShaderChunk[chunk];
  // If a newer three words it differently, keep its version: same picture, more work.
  if (source.includes(from)) THREE.ShaderChunk[chunk] = source.replaceAll(from, to);
};

/** Call before anything is compiled. */
export function thriftyLights(): void {
  if (done) return;
  done = true;
  swap('lights_pars_begin', 'light.visible = true;', 'light.visible = ( light.color != vec3( 0.0 ) );');
  swap(
    'lights_fragment_begin',
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    'if ( directLight.color != vec3( 0.0 ) ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
  );
}
