import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FRANCHISES, FRANCHISE_IDS } from '@shared/franchises';
import type { FranchiseId } from '@shared/types';
import { useGameStore } from '../store/useGameStore';
import { HumanCharacter, type HumanActionState } from './HumanCharacter';
import {
  drawTableDisplayCanvas,
  getLaptopScreenTexture,
  getPlayerSheetTexture,
  getWoodTextures,
} from './textures';

export interface FranchiseSeatPose {
  position: [number, number, number];
  rotationY: number;
}

// Two concentric semi-circular arcs facing the central stage at z = -11
export function getFranchiseSeatPose(index: number): FranchiseSeatPose {
  const isFrontRow = index < 5;
  const rowIndex = isFrontRow ? index : index - 5;
  const angleSpan = Math.PI * 0.72;
  const angle = -angleSpan / 2 + (rowIndex / 4) * angleSpan;
  const radius = isFrontRow ? 9.1 : 13.0;
  const centerZ = -4.2;

  const x = Math.sin(angle) * radius;
  const z = centerZ + Math.cos(angle) * radius;
  const rotationY = Math.atan2(-x, -11.4 - z);
  return { position: [x, 0, z], rotationY };
}

interface ExecAppearance {
  skin: string;
  hair: string;
  suit: string;
  tie: string;
  gender: 'male' | 'female';
  hairStyle: 'short_parted' | 'slick_back' | 'executive_bun' | 'medium_wave';
  glasses: boolean;
}

const DELEGATION_LOOKS: ExecAppearance[] = [
  { skin: '#c88c66', hair: '#1c1816', suit: '#141e33', tie: '#f59e0b', gender: 'male', hairStyle: 'short_parted', glasses: true },
  { skin: '#b47855', hair: '#211c19', suit: '#111827', tie: '#2563eb', gender: 'male', hairStyle: 'slick_back', glasses: false },
  { skin: '#dfb190', hair: '#2a1d17', suit: '#1e293b', tie: '#dc2626', gender: 'female', hairStyle: 'executive_bun', glasses: false },
  { skin: '#c0825b', hair: '#1a1718', suit: '#18181b', tie: '#7c3aed', gender: 'male', hairStyle: 'short_parted', glasses: false },
  { skin: '#b77b58', hair: '#25201e', suit: '#162032', tie: '#db2777', gender: 'female', hairStyle: 'medium_wave', glasses: true },
  { skin: '#cfa07a', hair: '#382a20', suit: '#1e2433', tie: '#ea580c', gender: 'male', hairStyle: 'short_parted', glasses: false },
  { skin: '#ae724e', hair: '#161414', suit: '#121c2d', tie: '#0284c7', gender: 'male', hairStyle: 'slick_back', glasses: true },
  { skin: '#d8a683', hair: '#231914', suit: '#1f2937', tie: '#dc2626', gender: 'female', hairStyle: 'executive_bun', glasses: false },
  { skin: '#bc815c', hair: '#1d1917', suit: '#0f172a', tie: '#0ea5e9', gender: 'male', hairStyle: 'short_parted', glasses: false },
  { skin: '#c98e68', hair: '#26201c', suit: '#162238', tie: '#14b8a6', gender: 'female', hairStyle: 'medium_wave', glasses: false },
];

function ExecutiveChair({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Leather seat cushion */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.08, 0.46]} />
        <meshStandardMaterial color="#161b26" roughness={0.65} metalness={0.08} />
      </mesh>
      {/* Tall leather backrest */}
      <mesh position={[0, 0.82, -0.21]} rotation={[-0.08, 0, 0]} castShadow>
        <boxGeometry args={[0.44, 0.66, 0.075]} />
        <meshStandardMaterial color="#141923" roughness={0.62} metalness={0.08} />
      </mesh>
      {/* Armrests */}
      {[-0.25, 0.25].map((ax, i) => (
        <mesh key={i} position={[ax, 0.61, -0.02]}>
          <boxGeometry args={[0.04, 0.04, 0.34]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.35} />
        </mesh>
      ))}
      {/* Chrome pedestal stem & spider base */}
      <mesh position={[0, 0.23, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.4, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.24, 0.26, 0.03, 5]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.28} />
      </mesh>
    </group>
  );
}

function DeskLaptop({
  position,
  rotationY = 0,
  accentColor,
}: {
  position: [number, number, number];
  rotationY?: number;
  accentColor: string;
}) {
  const screenTex = useMemo(() => getLaptopScreenTexture(accentColor), [accentColor]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Aluminum base deck */}
      <mesh position={[0, 0.008, 0]} castShadow>
        <boxGeometry args={[0.34, 0.014, 0.24]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.28} />
      </mesh>
      {/* Dark keyboard surface */}
      <mesh position={[0, 0.016, 0.015]}>
        <boxGeometry args={[0.28, 0.003, 0.14]} />
        <meshStandardMaterial color="#1e293b" roughness={0.75} />
      </mesh>
      {/* Hinged LCD screen */}
      <group position={[0, 0.014, -0.11]} rotation={[-0.36, 0, 0]}>
        <mesh position={[0, 0.11, 0]} castShadow>
          <boxGeometry args={[0.34, 0.22, 0.01]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.11, 0.006]}>
          <planeGeometry args={[0.31, 0.19]} />
          <meshStandardMaterial
            map={screenTex}
            emissive="#ffffff"
            emissiveMap={screenTex}
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
}

