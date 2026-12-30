"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Object3D,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { chase, METRE, RUNNERS, type Chase, type Edges } from "./chase";
import { footing } from "./geometry";

/** Ground covered by one stride, in shoulder heights. The gallop in each model is made for it, so feet do not slide. */
const STRIDE = { antelope: 3.2, lion: 2.625 };
const PUFFS = 5;
const PUFF_LIFE = 0.85;
/** The moment shown to visitors who prefer no movement. */
const POSE = 4.35;

type Body = { group: Group; pose: (stride: number, time: number) => void; dispose: () => void };

/** One animal from a model, with its own coat. The shape and the pictures are shared. */
function makeBody(model: GLTF, height: number, dress: (coat: MeshStandardMaterial) => void, still: string) {
  const figure = clone(model.scene);
  const coats: MeshStandardMaterial[] = [];
  figure.traverse((part: Object3D) => {
    part.raycast = () => {};
    if (!(part instanceof Mesh)) return;
    const coat = (part.material as MeshStandardMaterial).clone();
    dress(coat);
    coats.push(coat);
    part.material = coat;
    part.frustumCulled = false;
    // Otherwise measured from every corner of the shape, which takes a moment.
    if (part instanceof SkinnedMesh) part.boundingSphere = new Sphere(new Vector3(0, 0.6, 0), 1.5);
  });
  const clip = model.animations[0].clone();
  clip.tracks = clip.tracks.filter((track) => !track.name.startsWith(still));
  const mixer = new AnimationMixer(figure);
  const action = mixer.clipAction(clip).play();
  const group = new Group();
  group.add(figure);
  group.visible = false;
  group.scale.setScalar(height * METRE);
  return {
    group,
    bone: (name: string) => figure.getObjectByName(name)!,
    gallop: (part: number) => {
      action.time = part * clip.duration;
      mixer.update(0);
    },
    // The gallop is left on: in development React cleans up once and then carries on with the same animals.
    dispose: () => coats.forEach((coat) => coat.dispose()),
  };
}

/** One antelope: its own size, coat, horns and tail. */
function makeAntelope(model: GLTF, height: number, tint: string, nerve: number): Body {
  // The tail moves by itself, so no two flick together.
  const { group, bone, gallop, dispose } = makeBody(model, height, (coat) => coat.color.set(tint), "tail");
  // The young have a rounder head and only buds for horns.
  const age = MathUtils.smoothstep(height, 0.5, 0.9);
  bone("head").scale.setScalar(MathUtils.lerp(1.16, 1, age));
  for (const horn of ["hornL", "hornR"]) bone(horn).scale.set(MathUtils.lerp(0.5, 1, age), MathUtils.lerp(0.14, 1, age), MathUtils.lerp(0.5, 1, age));
  const tail = ["tail1", "tail2", "tail3"].map(bone);
  return {
    group,
    pose: (stride, time) => {
      const p = stride - Math.floor(stride);
      gallop(p);
      const wave = (late: number) => Math.cos(2 * Math.PI * (p - late));
      // Now and then it lifts high and shows the white underneath.
      const raised = MathUtils.smoothstep(Math.sin(time * 1.7 + nerve * 2.3), 0.1, 0.8);
      const flick = Math.sin(time * 15 + nerve * 5) * MathUtils.smoothstep(Math.sin(time * 2.3 + nerve * 3.7), 0.2, 0.7);
      tail[0].rotation.set(0, flick * 0.3, -1.05 - raised * 0.75 + 0.26 * wave(0.05));
      tail[1].rotation.set(0, flick * 0.35, -0.2 - raised * 0.2 + 0.22 * wave(0.17));
      tail[2].rotation.set(0, flick * 0.3, -0.05 + 0.3 * wave(0.29));
    },
    dispose,
  };
}

