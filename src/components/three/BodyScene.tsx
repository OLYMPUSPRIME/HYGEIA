"use client";
/**
 * Illustrative 3D body. NOT a body scan: circumference measurements cannot
 * reconstruct a real body shape. Radii of the torso / legs / head follow the
 * recorded circumferences (r = C / 2π) where a comparable measurement exists,
 * and a neutral reference shape everywhere else.
 */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls, Outlines } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS, type MeasurementKey, type Measurements } from "@/types/health";

export type ViewName = "front" | "back" | "left" | "right";
export type CompareMode = "latest" | "side" | "overlay";

/** Neutral reference circumferences (cm) — geometry fallback only, never shown as data. */
const REFERENCE: Record<MeasurementKey, number> = {
  headCm: 57,
  shoulderCm: 118,
  chestCm: 104,
  waistCm: 92,
  abdomenCm: 96,
  highHipCm: 100,
  hipCm: 106,
  thighCm: 60,
  waistToKneeCm: 58,
  kneeCm: 40,
  ankleCm: 24,
};

/** Standing heights (m) of each measuring site on a 1.80 m figure. */
const SITE_Y: Record<MeasurementKey, number> = {
  headCm: 1.71,
  shoulderCm: 1.44,
  chestCm: 1.3,
  waistCm: 1.13,
  abdomenCm: 1.05,
  highHipCm: 0.99,
  hipCm: 0.92,
  thighCm: 0.76,
  waistToKneeCm: 0.82,
  kneeCm: 0.5,
  ankleCm: 0.1,
};

const TORSO_X = 1.12;
/** +1 = label to the figure's right, −1 = left. Alternating avoids pile-ups around the waist. */
const LABEL_SIDE: Record<MeasurementKey, 1 | -1> = {
  headCm: -1, shoulderCm: 1, chestCm: -1, waistCm: 1, abdomenCm: -1, highHipCm: 1, hipCm: -1,
  thighCm: 1, waistToKneeCm: 1, kneeCm: 1, ankleCm: 1,
};
const TORSO_Z = 0.82;
const r = (cm: number) => cm / 100 / (2 * Math.PI);

function useBodyGeometry(values: Measurements) {
  return useMemo(() => {
    const v = (k: MeasurementKey) => r(values[k] ?? REFERENCE[k]);
    // torso profile (radius, height) from hip to neck
    const torsoPts = [
      new THREE.Vector2(0.0, 0.84),
      new THREE.Vector2(v("hipCm") * 0.82, 0.86),
      new THREE.Vector2(v("hipCm"), SITE_Y.hipCm),
      new THREE.Vector2(v("highHipCm"), SITE_Y.highHipCm),
      new THREE.Vector2(v("abdomenCm"), SITE_Y.abdomenCm),
      new THREE.Vector2(v("waistCm"), SITE_Y.waistCm),
      new THREE.Vector2((v("waistCm") + v("chestCm")) / 2, 1.22),
      new THREE.Vector2(v("chestCm"), SITE_Y.chestCm),
      new THREE.Vector2(v("chestCm") * 0.94, 1.4),
      new THREE.Vector2(v("chestCm") * 0.62, 1.49),
      new THREE.Vector2(0.075, 1.53),
      new THREE.Vector2(0.0, 1.535),
    ];
    const torso = new THREE.LatheGeometry(new THREE.SplineCurve(torsoPts).getPoints(70), 48);
    torso.computeVertexNormals();

    const thigh = v("thighCm");
    const knee = v("kneeCm");
    const ankle = v("ankleCm");
    const legPts = [
      new THREE.Vector2(0, 0.06),
      new THREE.Vector2(ankle * 0.95, 0.07),
      new THREE.Vector2(ankle, SITE_Y.ankleCm),
      new THREE.Vector2((ankle + knee) / 2 * 1.12, 0.3),
      new THREE.Vector2(knee, SITE_Y.kneeCm),
      new THREE.Vector2((knee + thigh) / 2, 0.63),
      new THREE.Vector2(thigh, SITE_Y.thighCm),
      new THREE.Vector2(thigh * 1.02, 0.86),
      new THREE.Vector2(thigh * 0.6, 0.93),
      new THREE.Vector2(0, 0.94),
    ];
    const leg = new THREE.LatheGeometry(new THREE.SplineCurve(legPts).getPoints(50), 32);
    leg.computeVertexNormals();

    const headR = v("headCm");
    const legX = Math.max(thigh * 0.95, v("hipCm") * TORSO_X * 0.48);
    // Shoulder width: full-circumference shoulder if available, else from chest.
    const shoulderEdge = values.shoulderCm != null ? r(values.shoulderCm) * 1.02 : v("chestCm") * TORSO_X * 0.98;
    const armR = Math.max(0.042, Math.min(0.075, v("chestCm") * 0.3));
    return { torso, leg, headR, legX, shoulderEdge, armR, radiusAt: (k: MeasurementKey) => v(k), thigh, knee, ankle };
  }, [values]);
}

