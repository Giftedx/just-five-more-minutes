/** SwiftShader stalls when Chrome presents a WebGL canvas directly. Keep it
 * for input and drawing, but show completed frames from a pixel pack buffer. */
export function softwareDisplay(source: HTMLCanvasElement) {
  const gl = source.getContext('webgl2');
  const driver = gl?.getExtension('WEBGL_debug_renderer_info');
  if (!gl || !driver || !/swiftshader/i.test(gl.getParameter(driver.UNMASKED_RENDERER_WEBGL))) return null;

  const screen = document.createElement('canvas');
  const ctx = screen.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) return null;
  let buffer: WebGLBuffer | null = gl.createBuffer();
  if (!buffer) return null;
  let fence: WebGLSync | null = null;
  let frame: ImageData | null = null;
  let pending = 0;
  screen.setAttribute('aria-hidden', 'true');
  // WebGL rows run bottom to top. Flip the display instead of copying rows.
  screen.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transform:scaleY(-1)';
  source.after(screen);
  source.style.opacity = '0';

  const direct = () => {
    screen.remove();
    source.style.opacity = '';
    gl.deleteBuffer(buffer);
    buffer = null;
  };
  source.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(pending);
    fence = frame = null;
    buffer = null;
  });
  source.addEventListener('webglcontextrestored', () => {
    if (screen.isConnected) {
      buffer = gl.createBuffer();
      if (!buffer) direct();
    }
  });

  const show = () => {
    if (!fence || !frame || gl.isContextLost() || !screen.isConnected) return;
    const state = gl.clientWaitSync(fence, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) {
      pending = requestAnimationFrame(show);
      return;
    }
    gl.deleteSync(fence);
    fence = null;
    if (state === gl.WAIT_FAILED) return direct();
    const { width, height } = frame;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, frame.data);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) return;
    if (screen.width !== width) screen.width = width;
    if (screen.height !== height) screen.height = height;
    ctx.putImageData(frame, 0, 0);
  };

  const send = () => {
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    if (!buffer || !w || !h || gl.isContextLost()) return;
    if (fence) {
      cancelAnimationFrame(pending);
      show();
      if (fence || !buffer) return;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    if (!frame || frame.width !== w || frame.height !== h) frame = new ImageData(w, h);
    // Orphan the previous transfer's storage before writing the next frame.
    gl.bufferData(gl.PIXEL_PACK_BUFFER, frame.data.byteLength, gl.STREAM_READ);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return direct();
    gl.flush();
    pending = requestAnimationFrame(show);
  };
  return { send, ready: () => !fence };
}

/** A postcard needs its own full-size frame before the live viewport is
 * restored. Use a separate pack buffer so it cannot replace a pending frame. */
export function copyStill(source: HTMLCanvasElement, target: HTMLCanvasElement): void {
  const gl = source.getContext('webgl2');
  const ctx = target.getContext('2d')!;
  const driver = gl?.getExtension('WEBGL_debug_renderer_info');
  const buffer = gl && driver && /swiftshader/i.test(gl.getParameter(driver.UNMASKED_RENDERER_WEBGL)) ? gl.createBuffer() : null;
  if (!gl || !buffer) {
    ctx.drawImage(source, 0, 0);
    return;
  }
  const { width, height } = target;
  const image = ctx.createImageData(width, height);
  const bytes = image.data;
  try {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.byteLength, gl.STREAM_READ);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
  } finally {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
  }
  const stride = width * 4, row = new Uint8ClampedArray(stride);
  for (let a = 0, b = bytes.length - stride; a < b; a += stride, b -= stride) {
    row.set(bytes.subarray(a, a + stride));
    bytes.copyWithin(a, b, b + stride);
    bytes.set(row, b);
  }
  ctx.putImageData(image, 0, 0);
}
