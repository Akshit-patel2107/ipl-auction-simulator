import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getHairTexture, getSkinTexture, getSuitFabricTexture } from './textures';

export type HumanActionState = 'idle' | 'bidding' | 'celebrating' | 'disappointed' | 'gavel';
export type HumanRole = 'auctioneer' | 'lead_rep' | 'analyst' | 'camera_op' | 'staff';

export interface HumanCharacterProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  role?: HumanRole;
  suitColor?: string;
  shirtColor?: string;
  tieColor?: string;
  skinTone?: string;
  hairColor?: string;
  hairStyle?: 'short_parted' | 'slick_back' | 'executive_bun' | 'medium_wave';
  seated?: boolean;
  action?: HumanActionState;
  paddleColor?: string;
  paddleLabel?: string;
  gender?: 'male' | 'female';
  build?: 'slim' | 'average' | 'broad';
  glasses?: boolean;
  seed?: number;
}

// Tailored suit jacket silhouette using smooth LatheGeometry so torso reads like draped wool rather than cylinders
function createJacketGeometry(buildScale: number, height: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.155 * buildScale, -height * 0.48), // jacket hem
    new THREE.Vector2(0.148 * buildScale, -height * 0.16), // waist taper
    new THREE.Vector2(0.168 * buildScale, height * 0.18),  // ribcage
    new THREE.Vector2(0.185 * buildScale, height * 0.42),  // broad chest/shoulders
    new THREE.Vector2(0.088 * buildScale, height * 0.5),   // collar line
    new THREE.Vector2(0.0, height * 0.51),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1.18, 1, 0.72); // natural human shoulder width vs chest depth
  geo.computeVertexNormals();
  return geo;
}

// Tapered trouser/skirt hip & leg geometry
function createLimbTaperGeo(topR: number, botR: number, length: number): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(topR, botR, length, 14, 1, false);
  geo.computeVertexNormals();
  return geo;
}