function toonGradient() {
  const data = new Uint8Array([90, 170, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function Figure({
  values,
  color,
  ghost,
  x = 0,
  markers,
  selected,
  onSelect,
  hasData,
  label,
  visible = true,
  anchors,
  anchorPrefix = "",
}: {
  visible?: boolean;
  /** Registry of label anchor points; projected to screen by <LabelProjector/>. */
  anchors?: React.RefObject<Map<string, THREE.Object3D>>;
  anchorPrefix?: string;
  values: Measurements;
  color: string;
  ghost?: boolean;
  x?: number;
  markers?: boolean;
  selected: MeasurementKey | null;
  onSelect?: (k: MeasurementKey) => void;
  hasData: Partial<Record<MeasurementKey, boolean>>;
  label?: string;
}) {
  const g = useBodyGeometry(values);
  const grad = useMemo(toonGradient, []);
  const mat = ghost ? (
    // back faces only: the larger "start" shell shows as a halo around the latest figure instead of tinting it
    <meshBasicMaterial color={color} transparent opacity={0.38} depthWrite={false} side={THREE.BackSide} />
  ) : (
    <meshToonMaterial color={color} gradientMap={grad} />
  );
  const outline = !ghost && <Outlines thickness={0.011} color="#1f2421" />;

  const armAngle = 0.14;
  const ringFor = (k: MeasurementKey) => {
    const isLeg = k === "thighCm" || k === "kneeCm" || k === "ankleCm";
    const rad = g.radiusAt(k) + 0.012;
    const pos: [number, number, number] = isLeg ? [g.legX, SITE_Y[k], 0] : [0, SITE_Y[k], 0];
    // torus is rotated 90° about X, so local Y becomes world depth (Z)
    const scale: [number, number, number] = isLeg ? [1, 1, 1] : k === "headCm" ? [1, 1.1, 1] : [TORSO_X, TORSO_Z, 1];
    return { rad: k === "headCm" ? g.headR + 0.01 : rad, pos, scale, isLeg };
  };

  const showMarkers = !!markers && visible;
  const register = (key: string) => (o: THREE.Object3D | null) => {
    if (!anchors?.current) return;
    if (o) anchors.current.set(`${anchorPrefix}${key}`, o);
    else anchors.current.delete(`${anchorPrefix}${key}`);
  };
  return (
    <group position={[x, 0, 0]} visible={visible}>
      {/* torso */}
      <mesh geometry={g.torso} scale={[TORSO_X, 1, TORSO_Z]} castShadow>
        {mat}
        {outline}
      </mesh>
      {/* legs */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.leg} position={[s * g.legX, 0, 0]} castShadow>
          {mat}
          {outline}
        </mesh>
      ))}
      {/* feet */}
      {[-1, 1].map((s) => (
        <mesh key={`f${s}`} position={[s * g.legX, 0.035, 0.05]} castShadow>
          <boxGeometry args={[g.ankle * 1.9, 0.07, 0.24]} />
          {mat}
          {outline}
        </mesh>
      ))}
      {/* neck + head */}
      <mesh position={[0, 1.57, 0]}>
        <cylinderGeometry args={[0.06, 0.068, 0.1, 20]} />
        {mat}
        {outline}
      </mesh>
      <mesh position={[0, SITE_Y.headCm, 0.005]} scale={[1, 1.18, 1.1]} castShadow>
        <sphereGeometry args={[g.headR, 32, 24]} />
        {mat}
        {outline}
      </mesh>
      {/* arms */}
      {[-1, 1].map((s) => (
        <group key={`a${s}`} position={[s * g.shoulderEdge, 1.43, 0]} rotation={[0, 0, s * armAngle]}>
          <mesh position={[0, -0.17, 0]} castShadow>
            <capsuleGeometry args={[g.armR, 0.26, 6, 16]} />
            {mat}
            {outline}
          </mesh>
          <mesh position={[0, -0.47, 0.02]} castShadow>
            <capsuleGeometry args={[g.armR * 0.82, 0.24, 6, 16]} />
            {mat}
            {outline}
          </mesh>
          <mesh position={[0, -0.69, 0.03]}>
            <sphereGeometry args={[g.armR * 0.95, 16, 12]} />
            {mat}
            {outline}
          </mesh>
        </group>
      ))}

      {/* tape-measure rings + labels */}
      {MEASUREMENT_KEYS.filter((k) => k !== "waistToKneeCm").map((k) => {
          const ring = ringFor(k);
          const active = selected === k;
          const data = !!hasData[k];
          return (
            <group key={k}>
              <mesh visible={showMarkers} position={ring.pos} scale={ring.scale} rotation={[Math.PI / 2, 0, 0]} onClick={(e) => { if (!showMarkers) return; e.stopPropagation(); onSelect?.(k); }}>
                <torusGeometry args={[ring.rad, active ? 0.012 : 0.007, 8, 64]} />
                <meshBasicMaterial color={active ? "#ff7b5c" : data ? "#ffd166" : "#b9b2a3"} />
              </mesh>
              {/* label anchor: alternate sides so neighbouring sites don't collide */}
              <group
                ref={register(k)}
                position={ring.pos}
                // screen-space offset (m along the camera's right axis), applied by LabelProjector so labels clear the body from any angle
                userData={{ labelOffset: LABEL_SIDE[k] * (ring.isLeg ? ring.rad + 0.1 : ring.rad * TORSO_X + 0.13) }}
              />
            </group>
          );
        })}
      {/* waist-to-knee: vertical tape on the right leg */}
      {(
        <group visible={showMarkers}>
          <mesh position={[g.legX + g.thigh + 0.03, (SITE_Y.waistCm + SITE_Y.kneeCm) / 2, 0]} onClick={() => onSelect?.("waistToKneeCm")}>
            <boxGeometry args={[0.012, SITE_Y.waistCm - SITE_Y.kneeCm, 0.012]} />
            <meshBasicMaterial color={selected === "waistToKneeCm" ? "#ff7b5c" : hasData.waistToKneeCm ? "#ffd166" : "#b9b2a3"} />
          </mesh>
        </group>
      )}
      <group ref={register("caption")} position={[0, -0.12, 0]} />
    </group>
  );
}

