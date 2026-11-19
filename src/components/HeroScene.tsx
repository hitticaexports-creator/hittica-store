"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";

/* Deterministic PRNG so particle layout is pure & stable across renders. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BRASS = new THREE.Color("#B89352");
const COGNAC = new THREE.Color("#9A5B25");
const ESPRESSO = new THREE.Color("#4A3322");

const particleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    // Slow upward drift, wrapped inside a 10-unit column.
    p.y = mod(p.y + uTime * aSpeed + 5.0, 10.0) - 5.0;
    // Gentle lateral sway, like dust in a light beam.
    p.x += sin(uTime * 0.25 + aPhase) * 0.18;
    p.z += cos(uTime * 0.2 + aPhase * 1.3) * 0.12;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (20.0 / -mv.z);

    float twinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aPhase * 6.2831);
    // Fade near the top/bottom of the column so wrapping is invisible.
    float edge = smoothstep(5.0, 3.5, abs(p.y));
    vAlpha = twinkle * edge;
    vColor = aColor;
  }
`;

const particleFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 1.6);
    // Normal blending on a light page: dust motes catching a skylight.
    gl_FragColor = vec4(vColor, glow * vAlpha * 0.55);
  }
`;

function Particles({ count }: { count: number }) {
  const material = useRef<THREE.ShaderMaterial>(null);

  const { geometry, uniforms } = useMemo(() => {
    const rand = mulberry32(1987);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 14;
      positions[i * 3 + 1] = (rand() - 0.5) * 10;
      positions[i * 3 + 2] = (rand() - 0.5) * 8 - 1;

      const r = rand();
      tmp.copy(r < 0.6 ? BRASS : r < 0.88 ? COGNAC : ESPRESSO);
      colors.set([tmp.r, tmp.g, tmp.b], i * 3);

      sizes[i] = 0.5 + rand() * rand() * 2.6;
      phases[i] = rand() * Math.PI * 2;
      speeds[i] = 0.04 + rand() * 0.12;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    g.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));

    return {
      geometry: g,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
      },
    };
  }, [count]);

  useFrame((state) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = state.clock.elapsedTime;
    material.current.uniforms.uPixelRatio.value = state.viewport.dpr;
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={particleVertex}
        fragmentShader={particleFragment}
        transparent
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}

/** Outline of the Hittica "H" monogram (centered, ~2.6 × 3.2 units). */
function hShape() {
  const W = 2.6, H = 3.2, bar = 0.78, cross = 0.62;
  const x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2;
  const s = new THREE.Shape();
  s.moveTo(x0, y0);
  s.lineTo(x0 + bar, y0);
  s.lineTo(x0 + bar, -cross / 2);
  s.lineTo(x1 - bar, -cross / 2);
  s.lineTo(x1 - bar, y0);
  s.lineTo(x1, y0);
  s.lineTo(x1, y1);
  s.lineTo(x1 - bar, y1);
  s.lineTo(x1 - bar, cross / 2);
  s.lineTo(x0 + bar, cross / 2);
  s.lineTo(x0 + bar, y1);
  s.lineTo(x0, y1);
  s.closePath();
  return s;
}

/** Hittica's signature belt buckle: a sculpted, beveled brushed-brass "H". */
function BuckleH() {
  const group = useRef<THREE.Group>(null);
  // On phones the copy sits over the canvas: keep the buckle smaller, further back and low behind the card row.
  const narrow = useThree((s) => s.size.width < 768);

  const geometry = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(hShape(), {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.13,
      bevelOffset: 0,
      bevelSegments: 10,
      curveSegments: 12,
    });
    g.center();
    g.computeVertexNormals();
    return g;
  }, []);

  useFrame((state, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.18;
    group.current.rotation.x = 0.12 + Math.sin(state.clock.elapsedTime * 0.3) * 0.08;
    group.current.position.y = (narrow ? -3.4 : 0.35) + Math.sin(state.clock.elapsedTime * 0.5) * 0.08;
  });

  return (
    <group ref={group} position={narrow ? [0.6, -3.4, -8] : [2.2, 0.35, -5]} scale={narrow ? 0.8 : 1.45}>
      <mesh geometry={geometry}>
        <meshPhysicalMaterial
          color="#C5A059"
          metalness={0.85}
          roughness={0.25}
          clearcoat={0.3}
          clearcoatRoughness={0.4}
          envMapIntensity={0.9}
        />
      </mesh>
    </group>
  );
}

/** Warm studio reflections built in code (no HDR download): softboxes + a bounce card. */
function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={["#8a6a45"]} />
      <Lightformer form="rect" intensity={2.2} color="#fff1dc" position={[0, 5, -2]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={2} color="#fff8ee" position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[4, 8, 1]} />
      <Lightformer form="rect" intensity={1.4} color="#f3e1c2" position={[5, 0, 1]} rotation-y={-Math.PI / 2} scale={[3, 6, 1]} />
      <Lightformer form="ring" intensity={1.2} color="#ffffff" position={[0, 0, 6]} scale={2.5} />
      <Lightformer form="rect" intensity={1.4} color="#9A5B25" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
    </Environment>
  );
}

/** Eases the camera toward the pointer for soft parallax. */
function CameraRig() {
  useFrame((state, delta) => {
    const k = 1 - Math.exp(-delta * 2);
    state.camera.position.x += (state.pointer.x * 0.6 - state.camera.position.x) * k;
    state.camera.position.y += (state.pointer.y * 0.35 - state.camera.position.y) * k;
    state.camera.lookAt(0, 0, -2);
  });
  return null;
}

export default function HeroScene({ particleCount = 900 }: { particleCount?: number }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 6], fov: 45 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      aria-hidden
    >
      {/* Bright architectural gallery: warm alabaster ambience, a soft skylight key,
          a cool-neutral fill and a brass bounce from the floor */}
      <ambientLight intensity={0.85} color="#fff8ee" />
      <hemisphereLight args={["#fffdf8", "#d8cfc2", 0.9]} />
      <directionalLight position={[-4, 7, 5]} intensity={2.4} color="#fff3e2" />
      <directionalLight position={[5, 2, 3]} intensity={0.6} color="#f4f1ec" />
      <pointLight position={[2, -3, 1]} intensity={6} color="#B89352" decay={2} />

      <StudioEnvironment />
      <BuckleH />
      <ContactShadows
        position={[2.2, -3.4, -5]}
        scale={9}
        blur={2.6}
        far={4}
        opacity={0.32}
        color="#1a1817"
      />
      <Particles count={particleCount} />
      <CameraRig />
    </Canvas>
  );
}
