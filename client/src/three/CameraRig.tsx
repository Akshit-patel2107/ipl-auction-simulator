import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FRANCHISE_IDS } from '@shared/franchises';
import { useGameStore } from '../store/useGameStore';
import { getFranchiseSeatPose } from './FranchiseTables';

const desiredPos = new THREE.Vector3(0, 4.6, 10.6);
const desiredTarget = new THREE.Vector3(0, 2.2, -11.4);
const currentLookAt = new THREE.Vector3(0, 2.2, -11.4);

export function CameraRig() {
  const { camera } = useThree();
  const initialized = useRef(false);

  const cameraMode = useGameStore((s) => s.cameraMode);
  const autoCameraTarget = useGameStore((s) => s.autoCameraTarget);
  const focusedFranchiseId = useGameStore((s) => s.focusedFranchiseId);
  const highestBidderId = useGameStore((s) => s.room?.highestBidderFranchiseId ?? null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    const t = state.clock.elapsedTime;
    const effectiveMode = cameraMode === 'AUTO' ? autoCameraTarget : cameraMode;

    const targetFranchise = focusedFranchiseId ?? highestBidderId;
    const fIndex = targetFranchise ? FRANCHISE_IDS.indexOf(targetFranchise) : 0;
    const seatPose = getFranchiseSeatPose(Math.max(0, fIndex));

    if (!initialized.current) {
      camera.position.set(0, 4.6, 10.6);
      currentLookAt.set(0, 2.2, -11.4);
      camera.lookAt(currentLookAt);
      initialized.current = true;
    }

    switch (effectiveMode) {
      case 'MAIN_AUCTION': {
        // Balanced television master angle: stage, podium, LED display, and semi-circular franchise row
        desiredPos.set(Math.sin(t * 0.14) * 1.15, 4.45, 10.55 + Math.cos(t * 0.11) * 0.45);
        desiredTarget.set(0, 2.25, -10.8);
        break;
      }

      case 'AUCTIONEER_CLOSE': {
        // Tight broadcast medium close-up of the auctioneer behind the central podium
        desiredPos.set(1.55 + Math.sin(t * 0.28) * 0.35, 2.55, -7.25);
        desiredTarget.set(0, 2.18, -10.95);
        break;
      }

      case 'PLAYER_PRESENTATION': {
        // Crisp straight-on hero shot framing the giant LED player showcase board
        desiredPos.set(Math.sin(t * 0.18) * 0.55, 3.65, -4.6);
        desiredTarget.set(0, 3.85, -14.8);
        break;
      }

      case 'FRANCHISE_REACTION': {
        if (targetFranchise) {
          // Over-the-floor TV reaction shot looking toward the active franchise desk
          const dirToCenterX = -seatPose.position[0];
          const dirToCenterZ = -2.2 - seatPose.position[2];
          const len = Math.hypot(dirToCenterX, dirToCenterZ) || 1;
          const nx = dirToCenterX / len;
          const nz = dirToCenterZ / len;
          const perpX = -nz;
          const perpZ = nx;

          desiredPos.set(
            seatPose.position[0] + nx * 3.85 + perpX * 1.25,
            2.35,
            seatPose.position[2] + nz * 3.85 + perpZ * 1.25
          );
          desiredTarget.set(seatPose.position[0], 1.25, seatPose.position[2]);
        } else {
          // Sweeping reaction pass across all 10 franchise tables
          desiredPos.set(Math.sin(t * 0.24) * 8.6, 4.1, 7.4);
          desiredTarget.set(0, 1.1, 0.2);
        }
        break;
      }

      case 'SOLD_MOMENT': {
        // Dynamic celebration push: locks onto winning franchise delegation when available
        if (targetFranchise) {
          const dirToCenterX = -seatPose.position[0];
          const dirToCenterZ = -3.0 - seatPose.position[2];
          const len = Math.hypot(dirToCenterX, dirToCenterZ) || 1;
          const nx = dirToCenterX / len;
          const nz = dirToCenterZ / len;
          desiredPos.set(
            seatPose.position[0] + nx * 4.4,
            2.45 + Math.sin(t * 0.8) * 0.08,
            seatPose.position[2] + nz * 4.4
          );
          desiredTarget.set(seatPose.position[0], 1.38, seatPose.position[2]);
        } else {
          desiredPos.set(0, 3.2, -5.6);
          desiredTarget.set(0, 2.3, -11.5);
        }
        break;
      }

      case 'ARENA_OVERVIEW':
      default: {
        // Architectural crane wide shot revealing lighting trusses, galleries, and full ballroom
        desiredPos.set(Math.sin(t * 0.09) * 5.2, 8.6, 15.8);
        desiredTarget.set(0, 1.9, -4.4);
        break;
      }
    }

    const lerpSpeed = effectiveMode === 'SOLD_MOMENT' ? 3.4 : 2.3;
    const alpha = 1 - Math.exp(-lerpSpeed * dt);
    camera.position.lerp(desiredPos, alpha);
    currentLookAt.lerp(desiredTarget, alpha);
    camera.lookAt(currentLookAt);
  });

  return null;
}