/** Projects anchor points to screen space every frame and moves the overlay buttons (no React re-render). */
function LabelProjector({ anchors, els }: { anchors: React.RefObject<Map<string, THREE.Object3D>>; els: React.RefObject<Map<string, HTMLElement>> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    for (const [key, el] of els.current) {
      const obj = anchors.current.get(key);
      if (!obj) {
        el.style.visibility = "hidden";
        continue;
      }
      obj.getWorldPosition(v);
      const off = obj.userData.labelOffset as number | undefined;
      if (off) v.addScaledVector(right, off);
      v.project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = v.z > 1 ? "hidden" : "";
    }
  });
  return null;
}

const TARGET = new THREE.Vector3(0, 0.95, 0);
const VIEW_ANGLE: Record<ViewName, number> = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };

function CameraRig({
  view,
  zoom,
  resetToken,
  controls,
}: {
  view: { name: ViewName; token: number } | null;
  zoom: number;
  resetToken: number;
  controls: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const goal = useRef<THREE.Vector3 | null>(null);
  const dist = useRef(3.6);

  useEffect(() => {
    dist.current = 3.6 / zoom;
    const dir = camera.position.clone().sub(TARGET).normalize();
    goal.current = TARGET.clone().add(dir.multiplyScalar(dist.current));
  }, [zoom, camera]);

  useEffect(() => {
    if (!view) return;
    const a = VIEW_ANGLE[view.name];
    goal.current = new THREE.Vector3(Math.sin(a) * dist.current, TARGET.y + 0.15, Math.cos(a) * dist.current);
  }, [view]);

  useEffect(() => {
    dist.current = 3.6 / zoom;
    goal.current = new THREE.Vector3(0, TARGET.y + 0.15, dist.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  useFrame(() => {
    if (!goal.current) return;
    camera.position.lerp(goal.current, 0.12);
    controls.current?.target.copy(TARGET);
    controls.current?.update();
    if (camera.position.distanceTo(goal.current) < 0.005) goal.current = null;
  });
  return null;
}

export interface BodySceneProps {
  start: Measurements;
  latest: Measurements;
  hasStart: Partial<Record<MeasurementKey, boolean>>;
  hasLatest: Partial<Record<MeasurementKey, boolean>>;
  startLabel: string;
  latestLabel: string;
  mode: CompareMode;
  selected: MeasurementKey | null;
  onSelect: (k: MeasurementKey) => void;
  view: { name: ViewName; token: number } | null;
  zoom: number;
  autoRotate: boolean;
  resetToken: number;
  onUserInteract: () => void;
}

export default function BodyScene(p: BodySceneProps) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const anchors = useRef(new Map<string, THREE.Object3D>());
  const els = useRef(new Map<string, HTMLElement>());
  const side = p.mode === "side";
  const bind = (key: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(key, el);
    else els.current.delete(key);
  };
  const labelKeys = MEASUREMENT_KEYS.filter((k) => k !== "waistToKneeCm");
  return (
    <div className="relative h-full w-full">
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [0, 1.1, side ? 4.4 : 3.6], fov: 38 }}
      gl={{ antialias: true, alpha: true }}
      onPointerDown={p.onUserInteract}
      aria-label="Interactive illustrative 3D body model"
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5} />

      {/* Both figures stay mounted in every mode; only props change. */}
      <Figure
        anchors={anchors}
        anchorPrefix="latest:"
        values={p.latest}
        color="#8ec9f0"
        x={side ? 0.62 : 0}
        markers={!side}
        selected={p.selected}
        onSelect={p.onSelect}
        hasData={p.hasLatest}
        label={side ? p.latestLabel : undefined}
      />
      <Figure
        anchors={anchors}
        anchorPrefix="start:"
        values={p.start}
        color={side ? "#ebdfc8" : "#c9472a"}
        ghost={p.mode === "overlay"}
        visible={p.mode !== "latest"}
        x={side ? -0.62 : 0}
        selected={null}
        hasData={p.hasStart}
        label={side ? p.startLabel : undefined}
      />

      <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={4} blur={2.4} far={1.2} />
      <OrbitControls
        ref={controls}
        target={[0, 0.95, 0]}
        enablePan={false}
        minDistance={1.6}
        maxDistance={7}
        minPolarAngle={0.3}
        maxPolarAngle={Math.PI / 1.85}
        autoRotate={p.autoRotate}
        autoRotateSpeed={2.2}
        enableDamping
      />
      <CameraRig view={p.view} zoom={p.zoom} resetToken={p.resetToken} controls={controls} />
      <LabelProjector anchors={anchors} els={els} />
    </Canvas>
    {/* DOM overlay for labels (accessible buttons, positioned by LabelProjector) */}
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {!side &&
        labelKeys.map((k) => {
          const active = p.selected === k;
          const data = !!p.hasLatest[k];
          return (
            <button
              key={k}
              ref={bind(`latest:${k}`)}
              type="button"
              onClick={() => p.onSelect(k)}
              className="pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold shadow-[2px_2px_0_#1f2421]"
              style={{ background: active ? "#ff7b5c" : data ? "#fff1c9" : "#ebdfc8", opacity: data ? 1 : 0.75, visibility: "hidden" }}
              aria-pressed={active}
              aria-label={`${MEASUREMENT_LABELS[k]}${data ? "" : " (no data)"}`}
            >
              {MEASUREMENT_LABELS[k]}
            </button>
          );
        })}
      {side && (
        <>
          <span ref={bind("start:caption")} className="hand absolute left-0 top-0 whitespace-nowrap text-xl font-bold text-ink" style={{ visibility: "hidden" }}>{p.startLabel}</span>
          <span ref={bind("latest:caption")} className="hand absolute left-0 top-0 whitespace-nowrap text-xl font-bold text-ink" style={{ visibility: "hidden" }}>{p.latestLabel}</span>
        </>
      )}
    </div>
    </div>
  );
}
