//More scatter shader knobs — all fed into the GLSL below as float literals
const SCATTER_SPIN = -0.05          //rotation speed/direction — negative = counter-clockwise
const SCATTER_ROWS = 34             //light bands around the sphere — higher = more dots
const SCATTER_KILL_TOP = 0.18       //fraction of dots culled near the top, where blobs are small
const SCATTER_KILL_BOTTOM = 0.72    //fraction culled at the bottom — blobs are bigger there, so fewer needed
const SCATTER_SIZE_NEAR = 0.014     //blob radius near the ball (uv units)
const SCATTER_SIZE_FAR = 0.07       //blob radius at the bottom — nudged up a bit from 0.055
const SCATTER_STRETCH_BOTTOM = 2.0  //radial elongation at the bottom — was 3.0, compounded the size overlap
const SCATTER_DOT_REACH = 9.0       //max squared distance before a dot stops rendering — lower shrinks each
                                     //dot's visible footprint, keeping dense bands from fusing into a line
const SCATTER_LATITUDE_JITTER = 0.14 //radians — per-facet latitude offset, breaks the shared-ring pattern
const SCATTER_CA_NEAR = 0.010       //chromatic split near the ball (dispersion)
const SCATTER_CA_FAR = 0.032        //chromatic split far from the ball
const SCATTER_BLOOM_RADIUS = 1.8    //extra glow falloff divisor — higher = wider, softer bloom
const SCATTER_BLOOM_INTENSITY = 0.5 //extra glow layer strength
const SCATTER_EDGE_MARGIN = 0.35    //uv-space fraction where the effect fades out at the plane edges

//GLSL float literals need a decimal point or the compiler reads them as int — guarantees one
function glFloat(value) {
    return Number(value).toFixed(4)
}

export const vertexShaderSource =
    `
            varying vec2 vUv;
            void main() {
                vUv = uv; // Pass UVs to fragment shader
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `

export const scatterFragmentShaderSource =
    `
            precision highp float;
            uniform float uTime;
            uniform vec2  uRes;
            uniform vec2  uBall; // convergence point, uv space
            varying vec2  vUv; // quad-local UV — keeps the pattern locked to the plane, not the screen
            #define PI 3.14159265

            #define SPIN       ${glFloat(SCATTER_SPIN)}
            #define SPREAD     1.35
            #define ROWS       ${glFloat(SCATTER_ROWS)}
            #define KILL_TOP    ${glFloat(SCATTER_KILL_TOP)}
            #define KILL_BOTTOM ${glFloat(SCATTER_KILL_BOTTOM)}
            #define WARP       0.04
            #define SIZE_NEAR  ${glFloat(SCATTER_SIZE_NEAR)}
            #define SIZE_FAR   ${glFloat(SCATTER_SIZE_FAR)}
            #define STRETCH_TOP  1.1
            #define STRETCH_BOT  ${glFloat(SCATTER_STRETCH_BOTTOM)}
            #define CA_NEAR      ${glFloat(SCATTER_CA_NEAR)}
            #define CA_FAR       ${glFloat(SCATTER_CA_FAR)}
            #define GATE_NEAR  1.5
            #define GATE_FAR   7.0
            #define DOT_REACH  ${glFloat(SCATTER_DOT_REACH)}
            #define LATITUDE_JITTER ${glFloat(SCATTER_LATITUDE_JITTER)}
            #define BLOOM_RADIUS    ${glFloat(SCATTER_BLOOM_RADIUS)}
            #define BLOOM_INTENSITY ${glFloat(SCATTER_BLOOM_INTENSITY)}
            #define EDGE_MARGIN     ${glFloat(SCATTER_EDGE_MARGIN)}

            mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
            float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

            vec3 spot(vec2 uv){
              vec2 rel = uv - uBall;

              float w = length(rel);
              rel += WARP * w * vec2(sin(rel.y * 5.0 + uTime * 0.10),
                                     cos(rel.x * 4.0 - uTime * 0.08));

              vec3 P = vec3(rel * SPREAD, 1.4);
              vec3 d = normalize(P);
              vec3 L = normalize(vec3(0.0, -0.35, 1.0));

              float t = uTime * SPIN;
              vec3 n  = normalize(d - L);
              vec3 nl = rotY(-t) * n;

              float phi   = acos(clamp(nl.y, -1.0, 1.0));
              float th    = atan(nl.z, nl.x);
              float band0 = floor(phi / PI * ROWS);
              mat3 R      = rotY(t);

              vec3 acc = vec3(0.0);
              for (int db = -2; db <= 2; db++){
                float band = band0 + float(db);
                if (band < 0.0 || band >= ROWS) continue;

                float phic = (band + 0.5) / ROWS * PI;
                float cols = max(3.0, floor(ROWS * 2.0 * sin(phic)));
                float col0 = floor((th / (2.0 * PI) + 0.5) * cols);

                float poleFade = smoothstep(0.10, 0.30, sin(phic));
                if (poleFade <= 0.0) continue;

                for (int dc = -2; dc <= 2; dc++){
                  float col = mod(col0 + float(dc), cols);
                  float thc = ((col + 0.5) / cols - 0.5) * 2.0 * PI;

                  //Facets in the same band share one latitude, so rotating around Y alone would
                  //make every one of them trace the identical reflected-highlight arc on screen —
                  //this jitter gives each facet its own latitude so dots stop lining up into a ring
                  float id = hash(vec2(band, col));
                  if (id < min(KILL_TOP, KILL_BOTTOM)) continue;
                  float phicFacet = phic + (id - 0.5) * LATITUDE_JITTER;

                  vec3 nc = R * vec3(sin(phicFacet) * cos(thc), cos(phicFacet), sin(phicFacet) * sin(thc));
                  vec3 rd = reflect(L, nc);
                  if (rd.z < 0.10) continue;

                  vec2 hit = rd.xy * (1.4 / rd.z) / SPREAD;
                  float fd = length(hit);

                  vec2 er = hit / max(fd, 1e-4);
                  vec2 et = vec2(-er.y, er.x);

                  float by = hit.y + uBall.y;
                  float botW = smoothstep(-0.9, 0.5, by);
                  if (id < mix(KILL_BOTTOM, KILL_TOP, botW)) continue;
                  float stretch = mix(STRETCH_BOT, STRETCH_TOP, botW);
                  float sz = mix(SIZE_FAR, SIZE_NEAR, botW);
                  sz *= 0.7 + 0.7 * fract(id * 7.31);

                  float ca = mix(CA_NEAR, CA_FAR, smoothstep(0.3, 2.0, fd));
                  //Dispersion shifts the radial coordinate only. Share the tangential distance.
                  vec2 offset = rel - hit;
                  vec3 radial = vec3(dot(offset + er * ca, er), dot(offset, er), dot(offset - er * ca, er));
                  radial /= sz * stretch;
                  float tangentDistance = dot(offset, et) / sz;
                  vec3 d2 = radial * radial + tangentDistance * tangentDistance;
                  if (all(greaterThan(d2, vec3(DOT_REACH)))) continue;

                  float flick = 0.7 + 0.3 * sin(uTime * (0.25 + id * 1.2) + id * 80.0);

                  float bd2   = dot(vec3(hit * SPREAD, 1.4), vec3(hit * SPREAD, 1.4));
                  float farW  = smoothstep(GATE_NEAR, GATE_FAR, bd2);
                  float pulse = smoothstep(0.35, 0.6, 0.5 + 0.5 * sin(uTime * (0.10 + id * 0.3) + id * 40.0));
                  float gate  = mix(1.0, pulse, farW);

                  vec3 s = exp(-d2 * 4.0) * 0.9
                          + exp(-d2 * 0.8) * 0.30
                          + exp(-d2 / BLOOM_RADIUS) * BLOOM_INTENSITY;
                  s *= 2.4 / (1.0 + bd2 * 0.8);

                  acc += s * poleFade * flick * gate * step(d2, vec3(DOT_REACH));
                }
              }

              return acc;
            }

            void main(){
              //Quad-local space instead of gl_FragCoord — same range convention (-aspect..aspect, -1..1)
              //but tied to the plane's own UV so the pattern travels with it (menu pose, scroll, etc.)
              vec2 uv = (vUv - 0.5) * 2.0;
              uv.x *= uRes.x / uRes.y;

              vec3 c = spot(uv);
              c.b *= 1.04;
              c = min(c, vec3(1.0));

              //Gradual falloff at the plane edges instead of a hard cut — same trick as the light shader
              vec2 edge = smoothstep(0.0, EDGE_MARGIN, vUv) * smoothstep(1.0, 1.0 - EDGE_MARGIN, vUv);
              float edgeMask = edge.x * edge.y;

              gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * edgeMask);
            }
        `