function FranchiseDesk({
  franchiseId,
  index,
}: {
  franchiseId: FranchiseId;
  index: number;
}) {
  const pose = useMemo(() => getFranchiseSeatPose(index), [index]);
  const meta = FRANCHISES[franchiseId];
  const { map: woodMap, bumpMap: woodBump } = useMemo(() => getWoodTextures(), []);
  const sheetTex = useMemo(() => getPlayerSheetTexture(), []);

  const highestBidderId = useGameStore((s) => s.room?.highestBidderFranchiseId ?? null);
  const phase = useGameStore((s) => s.room?.phase ?? 'LOBBY');
  const franchiseState = useGameStore((s) => s.room?.franchises[franchiseId]);
  const maxSquad = useGameStore((s) => s.room?.config.maxSquadSize ?? 25);
  const quality = useGameStore((s) => s.graphicsQuality);
  const setFocusedFranchiseId = useGameStore((s) => s.setFocusedFranchiseId);
  const setCameraMode = useGameStore((s) => s.setCameraMode);

  const isHighestBidder = highestBidderId === franchiseId;
  const isSoldWinner = phase === 'SOLD' && isHighestBidder;
  const isBidding = isHighestBidder && (phase === 'BIDDING' || phase === 'GOING_ONCE' || phase === 'GOING_TWICE');

  const leadAction: HumanActionState = isSoldWinner
    ? 'celebrating'
    : isBidding
      ? 'bidding'
      : phase === 'UNSOLD'
        ? 'disappointed'
        : 'idle';

  const displayCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 140;
    return c;
  }, []);

  const displayTexture = useMemo(() => {
    const t = new THREE.CanvasTexture(displayCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [displayCanvas]);

  const spotRef = useRef<THREE.MeshStandardMaterial>(null);

  useEffect(() => {
    drawTableDisplayCanvas(
      displayCanvas,
      meta,
      franchiseState?.remainingPurseLakhs ?? 12000,
      franchiseState?.squadCount ?? 0,
      maxSquad,
      isHighestBidder
    );
    displayTexture.needsUpdate = true;
  }, [
    displayCanvas,
    displayTexture,
    meta,
    franchiseState?.remainingPurseLakhs,
    franchiseState?.squadCount,
    maxSquad,
    isHighestBidder,
  ]);

  useFrame((state) => {
    if (spotRef.current) {
      spotRef.current.emissiveIntensity = isHighestBidder
        ? 0.52 + Math.sin(state.clock.elapsedTime * 5) * 0.16
        : 0.12;
    }
  });

  const lookLead = DELEGATION_LOOKS[index % DELEGATION_LOOKS.length];
  const lookAnalyst1 = DELEGATION_LOOKS[(index + 3) % DELEGATION_LOOKS.length];
  const lookAnalyst2 = DELEGATION_LOOKS[(index + 6) % DELEGATION_LOOKS.length];

  return (
    <group position={pose.position} rotation={[0, pose.rotationY, 0]}>
      {/* Executive Desk Body: White Architectural Base + Walnut Top + Franchise Fascia */}
      <mesh
        position={[0, 0.77, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          setFocusedFranchiseId(franchiseId);
          setCameraMode('FRANCHISE_REACTION');
        }}
      >
        <boxGeometry args={[2.55, 0.065, 0.96]} />
        <meshStandardMaterial
          map={woodMap}
          bumpMap={woodBump}
          bumpScale={0.008}
          roughness={0.34}
          metalness={0.06}
        />
      </mesh>

      {/* Deep IPL Blue & White Structural Desk Apron */}
      <mesh position={[0, 0.37, 0.08]} castShadow receiveShadow>
        <boxGeometry args={[2.46, 0.74, 0.74]} />
        <meshStandardMaterial color="#0b1d45" roughness={0.55} metalness={0.14} />
      </mesh>

      {/* Crisp White Top Trim Strip along front edge */}
      <mesh position={[0, 0.72, 0.455]}>
        <boxGeometry args={[2.5, 0.032, 0.025]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} metalness={0.08} />
      </mesh>

      {/* Illuminated Franchise Nameplate Panel facing Stage & Broadcast Cameras */}
      <mesh position={[0, 0.41, 0.456]}>
        <planeGeometry args={[2.32, 0.5]} />
        <meshStandardMaterial
          ref={spotRef}
          map={displayTexture}
          emissive="#ffffff"
          emissiveMap={displayTexture}
          emissiveIntensity={isHighestBidder ? 0.55 : 0.18}
          roughness={0.28}
        />
      </mesh>

      {/* Table Top Props: 2 Open Laptops, Printed Player Dossiers, Mics & Water Bottles */}
      <DeskLaptop position={[-0.74, 0.805, -0.04]} rotationY={0.14} accentColor={meta.primaryColor} />
      <DeskLaptop position={[0.76, 0.805, -0.02]} rotationY={-0.16} accentColor={meta.primaryColor} />

      {/* Printed IPL Player Auction Register Sheets in front of lead negotiator */}
      <mesh position={[0.02, 0.806, -0.14]} rotation={[-Math.PI / 2, 0, 0.06]} receiveShadow>
        <planeGeometry args={[0.3, 0.38]} />
        <meshStandardMaterial map={sheetTex} roughness={0.85} />
      </mesh>
      <mesh position={[0.34, 0.806, 0.08]} rotation={[-Math.PI / 2, 0, -0.18]} receiveShadow>
        <planeGeometry args={[0.24, 0.31]} />
        <meshStandardMaterial map={sheetTex} roughness={0.85} />
      </mesh>

      {/* Goose-neck Microphones */}
      {[-0.28, 0.36].map((mx, i) => (
        <group key={i} position={[mx, 0.805, 0.18]}>
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.042, 0.046, 0.024, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh position={[0, 0.12, -0.04]} rotation={[-0.36, 0, 0]}>
            <cylinderGeometry args={[0.006, 0.007, 0.24, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Clear Mineral Water Bottles */}
      {[-0.44, 0.48].map((bx, i) => (
        <group key={i} position={[bx, 0.805, 0.26]}>
          <mesh position={[0, 0.095, 0]}>
            <cylinderGeometry args={[0.032, 0.034, 0.18, 12]} />
            <meshPhysicalMaterial
              color="#dff2ff"
              roughness={0.08}
              transmission={0.72}
              thickness={0.12}
              ior={1.33}
            />
          </mesh>
          <mesh position={[0, 0.195, 0]}>
            <cylinderGeometry args={[0.014, 0.016, 0.025, 10]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Three Executive Chairs behind the Franchise Desk */}
      <ExecutiveChair position={[-0.78, 0, -0.62]} />
      <ExecutiveChair position={[0, 0, -0.62]} />
      {quality !== 'LOW' && <ExecutiveChair position={[0.78, 0, -0.62]} />}

      {/* Center Lead Negotiator / Franchise Owner with Official Bidding Paddle */}
      <HumanCharacter
        position={[0, 0, -0.58]}
        rotation={[0, 0, 0]}
        role="lead_rep"
        seated
        action={leadAction}
        suitColor={lookLead.suit}
        tieColor={meta.primaryColor}
        skinTone={lookLead.skin}
        hairColor={lookLead.hair}
        hairStyle={lookLead.hairStyle}
        gender={lookLead.gender}
        glasses={lookLead.glasses}
        paddleColor={meta.primaryColor}
        build="average"
        seed={index * 3.1}
      />

      {/* Left Performance Analyst / Strategist */}
      <HumanCharacter
        position={[-0.76, 0, -0.58]}
        rotation={[0, 0.12, 0]}
        role="analyst"
        seated
        action={isSoldWinner ? 'celebrating' : 'idle'}
        suitColor={lookAnalyst1.suit}
        tieColor={lookAnalyst1.tie}
        skinTone={lookAnalyst1.skin}
        hairColor={lookAnalyst1.hair}
        hairStyle={lookAnalyst1.hairStyle}
        gender={lookAnalyst1.gender}
        glasses={lookAnalyst1.glasses}
        build="slim"
        seed={index * 5.2 + 1}
      />

      {/* Right Head Coach / Data Advisor */}
      {quality !== 'LOW' && (
        <HumanCharacter
          position={[0.76, 0, -0.58]}
          rotation={[0, -0.14, 0]}
          role="analyst"
          seated
          action={isSoldWinner ? 'celebrating' : 'idle'}
          suitColor={lookAnalyst2.suit}
          tieColor={lookAnalyst2.tie}
          skinTone={lookAnalyst2.skin}
          hairColor={lookAnalyst2.hair}
          hairStyle={lookAnalyst2.hairStyle}
          gender={lookAnalyst2.gender}
          glasses={lookAnalyst2.glasses}
          build="average"
          seed={index * 7.4 + 2}
        />
      )}
    </group>
  );
}

export function FranchiseTables() {
  return (
    <group>
      {FRANCHISE_IDS.map((fid, idx) => (
        <FranchiseDesk key={fid} franchiseId={fid} index={idx} />
      ))}
    </group>
  );
}