function makeLion(model: GLTF, height: number): Body {
  // Softens the edges of the hairs, which would otherwise shimmer.
  const { group, gallop, dispose } = makeBody(model, height, (coat) => (coat.alphaToCoverage = coat.alphaTest > 0), "-");
  return { group, pose: (stride) => gallop(stride - Math.floor(stride)), dispose };
}

/** Soft dark patches under the animals: cheaper than moving shadows. */
function makeShadows() {
  const [rings, around] = [6, 20];
  const [positions, colours, index]: [number[], number[], number[]] = [[], [], []];
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= around; i++) {
      const [r, angle] = [j / rings, (i / around) * Math.PI * 2];
      positions.push(Math.cos(angle) * r * 0.95, 0, Math.sin(angle) * r * 0.42);
      colours.push(0.015, 0.04, 0.02, 0.62 * (1 - r * r) ** 2);
      if (j === rings || i === around) continue;
      const a = j * (around + 1) + i;
      index.push(a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 4));
  geometry.setIndex(index);
  const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), RUNNERS.length);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

/** Little clouds of dust where hooves and paws strike. */
function makeDust() {
  const geometry = new BufferGeometry();
  const total = RUNNERS.length * PUFFS;
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(total * 3), 3));
  geometry.setAttribute("puff", new BufferAttribute(new Float32Array(total * 2), 2));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: 1 } },
    vertexShader: `attribute vec2 puff; varying float vAlpha; uniform float uScale;
      void main() {
        vAlpha = puff.y;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        // Drawn a little nearer than it is, so the ground does not cut the cloud in half.
        gl_Position = projectionMatrix * vec4(seen.xy * (1.0 + 0.5 / seen.z), seen.z + 0.5, 1.0);
        gl_PointSize = puff.x * uScale / -seen.z;
      }`,
    fragmentShader: `varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float soft = max(0.0, 1.0 - r * r);
        gl_FragColor = vec4(0.80, 0.68, 0.47, vAlpha * soft * soft);
      }`,
  });
  const points = new Points(geometry, material);
  points.visible = false;
  points.frustumCulled = false;
  points.raycast = () => {};
  points.renderOrder = 2;
  return points;
}

type Herd = { bodies: Body[]; shadows: InstancedMesh; dust: Points<BufferGeometry, ShaderMaterial> };

const [matrix, turn, size, place, up] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];

function draw({ bodies, shadows, dust }: Herd, plan: Chase, time: number, edges: Edges, still: boolean) {
  const position = dust.geometry.getAttribute("position") as BufferAttribute;
  const puff = dust.geometry.getAttribute("puff") as BufferAttribute;
  bodies.forEach((body, i) => {
    const { kind, height, speed, sway } = RUNNERS[i];
    const { distance, route } = plan.at(i, time);
    const { x, z, heading, bend } = route.at(distance);
    const tall = height * METRE;
    const ground = footing(x, z);
    const pace = STRIDE[kind] * tall;
    const stride = distance / pace + sway;
    body.group.visible = x > edges.left - tall * 1.3 && x < edges.right + tall * 1.3;
    if (body.group.visible) {
      body.group.position.set(x, ground, z);
      // Leans into the turn.
      body.group.rotation.set(MathUtils.clamp(-bend * 0.42, -0.2, 0.2), heading, 0, "YXZ");
      body.pose(stride, time);
    }
    // The sun stands to the left and in front, so shadows fall a little to the right and behind.
    size.setScalar(body.group.visible ? tall : 0);
    matrix.compose(place.set(x + tall * 0.12, ground + 0.025, z - tall * 0.08), turn.setFromAxisAngle(up, heading), size);
    shadows.setMatrixAt(i, matrix);

    for (let n = 0; n < PUFFS; n++) {
      const strike = (Math.floor(stride * 2) - n) / 2;
      const back = (stride - strike) * pace;
      const age = back / speed / PUFF_LIFE;
      const from = route.at(distance - back);
      const side = (((strike * 2) % 3) - 1) * 0.1 * tall;
      const at = i * PUFFS + n;
      position.setXYZ(at, from.x - age * 0.15, footing(from.x, from.z) + tall * (0.05 + 0.16 * age), from.z + side);
      puff.setXY(at, tall * (0.3 + 0.8 * age), age < 1 && !still ? 0.6 * (1 - age) ** 1.5 * Math.min(1, age * 9) : 0);
    }
  });
  shadows.instanceMatrix.needsUpdate = true;
  position.needsUpdate = puff.needsUpdate = true;
}

