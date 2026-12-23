import { defineConfig, type Plugin } from 'vite';

/** Shaders are strings, so nobody minifies them. This takes out what the graphics card was only going to skip. */
const shorterShaders: Plugin = {
  name: 'shorter-shaders',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    // three.js ships its own with the comments out but the indentation in.
    if (id.includes('/three/build/')) return { code: code.replace(/\\n(?:\\t)+/g, '\\n'), map: null };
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
