export const ADMIN_CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollProgress;
  uniform vec2 uMouse;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying float vDisplacement;

  float field(vec3 p, float t) {
    float n = sin(p.x * 2.1 + t * 0.6) * cos(p.y * 1.9 - t * 0.45) * sin(p.z * 2.2 + t * 0.35);
    n += 0.38 * sin(p.x * 4.2 - t * 0.9 + p.z * 3.0) * cos(p.y * 3.5 + t * 0.7);
    return n;
  }

  void main() {
    vec3 pos = position;
    float disp = field(normal * 1.12, uTime) * (0.12 + uScrollProgress * 0.08);
    vec2 pointer = uMouse * 0.24;
    float align = smoothstep(-0.3, 1.0, dot(normalize(normal.xy + 1e-4), normalize(pointer + 1e-4)));
    disp += align * length(pointer) * 0.14;
    pos += normal * disp;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vDisplacement = disp;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const ADMIN_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollProgress;
  uniform vec3 uColorObsidian;
  uniform vec3 uColorViolet;
  uniform vec3 uColorCyan;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying float vDisplacement;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.8);

    float shift = 0.045;
    float rRim = pow(1.0 - clamp(dot(N, normalize(V + vec3(shift, 0.0, 0.0))), 0.0, 1.0), 3.0);
    float bRim = pow(1.0 - clamp(dot(N, normalize(V - vec3(shift, 0.0, 0.0))), 0.0, 1.0), 3.0);

    float wave = 0.5 + 0.5 * sin(uTime * 0.4 + vWorldPos.y * 1.3 + uScrollProgress * 3.8 + vDisplacement * 7.5);
    vec3 iridescent = mix(uColorViolet, uColorCyan, wave);

    vec3 keyDir = normalize(vec3(2.2, 3.0, 2.6));
    float diff = clamp(dot(N, keyDir), 0.0, 1.0);
    float spec = pow(clamp(dot(reflect(-keyDir, N), V), 0.0, 1.0), 42.0);

    vec3 base = uColorObsidian + uColorObsidian * diff * 0.5;
    vec3 chroma = vec3(rRim * iridescent.r, fresnel * iridescent.g, bRim * iridescent.b);
    vec3 color = base + chroma * 1.25 + vec3(0.95, 0.96, 1.0) * spec * 0.45;
    color += iridescent * smoothstep(0.05, 0.2, vDisplacement) * 0.22;

    gl_FragColor = vec4(color, mix(0.8, 0.96, fresnel));
  }
`;