/** Draws everyone once, far under the ground, so that nothing is new to the graphics card when it runs in. */
const rehearse = ({ bodies, shadows, dust }: Herd) => {
  shadows.visible = dust.visible = true;
  for (const { group } of bodies) {
    group.visible = true;
    group.position.set(0, -60, 0);
  }
};

const setScale = (dust: Herd["dust"], value: number) => {
  dust.material.uniforms.uScale.value = value;
};

type HerdProps = { antelope: GLTF; lion: GLTF; edges: RefObject<Edges>; still: boolean; jump: boolean };

/** A lion after ten antelopes. The herd parts around the tree, and the lion follows one of them right round it. */
export function Herd({ antelope, lion, edges, still, jump }: HerdProps) {
  const clock = useRef(0);
  const stage = useRef<"loading" | "loaded" | "running">("loading");
  const { gl, scene, camera, invalidate } = useThree();
  const plan = useRef<{ key: string; chase: Chase } | null>(null);
  const herd = useMemo<Herd>(
    () => ({
      bodies: RUNNERS.map(({ kind, height, tint }, i) => (kind === "lion" ? makeLion(lion, height) : makeAntelope(antelope, height, tint, i))),
      shadows: makeShadows(),
      dust: makeDust(),
    }),
    [antelope, lion],
  );
  useEffect(
    () => () => {
      herd.bodies.forEach((body) => body.dispose());
      for (const { geometry, material } of [herd.shadows, herd.dust]) {
        geometry.dispose();
        (material as MeshBasicMaterial | ShaderMaterial).dispose();
      }
    },
    [herd],
  );

  // Everything goes to the graphics card before the first animal is seen, so nothing stutters as it runs in.
  useEffect(() => {
    let left = false;
    for (const { scene: figure } of [antelope, lion])
      figure.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const { map, normalMap } = part.material as MeshStandardMaterial;
        for (const picture of [map, normalMap]) if (picture) gl.initTexture(picture);
      });
    gl.compileAsync(scene, camera).then(() => {
      if (left) return;
      stage.current = "loaded";
      invalidate();
    });
    return () => {
      left = true;
    };
  }, [antelope, lion, herd, gl, scene, camera, invalidate]);

  useFrame(({ camera, gl, size: view }, delta) => {
    const now = edges.current;
    if (now.left === now.right || stage.current === "loading") return;
    if (stage.current === "loaded") {
      stage.current = "running";
      rehearse(herd);
      invalidate();
      return;
    }
    // Whole units, so a small change of the window does not restart the paths.
    const key = `${Math.floor(now.left)},${Math.ceil(now.right)}`;
    if (plan.current?.key !== key) plan.current = { key, chase: chase({ left: Math.floor(now.left), right: Math.ceil(now.right) }) };
    const { chase: running } = plan.current;
    if (jump) clock.current = POSE;
    else if (!still) clock.current = (clock.current + Math.min(delta, 0.05)) % running.seconds;
    setScale(herd.dust, camera.projectionMatrix.elements[5] * 0.5 * view.height * gl.getPixelRatio());
    draw(herd, running, clock.current, now, still);
  });

  return (
    <>
      <primitive object={herd.shadows} />
      {herd.bodies.map((body, i) => (
        <primitive key={i} object={body.group} />
      ))}
      <primitive object={herd.dust} />
    </>
  );
}