export function HumanCharacter({
  position,
  rotation = [0, 0, 0],
  role = 'lead_rep',
  suitColor = '#162136',
  shirtColor = '#f4f6fb',
  tieColor = '#1d4ed8',
  skinTone = '#c68c65',
  hairColor = '#1c1816',
  hairStyle = 'short_parted',
  seated = true,
  action = 'idle',
  paddleColor = '#1d4ed8',
  gender = 'male',
  build = 'average',
  glasses = false,
  seed = 0,
}: HumanCharacterProps) {
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const paddleRef = useRef<THREE.Group>(null);

  const bScale = build === 'broad' ? 1.1 : build === 'slim' ? 0.91 : 1.0;
  const shoulderHalf = (gender === 'female' ? 0.18 : 0.21) * bScale;
  const torsoHeight = gender === 'female' ? 0.49 : 0.54;
  const hipY = seated ? 0.46 : 0.88;

  const skinTex = useMemo(() => getSkinTexture(skinTone), [skinTone]);
  const suitTex = useMemo(() => getSuitFabricTexture(suitColor), [suitColor]);
  const hairTex = useMemo(() => getHairTexture(hairColor), [hairColor]);

  const jacketGeo = useMemo(() => createJacketGeometry(bScale, torsoHeight), [bScale, torsoHeight]);
  const upperArmGeo = useMemo(() => createLimbTaperGeo(0.052 * bScale, 0.043 * bScale, 0.27), [bScale]);
  const forearmGeo = useMemo(() => createLimbTaperGeo(0.041 * bScale, 0.032 * bScale, 0.25), [bScale]);
  const thighGeo = useMemo(() => createLimbTaperGeo(0.072 * bScale, 0.058 * bScale, 0.42), [bScale]);
  const shinGeo = useMemo(() => createLimbTaperGeo(0.055 * bScale, 0.042 * bScale, 0.43), [bScale]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + seed * 1.43;
    const dt = Math.min(delta, 0.08);
    const lerp = 1 - Math.exp(-8 * dt);

    const isTalking = role === 'analyst' && action === 'idle';
    const breathPitch = Math.sin(t * 1.35) * 0.012;

    let torsoX = breathPitch;
    let torsoY = seated && isTalking ? Math.sin(t * 0.55) * 0.1 : 0;
    let headY = Math.sin(t * 0.58) * 0.08;
    let headX = Math.sin(t * 0.85) * 0.025;

    let rShX = -0.18;
    let rShZ = -0.08;
    let rElX = -0.45;
    let lShX = -0.18;
    let lShZ = 0.08;
    let lElX = -0.45;
    let paddleVisible = false;

    if (role === 'camera_op') {
      // Holding broadcast camera pan arms naturally forward
      torsoX = 0.05;
      headX = 0.08;
      headY = Math.sin(t * 0.42) * 0.14;
      rShX = -0.82;
      rElX = -0.58;
      lShX = -0.78;
      lElX = -0.62;
    } else if (role === 'staff') {
      // Attentive standing posture hands clasped near front
      rShX = -0.35;
      rShZ = 0.16;
      rElX = -0.68;
      lShX = -0.35;
      lShZ = -0.16;
      lElX = -0.68;
    } else if (action === 'bidding' && role === 'lead_rep') {
      torsoX = 0.07;
      headX = -0.05;
      rShX = -2.25 + Math.sin(t * 4.5) * 0.05;
      rShZ = -0.16;
      rElX = -0.25;
      lShX = -0.55;
      lElX = -0.72;
      paddleVisible = true;
    } else if (action === 'gavel' && role === 'auctioneer') {
      torsoX = 0.08;
      rShX = -1.15 + Math.sin(t * 12) * 0.42;
      rElX = -0.45;
      lShX = -0.6;
      lElX = -0.65;
    } else if (action === 'celebrating') {
      torsoX = -0.04 + Math.sin(t * 3.8) * 0.04;
      headX = -0.08;
      rShX = -1.9 + Math.sin(t * 5.2) * 0.24;
      rShZ = -0.22;
      rElX = -0.55;
      lShX = -1.6 + Math.cos(t * 4.9) * 0.22;
      lShZ = 0.22;
      lElX = -0.62;
    } else if (action === 'disappointed') {
      torsoX = 0.08;
      headX = 0.18;
      rShX = -0.22;
      rElX = -0.65;
      lShX = -0.65;
      lElX = -1.1;
    } else if (seated) {
      if (role === 'analyst') {
        // Leaning slightly toward laptop or printed sheet, typing/pointing subtly
        torsoX = 0.12 + Math.sin(t * 0.8) * 0.02;
        headX = 0.14;
        rShX = -0.64 + Math.sin(t * 3.1) * 0.04;
        rElX = -0.78;
        lShX = -0.64 + Math.cos(t * 3.3) * 0.04;
        lElX = -0.78;
      } else {
        // Lead rep seated upright with forearms resting calmly on table edge
        torsoX = 0.04 + breathPitch;
        rShX = -0.56;
        rElX = -0.74;
        lShX = -0.56;
        lElX = -0.74;
      }
    } else if (role === 'auctioneer') {
      torsoX = 0.02 + breathPitch;
      headY = Math.sin(t * 0.65) * 0.22;
      rShX = -0.52 + Math.sin(t * 1.9) * 0.07;
      rElX = -0.68;
      lShX = -0.46 + Math.cos(t * 1.4) * 0.05;
      lElX = -0.65;
    }

    if (torsoRef.current) {
      torsoRef.current.rotation.x += (torsoX - torsoRef.current.rotation.x) * lerp;
      torsoRef.current.rotation.y += (torsoY - torsoRef.current.rotation.y) * lerp;
    }
    if (headRef.current) {
      headRef.current.rotation.y += (headY - headRef.current.rotation.y) * lerp;
      headRef.current.rotation.x += (headX - headRef.current.rotation.x) * lerp;
    }
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.x += (rShX - rightShoulderRef.current.rotation.x) * lerp;
      rightShoulderRef.current.rotation.z += (rShZ - rightShoulderRef.current.rotation.z) * lerp;
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.x += (rElX - rightElbowRef.current.rotation.x) * lerp;
    }
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.x += (lShX - leftShoulderRef.current.rotation.x) * lerp;
      leftShoulderRef.current.rotation.z += (lShZ - leftShoulderRef.current.rotation.z) * lerp;
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.x += (lElX - leftElbowRef.current.rotation.x) * lerp;
    }
    if (paddleRef.current) {
      paddleRef.current.visible = paddleVisible;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* LOWER BODY / TAILORED TROUSERS & LEATHER SHOES */}
      {seated ? (
        <group position={[0, hipY, 0]}>
          {/* Pelvis seat block */}
          <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.31 * bScale, 0.1, 0.24]} />
            <meshStandardMaterial map={suitTex} roughness={0.86} metalness={0.02} />
          </mesh>
          {[-0.095 * bScale, 0.095 * bScale].map((lx, idx) => (
            <group key={idx} position={[lx, 0, 0.06]}>
              <mesh
                geometry={thighGeo}
                position={[0, 0, 0.17]}
                rotation={[Math.PI / 2, 0, 0]}
                castShadow
              >
                <meshStandardMaterial map={suitTex} roughness={0.86} metalness={0.02} />
              </mesh>
              <mesh geometry={shinGeo} position={[0, -0.22, 0.37]} castShadow>
                <meshStandardMaterial map={suitTex} roughness={0.86} metalness={0.02} />
              </mesh>
              {/* Formal leather dress shoe */}
              <mesh position={[0, -0.44, 0.42]} castShadow>
                <boxGeometry args={[0.085, 0.055, 0.2]} />
                <meshStandardMaterial color="#141315" roughness={0.34} metalness={0.14} />
              </mesh>
            </group>
          ))}
        </group>
      ) : (
        <group position={[0, 0, 0]}>
          {[-0.09 * bScale, 0.09 * bScale].map((lx, idx) => (
            <group key={idx} position={[lx, 0.45, 0]}>
              <mesh geometry={thighGeo} position={[0, 0.21, 0]} castShadow>
                <meshStandardMaterial map={suitTex} roughness={0.86} metalness={0.02} />
              </mesh>
              <mesh geometry={shinGeo} position={[0, -0.2, 0]} castShadow>
                <meshStandardMaterial map={suitTex} roughness={0.86} metalness={0.02} />
              </mesh>
              <mesh position={[0, -0.42, 0.05]} castShadow>
                <boxGeometry args={[0.09, 0.055, 0.21]} />
                <meshStandardMaterial color="#141315" roughness={0.34} metalness={0.14} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* TAILORED UPPER TORSO */}
      <group ref={torsoRef} position={[0, hipY + 0.04, 0]}>
        <mesh geometry={jacketGeo} position={[0, torsoHeight * 0.5, 0]} castShadow receiveShadow>
          <meshStandardMaterial map={suitTex} roughness={0.82} metalness={0.04} />
        </mesh>

        {/* Crisp dress shirt chest V & silk tie */}
        <mesh position={[0, torsoHeight * 0.72, 0.118]} rotation={[0.14, 0, 0]}>
          <boxGeometry args={[0.11 * bScale, 0.22, 0.032]} />
          <meshStandardMaterial color={shirtColor} roughness={0.72} metalness={0.02} />
        </mesh>
        {gender === 'male' && (
          <mesh position={[0, torsoHeight * 0.64, 0.136]} rotation={[0.12, 0, 0]}>
            <boxGeometry args={[0.032, 0.23, 0.012]} />
            <meshStandardMaterial color={tieColor} roughness={0.42} metalness={0.08} />
          </mesh>
        )}

        {/* Tailored Suit Lapels */}
        {[-0.056, 0.056].map((lx, idx) => (
          <mesh
            key={idx}
            position={[lx * bScale, torsoHeight * 0.74, 0.126]}
            rotation={[0.1, 0, idx === 0 ? -0.18 : 0.18]}
          >
            <boxGeometry args={[0.044, 0.21, 0.018]} />
            <meshStandardMaterial map={suitTex} roughness={0.78} metalness={0.05} />
          </mesh>
        ))}

        {/* Shirt Collar & Neck */}
        <mesh position={[0, torsoHeight + 0.04, 0.01]} castShadow>
          <cylinderGeometry args={[0.052, 0.058, 0.11, 14]} />
          <meshStandardMaterial map={skinTex} roughness={0.62} metalness={0.02} />
        </mesh>

        {/* NATURAL HUMAN HEAD */}
        <group ref={headRef} position={[0, torsoHeight + 0.165, 0.012]}>
          {/* Cranium & natural elongated skull */}
          <mesh scale={[0.92, 1.12, 0.98]} castShadow>
            <sphereGeometry args={[0.104, 22, 18]} />
            <meshStandardMaterial map={skinTex} roughness={0.58} metalness={0.02} />
          </mesh>
          {/* Tapered Jawline */}
          <mesh position={[0, -0.055, 0.024]} scale={[0.76, 0.68, 0.8]}>
            <sphereGeometry args={[0.08, 16, 12]} />
            <meshStandardMaterial map={skinTex} roughness={0.58} metalness={0.02} />
          </mesh>
          {/* Nose Bridge */}
          <mesh position={[0, -0.005, 0.1]} rotation={[-0.22, 0, 0]}>
            <boxGeometry args={[0.018, 0.042, 0.026]} />
            <meshStandardMaterial map={skinTex} roughness={0.58} metalness={0.02} />
          </mesh>
          {/* Natural Ears */}
          {[-0.095, 0.095].map((ex, idx) => (
            <mesh key={idx} position={[ex, 0.0, -0.005]} scale={[0.35, 0.72, 0.55]}>
              <sphereGeometry args={[0.032, 10, 10]} />
              <meshStandardMaterial map={skinTex} roughness={0.6} />
            </mesh>
          ))}
          {/* Natural Eyes (non-emissive sclera & iris, subtle brow ridge) */}
          {[-0.034, 0.034].map((ex, idx) => (
            <group key={idx} position={[ex, 0.018, 0.088]}>
              <mesh scale={[1.15, 0.72, 0.6]}>
                <sphereGeometry args={[0.012, 10, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.28} />
              </mesh>
              <mesh position={[0, 0, 0.006]}>
                <sphereGeometry args={[0.0065, 10, 10]} />
                <meshStandardMaterial color="#1f1612" roughness={0.18} />
              </mesh>
              {/* Eyebrow */}
              <mesh position={[0, 0.018, 0.003]} rotation={[0, 0, idx === 0 ? 0.06 : -0.06]}>
                <boxGeometry args={[0.028, 0.006, 0.008]} />
                <meshStandardMaterial map={hairTex} roughness={0.88} />
              </mesh>
            </group>
          ))}
          {/* Mouth Line */}
          <mesh position={[0, -0.048, 0.086]}>
            <boxGeometry args={[0.034, 0.007, 0.01]} />
            <meshStandardMaterial color="#8f544a" roughness={0.58} />
          </mesh>

          {/* Optional Thin-Rimmed Eyeglasses */}
          {glasses && (
            <group position={[0, 0.02, 0.102]}>
              {[-0.034, 0.034].map((gx, idx) => (
                <mesh key={idx} position={[gx, 0, 0]}>
                  <torusGeometry args={[0.019, 0.0022, 8, 20]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.25} />
                </mesh>
              ))}
              <mesh position={[0, 0.002, 0]}>
                <boxGeometry args={[0.028, 0.003, 0.003]} />
                <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.25} />
              </mesh>
            </group>
          )}

          {/* Sculpted Natural Hair */}
          <mesh position={[0, 0.048, -0.014]} scale={[0.98, 0.85, 1.02]} castShadow>
            <sphereGeometry args={[0.103, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial map={hairTex} roughness={0.86} metalness={0.04} />
          </mesh>
          {hairStyle === 'executive_bun' && (
            <>
              <mesh position={[0, 0.01, -0.098]} castShadow>
                <sphereGeometry args={[0.048, 12, 12]} />
                <meshStandardMaterial map={hairTex} roughness={0.86} />
              </mesh>
              <mesh position={[0, -0.02, -0.055]} scale={[0.98, 0.72, 0.58]}>
                <sphereGeometry args={[0.098, 14, 10]} />
                <meshStandardMaterial map={hairTex} roughness={0.86} />
              </mesh>
            </>
          )}
          {hairStyle === 'medium_wave' && (
            <mesh position={[0, -0.035, -0.048]} scale={[1.05, 0.92, 0.68]} castShadow>
              <sphereGeometry args={[0.098, 14, 12]} />
              <meshStandardMaterial map={hairTex} roughness={0.84} />
            </mesh>
          )}
          {hairStyle === 'slick_back' && (
            <mesh position={[0, 0.072, 0.012]} scale={[0.88, 0.42, 0.95]}>
              <sphereGeometry args={[0.094, 14, 10]} />
              <meshStandardMaterial map={hairTex} roughness={0.76} />
            </mesh>
          )}
        </group>

        {/* RIGHT ARM + FIVE-FINGER HAND SILHOUETTE + BIDDING PADDLE */}
        <group ref={rightShoulderRef} position={[shoulderHalf, torsoHeight - 0.05, 0]}>
          <mesh geometry={upperArmGeo} position={[0, -0.135, 0]} castShadow>
            <meshStandardMaterial map={suitTex} roughness={0.82} />
          </mesh>
          <group ref={rightElbowRef} position={[0, -0.27, 0]}>
            <mesh geometry={forearmGeo} position={[0, -0.125, 0]} castShadow>
              <meshStandardMaterial map={suitTex} roughness={0.82} />
            </mesh>
            {/* Dress Shirt Cuff */}
            <mesh position={[0, -0.24, 0]}>
              <cylinderGeometry args={[0.035, 0.034, 0.026, 12]} />
              <meshStandardMaterial color={shirtColor} roughness={0.7} />
            </mesh>
            {/* Hand & Fingers */}
            <group position={[0, -0.285, 0.008]}>
              <mesh castShadow>
                <boxGeometry args={[0.038, 0.068, 0.026]} />
                <meshStandardMaterial map={skinTex} roughness={0.6} />
              </mesh>
              <mesh position={[0.016, -0.01, 0.015]} rotation={[0.3, 0, -0.25]}>
                <boxGeometry args={[0.014, 0.042, 0.014]} />
                <meshStandardMaterial map={skinTex} roughness={0.6} />
              </mesh>
              {/* Official IPL Franchise Auction Bidding Paddle */}
              <group ref={paddleRef} position={[0, -0.03, 0.14]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
                <mesh position={[0, 0.13, 0]} castShadow>
                  <cylinderGeometry args={[0.011, 0.011, 0.24, 10]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.38} metalness={0.2} />
                </mesh>
                <mesh position={[0, 0.34, 0]} castShadow>
                  <boxGeometry args={[0.24, 0.3, 0.016]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.28} metalness={0.05} />
                </mesh>
                <mesh position={[0, 0.34, 0.009]}>
                  <boxGeometry args={[0.21, 0.24, 0.004]} />
                  <meshStandardMaterial color={paddleColor} roughness={0.32} metalness={0.1} />
                </mesh>
              </group>
            </group>
          </group>
        </group>

        {/* LEFT ARM + HAND */}
        <group ref={leftShoulderRef} position={[-shoulderHalf, torsoHeight - 0.05, 0]}>
          <mesh geometry={upperArmGeo} position={[0, -0.135, 0]} castShadow>
            <meshStandardMaterial map={suitTex} roughness={0.82} />
          </mesh>
          <group ref={leftElbowRef} position={[0, -0.27, 0]}>
            <mesh geometry={forearmGeo} position={[0, -0.125, 0]} castShadow>
              <meshStandardMaterial map={suitTex} roughness={0.82} />
            </mesh>
            <mesh position={[0, -0.24, 0]}>
              <cylinderGeometry args={[0.035, 0.034, 0.026, 12]} />
              <meshStandardMaterial color={shirtColor} roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.285, 0.008]} castShadow>
              <boxGeometry args={[0.038, 0.068, 0.026]} />
              <meshStandardMaterial map={skinTex} roughness={0.6} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
