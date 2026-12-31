/**
 * Draws the land by lamplight: one sheet of points laid over the window, lifted to the real heights
 * and lit from the north west. Three patches lie in each other, the widest first; each finer one
 * melts in at its edges. WebGL 2 alone, no library. What to draw is decided in `landZoomStage.ts`.
 */
import { type Land, halve } from './landData';

export interface Layer { land: Land; shown: number }
export interface Scene {
  target: [number, number, number]; eye: [number, number, number];
  cos: number; sin: number; tanX: number; tanY: number; shiftX: number; shiftY: number;
  /** How much taller than life the hills stand. */
  tall: number;
  across: number; soft: number; distance: number; floor: number;
  /** Everything outside this oval sinks into the dark. */
  lamp: [number, number, number, number]; dim: number;
  ground: [number, number, number];
}

const HEIGHTS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D asia, region, place; uniform vec4 asiaBox, regionBox, placeBox; uniform float regionShown, placeShown, soft; uniform vec3 wide;
float lod(vec4 b, float n) { return max(0., log2(soft / ((b.z - b.x) / n))); }
vec2 inBox(vec2 p, vec4 b) { return (p - b.xy) / (b.zw - b.xy); }
float edge(vec2 u) { vec2 e = min(u, 1. - u); return smoothstep(0., .24, min(e.x, e.y)); }
float heightAt(vec2 p) {
  float h = textureLod(asia, inBox(p, asiaBox), lod(asiaBox, wide.x)).r;
  if (regionShown > 0.) { vec2 u = inBox(p, regionBox); float m = edge(u) * regionShown; if (m > 0.) h = mix(h, textureLod(region, u, lod(regionBox, wide.y)).r, m); }
  if (placeShown > 0.) { vec2 u = inBox(p, placeBox); float m = edge(u) * placeShown; if (m > 0.) h = mix(h, textureLod(place, u, lod(placeBox, wide.z)).r, m); }
  return h;
}
float grain(vec2 p) {
  float t = (asiaBox.z - asiaBox.x) / wide.x;
  if (regionShown > 0.) t = mix(t, (regionBox.z - regionBox.x) / wide.y, edge(inBox(p, regionBox)) * regionShown);
  if (placeShown > 0.) t = mix(t, (placeBox.z - placeBox.x) / wide.z, edge(inBox(p, placeBox)) * placeShown);
  return t;
}`;

const LIFT = `${HEIGHTS}
layout(location = 0) in vec2 spot; uniform vec3 target, eye; uniform vec2 turn, lens, shift; uniform float tall; out vec2 at; out float away;
void main() {
  vec2 n = spot - shift;
  vec3 ray = vec3(n.x * lens.x, n.y * lens.y * turn.x + turn.y, n.y * lens.y * turn.y - turn.x);
  ray.z = min(ray.z, -.09);
  vec3 ground = eye + ray * ((target.z - eye.z) / ray.z);
  at = vec2(ground.x, -ground.y);
  vec3 from = vec3(ground.xy, heightAt(at) * tall) - eye;
  float z = from.y * turn.y - from.z * turn.x, y = from.y * turn.x + from.z * turn.y;
  away = z;
  gl_Position = vec4(from.x / lens.x + shift.x * z, y / lens.y + shift.y * z, (z - .02) / (z + .02) * z, z);
}`;

const LIGHT = `${HEIGHTS}
in vec2 at; in float away; out vec4 colour; uniform float tall, across, distance_, dim, floor_; uniform vec4 lamp; uniform vec3 ground;
void main() {
  float e = max(max(across * .0016, soft * .8), grain(at) * 1.1), h = heightAt(at);
  float dx = heightAt(at + vec2(e, 0.)) - heightAt(at - vec2(e, 0.)), dy = heightAt(at + vec2(0., e)) - heightAt(at - vec2(0., e));
  float steep = tall * 1.25 / (2. * e) * mix(1.05, .62, smoothstep(3., 14., across) * (1. - smoothstep(30., 90., across)));
  float land = smoothstep(0., .012, h), top = clamp(h / mix(1.7, 5.2, smoothstep(18., 130., across)), 0., 1.);
  float facing = clamp(dot(normalize(vec3(-dx * steep, dy * steep, 1.)), normalize(vec3(-.62, .5, .5))) * .95 + .08, 0., 1.);
  vec3 c = mix(vec3(.070, .064, .056), vec3(.225, .192, .146), smoothstep(.12, .68, facing));
  c = mix(c, vec3(.80, .69, .50), pow(smoothstep(.58, 1., facing), 1.8) * (mix(.42, .18, smoothstep(2., 12., across)) + .62 * top)) * (.6 + .75 * top);
  float valley = smoothstep(.55, -.25, (h - floor_) / .45) * (1. - smoothstep(2., 9., across));
  c = mix(ground * vec3(.80, .82, .86), mix(c, ground * 1.5, valley * .42), land);
  float shore = 1. - smoothstep(0., 1.8, abs(h - .004) / max(fwidth(h), 1e-5));
  c += vec3(.52, .43, .29) * shore * .22 * smoothstep(4., 30., across);
  vec2 r = (at - lamp.xy) / lamp.zw;
  c *= mix(1., mix(.3, 1.12, exp(-pow(dot(r, r), 1.6) * .75)), dim);
  c = mix(c, ground, smoothstep(1.12, mix(2.7, 2.3, 1. - smoothstep(1., 9., across)), away / distance_));
  vec2 u = inBox(at, asiaBox); u = min(u, 1. - u);
  colour = vec4(mix(ground, c, smoothstep(0., .07, min(u.x, u.y))), 1.);
}`;

export class LandDrawing {
  private readonly gl: WebGL2RenderingContext;
  private program!: WebGLProgram;
  private places = new Map<string, WebGLUniformLocation | null>();
  private textures = new Map<Land, WebGLTexture>();
  private points = 0;

  /** Throws when this browser cannot draw it. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly fine: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) throw new Error('WebGL 2 is not here');
    this.gl = gl;
    this.prepare();
  }

  /** Again after the browser took the canvas away, as phones do in the background. */
  prepare() {
    const { gl } = this, program = gl.createProgram()!;
    for (const [kind, source] of [[gl.VERTEX_SHADER, LIFT], [gl.FRAGMENT_SHADER, LIGHT]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'The land could not be drawn');
    gl.useProgram(program);
    this.program = program; this.places.clear(); this.textures.clear();
    // Wider than the window, and longer towards the reader, so tall ground at the edge still fills it.
    const nx = this.fine ? 380 : 200, ny = this.fine ? 300 : 330, spots = new Float32Array((nx + 1) * (ny + 1) * 2), corners = new Uint32Array(nx * ny * 6);
    for (let row = 0, i = 0; row <= ny; row += 1) for (let col = 0; col <= nx; col += 1) { spots[i++] = -1.18 + (2.36 * col) / nx; spots[i++] = -2.3 + (3.52 * row) / ny; }
    for (let row = 0, i = 0; row < ny; row += 1) for (let col = 0; col < nx; col += 1) { const a = row * (nx + 1) + col, b = a + nx + 1; corners.set([a, a + 1, b, b, a + 1, b + 1], i); i += 6; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, spots, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    ['asia', 'region', 'place'].forEach((name, unit) => gl.uniform1i(this.at(name), unit));
    this.points = corners.length;
  }

  destroy() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  private at(name: string) {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.program, name));
    return this.places.get(name)!;
  }

  private textureOf(land: Land): WebGLTexture {
    const kept = this.textures.get(land);
    if (kept) return kept;
    const { gl } = this, texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    // The smaller copies are made here: not every phone can make them for heights.
    let level: [number, number, Float32Array] = [land.width, land.height, land.metres];
    for (let step = 0; ; step += 1) {
      gl.texImage2D(gl.TEXTURE_2D, step, gl.R16F, level[0], level[1], 0, gl.RED, gl.FLOAT, level[2]);
      if (level[0] === 1 && level[1] === 1) break;
      level = halve(...level);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(land, texture);
    return texture;
  }

  draw(asia: Land, region: Layer | null, place: Layer | null, scene: Scene, width: number, height: number) {
    const { gl } = this, sharp = Math.min(window.devicePixelRatio || 1, 1.6), w = Math.round(width * sharp), h = Math.round(height * sharp);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(...scene.ground, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const layers = [asia, region?.land ?? asia, place?.land ?? asia];
    ['asia', 'region', 'place'].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.textureOf(layers[unit])); gl.uniform4f(this.at(`${name}Box`), ...layers[unit].box);
    });
    gl.uniform3f(this.at('wide'), layers[0].width, layers[1].width, layers[2].width);
    gl.uniform3f(this.at('target'), ...scene.target); gl.uniform3f(this.at('eye'), ...scene.eye); gl.uniform3f(this.at('ground'), ...scene.ground);
    gl.uniform2f(this.at('turn'), scene.cos, scene.sin); gl.uniform2f(this.at('lens'), scene.tanX, scene.tanY); gl.uniform2f(this.at('shift'), scene.shiftX, scene.shiftY);
    gl.uniform4f(this.at('lamp'), ...scene.lamp);
    for (const [name, value] of [['regionShown', region?.shown ?? 0], ['placeShown', place?.shown ?? 0], ['tall', scene.tall], ['across', scene.across], ['soft', scene.soft], ['distance_', scene.distance], ['floor_', scene.floor], ['dim', scene.dim]] as const) gl.uniform1f(this.at(name), value);
    gl.drawElements(gl.TRIANGLES, this.points, gl.UNSIGNED_INT, 0);
  }
}
