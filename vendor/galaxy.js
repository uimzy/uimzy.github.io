/*
 * Galaxy — React Bits (JavaScript + CSS variant), ported to a dependency-free
 * WebGL2 script for the static portfolio replica.
 * Source: https://reactbits.dev/backgrounds/galaxy
 *
 * Mounts a flying starfield into the hero background layer and hides the
 * original `aero-shards` canvas via CSS in index.html.
 *
 * Tweak CONFIG below (or window.GALAXY_CONFIG / URL query) to change the look.
 */
(function () {
  'use strict';

  var CONFIG = {
    density: 1,
    glowIntensity: 0.3,
    flareIntensity: 1,
    starSpeed: 0.3,
    mouseRepulsion: true,
    clickWarp: true,
    hueShift: 140,
    saturation: 0,
    starSize: 0.6,
    twinkleIntensity: 0.3,
    speed: 1,
    rotationSpeed: 0.1,
    layers: 4,
    direction: 'forward',
    mouseInteraction: true,
    repulsionStrength: 2,
    autoCenterRepulsion: 0,
    transparent: true,
    lightMode: false,
    starColors: ['#ffffff', '#bfe3ff', '#8fb8ff'],
    focal: [0.5, 0.5],
    rotation: [1, 0],
    backgroundColor: '#000000',
    intro: true,
    disableAnimation: false,
    opacity: 1,
    dpr: undefined
  };

  var MAX_LAYERS = 8;
  var MAX_COLORS = 4;
  var INTRO_SECONDS = 2.2;

  var VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

  var FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uFocal;
uniform vec2 uRotation;
uniform float uGloss;
uniform float uDepth;
uniform float uDensity;
uniform float uHueShift;
uniform float uSpeed;
uniform vec2 uMouse;
uniform float uStarGlow;
uniform float uFlareGain;
uniform float uSquash;
uniform float uSaturation;
uniform float uMouseRepulsion;
uniform float uTwinkleIntensity;
uniform float uRotationAngle;
uniform float uRepulsionStrength;
uniform float uMouseActiveFactor;
uniform float uAutoCenterRepulsion;
uniform int uLayers;
uniform vec3 uColors[${MAX_COLORS}];
uniform int uColorCount;
uniform float uWarp;
uniform float uReveal;
uniform float uMode;
uniform vec3 uBackground;
uniform float uOpacity;
out vec4 outColor;

#define STAR_COLOR_CUTOFF 0.2
#define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
#define PERIOD 3.0

float Hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float tri(float x) {
  return abs(fract(x) * 2.0 - 1.0);
}

float tris(float x) {
  float t = fract(x);
  return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0));
}

float trisn(float x) {
  float t = fract(x);
  return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0;
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

float Star(vec2 uv, float flare, vec2 radial, float invReach) {
#ifdef WARP
  float along = dot(uv, radial);
  float d = sqrt(max(dot(uv, uv) - uSquash * along * along, 0.0));
#else
  float d = length(uv);
#endif
  float m = uStarGlow / d;
  float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * flare * uFlareGain;
  uv *= MAT45;
  rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * 0.3 * flare * uFlareGain;
  m *= smoothstep(1.0, 0.2, d * invReach);
#ifdef WARP
  m *= mix(1.0, smoothstep(1.0, 0.55, length(uv) * invReach), min(uWarp * 4.0, 1.0));
#endif
  return m;
}

vec3 StarLayer(vec2 uv, vec2 radial, vec2 repelAt, float pushCells, float spread) {
  vec3 col = vec3(0.0);
  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 si = id + offset;
      float seed = Hash21(si);
      float size = fract(seed * 345.32);
      float glossLocal = tri(uGloss / (PERIOD * seed + 1.0));
      float flareSize = smoothstep(0.9, 1.0, size) * glossLocal;

#ifdef PALETTE
      float pick = Hash21(si + 7.0) * float(uColorCount);
      vec3 base = uColors[int(min(floor(pick), float(uColorCount - 1)))];
#else
      float red = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 1.0)) + STAR_COLOR_CUTOFF;
      float blu = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 3.0)) + STAR_COLOR_CUTOFF;
      float grn = min(red, blu) * seed;
      vec3 base = vec3(red, grn, blu);
      float hue = atan(base.g - base.r, base.b - base.r) / (2.0 * 3.14159) + 0.5;
      hue = fract(hue + uHueShift / 360.0);
      float sat = length(base - vec3(dot(base, vec3(0.299, 0.587, 0.114)))) * uSaturation;
      float val = max(max(base.r, base.g), base.b);
      base = hsv2rgb(vec3(hue, sat, val));
