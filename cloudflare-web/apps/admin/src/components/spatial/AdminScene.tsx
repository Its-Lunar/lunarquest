import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { useAdminSpatial } from "./AdminSpatialProvider";
import { ADMIN_CORE_FRAGMENT_SHADER, ADMIN_CORE_VERTEX_SHADER } from "./shaders";

function CoreRig({ dimmed }: { dimmed: boolean }) {
  const spatial = useAdminSpatial();
  const groupRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const fpsRef = useRef({ count: 0, last: performance.now() });

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScrollProgress: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uColorObsidian: { value: new THREE.Color("#0B0C13") },
      uColorViolet: { value: new THREE.Color("#7C5CFF") },
      uColorCyan: { value: new THREE.Color("#00F0FF") },
    }),
    []
  );

  const dust = useMemo(() => {
    const count = 300;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 4.0 + Math.random() * 7.5;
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
    const { scrollProgress, pointerX, pointerY } = spatial.current;

    fpsRef.current.count += 1;
    const now = performance.now();
    if (now - fpsRef.current.last >= 600) {
      spatial.current.fps = Math.round((fpsRef.current.count * 1000) / (now - fpsRef.current.last));
      fpsRef.current.count = 0;
      fpsRef.current.last = now;
    }

    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uScrollProgress.value = THREE.MathUtils.lerp(uniforms.uScrollProgress.value, scrollProgress, 0.08);
    uniforms.uMouse.value.x = THREE.MathUtils.lerp(uniforms.uMouse.value.x, pointerX, 0.08);
    uniforms.uMouse.value.y = THREE.MathUtils.lerp(uniforms.uMouse.value.y, pointerY, 0.08);

    const targetX = (dimmed ? 2.1 : 0) + pointerX * 0.25;
    const targetY = (dimmed ? -0.35 : 0.05) + pointerY * 0.18;
    const targetZ = dimmed ? 6.1 : 4.9;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.05);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.05);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 0.05);
    camera.lookAt(0, 0, 0);

    if (groupRef.current) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.1 + scrollProgress * 1.4;
      groupRef.current.rotation.x = 0.22 + scrollProgress * 0.4;
    }
    if (ringARef.current) {
      ringARef.current.rotation.z += delta * 0.12;
      ringARef.current.rotation.x = 1.15 + scrollProgress * 0.5;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z -= delta * 0.08;
      ringBRef.current.rotation.y = 0.6 + scrollProgress * 0.9;
    }
  });

  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#c9d1ff" size={0.024} transparent opacity={dimmed ? 0.26 : 0.45} sizeAttenuation depthWrite={false} />
      </points>
      <group ref={groupRef} scale={dimmed ? 0.85 : 1.05}>
        <mesh>
          <icosahedronGeometry args={[1.38, 64]} />
          <shaderMaterial
            vertexShader={ADMIN_CORE_VERTEX_SHADER}
            fragmentShader={ADMIN_CORE_FRAGMENT_SHADER}
            uniforms={uniforms}
            transparent
          />
        </mesh>
        <mesh ref={ringARef}>
          <torusGeometry args={[2.06, 0.008, 12, 160]} />
          <meshBasicMaterial color="#7C5CFF" transparent opacity={dimmed ? 0.28 : 0.48} />
        </mesh>
        <mesh ref={ringBRef}>
          <torusGeometry args={[2.38, 0.006, 12, 160]} />
          <meshBasicMaterial color="#00F0FF" transparent opacity={dimmed ? 0.18 : 0.32} />
        </mesh>
      </group>
    </>
  );
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function AdminScene({ dimmed = false }: { dimmed?: boolean }) {
  const [ok, setOk] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && hasWebGL()) setOk(true);
  }, []);

  if (!ok || lost) {
    return <div className="mc-spatial-fallback" aria-hidden="true" />;
  }

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-700 ${
        dimmed ? "opacity-30" : "opacity-75"
      }`}
      aria-hidden="true"
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.05, 5.2], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setLost(true);
          });
        }}
      >
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={1.8} color="#7C5CFF" position={[4, 3, 4]} scale={[6, 2, 1]} />
          <Lightformer intensity={1.6} color="#00F0FF" position={[-4, -2, 3]} scale={[5, 2, 1]} />
        </Environment>
        <ambientLight intensity={0.25} />
        <CoreRig dimmed={dimmed} />
      </Canvas>
    </div>
  );
}

export default AdminScene;
