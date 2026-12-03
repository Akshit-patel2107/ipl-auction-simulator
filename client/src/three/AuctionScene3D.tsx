import { Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useGameStore } from '../store/useGameStore';
import { VenueArchitecture } from './VenueArchitecture';
import { FranchiseTables } from './FranchiseTables';
import { CameraRig } from './CameraRig';

export function AuctionScene3D() {
  const quality = useGameStore((s) => s.graphicsQuality);
  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dpr: [number, number] =
    quality === 'LOW'
      ? [1, 1]
      : quality === 'MEDIUM'
        ? [1, isMobileViewport ? 1.15 : 1.35]
        : quality === 'HIGH'
          ? [1, isMobileViewport ? 1.35 : 1.75]
          : [1, isMobileViewport ? 1.5 : 2];

  const enableShadows = quality !== 'LOW';
  const enablePost = (quality === 'HIGH' || quality === 'ULTRA') && !isMobileViewport;

  return (
    <div className="fixed inset-0 z-0 bg-[#050e22]">
      <Canvas
        shadows={enableShadows}
        dpr={dpr}
        camera={{ fov: isMobileViewport ? 56 : 46, near: 0.15, far: 110, position: [0, 4.45, 10.55] }}
        gl={{
          antialias: quality !== 'LOW',
          powerPreference: 'high-performance',
          toneMappingExposure: 1.08,
        }}
      >
        <color attach="background" args={['#061128']} />
        <fog attach="fog" args={['#061128', 22, 54]} />

        {/* Balanced Broadcast Ballroom Ambient & Hemisphere Fill */}
        <ambientLight intensity={0.48} color="#dce8ff" />
        <hemisphereLight args={['#eef5ff', '#0b1938', 0.52]} />

        {/* Main Studio Key Light over Podium & Franchise Tables */}
        <directionalLight
          position={[8, 15, 9]}
          intensity={1.55}
          color="#fff7ed"
          castShadow={enableShadows}
          shadow-mapSize-width={quality === 'ULTRA' ? 2048 : 1024}
          shadow-mapSize-height={quality === 'ULTRA' ? 2048 : 1024}
          shadow-camera-near={2}
          shadow-camera-far={44}
          shadow-camera-left={-18}
          shadow-camera-right={18}
          shadow-camera-top={16}
          shadow-camera-bottom={-18}
          shadow-bias={-0.0004}
        />

        {/* Auctioneer Broadcast Key Spotlight */}
        <spotLight
          position={[0, 9.8, -6.4]}
          angle={0.46}
          penumbra={0.62}
          intensity={3.1}
          distance={26}
          color="#fff9eb"
          castShadow={enableShadows}
        />

        {/* IPL Royal Blue Architectural Rim Wash */}
        <pointLight position={[-11, 6.2, -9.5]} intensity={2.1} distance={28} color="#60a5fa" />
        <pointLight position={[11, 6.2, -9.5]} intensity={2.1} distance={28} color="#60a5fa" />
        {/* Warm Frontal Facial Fill so Human Skin Tones Look Natural */}
        <pointLight position={[0, 3.6, 5.5]} intensity={1.35} distance={24} color="#fdebd3" />

        <Suspense fallback={null}>
          {/* Procedural Ballroom IBL Reflections (soft white studio lightboxes + IPL navy ceiling) */}
          <Environment resolution={256}>
            <group rotation={[-Math.PI / 3, 0, 0]}>
              <Lightformer
                form="rect"
                intensity={1.7}
                color="#ffffff"
                scale={[18, 4, 1]}
                position={[0, 7, -6]}
              />
              <Lightformer
                form="rect"
                intensity={1.25}
                color="#93c5fd"
                scale={[12, 3, 1]}
                position={[-8, 5, 4]}
              />
              <Lightformer
                form="rect"
                intensity={1.25}
                color="#dbeafe"
                scale={[12, 3, 1]}
                position={[8, 5, 4]}
              />
            </group>
          </Environment>

          <VenueArchitecture />
          <FranchiseTables />

          {quality !== 'LOW' && (
            <ContactShadows
              position={[0, 0.012, -2]}
              opacity={0.42}
              scale={34}
              blur={2.1}
              far={4}
              color="#020816"
            />
          )}
        </Suspense>

        <CameraRig />

        {enablePost && (
          <EffectComposer>
            <Bloom
              intensity={0.22}
              luminanceThreshold={0.92}
              luminanceSmoothing={0.28}
              mipmapBlur
            />
            <Vignette eskil={false} offset={0.24} darkness={0.34} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