#endif

      vec2 pad = vec2(tris(seed * 34.0 + uTime * uSpeed / 10.0), tris(seed * 38.0 + uTime * uSpeed / 30.0)) - 0.5;
      vec2 shift = vec2(0.0);
      float invReach = 1.0;
#ifdef REPEL
      vec2 away = si + 0.5 + pad - repelAt;
      float dist = length(away);
      float q = dist * spread;
      float cells = pushCells * exp(-q * q);
      float moved = cells * inversesqrt(1.0 + cells * cells * 2.78);
      shift = away * (moved / max(dist, 0.0001));
      invReach = 1.0 / (1.0 - moved);
#endif
      float star = Star(gv - offset - pad - shift, flareSize, radial, invReach);
      float twinkle = trisn(uTime * uSpeed + seed * 6.2831) * 0.5 + 1.0;
      twinkle = mix(1.0, twinkle, uTwinkleIntensity);
      col += star * twinkle * size * base;
    }
  }
  return col;
}

void main() {
  vec2 focalPx = uFocal * uResolution;
  vec2 uv = (gl_FragCoord.xy - focalPx) / uResolution.y;
  vec2 mouseNorm = uMouse - vec2(0.5);

  vec2 repelAt = vec2(0.0);
  float strength = 0.0;
  float push = 0.0;
  if (uAutoCenterRepulsion > 0.0) {
    strength = uAutoCenterRepulsion;
    push = strength * 0.05;
  } else if (uMouseRepulsion > 0.5) {
    repelAt = (uMouse * uResolution - focalPx) / uResolution.y;
    strength = max(uRepulsionStrength, 0.0);
    push = strength * 0.05 * uMouseActiveFactor;
  } else {
    uv += mouseNorm * 0.1 * uMouseActiveFactor;
  }
  float radius = 0.16 + 0.04 * strength;

  vec2 radial = length(uv) > 0.0001 ? normalize(uv) : vec2(1.0, 0.0);
  float angle = uRotationAngle;
  uv = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * uv;
  uv = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * uv;
  radial = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * radial;
  radial = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * radial;
  repelAt = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * repelAt;
  repelAt = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * repelAt;

  vec3 col = vec3(0.0);
  float layers = float(uLayers);
  for (int k = 0; k < ${MAX_LAYERS}; k++) {
    if (k >= uLayers) break;
    float i = float(k) / layers;
    float depth = fract(i + uDepth);
    float scale = mix(20.0 * uDensity, 0.5 * uDensity, depth);
    float fade = depth * smoothstep(1.0, 0.9, depth);
    vec2 offset = vec2(i * 453.32);
    col += StarLayer(uv * scale + offset, radial, repelAt * scale + offset, push * scale, 1.0 / (scale * radius)) * fade;
  }
  col *= uReveal;

  if (uMode > 1.5) {
    vec3 lit = col * smoothstep(0.0, 0.3, length(col));
    float energy = max(max(lit.r, lit.g), lit.b);
    vec3 tint = lit / max(energy, 0.0001);
    vec3 ink = tint * (0.16 / max(dot(tint, vec3(0.2126, 0.7152, 0.0722)), 0.16));
    float coverage = pow(min(energy * 1.3, 1.0), 1.3) * 0.92 * uOpacity;
    outColor = uMode > 2.5 ? vec4(ink * coverage, coverage) : vec4(mix(uBackground, ink, coverage), 1.0);
  } else if (uMode > 0.5) {
    float alpha = min(smoothstep(0.0, 0.3, length(col)), 1.0) * uOpacity;
    outColor = vec4(col * alpha, alpha);
  } else {
    outColor = vec4(mix(uBackground, col, uOpacity), 1.0);
  }
}`;

  var clamp = function (value, min, max) { return Math.min(max, Math.max(min, value)); };
  var keyOf = function (palette, repel, warp) { return (palette ? 4 : 0) + (repel ? 2 : 0) + (warp ? 1 : 0); };

  var start = function (gl, palette, repel, warp) {
    var defines = (palette ? '#define PALETTE\n' : '') + (repel ? '#define REPEL\n' : '') + (warp ? '#define WARP\n' : '');
    var program = gl.createProgram();
    var vertex = gl.createShader(gl.VERTEX_SHADER);
    var fragment = gl.createShader(gl.FRAGMENT_SHADER);
    if (!program || !vertex || !fragment) return null;
    gl.shaderSource(vertex, VERTEX);
    gl.shaderSource(fragment, FRAGMENT.replace('\n', '\n' + defines));
    gl.compileShader(vertex);
    gl.compileShader(fragment);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, 'aPosition');
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return program;
  };

  var finish = function (gl, program) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    var uniforms = {};
    var count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < count; i++) {
      var info = gl.getActiveUniform(program, i);
      if (info) uniforms[info.name.replace('[0]', '')] = gl.getUniformLocation(program, info.name);
    }
    return { program: program, uniforms: uniforms };
  };

  function createGalaxy(container, canvas, userOpts) {
    var opts = {};
    var key;
    for (key in CONFIG) if (Object.prototype.hasOwnProperty.call(CONFIG, key)) opts[key] = CONFIG[key];
    for (key in userOpts) if (Object.prototype.hasOwnProperty.call(userOpts, key)) opts[key] = userOpts[key];

    var gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false
    });
    if (!gl) return function () {};

    var parallel = gl.getExtension('KHR_parallel_shader_compile');
    var programs = new Map();
    var entry = function (palette, repel, warp) {
      var k = keyOf(palette, repel, warp);
      var found = programs.get(k);
      if (!found) {
        found = { program: start(gl, palette, repel, warp), linked: null, done: false };
        programs.set(k, found);
      }
      return found;
    };
    var variant = function (palette, repel, warp, wait) {
      var found = entry(palette, repel, warp);
      if (!found.done && found.program) {
        if (!wait && parallel && !gl.getProgramParameter(found.program, parallel.COMPLETION_STATUS_KHR)) return null;
        found.linked = finish(gl, found.program);
        found.done = true;
      }
      return found.linked;
    };

    var paletteArr = Array.isArray(opts.starColors) ? opts.starColors.filter(Boolean).slice(0, MAX_COLORS) : [];
    var settings = {
      focal: Array.isArray(opts.focal) ? opts.focal : [0.5, 0.5],
      rotation: Array.isArray(opts.rotation) ? opts.rotation : [1, 0],
      starSpeed: opts.starSpeed,
      density: Math.max(0.01, opts.density),
      hueShift: opts.hueShift,
      disableAnimation: opts.disableAnimation,
      speed: opts.speed,
      mouseInteraction: opts.mouseInteraction,
      glowIntensity: Math.max(0, opts.glowIntensity),
      saturation: Math.max(0, opts.saturation),
      mouseRepulsion: opts.mouseRepulsion,
      repulsionStrength: opts.repulsionStrength,
      twinkleIntensity: clamp(opts.twinkleIntensity, 0, 1),
      rotationSpeed: opts.rotationSpeed,
      autoCenterRepulsion: Math.max(0, opts.autoCenterRepulsion),
      transparent: opts.transparent,
      lightMode: opts.lightMode,
      palette: paletteArr,
      starSize: Math.max(0, opts.starSize),
      flareIntensity: Math.max(0, opts.flareIntensity),
      layers: clamp(Math.round(opts.layers), 2, MAX_LAYERS),
      reverse: opts.direction === 'backward',
      clickWarp: opts.clickWarp,
      intro: opts.intro,
      backgroundColor: opts.backgroundColor,
      opacity: clamp(opts.opacity, 0, 1),
      dpr: opts.dpr
    };

    var initial = settings;
    if (!variant(initial.palette.length > 0, false, false, true)) {
      programs.forEach(function (found) { if (found.program) gl.deleteProgram(found.program); });
      return function () {};
    }

    var buffer = gl.createBuffer();
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    var probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cache = new Map();
    var parse = function (value, fallback) {
      if (!value) return fallback;
      var k = String(value);
      if (cache.has(k)) return cache.get(k);
      var rgb = fallback;
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = '#000000';
        probe.fillStyle = k;
        probe.fillRect(0, 0, 1, 1);
        var d = probe.getImageData(0, 0, 1, 1).data;
        rgb = [d[0] / 255, d[1] / 255, d[2] / 255];
      }
      cache.set(k, rgb);
      return rgb;
    };
    var colors = new Float32Array(MAX_COLORS * 3);

    var pointer = { x: 0.5, y: 0.5, inside: false };
    var state = {
      time: 0, gloss: 0, depth: 0, angle: 0,
      mx: 0.5, my: 0.5, active: 0, boost: 0,
      reveal: settings.intro && !reduce ? 0 : 1
    };
    var raf = 0, last = 0, visible = true;

    var render = function () {
      var s = settings;
      s.palette.forEach(function (value, index) { colors.set(parse(value, [1, 1, 1]), index * 3); });
      var mode = s.lightMode ? (s.transparent ? 3 : 2) : s.transparent ? 1 : 0;
      var background = parse(s.backgroundColor, s.lightMode ? [1, 1, 1] : [0, 0, 0]);
      var reveal = state.reveal;
      var hasPalette = s.palette.length > 0;
      var repel = s.autoCenterRepulsion > 0 || (s.mouseRepulsion && s.repulsionStrength > 0 && state.active > 0);
      var warp = state.boost > 0;
      var base = variant(hasPalette, false, false, true);
      if (!base) return;
      var program = (repel || warp ? variant(hasPalette, repel, warp, false) : null) || base;
      var u = program.uniforms;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.uniform1f(u.uTime, state.time);
      gl.uniform2f(u.uResolution, canvas.width, canvas.height);
      gl.uniform2f(u.uFocal, s.focal[0], s.focal[1]);
      gl.uniform2f(u.uRotation, s.rotation[0], s.rotation[1]);
      gl.uniform1f(u.uGloss, state.gloss);
      gl.uniform1f(u.uDepth, state.depth);
      gl.uniform1f(u.uDensity, s.density);
      gl.uniform1f(u.uHueShift, s.hueShift);
      gl.uniform1f(u.uSpeed, s.speed);
      gl.uniform2f(u.uMouse, state.mx, state.my);
      var stretch = 1 + state.boost * 5;
      gl.uniform1f(u.uStarGlow, (0.05 * s.glowIntensity * s.starSize) / Math.pow(stretch, 0.6));
      gl.uniform1f(u.uFlareGain, s.glowIntensity * s.flareIntensity);
      gl.uniform1f(u.uSquash, 1 - 1 / (stretch * stretch));
      gl.uniform1f(u.uSaturation, s.saturation);
      gl.uniform1f(u.uMouseRepulsion, s.mouseRepulsion ? 1 : 0);
      gl.uniform1f(u.uTwinkleIntensity, s.twinkleIntensity);
      gl.uniform1f(u.uRotationAngle, state.angle);
      gl.uniform1f(u.uRepulsionStrength, s.repulsionStrength);
      gl.uniform1f(u.uMouseActiveFactor, state.active);
      gl.uniform1f(u.uAutoCenterRepulsion, s.autoCenterRepulsion);
      gl.uniform1i(u.uLayers, s.layers);
      gl.uniform3fv(u.uColors, colors);
      gl.uniform1i(u.uColorCount, s.palette.length);
      gl.uniform1f(u.uWarp, state.boost);
      var fade = Math.min(1, reveal / 0.35);
      gl.uniform1f(u.uReveal, fade * fade * (3 - 2 * fade));
      gl.uniform1f(u.uMode, mode);
      gl.uniform3fv(u.uBackground, background);
      gl.uniform1f(u.uOpacity, s.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    var frame = function (now) {
      raf = 0;
      if (!visible || document.hidden) return;
      var s = settings;
      var dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      var motion = s.disableAnimation || reduce ? 0 : 1;
      if (s.intro && !reduce && state.reveal < 1) {
        state.reveal = Math.min(1, state.reveal + dt / INTRO_SECONDS);
        state.boost = Math.max(state.boost, Math.pow(1 - state.reveal, 2) * 1.4);
      } else if (!s.intro || reduce) {
        state.reveal = 1;
      }
      var flight = (s.starSpeed / 10) * (s.reverse ? -1 : 1);
      state.time += dt * motion;
      state.gloss += dt * flight * motion;
      state.depth += dt * flight * s.speed * motion * (1 + state.boost * 14);
      state.angle += dt * s.rotationSpeed * motion;
      state.boost *= Math.exp(-dt * 1.3);
      if (state.boost < 0.001) state.boost = 0;

      var follow = 1 - Math.exp(-dt / 0.325);
      var engaged = s.mouseInteraction && pointer.inside && !reduce;
      if (engaged) {
        state.mx += (pointer.x - state.mx) * follow;
        state.my += (pointer.y - state.my) * follow;
      }
      var target = engaged ? 1 : 0;
      state.active += (target - state.active) * follow;
      if (Math.abs(target - state.active) < 0.001) state.active = target;

      render();
      var busy = motion > 0 || state.boost > 0 || state.active !== target || state.reveal < 1;
      if (busy) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    var wake = function () { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };

    var resize = function () {
      var width = Math.max(1, container.clientWidth);
      var height = Math.max(1, container.clientHeight);
      var ratio = Math.min(settings.dpr || window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      render();
      wake();
    };

    var locate = function (event) {
      var rect = container.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      pointer.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      pointer.x = x / Math.max(1, rect.width);
      pointer.y = 1 - y / Math.max(1, rect.height);
    };
    var onPointerMove = function (event) { locate(event); wake(); };
    var onPointerDown = function (event) {
      if (!pointer.inside || !settings.clickWarp || reduce) return;
      locate(event);
      state.boost = Math.min(1.6, state.boost + 1);
      wake();
    };
    var onPointerUp = function (event) { if (event.pointerType !== 'mouse') pointer.inside = false; };
    var onPointerLeave = function () { pointer.inside = false; };
    var onVisibility = function () { last = 0; wake(); };

    var resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    var intersection = new IntersectionObserver(function (entries) {
      visible = entries.some(function (entry) { return entry.isIntersecting; });
      if (visible) { last = 0; wake(); }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    resize();

    var repelling = initial.autoCenterRepulsion > 0 || (initial.mouseInteraction && initial.mouseRepulsion);
    var tinted = initial.palette.length > 0;
    if (initial.clickWarp || initial.intro) entry(tinted, false, true);
    if (repelling) entry(tinted, true, false);
    if (repelling && initial.clickWarp) entry(tinted, true, true);

    return function () {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      programs.forEach(function (found) { if (found.program) gl.deleteProgram(found.program); });
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
    };
  }

  function mount() {
    var host = document.querySelector('.portfolio-hero-aero');
    if (!host) return false;
    if (window.__galaxyCleanup) {
      try { window.__galaxyCleanup(); } catch (e) {}
      window.__galaxyCleanup = null;
    }
    var prior = host.querySelector('.galaxy-root');
    if (prior && prior.parentNode) prior.parentNode.removeChild(prior);

    var root = document.createElement('div');
    root.className = 'galaxy-root';
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:0;';
    var canvas = document.createElement('canvas');
    canvas.className = 'galaxy-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;';
    root.appendChild(canvas);
    host.appendChild(root);

    // Runtime overrides via window.GALAXY_CONFIG or URL query params.
    var opts = {};
    var query = {};
    try {
      var qs = new URLSearchParams(window.location.search);
      qs.forEach(function (v, k) { query[k] = v; });
    } catch (e) {}
    var numKeys = ['density', 'glowIntensity', 'flareIntensity', 'starSpeed', 'speed', 'rotationSpeed',
      'layers', 'hueShift', 'saturation', 'starSize', 'twinkleIntensity', 'repulsionStrength',
      'autoCenterRepulsion', 'opacity'];
    numKeys.forEach(function (k) {
      if (query[k] !== undefined) {
        var n = parseFloat(query[k]);
        if (!isNaN(n)) opts[k] = n;
      }
    });
    if (query.starColors || query.colors) {
      var raw = query.starColors || query.colors;
      opts.starColors = raw.split(',').map(function (c) { return '#' + c.replace(/^#/, ''); });
    }
    if (query.direction) opts.direction = query.direction;
    if (query.noRepulsion === '1') opts.mouseRepulsion = false;
    if (query.noWarp === '1') opts.clickWarp = false;
    if (window.GALAXY_CONFIG) {
      for (var k in window.GALAXY_CONFIG) if (Object.prototype.hasOwnProperty.call(window.GALAXY_CONFIG, k)) opts[k] = window.GALAXY_CONFIG[k];
    }
    Object.keys(opts).forEach(function (k) {
      if (opts[k] === undefined || (typeof opts[k] === 'number' && isNaN(opts[k]))) delete opts[k];
    });

    try { window.__galaxyCleanup = createGalaxy(root, canvas, opts); }
    catch (err) { /* WebGL2 unavailable — leave hero as-is */ }
    return true;
  }

  // React hydration replaces dynamically-injected nodes if we mount too early.
  // Mount once the host is stable, then guard briefly and re-mount if React removes our node.
  function stableMount() {
    if (!window.__galaxyMountedOnce) {
      window.__galaxyMountedOnce = true;
      mount();
      var guardTries = 0;
      var guard = new MutationObserver(function () {
        var host = document.querySelector('.portfolio-hero-aero');
        if (host && !host.querySelector('.galaxy-root') && guardTries < 8) {
          guardTries += 1;
          mount();
        }
        if (guardTries >= 8 || (host && host.querySelector('.galaxy-root') && guardTries > 0)) {
          window.setTimeout(function () { guard.disconnect(); }, 500);
        }
      });
      guard.observe(document.documentElement, { childList: true, subtree: true });
      window.setTimeout(function () { guard.disconnect(); }, 6000);
    }
  }

  function boot() {
    if (document.querySelector('.portfolio-hero-aero')) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          window.setTimeout(stableMount, 250);
        });
      });
    } else if (!window.__galaxyBootRetries || window.__galaxyBootRetries++ < 100) {
      window.setTimeout(boot, 50);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__mountGalaxy = function () { window.__galaxyMountedOnce = true; return mount(); };
})();
