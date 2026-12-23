import { defineConfig, type Plugin } from 'vite';
import { leanThree } from './scripts/lean-three.ts';

/** Shaders are strings, so nobody minifies them. This takes out what the graphics card was only going to skip, and the parts of three.js nobody here has. */
const shorterShaders: Plugin = {
  name: 'shorter-shaders',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/three/build/three.module.js')) return { code: leanThree(code), map: null };
    if (!code.includes('/* glsl */')) return null;
    const shorter = code.replace(/\/\* glsl \*\/ `[^`]*`/g, (shader) => shader.replace(/\/\/[^\n]*/g, '').replace(/\s*\n\s*/g, '\n'));
    return { code: shorter, map: null };
  },
};

export default defineConfig({
  base: './',
  plugins: [shorterShaders],
  build: {
    // single-page game; three.js in one chunk is fine
    chunkSizeWarningLimit: 1200,
  },
});
