/**
 * three.js is a very complete library, and this is one bedroom. The renderer
 * brings a headset driver, a reflection baker and shaders for car paint,
 * velvet and soap bubbles, and a bundler cannot see that nobody here has any.
 * This takes them out of the built file. If a newer three is laid out
 * differently the build stops and says so, instead of quietly growing.
 */

/** Things no material in this house has ever been. */
const NEVER = new Set([
  'USE_CLEARCOAT', 'USE_CLEARCOATMAP', 'USE_CLEARCOAT_NORMALMAP', 'USE_CLEARCOAT_ROUGHNESSMAP', 'USE_SHEEN', 'USE_SHEEN_COLORMAP',
  'USE_SHEEN_ROUGHNESSMAP', 'USE_IRIDESCENCE', 'USE_IRIDESCENCEMAP', 'USE_IRIDESCENCE_THICKNESSMAP', 'USE_ANISOTROPY', 'USE_ANISOTROPYMAP',
  'USE_TRANSMISSION', 'USE_TRANSMISSIONMAP', 'USE_THICKNESSMAP', 'USE_DISPERSION', 'USE_SPECULARMAP', 'USE_SPECULAR_COLORMAP',
  'USE_SPECULAR_INTENSITYMAP', 'USE_ENVMAP', 'ENV_WORLDPOS', 'ENVMAP_TYPE_CUBE', 'ENVMAP_TYPE_CUBE_UV', 'USE_SKINNING', 'USE_BATCHING', 'USE_BATCHING_COLOR',
  'USE_MORPHTARGETS', 'USE_MORPHNORMALS', 'USE_MORPHCOLORS', 'USE_INSTANCING_MORPH', 'USE_LIGHTMAP', 'USE_AOMAP', 'USE_DISPLACEMENTMAP', 'USE_BUMPMAP',
  'USE_NORMALMAP', 'USE_NORMALMAP_OBJECTSPACE', 'USE_NORMALMAP_TANGENTSPACE', 'USE_TANGENT', 'USE_ALPHAHASH', 'USE_FOG', 'USE_GRADIENTMAP',
  'USE_LOGARITHMIC_DEPTH_BUFFER', 'USE_REVERSED_DEPTH_BUFFER', 'USE_LIGHT_PROBES_GRID', 'DECODE_VIDEO_TEXTURE', 'DECODE_VIDEO_TEXTURE_EMISSIVE', 'PHYSICAL', 'IOR',
]);

/** Whole programs for materials that are not in the room. */
const UNUSED = [
  'meshlambert', 'meshmatcap', 'meshnormal', 'meshphong', 'meshtoon', 'linedashed', 'sprite', 'shadow', 'cube', 'backgroundCube', 'equirect',
].flatMap((name) => [`${name}_vert`, `${name}_frag`]);
const UNUSED_CHUNKS = [
  // PostChain grades the room and the glass separately. The renderer stays on NoToneMapping.
  'tonemapping_pars_fragment',
  // No material uses a normal map or clipping plane. Shadow maps are still used by the lights.
  'normal_fragment_maps', 'normalmap_pars_fragment', 'shadowmask_pars_fragment',
  'clipping_planes_vertex', 'clipping_planes_pars_vertex', 'clipping_planes_fragment', 'clipping_planes_pars_fragment',
  'cube_uv_reflection_fragment', 'lights_lambert_fragment', 'lights_lambert_pars_fragment', 'lights_phong_fragment', 'lights_phong_pars_fragment',
  'lights_toon_fragment', 'lights_toon_pars_fragment', 'gradientmap_pars_fragment',
];

/** What `X` means in `#ifdef X`, `#ifndef X` and `#if defined( X )`; null if it depends. */
function verdict(line: string): boolean | null {
  if (line === '#if NUM_RECT_AREA_LIGHTS > 0') return false;
  const [, how, name] = /^#(ifdef|ifndef)\s+(\w+)$/.exec(line) ?? /^#(if)\s+defined\s*\(\s*(\w+)\s*\)$/.exec(line) ?? [];
  if (!name || !NEVER.has(name)) return null;
  return how === 'ifndef';
}

