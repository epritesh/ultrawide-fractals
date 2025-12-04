// ========= WebGL Setup =======================================================
const canvas = document.getElementById("canvas");
const gl = canvas.getContext("webgl", { antialias: false, preserveDrawingBuffer: true });

if (!gl) alert("WebGL not supported");

const DPR_CAP = 2.0;
let renderScale = 1.0;

function resize() {
  const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1) * renderScale;
  const w = Math.floor(window.innerWidth * dpr);
  const h = Math.floor(window.innerHeight * dpr);
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = window.innerWidth + "px";
  canvas.style.height = window.innerHeight + "px";
  gl.viewport(0, 0, w, h);
}
window.addEventListener("resize", resize);

// ========== Compile Shaders ==================================================
function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s));
  return s;
}

const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
  throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);

// Fullscreen quad
const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
  -1,-1,  1,-1, -1,1,
  -1,1,   1,-1,  1,1
]), gl.STATIC_DRAW);

const locPos = gl.getAttribLocation(prog, "pos");
gl.enableVertexAttribArray(locPos);
gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

// Uniform locations
const U = {
  res: gl.getUniformLocation(prog, "u_res"),
  centerM: gl.getUniformLocation(prog, "u_centerM"),
  zoomM: gl.getUniformLocation(prog, "u_zoomM"),
  centerJ: gl.getUniformLocation(prog, "u_centerJ"),
  zoomJ: gl.getUniformLocation(prog, "u_zoomJ"),
  juliaC: gl.getUniformLocation(prog, "u_juliaC"),
  iter: gl.getUniformLocation(prog, "u_iter"),
  palette: gl.getUniformLocation(prog, "u_palette"),
};

// ========== UI state =========================================================
const ui = {
  iter: document.getElementById("iter"),
  zoomSpeed: document.getElementById("zoomSpeed"),
  cx: document.getElementById("cx"),
  cy: document.getElementById("cy"),
  palette: document.getElementById("palette"),
  scale: document.getElementById("scale"),
  resetBtn: document.getElementById("resetBtn"),
  shotBtn: document.getElementById("shotBtn"),
  fsBtn: document.getElementById("fsBtn"),
  focusLabel: document.getElementById("focusLabel"),
  fps: document.getElementById("fps"),
  zoom: document.getElementById("zoom"),
};

let state = {
  centerM: { x: -0.5, y: 0.0 },
  zoomM: 0.0,
  centerJ: { x: 0.0, y: 0.0 },
  zoomJ: 0.0,
  juliaC: { x: parseFloat(ui.cx.value), y: parseFloat(ui.cy.value) },
  iter: parseInt(ui.iter.value, 10),
  palette: 0,
  focus: "mandelbrot",
};

function setFocus(f) {
  state.focus = f;
  ui.focusLabel.textContent = `Focus: ${f[0].toUpperCase() + f.slice(1)}`;
}
setFocus("mandelbrot");

// Hook UI
ui.iter.oninput = () => state.iter = parseInt(ui.iter.value);
ui.cx.oninput = () => state.juliaC.x = parseFloat(ui.cx.value);
ui.cy.oninput = () => state.juliaC.y = parseFloat(ui.cy.value);
ui.palette.oninput = () => state.palette = ui.palette.selectedIndex;
ui.scale.oninput = () => { renderScale = parseFloat(ui.scale.value); resize(); };

ui.resetBtn.onclick = () => {
  state.centerM = { x:-0.5, y:0 };
  state.centerJ = { x:0, y:0 };
  state.zoomM = 0;
  state.zoomJ = 0;
};

ui.fsBtn.onclick = () => {
  if (!document.fullscreenElement) canvas.requestFullscreen();
  else document.exitFullscreen();
};

ui.shotBtn.onclick = () => {
  const a = document.createElement("a");
  a.download = "fractals.png";
  a.href = canvas.toDataURL();
  a.click();
};

// ========= Interaction: Pan + Zoom ==========================================

let dragging = false;
let last = { x:0, y:0 };

canvas.onmousedown = e => {
  dragging = true;
  last.x = e.clientX;
  last.y = e.clientY;
};

window.onmouseup = () => dragging = false;

window.onmousemove = e => {
  if (!dragging) return;
  const dx = e.clientX - last.x;
  const dy = e.clientY - last.y;
  last.x = e.clientX;
  last.y = e.clientY;

  const side = state.focus === "mandelbrot" ? "M" : "J";
  const zoom = side === "M" ? state.zoomM : state.zoomJ;

  const scale = Math.pow(0.5, zoom);
  const aspect = canvas.width / canvas.height;

  const panX = (dx / canvas.height) * scale * aspect * 2.0;
  const panY = -(dy / canvas.height) * scale * 2.0;

  if (side === "M") {
    state.centerM.x -= panX;
    state.centerM.y -= panY;
  } else {
    state.centerJ.x -= panX;
    state.centerJ.y -= panY;
  }
};

canvas.onmousemove = null;

canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const targetSide = e.clientX < window.innerWidth * 0.5 ? "M" : "J";
  const zoomKey = targetSide === "M" ? "zoomM" : "zoomJ";
  const centerKey = targetSide === "M" ? "centerM" : "centerJ";

  const dir = e.deltaY < 0 ? 1 : -1;
  const factor = dir * (0.10 * parseFloat(ui.zoomSpeed.value));

  state[zoomKey] += factor;
});

// Double-click: change focus
canvas.addEventListener("dblclick", e => {
  const left = e.clientX < window.innerWidth * 0.5;
  setFocus(left ? "mandelbrot" : "julia");
});

// ========== Render Loop + FPS ================================================
let lastTS = performance.now();
let fpsSmooth = 0;

function render(ts) {
  resize();

  gl.uniform2f(U.res, canvas.width, canvas.height);
  gl.uniform2f(U.centerM, state.centerM.x, state.centerM.y);
  gl.uniform1f(U.zoomM, state.zoomM);
  gl.uniform2f(U.centerJ, state.centerJ.x, state.centerJ.y);
  gl.uniform1f(U.zoomJ, state.zoomJ);
  gl.uniform2f(U.juliaC, state.juliaC.x, state.juliaC.y);
  gl.uniform1i(U.iter, state.iter);
  gl.uniform1i(U.palette, state.palette);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // FPS
  const dt = ts - lastTS;
  lastTS = ts;
  const currentFPS = 1000 / dt;
  fpsSmooth = fpsSmooth * 0.9 + currentFPS * 0.1;
  ui.fps.textContent = fpsSmooth.toFixed(1);

  ui.zoom.textContent = `${state.zoomM.toFixed(2)} / ${state.zoomJ.toFixed(2)}`;

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
