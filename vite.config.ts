import { defineConfig, type Plugin } from 'vite';
import { leanCore, leanThree } from './scripts/lean-three.ts';

/** Shaders are strings, so nobody minifies them. This takes out what the graphics card was only going to skip, and the parts of three.js nobody here has. */
const shorterShaders: Plugin = {
  name: 'shorter-shaders',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/three/build/three.core.js')) return { code: leanCore(code), map: null };
    if (id.endsWith('/three/build/three.module.js')) return { code: leanThree(code), map: null };
    if (!code.includes('/* glsl */')) return null;
    const shorter = code.replace(/\/\* glsl \*\/ `[^`]*`/g, (shader) => shader.replace(/\/\/[^\n]*/g, '').replace(/\s*\n\s*/g, '\n'));
    return { code: shorter, map: null };
  },
};

/** Everything here was made here. If anything turns up claiming to be from somewhere else, it is not coming in. */
const houseRules: Plugin = {
  name: 'house-rules',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    },
    injectTo: 'head-prepend',
  }],
};

export default defineConfig({
  base: './',
  plugins: [shorterShaders, houseRules],
  build: {
    // single-page game; three.js in one chunk is fine
    chunkSizeWarningLimit: 1200,
  },
});