/** Follow the branches that were never going to be taken, and take them out. */
export function prune(glsl: string): string {
  /** Per open #if: is it ours to delete, is this branch kept, and was the outside kept. */
  const open: { ours: boolean; keep: boolean; outer: boolean }[] = [];
  let keep = true;
  const out: string[] = [];
  const lines = glsl.split('\n');
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (/^#if/.test(line)) {
      const known = verdict(line);
      // An #elif chain is somebody else's problem.
      const ours = known !== null && !hasElif(lines, i);
      open.push({ ours, keep: ours ? known : true, outer: keep });
      if (keep && !ours) out.push(line);
      keep &&= ours ? known : true;
      continue;
    }
    const top = open[open.length - 1];
    if (top?.ours && line === '#else') keep = top.outer && !top.keep;
    else if (line === '#endif' && top) {
      open.pop();
      keep = top.outer;
      if (keep && !top.ours) out.push(line);
    } else if (keep && line) out.push(line);
  }
  if (open.length) throw new Error('lean-three: an #if in three.js never ends');
  // The four LTC helpers sit outside the area-light conditional. Keep the neighbouring BRDFs.
  return out.join('\n').replace(/^vec2 LTC_Uv\([\s\S]*?(?=^float IBLSheenBRDF\()/m, '');
}

function hasElif(lines: readonly string[], from: number): boolean {
  let depth = 0;
  for (let i = from; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (/^#if/.test(line)) depth++;
    else if (line === '#endif' && --depth === 0) return false;
    else if (depth === 1 && line.startsWith('#elif')) return true;
  }
  return false;
}

/** Swap one top-level class for a smaller one with the same front door. */
function replaceClass(code: string, name: string, body: string): string {
  const start = code.search(new RegExp(`^class ${name}\\b`, 'm'));
  const end = start < 0 ? -1 : code.indexOf('\n}\n', start);
  if (end < 0) throw new Error(`lean-three: cannot find ${name} in three.js`);
  return `${code.slice(0, start)}class ${name} ${body}${code.slice(end + 2)}`;
}

/** Saves are plain game data. No scene, geometry or material is loaded from
 * or exported to Three's JSON format. Like replaceClass, rely on the pinned
 * build's indentation and stop when its layout changes. */
export function leanCore(code: string): string {
  const method = /^\t(?:static )?(?:to|from)JSON\([^\n]*\) \{\n[\s\S]*?^\t\}$/gm;
  if (code.match(method)?.length !== 88) throw new Error('lean-three: unexpected three.core.js JSON methods');
  return code.replace(method, '');
}

/** three.module.js in, a smaller one out. */
export function leanThree(code: string): string {
  const drop = new Set<string>(UNUSED_CHUNKS);
  for (const key of UNUSED) {
    const variable = new RegExp(`^\\t${key}: ([\\w$]+)`, 'm').exec(code)?.[1];
    if (!variable) throw new Error(`lean-three: three.js has no shader called ${key}`);
    drop.add(variable);
  }
  let shaders = 0;
  code = code.replace(/^(const|var) ([\w$]+) = ("(?:[^"\\\n]|\\.)*");$/gm, (whole, kind: string, name: string, text: string) => {
    if (!text.includes('#') && !text.includes('\\n')) return whole;
    shaders++;
    return `${kind} ${name} = ${drop.delete(name) ? '""' : JSON.stringify(prune(JSON.parse(text) as string))};`;
  });
  if (shaders < 80 || drop.size) throw new Error(`lean-three: expected more shaders than ${shaders}, and these: ${[...drop].join(', ')}`);
  code = replaceClass(code, 'WebXRManager', `extends EventDispatcher {
    enabled = false; isPresenting = false;
    getEnvironmentBlendMode() {} getDepthSensingMesh() {} hasDepthSensing() { return false; } setAnimationLoop() {} dispose() {}
  }`);
  return replaceClass(code, 'PMREMGenerator', '{}');
}
