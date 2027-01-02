/**
 * Custom GLSL Vertex & Fragment shaders for the LunarQuest centerpiece mesh.
 * Runs purely on WebGL ShaderMaterial (zero eval, zero external texture fetches).
 */

export const LUNAR_CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollProgress;
  uniform vec2 uMouse;
  uniform float uVelocity;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying float vDisplacement;

  // Compact trigonometric 3D field for smooth organic mesh breathing.
  float field(vec3 p, float t) {
    float n = sin(p.x * 2.1 + t * 0.7) * cos(p.y * 1.9 - t * 0.55) * sin(p.z * 2.2 + t * 0.45);
    n += 0.45 * sin(p.x * 4.3 - t * 1.1 + p.z * 3.1) * cos(p.y * 3.7 + t * 0.8);
    n += 0.2 * sin(length(p.xy) * 6.0 - t * 1.6);
    return n;
  }

  void main() {
    float scrollBoost = 1.0 + uScrollProgress * 0.55;
    float velBoost = clamp(abs(uVelocity) * 0.015, 0.0, 0.35);

    vec3 pos = position;
    float disp = field(normal * 1.15, uTime) * (0.14 * scrollBoost + velBoost * 0.12);

    // Subtle pointer attraction along the view plane.
    vec2 pointerInfluence = uMouse * 0.28;
    float align = smoothstep(-0.3, 1.0, dot(normalize(normal.xy + 1e-4), normalize(pointerInfluence + 1e-4)));
    disp += align * length(pointerInfluence) * 0.16;

    pos += normal * disp;

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPosition.xyz);
    vDisplacement = disp;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const LUNAR_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollProgress;
  uniform float uVelocity;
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
    float fresnel = pow(1.0 - ndotv, 2.75);

    // Subtle chromatic-aberration rim shift amplified by scroll velocity.
    float shift = 0.04 + clamp(abs(uVelocity) * 0.008, 0.0, 0.14);
    float rRim = pow(1.0 - clamp(dot(N, normalize(V + vec3(shift, 0.0, 0.0))), 0.0, 1.0), 3.0);
    float gRim = fresnel;
    float bRim = pow(1.0 - clamp(dot(N, normalize(V - vec3(shift, 0.0, 0.0))), 0.0, 1.0), 3.0);

    float wave = 0.5 + 0.5 * sin(uTime * 0.45 + vWorldPos.y * 1.4 + uScrollProgress * 4.5 + vDisplacement * 8.0);
    vec3 iridescent = mix(uColorViolet, uColorCyan, wave);

    // Directional studio key & rim lighting.
    vec3 keyDir = normalize(vec3(2.4, 3.2, 2.8));
    vec3 rimDir = normalize(vec3(-2.6, -1.8, -1.5));
    float diff = clamp(dot(N, keyDir), 0.0, 1.0);
    float spec = pow(clamp(dot(reflect(-keyDir, N), V), 0.0, 1.0), 48.0);
    float backRim = pow(clamp(dot(N, rimDir), 0.0, 1.0), 2.5);

    vec3 base = uColorObsidian + uColorObsidian * diff * 0.55;
    vec3 chromaRim = vec3(
      rRim * iridescent.r,
      gRim * iridescent.g,
      bRim * iridescent.b
    );

    vec3 color = base
      + chromaRim * 1.35
      + mix(uColorCyan, uColorViolet, 0.45) * backRim * 0.45
      + vec3(0.95, 0.96, 1.0) * spec * 0.55;

    // Gentle contour highlight tied to mesh displacement.
    float contour = smoothstep(0.06, 0.22, vDisplacement);
    color += iridescent * contour * 0.24;

    float alpha = mix(0.84, 0.98, fresnel);
    gl_FragColor = vec4(color, alpha);
  }
`;
