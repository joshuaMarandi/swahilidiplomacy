"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  Color,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type PerspectiveCamera,
} from "three";
import { countryAt } from "./africa";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Edges } from "./chase";
import {
  earth,
  earthHeight,
  grass,
  leafShape,
  leaves as makeLeaves,
  plain,
  plainGrass,
  random,
  readWood,
  toLat,
  toLon,
} from "./geometry";
import { Herd } from "./herd";
import type { Part } from "./types";

const FOV = 30;
const HALF_TAN = Math.tan(MathUtils.degToRad(FOV / 2));
const MAX_TURN = MathUtils.degToRad(35);
const DRIFT = MathUtils.degToRad(11);
const TAP_PIXELS = 8;
const FALLING = 12;

type Props = {
  /** The box the tree is framed in. The canvas around it can be larger. */
  frame: RefObject<HTMLElement | null>;
  part: Part | null;
  countryId: string | null;
  still: boolean;
  jump: boolean;
  onPart: (part: Part) => void;
  onCountry: (id: string) => void;
  onReady: () => void;
  onLost: () => void;
};

type Shared = { uTime: { value: number }; uRoots: { value: number } };

/** Wind that bends the tree more the higher you go. Wood and leaves share it. */
const WIND = `
uniform float uTime;
vec3 wind(vec3 p) {
  float lift = max(p.y - 1.6, 0.0);
  float gust = sin(uTime * 0.55) + 0.5 * sin(uTime * 0.93 + 1.3);
  p.x += lift * lift * 0.0042 * gust;
  p.z += lift * lift * 0.0026 * sin(uTime * 0.7 + p.x * 0.4);
  return p;
}`;

/** Bark drawn by the graphics card: upright wrinkles, blotches and pores. */
const BARK = `
varying vec3 vSpot;
varying float vShade;
uniform float uRoots;
float barkHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float barkNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(barkHash(i), barkHash(i + vec3(1,0,0)), f.x), mix(barkHash(i + vec3(0,1,0)), barkHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(barkHash(i + vec3(0,0,1)), barkHash(i + vec3(1,0,1)), f.x), mix(barkHash(i + vec3(0,1,1)), barkHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float barkHeight(vec3 p) {
  return barkNoise(vec3(p.x * 13.0, p.y * 3.2, p.z * 13.0)) * 0.6 + barkNoise(vec3(p.x * 30.0, p.y * 11.0, p.z * 30.0)) * 0.4;
}`;

type Shader = Parameters<Material["onBeforeCompile"]>[0];

function paintBark(shader: Shader, shared: Shared) {
  Object.assign(shader.uniforms, shared);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute float shade;\nvarying vec3 vSpot;\nvarying float vShade;\n${WIND}`)
    .replace("#include <begin_vertex>", "vec3 transformed = wind(position);\nvSpot = position;\nvShade = shade;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${BARK}`)
    .replace(
      "#include <color_fragment>",
      `float bark = barkHeight(vSpot);
      float blotch = barkNoise(vSpot * 1.7);
      vec3 wood = mix(vec3(0.235, 0.17, 0.12), vec3(0.45, 0.355, 0.265), smoothstep(0.1, 0.9, bark));
      wood = mix(wood, wood * vec3(1.18, 1.0, 0.86), blotch);
      wood *= mix(0.16, 1.0, smoothstep(0.0, 0.85, vShade));
      float low = 1.0 - smoothstep(0.25, 0.75, vSpot.y);
      float pulse = 0.75 + 0.25 * sin(uTimeF * 1.6 - length(vSpot.xz) * 3.0);
      wood = mix(wood, vec3(0.82, 0.60, 0.22), uRoots * low * pulse * (0.45 + 0.55 * bark));
      diffuseColor.rgb = wood;`,
    )
    .replace("uniform float uRoots;", "uniform float uRoots;\nuniform float uTimeF;")
    .replace(
      "#include <normal_fragment_maps>",
      `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      float dx = dFdx(bark) * 0.05, dy = dFdy(bark) * 0.05;
      vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
      float det = dot(sx, r1);
      normal = normalize(abs(det) * normal - sign(det) * (dx * r1 + dy * r2));`,
    );
  shader.uniforms.uTimeF = shared.uTime;
}

