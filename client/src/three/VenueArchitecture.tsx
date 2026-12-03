import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FRANCHISES, FRANCHISE_IDS } from '@shared/franchises';
import { useGameStore } from '../store/useGameStore';
import { HumanCharacter } from './HumanCharacter';
import {
  drawMainLedCanvas,
  getCarpetTexture,
  getOverheadArchTexture,
  getStageMarbleTexture,
  getWoodTextures,
} from './textures';

function createSideTotemTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 880;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 880);
  grad.addColorStop(0, '#091b44');
  grad.addColorStop(1, '#071330');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 420, 880);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 420, 14);
  ctx.fillRect(0, 866, 420, 14);

  ctx.fillStyle = '#bfdbfe';
  ctx.font = '800 24px Oswald, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FRANCHISES', 210, 56);

  const slice = side === 'left' ? FRANCHISE_IDS.slice(0, 5) : FRANCHISE_IDS.slice(5, 10);
  slice.forEach((id, i) => {
    const meta = FRANCHISES[id];
    const y = 94 + i * 150;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(30, y, 360, 124, 14);
    ctx.fill();

    ctx.fillStyle = meta.primaryColor;
    ctx.beginPath();
    ctx.roundRect(42, y + 14, 96, 96, 12);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Oswald, Arial, sans-serif';
    ctx.fillText(meta.shortName, 90, y + 74);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 21px Oswald, Arial, sans-serif';
    ctx.fillText(meta.name.toUpperCase(), 152, y + 58, 224);
    ctx.fillStyle = '#475569';
    ctx.font = '600 16px Inter, Arial, sans-serif';
    ctx.fillText('OFFICIAL PADDLE', 152, y + 90);
    ctx.textAlign = 'center';
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function BroadcastCameraRig({
  position,
  rotationY,
}: {
  position: [number, number, number];
  rotationY: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Wheeled tripod dolly */}
      {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
        <group key={idx} rotation={[0, ang, 0]}>
          <mesh position={[0, 0.56, 0.34]} rotation={[-0.45, 0, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.018, 1.24, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.04, 0.62]}>
            <cylinderGeometry args={[0.04, 0.04, 0.03, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Fluid head & broadcast box camera body */}
      <mesh position={[0, 1.18, 0]} castShadow>
        <boxGeometry args={[0.24, 0.24, 0.48]} />
        <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.55} />
      </mesh>
      {/* Telephoto lens barrel */}
      <mesh position={[0, 1.18, 0.36]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.078, 0.3, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.28} metalness={0.72} />
      </mesh>
      {/* Rear operator LCD monitor */}
      <mesh position={[0, 1.38, -0.22]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[0.24, 0.15, 0.025]} />
        <meshStandardMaterial color="#1e3a8a" emissive="#38bdf8" emissiveIntensity={0.28} />
      </mesh>
      {/* Pan arm */}
      <mesh position={[0.16, 1.08, -0.24]} rotation={[0.5, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.42, 8]} />
        <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.28} />
      </mesh>
    </group>
  );
}

export function VenueArchitecture() {
  const { map: carpetMap, bumpMap: carpetBump } = useMemo(() => getCarpetTexture(), []);
  const stageDeckTex = useMemo(() => getStageMarbleTexture(), []);
  const archTex = useMemo(() => getOverheadArchTexture(), []);
  const { map: woodMap } = useMemo(() => getWoodTextures(), []);
  const leftTotemTex = useMemo(() => createSideTotemTexture('left'), []);
  const rightTotemTex = useMemo(() => createSideTotemTexture('right'), []);

  const room = useGameStore((s) => s.room);
  const liveRemainingMs = useGameStore((s) => s.liveRemainingMs);
  const quality = useGameStore((s) => s.graphicsQuality);

  const ledCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 640;
    return c;
  }, []);

  const ledTexture = useMemo(() => {
    const t = new THREE.CanvasTexture(ledCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [ledCanvas]);

  const gavelRef = useRef<THREE.Group>(null);
  const spotSweepRef1 = useRef<THREE.Group>(null);
  const spotSweepRef2 = useRef<THREE.Group>(null);
  const lastLedDrawRef = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const isSold = room?.phase === 'SOLD';

    // Physical wooden gavel rests neatly on block until SOLD hammer down
    if (gavelRef.current) {
      if (isSold) {
        const pulse = Math.abs(Math.sin(t * 9.5));
        gavelRef.current.rotation.x = -0.78 + pulse * 0.85;
      } else {
        gavelRef.current.rotation.x = THREE.MathUtils.lerp(gavelRef.current.rotation.x, 0.05, 0.14);
      }
    }

    // Subtle controlled broadcast studio spotlight sweeps
    if (spotSweepRef1.current) {
      spotSweepRef1.current.rotation.z = Math.sin(t * 0.25) * 0.06;
    }
    if (spotSweepRef2.current) {
      spotSweepRef2.current.rotation.z = Math.cos(t * 0.22) * 0.06;
    }

    if (t - lastLedDrawRef.current > 0.18) {
      lastLedDrawRef.current = t;
      const highestFranchise = room?.highestBidderFranchiseId
        ? FRANCHISES[room.highestBidderFranchiseId]
        : null;
      drawMainLedCanvas(ledCanvas, {
        roomName: room?.roomName ?? 'IPL Franchise Auction',
        phase: room?.phase ?? 'LOBBY',
        player: room?.currentPlayer ?? null,
        currentBidLakhs: room?.currentBidLakhs ?? 0,
        highestFranchise,
        lotNum: (room?.currentLotIndex ?? 0) + 1,
        totalLots: room?.totalLots ?? 0,
        remainingSec: liveRemainingMs / 1000,
        season: room?.config.seasonMode,
      });
      ledTexture.needsUpdate = true;
    }
  });

  useEffect(() => {
    const highestFranchise = room?.highestBidderFranchiseId
      ? FRANCHISES[room.highestBidderFranchiseId]
      : null;
    drawMainLedCanvas(ledCanvas, {
      roomName: room?.roomName ?? 'IPL Franchise Auction',
      phase: room?.phase ?? 'LOBBY',
      player: room?.currentPlayer ?? null,
      currentBidLakhs: room?.currentBidLakhs ?? 0,
      highestFranchise,
      lotNum: (room?.currentLotIndex ?? 0) + 1,
      totalLots: room?.totalLots ?? 0,
      remainingSec: liveRemainingMs / 1000,
      season: room?.config.seasonMode,
    });
    ledTexture.needsUpdate = true;
  }, [
    ledCanvas,
    ledTexture,
    room?.phase,
    room?.currentPlayer?.id,
    room?.currentBidLakhs,
    room?.highestBidderFranchiseId,
    room?.currentLotIndex,
    room?.totalLots,
    room?.roomName,
    room?.config.seasonMode,
    liveRemainingMs,
  ]);

  const auctioneerAction =
    room?.phase === 'SOLD'
      ? 'gavel'
      : room?.phase === 'GOING_TWICE' || room?.phase === 'GOING_ONCE'
        ? 'bidding'
        : 'idle';

  return (
    <group>
      {/* WOVEN DEEP IPL AUDITORIUM CARPET FLOOR */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2]} receiveShadow>
        <planeGeometry args={[68, 60]} />
        <meshStandardMaterial
          map={carpetMap}
          bumpMap={carpetBump}
          bumpScale={0.014}
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* CENTRAL ROYAL-BLUE & WHITE ARCHITECTURAL AUCTION STAGE */}
      <group position={[0, 0, -12.6]}>
        {/* Main elevated stage platform */}
        <mesh position={[0, 0.36, 0]} receiveShadow castShadow>
          <boxGeometry args={[20.5, 0.72, 7.6]} />
          <meshStandardMaterial map={stageDeckTex} roughness={0.28} metalness={0.14} />
        </mesh>

        {/* Crisp white architectural front edge trim + blue fascia */}
        <mesh position={[0, 0.705, 3.82]}>
          <boxGeometry args={[20.55, 0.055, 0.06]} />
          <meshStandardMaterial color="#ffffff" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.34, 3.81]}>
          <boxGeometry args={[20.5, 0.64, 0.03]} />
          <meshStandardMaterial color="#0b2459" roughness={0.45} metalness={0.12} />
        </mesh>

        {/* Left & Right Stage Access Stairs with White Step Nose & Handrails */}
        {[-10.95, 10.95].map((sx, sideIdx) => (
          <group key={sideIdx} position={[sx, 0, 0.5]} rotation={[0, sideIdx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
            {[0, 1, 2].map((step) => (
              <group key={step} position={[0, 0.12 + step * 0.2, 0.9 - step * 0.44]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[1.6, 0.2, 0.44]} />
                  <meshStandardMaterial color="#0e2554" roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.103, 0.21]}>
                  <boxGeometry args={[1.6, 0.016, 0.04]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.3} />
                </mesh>
              </group>
            ))}
            {/* Brushed steel handrail */}
            {[-0.78, 0.78].map((rx, ri) => (
              <mesh key={ri} position={[rx, 0.85, 0.1]} rotation={[0.42, 0, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 1.55, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
            ))}
          </group>
        ))}

        {/* AUCTIONEER PODIUM (White & Walnut executive podium at front center of stage) */}
        <group position={[0, 0.72, 1.8]}>
          {/* Podium column */}
          <mesh position={[0, 0.58, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.28, 1.16, 0.68]} />
            <meshStandardMaterial color="#ffffff" roughness={0.32} metalness={0.08} />
          </mesh>
          {/* Royal blue inlay front badge */}
          <mesh position={[0, 0.58, 0.345]}>
            <boxGeometry args={[1.04, 0.86, 0.02]} />
            <meshStandardMaterial color="#0b2459" roughness={0.36} metalness={0.1} />
          </mesh>
          {/* Walnut podium reading top */}
          <mesh position={[0, 1.19, -0.02]} rotation={[-0.07, 0, 0]} castShadow>
            <boxGeometry args={[1.4, 0.06, 0.8]} />
            <meshStandardMaterial map={woodMap} roughness={0.28} metalness={0.08} />
          </mesh>
          {/* Podium Mic & Player Catalogue */}
          <mesh position={[-0.24, 1.24, -0.06]} rotation={[0.06, 0.08, 0]}>
            <boxGeometry args={[0.32, 0.02, 0.24]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.32, 0.14]} rotation={[-0.38, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.01, 0.28, 10]} />
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Wooden Sounding Block & Gavel */}
          <mesh position={[0.34, 1.22, 0.08]} castShadow>
            <cylinderGeometry args={[0.09, 0.095, 0.032, 18]} />
            <meshStandardMaterial map={woodMap} roughness={0.3} />
          </mesh>
          <group ref={gavelRef} position={[0.34, 1.26, 0.16]}>
            <mesh position={[0, 0.015, -0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.012, 0.014, 0.24, 10]} />
              <meshStandardMaterial map={woodMap} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.025, -0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.032, 0.032, 0.11, 12]} />
              <meshStandardMaterial color="#572c18" roughness={0.25} metalness={0.1} />
            </mesh>
          </group>
        </group>

        {/* HUMAN AUCTIONEER BEHIND PODIUM */}
        <HumanCharacter
          position={[0, 0.72, 1.05]}
          rotation={[0, 0, 0]}
          role="auctioneer"
          seated={false}
          action={auctioneerAction}
          suitColor="#111a2e"
          shirtColor="#ffffff"
          tieColor="#1d4ed8"
          skinTone="#c78b63"
          hairColor="#1c1816"
          hairStyle="short_parted"
          glasses
          build="average"
          seed={42}
        />

        {/* GIANT BROADCAST LED PLAYER SHOWCASE WALL */}
        <group position={[0, 3.65, -2.85]}>
          {/* Clean white & dark anodized frame */}
          <mesh position={[0, 0, -0.14]} castShadow>
            <boxGeometry args={[14.2, 5.75, 0.22]} />
            <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.65} />
          </mesh>
          <mesh position={[0, 0, -0.04]}>
            <boxGeometry args={[13.9, 5.52, 0.05]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[13.65, 5.32]} />
            <meshStandardMaterial
              map={ledTexture}
              emissive="#ffffff"
              emissiveMap={ledTexture}
              emissiveIntensity={0.64}
              roughness={0.32}
            />
          </mesh>
        </group>

        {/* OVERHEAD CURVED "IPL PLAYER AUCTION" ARCHITECTURAL HEADER ARCH */}
        <group position={[0, 7.12, -2.55]}>
          <mesh castShadow>
            <boxGeometry args={[14.4, 1.48, 0.3]} />
            <meshStandardMaterial color="#091a42" roughness={0.4} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.16]}>
            <planeGeometry args={[14.1, 1.38]} />
            <meshStandardMaterial
              map={archTex}
              emissive="#ffffff"
              emissiveMap={archTex}
              emissiveIntensity={0.42}
              roughness={0.28}
            />
          </mesh>
        </group>

        {/* FLANKING FRANCHISE IDENTITY LED PANELS */}
        {[
          { x: -8.65, rotY: 0.2, tex: leftTotemTex },
          { x: 8.65, rotY: -0.2, tex: rightTotemTex },
        ].map((panel, idx) => (
          <group key={idx} position={[panel.x, 3.65, -2.15]} rotation={[0, panel.rotY, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2.5, 5.5, 0.2]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.11]}>
              <planeGeometry args={[2.32, 5.25]} />
              <meshStandardMaterial
                map={panel.tex}
                emissive="#ffffff"
                emissiveMap={panel.tex}
                emissiveIntensity={0.44}
                roughness={0.3}
              />
            </mesh>
          </group>
        ))}

        {/* STAGE WING EVENT STAFF */}
        <HumanCharacter
          position={[-9.2, 0.72, 1.5]}
          rotation={[0, 0.35, 0]}
          role="staff"
          seated={false}
          suitColor="#0f172a"
          tieColor="#1d4ed8"
          skinTone="#c48660"
          gender="female"
          hairStyle="executive_bun"
          seed={19}
        />
        <HumanCharacter
          position={[9.2, 0.72, 1.5]}
          rotation={[0, -0.35, 0]}
          role="staff"
          seated={false}
          suitColor="#0f172a"
          tieColor="#1d4ed8"
          skinTone="#b57854"
          gender="male"
          hairStyle="short_parted"
          seed={23}
        />
      </group>

      {/* PHYSICAL TELEVISION BROADCAST CAMERA CREWS */}
      <group position={[-7.6, 0, -6.2]} rotation={[0, 0.42, 0]}>
        <BroadcastCameraRig position={[0, 0, 0]} rotationY={0} />
        <HumanCharacter
          position={[-0.08, 0, -0.68]}
          rotation={[0, 0, 0]}
          role="camera_op"
          seated={false}
          suitColor="#111827"
          shirtColor="#1e293b"
          tieColor="#1e293b"
          skinTone="#b97b55"
          hairStyle="short_parted"
          seed={81}
        />
      </group>
      {quality !== 'LOW' && (
        <group position={[7.6, 0, -6.2]} rotation={[0, -0.42, 0]}>
          <BroadcastCameraRig position={[0, 0, 0]} rotationY={0} />
          <HumanCharacter
            position={[0.08, 0, -0.68]}
            rotation={[0, 0, 0]}
            role="camera_op"
            seated={false}
            suitColor="#111827"
            shirtColor="#1e293b"
            tieColor="#1e293b"
            skinTone="#cb906b"
            hairStyle="slick_back"
            seed={82}
          />
        </group>
      )}

      {/* OVERHEAD ARCHITECTURAL LIGHTING TRUSSES & STUDIO SPOTLIGHTS */}
      {[-11.5, -4.5, 2.5].map((tz, ti) => (
        <group key={ti} position={[0, 9.6, tz]}>
          <mesh>
            <boxGeometry args={[28, 0.34, 0.34]} />
            <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.32} />
          </mesh>
          {[-10, -5, 0, 5, 10].map((lx, li) => (
            <group key={li} position={[lx, -0.26, 0]}>
              <mesh>
                <cylinderGeometry args={[0.14, 0.18, 0.28, 12]} />
                <meshStandardMaterial color="#0f172a" metalness={0.82} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.15, 0]}>
                <circleGeometry args={[0.13, 12]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive="#dbeafe"
                  emissiveIntensity={1.25}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Subtle architectural stage light beams (HIGH/ULTRA only) */}
      {(quality === 'HIGH' || quality === 'ULTRA') && (
        <>
          <group ref={spotSweepRef1} position={[-6.5, 9.4, -10.8]}>
            <mesh position={[1.4, -4.4, 0]} rotation={[0, 0, -0.22]}>
              <coneGeometry args={[2.9, 9.2, 24, 1, true]} />
              <meshBasicMaterial
                color="#bfdbfe"
                transparent
                opacity={0.025}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
          <group ref={spotSweepRef2} position={[6.5, 9.4, -10.8]}>
            <mesh position={[-1.4, -4.4, 0]} rotation={[0, 0, 0.22]}>
              <coneGeometry args={[2.9, 9.2, 24, 1, true]} />
              <meshBasicMaterial
                color="#bfdbfe"
                transparent
                opacity={0.025}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        </>
      )}

      {/* BACKGROUND AUDITORIUM GALLERY SEATING TIERS */}
      {quality !== 'LOW' && (
        <group position={[0, 0, 14.5]}>
          {[0, 1, 2].map((tier) => (
            <group key={tier} position={[0, tier * 0.42, tier * 1.15]}>
              <mesh receiveShadow>
                <boxGeometry args={[28, 0.4, 1.05]} />
                <meshStandardMaterial color="#0b1836" roughness={0.82} />
              </mesh>
              {Array.from({ length: 14 }).map((_, si) => (
                <mesh key={si} position={[-11.5 + si * 1.78, 0.46, 0]} castShadow>
                  <boxGeometry args={[0.56, 0.56, 0.48]} />
                  <meshStandardMaterial color="#172554" roughness={0.78} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}

      {/* GRAND IPL ROYAL-BLUE BALLROOM WALLS & ARCHITECTURAL WHITE RIBS */}
      {/* Back wall behind stage */}
      <mesh position={[0, 6.2, -17.6]} receiveShadow>
        <boxGeometry args={[52, 13.5, 0.6]} />
        <meshStandardMaterial color="#071534" roughness={0.78} metalness={0.12} />
      </mesh>

      {/* Architectural vertical illuminated columns along left & right walls */}
      {[-19.5, 19.5].map((wx, sideIdx) => (
        <group key={sideIdx} position={[wx, 6.2, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.6, 13.5, 48]} />
            <meshStandardMaterial color="#081738" roughness={0.8} metalness={0.1} />
          </mesh>
          {[-14, -7, 0, 7, 14].map((pz, pi) => (
            <group key={pi} position={[sideIdx === 0 ? 0.36 : -0.36, 0, pz]}>
              <mesh>
                <boxGeometry args={[0.16, 12.2, 0.56]} />
                <meshStandardMaterial color="#132a5c" roughness={0.48} metalness={0.22} />
              </mesh>
              <mesh position={[sideIdx === 0 ? 0.09 : -0.09, 0, 0]}>
                <boxGeometry args={[0.02, 11.4, 0.08]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive="#93c5fd"
                  emissiveIntensity={0.45}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Ceiling soffit enclosure */}
      <mesh position={[0, 12.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[52, 48]} />
        <meshStandardMaterial color="#050e24" roughness={0.92} />
      </mesh>
    </group>
  );
}
