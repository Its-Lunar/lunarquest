import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { useSpatialState } from "./MotionProviders";
import { LUNAR_CORE_FRAGMENT_SHADER, LUNAR_CORE_VERTEX_SHADER } from "./shaders";

const WAYPOINTS = [
  { pos: new THREE.Vector3(0, 0.05, 5.2), rot: new THREE.Vector3(0.18, 0.0, 0.0), scale: 1.0 },
  { pos: new THREE.Vector3(1.65, 0.15, 4.4), rot: new THREE.Vector3(0.42, 1.3, 0.2), scale: 0.92 },
  { pos: new THREE.Vector3(-1.45, -0.1, 4.1), rot: new THREE.Vector3(-0.25, 2.5, -0.15), scale: 0.88 },
  { pos: new THREE.Vector3(0, 0.35, 5.6), rot: new THREE.Vector3(0.15, 3.6, 0.05), scale: 0.82 },
];

const LunarCoreMesh: React.FC = () => {
  const spatial = useSpatialState();
  const groupRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const fpsFrames = useRef({ count: 0, last: performance.now() });

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScrollProgress: { value: 0 },
      uVelocity: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uColorObsidian: { value: new THREE.Color("#0B0C12") },
      uColorViolet: { value: new THREE.Color("#7C5CFF") },
      uColorCyan: { value: new THREE.Color("#00F0FF") },
    }),
    []
  );

  const starPositions = useMemo(() => {
    const count = 420;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 4.2 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      arr[i * 3 + 2] = r * Math.cos(phi) - 1.5;
    }
    return arr;
  }, []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const { scrollProgress, scrollVelocity, pointerX, pointerY } = spatial.current;

    // Lightweight FPS telemetry sampled every 500 ms.
    fpsFrames.current.count += 1;
    const now = performance.now();
    if (now - fpsFrames.current.last >= 500) {
      spatial.current.fps = Math.round(
        (fpsFrames.current.count * 1000) / (now - fpsFrames.current.last)
      );
      fpsFrames.current.count = 0;
      fpsFrames.current.last = now;
    }

    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uScrollProgress.value = THREE.MathUtils.lerp(
      uniforms.uScrollProgress.value,
      scrollProgress,
      0.08
    );
    uniforms.uVelocity.value = THREE.MathUtils.lerp(
      uniforms.uVelocity.value,
      scrollVelocity,
      0.1
    );
    uniforms.uMouse.value.x = THREE.MathUtils.lerp(uniforms.uMouse.value.x, pointerX, 0.08);
    uniforms.uMouse.value.y = THREE.MathUtils.lerp(uniforms.uMouse.value.y, pointerY, 0.08);

    // Interpolate camera & mesh rig through spatial waypoints across scroll progress.
    const scaled = Math.min(WAYPOINTS.length - 1.0001, Math.max(0, scrollProgress * (WAYPOINTS.length - 1)));
    const idx = Math.floor(scaled);
    const localT = scaled - idx;
    const from = WAYPOINTS[idx];
    const to = WAYPOINTS[idx + 1] ?? from;

    const targetCamX = THREE.MathUtils.lerp(from.pos.x, to.pos.x, localT) + pointerX * 0.28;
    const targetCamY = THREE.MathUtils.lerp(from.pos.y, to.pos.y, localT) + pointerY * 0.2;
    const targetCamZ = THREE.MathUtils.lerp(from.pos.z, to.pos.z, localT);

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.06);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, 0.06);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 0.06);
    camera.lookAt(0, 0, 0);

    if (groupRef.current) {
      const targetRotX = THREE.MathUtils.lerp(from.rot.x, to.rot.x, localT);
      const targetRotY = THREE.MathUtils.lerp(from.rot.y, to.rot.y, localT) + state.clock.elapsedTime * 0.1;
      const targetScale = THREE.MathUtils.lerp(from.scale, to.scale, localT);

      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetRotX, 0.06);
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotY, 0.06);
      groupRef.current.scale.setScalar(THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 0.06));
    }

    if (ringARef.current) {
      ringARef.current.rotation.z += delta * 0.14;
      ringARef.current.rotation.x = 1.15 + scrollProgress * 0.65;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z -= delta * 0.09;
      ringBRef.current.rotation.y = 0.65 + scrollProgress * 1.1;
    }
  });

  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[starPositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color="#C9D1FF"
          size={0.025}
          transparent
          opacity={0.45}
          sizeAttenuation
          depthWrite={false}
        />
      </points>

      <group ref={groupRef}>
        <mesh>
          <icosahedronGeometry args={[1.38, 72]} />
          <shaderMaterial
            vertexShader={LUNAR_CORE_VERTEX_SHADER}
            fragmentShader={LUNAR_CORE_FRAGMENT_SHADER}
            uniforms={uniforms}
            transparent
          />
        </mesh>

        <mesh ref={ringARef}>
          <torusGeometry args={[2.08, 0.008, 12, 160]} />
          <meshBasicMaterial color="#7C5CFF" transparent opacity={0.45} />
        </mesh>

        <mesh ref={ringBRef}>
          <torusGeometry args={[2.42, 0.006, 12, 160]} />
          <meshBasicMaterial color="#00F0FF" transparent opacity={0.28} />
        </mesh>
      </group>
    </>
  );
};

function canUseWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export const LunarScene: React.FC = () => {
  const [supported, setSupported] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && canUseWebGL()) {
      setSupported(true);
    }
  }, []);

  if (!supported || contextLost) {
    return <div className="lq-spatial-fallback" aria-hidden="true" />;
  }

  return (
    <div className="lq-spatial-canvas" aria-hidden="true">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.05, 5.2], fov: 42 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            setContextLost(true);
          });
        }}
      >
        {/* Procedural Environment only: zero external .hdr requests (preserves strict connect-src 'self'). */}
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={1.8} color="#7C5CFF" position={[4, 3, 4]} scale={[6, 2, 1]} />
          <Lightformer intensity={1.6} color="#00F0FF" position={[-4, -2, 3]} scale={[5, 2, 1]} />
        </Environment>
        <ambientLight intensity={0.28} />
        <directionalLight position={[3, 4, 3]} intensity={1.2} color="#F4F4F6" />
        <LunarCoreMesh />
      </Canvas>
    </div>
  );
};

export default LunarScene;