function paintLeaf(shader: Shader, shared: Shared) {
  shader.uniforms.uTime = shared.uTime;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${WIND}`).replace(
    "#include <project_vertex>",
    `vec4 placed = instanceMatrix * vec4(transformed, 1.0);
    vec3 stem = instanceMatrix[3].xyz;
    float flutter = uTime * 2.1 + stem.x * 5.0 + stem.y * 3.0 + stem.z * 7.0;
    float reach = length(position.xy);
    placed.xyz += vec3(sin(flutter), cos(flutter * 0.83), sin(flutter * 1.21)) * 0.014 * reach;
    placed.xyz = wind(placed.xyz);
    vec4 mvPosition = modelViewMatrix * placed;
    gl_Position = projectionMatrix * mvPosition;`,
  );
}

/** Ignores the end of a drag, so turning the tree never opens anything. */
const tap = (event: ThreeEvent<MouseEvent>, action: () => void) => {
  event.stopPropagation();
  if (event.delta <= TAP_PIXELS) action();
};

function Leaves({ glowing, shared }: { glowing: string | null; shared: Shared }) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const list = useMemo(() => makeLeaves(), []);
  const shape = useMemo(() => leafShape(), []);

  useLayoutEffect(() => {
    list.forEach((leaf, i) => mesh.current!.setMatrixAt(i, leaf.matrix));
    mesh.current!.instanceMatrix.needsUpdate = true;
  }, [list]);

  useLayoutEffect(() => {
    const [dark, light, glow, colour] = [new Color("#0F3A2B"), new Color("#6E9650"), new Color("#F2CE6B"), new Color()];
    list.forEach((leaf, i) => {
      const lit = glowing !== null && leaf.country === glowing;
      mesh.current!.setColorAt(i, lit ? glow : colour.lerpColors(dark, light, leaf.tone));
    });
    mesh.current!.instanceColor!.needsUpdate = true;
    invalidate();
  }, [list, glowing, invalidate]);

  return (
    <instancedMesh ref={mesh} args={[shape, undefined, list.length]} castShadow raycast={() => null} frustumCulled={false}>
      <meshLambertMaterial side={DoubleSide} onBeforeCompile={(shader) => paintLeaf(shader, shared)} />
    </instancedMesh>
  );
}

/** Now and then a leaf lets go and drifts down. */
function FallingLeaves({ still }: { still: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const shape = useMemo(() => leafShape(), []);
  const falls = useMemo(() => {
    const next = random(41);
    return Array.from({ length: FALLING }, () => ({
      x: (next() - 0.4) * 3.6,
      z: 0.5 + next() * 1.1,
      top: 4.6 + next() * 2,
      speed: 0.32 + next() * 0.2,
      phase: next() * 26,
    }));
  }, []);
  const clock = useRef(0);

  useFrame((_, delta) => {
    if (!still) clock.current += Math.min(delta, 0.1);
    const [matrix, turn, size] = [new Matrix4(), new Quaternion(), new Vector3()];
    falls.forEach(({ x, z, top, speed, phase }, i) => {
      const t = (clock.current + phase) % 26;
      const px = x + Math.sin(t * 1.3 + phase) * 0.28;
      const floor = earthHeight(px, z) + 0.03;
      const y = Math.max(top - t * speed, floor);
      const landed = y === floor;
      turn.setFromEuler(landed ? new Euler(-1.5, 0, phase) : new Euler(Math.sin(t * 1.7) * 0.9, t * 0.8, phase));
      // Grows in from nothing at the top and fades away on the ground.
      size.setScalar(0.1 * Math.min(1, t * 2, (26 - t) * 0.6));
      mesh.current!.setMatrixAt(i, matrix.compose(new Vector3(px, y, z), turn, size));
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[shape, undefined, FALLING]} raycast={() => null} frustumCulled={false}>
      <meshLambertMaterial side={DoubleSide} color="#C9A44C" />
    </instancedMesh>
  );
}

type Animals = { antelope: GLTF; lion: GLTF };
type SceneProps = Omit<Props, "onLost"> & { wood: BufferGeometry; animals: Animals | null };

function Scene({ frame, wood, animals, part, countryId, still, jump, onPart, onCountry, onReady }: SceneProps) {
  const { gl, scene, camera, invalidate } = useThree();
  const world = useRef<Group>(null);
  const stage = useRef<Group>(null);
  const edges = useRef<Edges>({ left: 0, right: 0 });
  const turn = useRef({ target: 0, now: 0, drift: 0 });
  const zoom = useRef({ target: 0, now: 0 });
  const eye = useRef<{ position: Vector3; target: Vector3 } | null>(null);
  const frames = useRef(0);
  const [hovered, setHovered] = useState<string | null>(null);
  const [shared] = useState<Shared>(() => ({ uTime: { value: 0 }, uRoots: { value: 0 } }));
  const time = useRef(shared.uTime);
  const rootGlow = useRef(shared.uRoots);

  const shapes = useMemo(() => ({ earth: earth(), grass: grass(), plain: plain(), plainGrass: plainGrass() }), []);
  useEffect(() => () => Object.values(shapes).forEach((shape) => shape.dispose()), [shapes]);

  // Sideways drags turn the tree and two fingers zoom. Up and down swipes are
  // left to the browser (touch-action: pan-y), so the page still scrolls.
  useEffect(() => {
    const element = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (event: PointerEvent) => pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const move = (event: PointerEvent) => {
      const before = pointers.get(event.pointerId);
      if (!before) return;
      const gap = pointers.size === 2 ? spread() : 0;
      const dx = event.clientX - before.x;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) zoom.current.target = MathUtils.clamp(zoom.current.target + (spread() - gap) / 220, 0, 1);
      else turn.current.target = MathUtils.clamp(turn.current.target - dx * 0.005, -MAX_TURN, MAX_TURN);
      invalidate();
    };
    const up = (event: PointerEvent) => pointers.delete(event.pointerId);
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl, invalidate]);

  // Nothing is drawn until the graphics card has everything prepared. Drawing sooner freezes the page.
  useEffect(() => {
    let left = false;
    gl.compileAsync(scene, camera).then(() => {
      if (left) return;
      world.current!.visible = true;
      invalidate();
    });
    return () => {
      left = true;
    };
  }, [gl, scene, camera, invalidate]);

  useEffect(() => invalidate(), [part, still, animals, invalidate]);

  useFrame(({ camera, gl: renderer }, delta) => {
    const step = Math.min(delta, 0.1);
    // The tree is framed in its own box, and the picture carries on around it.
    const [box, all] = [frame.current!.getBoundingClientRect(), renderer.domElement.getBoundingClientRect()];
    if (box.width === 0 || all.width === 0) return;
    const aspect = box.width / box.height;
    (camera as PerspectiveCamera).setViewOffset(box.width, box.height, all.left - box.left, all.top - box.top, all.width, all.height);
    const spin = turn.current;
    if (!still) {
      time.current.value += step;
      if (!countryId) spin.drift += step;
    }
    // The tree keeps turning a little by itself, on top of any drag.
    const goal = MathUtils.clamp(spin.target + Math.sin(spin.drift * 0.22) * DRIFT, -MAX_TURN, MAX_TURN);
    const blend = (now: number, to: number, speed: number) => (jump ? to : MathUtils.damp(now, to, speed, step));
    spin.now = blend(spin.now, goal, 4);
    zoom.current.now = blend(zoom.current.now, zoom.current.target, 6);
    rootGlow.current.value = blend(rootGlow.current.value, part === "culture" ? 1 : 0, 3);

    const distance = Math.max(5 / HALF_TAN, 3.45 / (HALF_TAN * aspect)) * MathUtils.lerp(1, 0.42, zoom.current.now);
    const target = new Vector3(0, MathUtils.lerp(3.45, 5.3, zoom.current.now), 0);
    const position = target
      .clone()
      .add(new Vector3(Math.sin(spin.now) * distance, distance * 0.07, Math.cos(spin.now) * distance));
    // The plain faces the viewer whichever way the tree is turned.
    stage.current!.rotation.y = spin.now;
    const unit = (2 * distance * HALF_TAN * 1.14) / box.height;
    const middle = box.left + box.width / 2;
    edges.current = { left: (all.left - middle) * unit, right: (all.right - middle) * unit };

    eye.current ??= { position: position.clone(), target: target.clone() };
    const current = eye.current;
    const ease = 1 - Math.exp(-(jump ? 1e3 : 9) * step);
    current.position.lerp(position, ease);
    current.target.lerp(target, ease);
    camera.position.copy(current.position);
    camera.lookAt(current.target);

    // Shadows are drawn once, when everything is in place, to spare phones.
    if (world.current!.visible) frames.current++;
    if (frames.current === 2) renderer.shadowMap.needsUpdate = true;
    if (frames.current === 4) onReady();
    if (frames.current < 6 || current.position.distanceTo(position) > 0.002) invalidate();
  });

  const point = (event: ThreeEvent<PointerEvent>, value: boolean) => {
    (event.nativeEvent.target as HTMLElement).style.cursor = value ? "pointer" : "";
  };
  const hoverable = {
    onPointerOver: (event: ThreeEvent<PointerEvent>) => point(event, true),
    onPointerOut: (event: ThreeEvent<PointerEvent>) => point(event, false),
  };

  return (
    <>
      <hemisphereLight args={["#FFF8E4", "#8A7A55", 1.5]} />
      <directionalLight
        position={[-4.5, 9.5, 7]}
        intensity={3.1}
        color="#FFF1D2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.05}
        shadow-bias={-0.0005}
        shadow-camera-left={-6}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />

      <group ref={world} visible={false}>
        <group ref={stage}>
          <mesh geometry={shapes.plain} renderOrder={-2} receiveShadow raycast={() => null}>
            <meshLambertMaterial vertexColors transparent />
          </mesh>
          <mesh geometry={shapes.plainGrass} raycast={() => null}>
            <meshBasicMaterial vertexColors side={DoubleSide} />
          </mesh>
          {animals && <Herd {...animals} edges={edges} still={still} jump={jump} />}
        </group>

        <group>
          <mesh geometry={shapes.earth} renderOrder={-1} receiveShadow onClick={(event) => tap(event, () => onPart("culture"))} {...hoverable}>
            <meshLambertMaterial vertexColors transparent />
          </mesh>
          <mesh geometry={shapes.grass} raycast={() => null}>
            <meshBasicMaterial vertexColors side={DoubleSide} />
          </mesh>
          <mesh geometry={wood} castShadow receiveShadow raycast={() => null}>
            <meshStandardMaterial roughness={0.95} onBeforeCompile={(shader) => paintBark(shader, shared)} />
          </mesh>
          <Leaves glowing={countryId ?? hovered} shared={shared} />
          <FallingLeaves still={still} />

          {/* Simple unseen shapes catch taps, which is quicker than testing the wood. */}
          {/* The trunk opens nothing. It only keeps taps from reaching what is behind it. */}
          <mesh
            visible={false}
            position={[0, 1.5, 0]}
            onClick={(event) => event.stopPropagation()}
            onPointerOver={(event) => event.stopPropagation()}
            onPointerMove={(event) => event.stopPropagation()}
          >
            <cylinderGeometry args={[0.85, 1.12, 2.1, 12]} />
          </mesh>
          <mesh
            visible={false}
            position={[0, 5.3, 0.35]}
            onPointerMove={(event) => {
              if (event.pointerType !== "mouse") return;
              const country = countryAt(toLon(event.point.x), toLat(event.point.y));
              setHovered(country?.id ?? null);
              point(event, Boolean(country));
            }}
            onPointerOut={(event) => {
              setHovered(null);
              point(event, false);
            }}
            onClick={(event) => {
              const country = countryAt(toLon(event.point.x), toLat(event.point.y));
              if (country) tap(event, () => onCountry(country.id));
            }}
          >
            <planeGeometry args={[7, 6]} />
          </mesh>
        </group>
      </group>
    </>
  );
}

export default function BaobabCanvas({ onLost, onReady, ...props }: Props) {
  // How many dots are drawn for each dot of the page, at most. Slow devices get fewer.
  const [sharpness, setSharpness] = useState(1.75);
  const [running, setRunning] = useState(false);
  const [wood, setWood] = useState<BufferGeometry | null>(null);
  const [animals, setAnimals] = useState<Animals | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    const load = (name: string) =>
      fetch(`/models/${name}.bin`, { signal: stop.signal }).then((response) =>
        response.ok ? response.arrayBuffer() : Promise.reject(new Error("Model not found")),
      );
    load("baobab")
      .then((file) => setWood(readWood(file)))
      .catch(() => {
        if (!stop.signal.aborted) onLost();
      });
    // The tree does not wait for the animals, and stands well without them.
    Promise.all(["gazelle", "lion"].map((name) => new GLTFLoader().loadAsync(`/models/${name}.glb`)))
      .then(([antelope, lion]) => {
        if (!stop.signal.aborted) setAnimals({ antelope, lion });
      })
      .catch(() => {});
    return () => stop.abort();
  }, [onLost]);
  useEffect(() => () => wood?.dispose(), [wood]);

  const ready = () => {
    setRunning(true);
    onReady();
  };

  return (
    <Canvas
      aria-hidden="true"
      shadows
      frameloop={props.still ? "demand" : "always"}
      dpr={[Math.min(1, sharpness), sharpness]}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      camera={{ fov: FOV, near: 0.5, far: 80, manual: true }}
      onCreated={({ gl }) => {
        gl.shadowMap.autoUpdate = false;
        // Checking for mistakes in the drawing code makes the page wait.
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
        gl.domElement.style.touchAction = "pan-y";
        gl.domElement.addEventListener("webglcontextlost", onLost, { once: true });
      }}
    >
      {/* Loading is always slow, so it only starts to measure afterwards. */}
      {running && <PerformanceMonitor onDecline={() => setSharpness((now) => (now > 1 ? 1 : 0.8))} />}
      {wood && <Scene {...props} onReady={ready} wood={wood} animals={animals} />}
    </Canvas>
  );
}
