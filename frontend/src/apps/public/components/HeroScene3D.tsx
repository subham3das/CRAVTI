import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export interface HeroScene3DProps {
  activeStep: number; // 0..9 across the 10-step restaurant workflow
  reducedMotion: boolean;
  isVisible?: boolean;
}

interface TexturesBundle {
  qrMenu: THREE.Texture;
  kitchen: THREE.Texture;
  dashboard: THREE.Texture;
  analytics: THREE.Texture;
  qrMatrix: THREE.CanvasTexture;
}

function createQrMatrixTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#111827';
    // Deterministic crisp QR pattern + 3 corner finder squares
    const drawFinder = (x: number, y: number) => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x, y, 28, 28);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + 4, y + 4, 20, 20);
      ctx.fillStyle = '#FF6B35';
      ctx.fillRect(x + 9, y + 9, 10, 10);
    };
    drawFinder(10, 10);
    drawFinder(90, 10);
    drawFinder(10, 90);
    ctx.fillStyle = '#111827';
    for (let r = 0; r < 11; r++) {
      for (let c = 0; c < 11; c++) {
        if ((r < 4 && c < 4) || (r < 4 && c > 6) || (r > 6 && c < 4)) continue;
        if (((r * 7 + c * 13) % 3) === 0 || (r === 5 && c % 2 === 0)) {
          ctx.fillRect(14 + c * 9, 14 + r * 9, 6, 6);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function useRestaurantTextures(): TexturesBundle | null {
  const [bundle, setBundle] = useState<TexturesBundle | null>(null);

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const loaded: THREE.Texture[] = [];
    const loadTex = (url: string) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      loaded.push(tex);
      return tex;
    };

    const qrMatrix = createQrMatrixTexture();
    const nextBundle: TexturesBundle = {
      qrMenu: loadTex('/screenshots/qr-menu.png'),
      kitchen: loadTex('/screenshots/orders-kitchen.png'),
      dashboard: loadTex('/screenshots/dashboard.png'),
      analytics: loadTex('/screenshots/analytics.png'),
      qrMatrix,
    };
    setBundle(nextBundle);

    return () => {
      loaded.forEach((t) => t.dispose());
      qrMatrix.dispose();
    };
  }, []);

  return bundle;
}

/** Stylized 3D Human Character (Customer, Chef, or Cashier) */
const CharacterFigure: React.FC<{
  shirtColor: string;
  pantsColor?: string;
  hat?: 'chef' | 'none';
  apron?: boolean;
  rotationY?: number;
  position?: [number, number, number];
  isWalking?: boolean;
  armRaise?: number; // 0..1
}> = ({
  shirtColor,
  pantsColor = '#1F2937',
  hat = 'none',
  apron = false,
  rotationY = 0,
  position = [0, 0, 0],
  isWalking = false,
  armRaise = 0,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (leftLegRef.current && rightLegRef.current) {
      const stride = isWalking ? Math.sin(t * 7.5) * 0.45 : 0;
      leftLegRef.current.rotation.x = stride;
      rightLegRef.current.rotation.x = -stride;
    }
    if (rightArmRef.current) {
      const targetRot = -0.25 - armRaise * 1.15;
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, targetRot, 0.14);
    }
    if (groupRef.current) {
      groupRef.current.position.y = isWalking ? Math.abs(Math.sin(t * 7.5)) * 0.045 : Math.sin(t * 1.8) * 0.012;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group ref={groupRef}>
        {/* Legs */}
        <mesh ref={leftLegRef} position={[-0.085, 0.25, 0]} castShadow>
          <capsuleGeometry args={[0.055, 0.28, 6, 12]} />
          <meshStandardMaterial color={pantsColor} roughness={0.7} />
        </mesh>
        <mesh ref={rightLegRef} position={[0.085, 0.25, 0]} castShadow>
          <capsuleGeometry args={[0.055, 0.28, 6, 12]} />
          <meshStandardMaterial color={pantsColor} roughness={0.7} />
        </mesh>

        {/* Torso */}
        <mesh position={[0, 0.64, 0]} castShadow>
          <capsuleGeometry args={[0.16, 0.32, 8, 16]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>

        {/* Apron */}
        {apron && (
          <mesh position={[0, 0.56, 0.145]} castShadow>
            <boxGeometry args={[0.24, 0.38, 0.03]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
          </mesh>
        )}

        {/* Arms */}
        <mesh position={[-0.22, 0.64, 0.02]} rotation={[0, 0, 0.18]} castShadow>
          <capsuleGeometry args={[0.048, 0.26, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>
        <mesh ref={rightArmRef} position={[0.22, 0.68, 0.04]} rotation={[-0.25, 0, -0.15]} castShadow>
          <capsuleGeometry args={[0.048, 0.26, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>

        {/* Head */}
        <mesh position={[0, 0.99, 0]} castShadow>
          <sphereGeometry args={[0.145, 20, 20]} />
          <meshStandardMaterial color="#F2C6A0" roughness={0.55} />
        </mesh>

        {/* Hair or Chef Toque Hat */}
        {hat === 'chef' ? (
          <group position={[0, 1.13, 0]}>
            <mesh position={[0, 0.02, 0]} castShadow>
              <cylinderGeometry args={[0.135, 0.125, 0.14, 18]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.12, 0]} castShadow>
              <sphereGeometry args={[0.16, 18, 14]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.5} />
            </mesh>
          </group>
        ) : (
          <mesh position={[0, 1.05, -0.02]} castShadow>
            <sphereGeometry args={[0.148, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color="#27201C" roughness={0.7} />
          </mesh>
        )}
      </group>
    </group>
  );
};

/** Isometric Restaurant Architecture: Floor, Kitchen Wall, Awning, Lights, Plants */
const RestaurantBuilding: React.FC = () => {
  return (
    <group>
      {/* Plinth foundation */}
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[8.8, 0.26, 6.6]} />
        <meshStandardMaterial color="#29221E" roughness={0.8} />
      </mesh>
      {/* Warm Dining Floor (oak tone) */}
      <mesh position={[0, -0.01, 0]} receiveShadow>
        <boxGeometry args={[8.5, 0.06, 6.3]} />
        <meshStandardMaterial color="#E7D3B9" roughness={0.68} />
      </mesh>
      {/* Kitchen Tiled Floor Zone (back-left) */}
      <mesh position={[-2.05, 0.025, -1.55]} receiveShadow>
        <boxGeometry args={[4.15, 0.02, 2.95]} />
        <meshStandardMaterial color="#EDF2F7" roughness={0.45} />
      </mesh>

      {/* Back Cutaway Wall */}
      <mesh position={[0, 1.35, -3.08]} receiveShadow castShadow>
        <boxGeometry args={[8.5, 2.7, 0.18]} />
        <meshStandardMaterial color="#FBF6F0" roughness={0.75} />
      </mesh>
      {/* Left Cutaway Wall */}
      <mesh position={[-4.16, 1.35, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.18, 2.7, 6.3]} />
        <meshStandardMaterial color="#F7EFE5" roughness={0.75} />
      </mesh>

      {/* Storefront Terracotta Roof Awning Band */}
      <mesh position={[0, 2.68, -2.85]} rotation={[0.18, 0, 0]} castShadow>
        <boxGeometry args={[8.55, 0.16, 0.65]} />
        <meshStandardMaterial color="#FF6B35" roughness={0.45} />
      </mesh>
      {/* Timber Signboard Frame */}
      <mesh position={[-1.95, 2.38, -2.96]} castShadow>
        <boxGeometry args={[2.5, 0.36, 0.06]} />
        <meshStandardMaterial color="#1F2937" roughness={0.4} />
      </mesh>
      {/* Warm green accent dot on sign */}
      <mesh position={[-2.92, 2.38, -2.91]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color="#16A34A" emissive="#16A34A" emissiveIntensity={0.8} />
      </mesh>

      {/* Warm Brass Pendant Lamps over Dining & Counter */}
      {[
        [-2.25, 2.48, 1.45],
        [2.05, 2.48, 0.95],
      ].map(([x, y, z], idx) => (
        <group key={idx} position={[x, y, z]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.7, 8]} />
            <meshStandardMaterial color="#374151" />
          </mesh>
          <mesh castShadow>
            <coneGeometry args={[0.24, 0.2, 20, 1, true]} />
            <meshStandardMaterial color="#D97706" metalness={0.55} roughness={0.3} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -0.06, 0]}>
            <sphereGeometry args={[0.06, 12, 12]} />
            <meshStandardMaterial color="#FEF08A" emissive="#FBBF24" emissiveIntensity={1.8} />
          </mesh>
        </group>
      ))}

      {/* Corner Potted Olive Plants for Real Bistro Warmth */}
      {[
        [-3.75, 0, 2.55],
        [3.75, 0, -2.55],
      ].map(([x, y, z], idx) => (
        <group key={idx} position={[x, y, z]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.14, 0.44, 16]} />
            <meshStandardMaterial color="#C25934" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.3, 8]} />
            <meshStandardMaterial color="#6D4C3D" />
          </mesh>
          <mesh position={[0, 0.78, 0]} castShadow>
            <dodecahedronGeometry args={[0.3, 1]} />
            <meshStandardMaterial color="#2F855A" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** Dining Zone: Table, Chairs, QR Stand, Customer Walking/Scanning, Live Phone Menu */
const DiningZone: React.FC<{ activeStep: number; textures: TexturesBundle }> = ({ activeStep, textures }) => {
  const customerPosRef = useRef<THREE.Group>(null);
  const scanRingRef = useRef<THREE.Mesh>(null);
  const phoneDisplayRef = useRef<THREE.Group>(null);

  const isWalking = activeStep === 0;
  const isScanning = activeStep === 1;
  const isMenuOpen = activeStep >= 2 && activeStep <= 3;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (customerPosRef.current) {
      // Step 0: walk from left entrance [-3.55, 0, 2.15] toward table [-2.85, 0, 1.45]
      const targetX = activeStep === 0 ? -3.15 + ((Math.sin(t * 2.1) + 1) * 0.2) : -2.85;
      const targetZ = activeStep === 0 ? 1.85 - ((Math.sin(t * 2.1) + 1) * 0.18) : 1.45;
      customerPosRef.current.position.x = THREE.MathUtils.lerp(customerPosRef.current.position.x, targetX, 0.08);
      customerPosRef.current.position.z = THREE.MathUtils.lerp(customerPosRef.current.position.z, targetZ, 0.08);
    }
    if (scanRingRef.current) {
      const pulse = 1 + Math.sin(t * 7) * 0.22;
      scanRingRef.current.scale.set(pulse, pulse, 1);
      scanRingRef.current.visible = isScanning;
    }
    if (phoneDisplayRef.current) {
      const targetScale = isMenuOpen ? 1.08 : isScanning ? 0.96 : 0.88;
      phoneDisplayRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
      phoneDisplayRef.current.position.y = 1.42 + Math.sin(t * 2.2) * 0.04;
    }
  });

  return (
    <group>
      {/* Main Dining Table 1 */}
      <group position={[-2.15, 0, 1.45]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.62, 0.62, 0.06, 28]} />
          <meshStandardMaterial color="#8B5A2B" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.7, 14]} />
          <meshStandardMaterial color="#1F2937" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <cylinderGeometry args={[0.3, 0.32, 0.06, 20]} />
          <meshStandardMaterial color="#1F2937" metalness={0.5} roughness={0.4} />
        </mesh>

        {/* Wooden Dining Chair */}
        <group position={[0.72, 0, 0.08]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[0.38, 0.05, 0.38]} />
            <meshStandardMaterial color="#A06B3B" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.68, -0.16]} castShadow>
            <boxGeometry args={[0.36, 0.48, 0.05]} />
            <meshStandardMaterial color="#A06B3B" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.21, 0]} castShadow>
            <boxGeometry args={[0.32, 0.4, 0.32]} />
            <meshStandardMaterial color="#2D2621" roughness={0.7} wireframe={false} />
          </mesh>
        </group>

        {/* Table QR Code Tent Stand */}
        <group position={[-0.12, 0.76, 0.02]} rotation={[0, 0.45, 0]}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <boxGeometry args={[0.24, 0.04, 0.14]} />
            <meshStandardMaterial color="#FF6B35" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.16, 0]} rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.22, 0.26, 0.025]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.165, 0.015]} rotation={[-0.18, 0, 0]}>
            <planeGeometry args={[0.17, 0.17]} />
            <meshStandardMaterial map={textures.qrMatrix} roughness={0.3} />
          </mesh>
          {/* QR Scan Glow Ring */}
          <mesh ref={scanRingRef} position={[0, 0.16, 0.04]} rotation={[-0.18, 0, 0]}>
            <ringGeometry args={[0.14, 0.175, 24]} />
            <meshBasicMaterial color="#16A34A" side={THREE.DoubleSide} />
          </mesh>
        </group>

        {/* Dinner Plate & Napkin */}
        <mesh position={[0.26, 0.76, 0.16]}>
          <cylinderGeometry args={[0.15, 0.12, 0.025, 20]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.25} />
        </mesh>
      </group>

      {/* Secondary Background Table (Depth & Restaurant Scale) */}
      <group position={[-0.35, 0, 2.2]}>
        <mesh position={[0, 0.68, 0]} castShadow>
          <boxGeometry args={[0.85, 0.06, 0.65]} />
          <meshStandardMaterial color="#8B5A2B" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.66, 12]} />
          <meshStandardMaterial color="#1F2937" />
        </mesh>
      </group>

      {/* Customer Figure */}
      <group ref={customerPosRef} position={[-2.85, 0, 1.45]}>
        <CharacterFigure
          shirtColor="#FF6B35"
          pantsColor="#1E293B"
          rotationY={Math.PI * 0.45}
          isWalking={isWalking}
          armRaise={isScanning || isMenuOpen ? 0.85 : 0.1}
        />
      </group>

      {/* Oversized Hero Smartphone Device Showing REAL QR Menu Screenshot */}
      <group ref={phoneDisplayRef} position={[-3.05, 1.42, 1.1]} rotation={[0.08, 0.55, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.64, 1.24, 0.05]} />
          <meshStandardMaterial color="#111827" metalness={0.6} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.028]}>
          <planeGeometry args={[0.57, 1.15]} />
          <meshStandardMaterial
            map={textures.qrMenu}
            emissive="#FFFFFF"
            emissiveMap={textures.qrMenu}
            emissiveIntensity={isMenuOpen ? 0.55 : 0.25}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
};

/** Kitchen Zone: Prep Counter, Stove, Chef, Tablet with Real Kitchen Screenshot & KOT Ticket */
const KitchenZone: React.FC<{ activeStep: number; textures: TexturesBundle }> = ({ activeStep, textures }) => {
  const kotRef = useRef<THREE.Group>(null);
  const tabletRef = useRef<THREE.Group>(null);
  const ticketActive = activeStep >= 4 && activeStep <= 5;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (kotRef.current) {
      const targetY = ticketActive ? 1.42 + Math.sin(t * 4) * 0.04 : 0.98;
      kotRef.current.position.y = THREE.MathUtils.lerp(kotRef.current.position.y, targetY, 0.14);
      const s = ticketActive ? 1.12 : 0.01;
      kotRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.15);
    }
    if (tabletRef.current) {
      const s = activeStep === 4 || activeStep === 5 ? 1.07 : 0.95;
      tabletRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.12);
    }
  });

  return (
    <group position={[-2.0, 0, -1.65]}>
      {/* Kitchen Pass & Prep Counter */}
      <mesh position={[0, 0.44, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.88, 0.85]} />
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.9, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[3.48, 0.06, 0.92]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.45} roughness={0.3} />
      </mesh>

      {/* Back Stove / Range + Pot */}
      <mesh position={[-0.9, 0.44, -0.75]} castShadow>
        <boxGeometry args={[1.45, 0.88, 0.8]} />
        <meshStandardMaterial color="#475569" roughness={0.5} />
      </mesh>
      <mesh position={[-1.05, 0.96, -0.72]} castShadow>
        <cylinderGeometry args={[0.2, 0.18, 0.18, 18]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.25} />
      </mesh>
      <mesh position={[-0.65, 0.9, -0.75]}>
        <cylinderGeometry args={[0.14, 0.14, 0.02, 16]} />
        <meshStandardMaterial color="#FF6B35" emissive="#FF6B35" emissiveIntensity={1.4} />
      </mesh>

      {/* Chef Character */}
      <CharacterFigure
        shirtColor="#FFFFFF"
        pantsColor="#1E293B"
        hat="chef"
        apron
        position={[-0.95, 0, -0.15]}
        rotationY={0.28}
        armRaise={activeStep === 5 ? 0.95 : 0.18}
      />

      {/* Tablet Display on Kitchen Pass Showing REAL Kitchen Orders Screenshot */}
      <group ref={tabletRef} position={[0.62, 1.38, 0.45]} rotation={[-0.18, 0.25, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.28, 0.86, 0.05]} />
          <meshStandardMaterial color="#0F172A" metalness={0.55} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.028]}>
          <planeGeometry args={[1.18, 0.76]} />
          <meshStandardMaterial
            map={textures.kitchen}
            emissive="#FFFFFF"
            emissiveMap={textures.kitchen}
            emissiveIntensity={ticketActive ? 0.55 : 0.25}
            roughness={0.25}
          />
        </mesh>
      </group>

      {/* Pop-Up Kitchen Ticket (KOT Slip) */}
      <group ref={kotRef} position={[-0.2, 1.42, 0.55]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.46, 0.03]} />
          <meshStandardMaterial color="#FFFDF7" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.16, 0.02]}>
          <boxGeometry args={[0.28, 0.05, 0.01]} />
          <meshStandardMaterial color="#FF6B35" emissive="#FF6B35" emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, 0.04, 0.02]}>
          <boxGeometry args={[0.26, 0.03, 0.01]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
        <mesh position={[0, -0.05, 0.02]}>
          <boxGeometry args={[0.22, 0.03, 0.01]} />
          <meshStandardMaterial color="#64748B" />
        </mesh>
      </group>
    </group>
  );
};

/** POS Counter Zone: Counter, Cashier, POS Terminal, Laptop (Dashboard), Extruding Receipt Printer */
const PosCounterZone: React.FC<{ activeStep: number; textures: TexturesBundle }> = ({ activeStep, textures }) => {
  const receiptPaperRef = useRef<THREE.Mesh>(null);
  const laptopRef = useRef<THREE.Group>(null);
  const payGlowRef = useRef<THREE.Mesh>(null);

  const isPayment = activeStep === 6;
  const isPrinting = activeStep === 7;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (receiptPaperRef.current) {
      const targetHeight = isPrinting ? 0.34 + ((Math.sin(t * 4) + 1) * 0.06) : 0.08;
      receiptPaperRef.current.scale.y = THREE.MathUtils.lerp(receiptPaperRef.current.scale.y, targetHeight / 0.25, 0.14);
      receiptPaperRef.current.position.y = 0.12 + receiptPaperRef.current.scale.y * 0.11;
    }
    if (laptopRef.current) {
      const s = isPayment || activeStep === 8 ? 1.07 : 0.98;
      laptopRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
    }
    if (payGlowRef.current) {
      payGlowRef.current.visible = isPayment;
      const pulse = 1 + Math.sin(t * 7) * 0.2;
      payGlowRef.current.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group position={[2.0, 0, 1.05]}>
      {/* Main POS Service Counter */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.55, 0.88, 0.9]} />
        <meshStandardMaterial color="#1F2937" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.65, 0.07, 0.98]} />
        <meshStandardMaterial color="#DEB887" roughness={0.42} />
      </mesh>

      {/* Cashier Character */}
      <CharacterFigure
        shirtColor="#16A34A"
        pantsColor="#111827"
        apron
        position={[0.52, 0, -0.68]}
        rotationY={-0.35}
        armRaise={isPayment || isPrinting ? 0.75 : 0.12}
      />

      {/* Open Laptop Showing REAL Craviti Dashboard Screenshot */}
      <group ref={laptopRef} position={[-0.25, 0.94, 0.02]} rotation={[0, -0.35, 0]}>
        {/* Laptop Base */}
        <mesh position={[0, 0.02, 0.25]} castShadow>
          <boxGeometry args={[1.15, 0.04, 0.72]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Laptop Lid / Screen */}
        <group position={[0, 0.41, -0.1]} rotation={[-0.14, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.15, 0.76, 0.04]} />
            <meshStandardMaterial color="#0F172A" metalness={0.55} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.024]}>
            <planeGeometry args={[1.06, 0.67]} />
            <meshStandardMaterial
              map={textures.dashboard}
              emissive="#FFFFFF"
              emissiveMap={textures.dashboard}
              emissiveIntensity={isPayment ? 0.52 : 0.26}
              roughness={0.22}
            />
          </mesh>
        </group>
      </group>

      {/* Payment Tap Terminal */}
      <group position={[-0.98, 0.96, 0.22]} rotation={[0, 0.3, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.24, 0.08, 0.34]} />
          <meshStandardMaterial color="#111827" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.045, 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.18, 0.16]} />
          <meshStandardMaterial color="#16A34A" emissive="#16A34A" emissiveIntensity={isPayment ? 1.4 : 0.35} />
        </mesh>
        <mesh ref={payGlowRef} position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.21, 24]} />
          <meshBasicMaterial color="#16A34A" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Thermal Receipt Printer + Extruding Receipt Strip */}
      <group position={[0.78, 0.96, 0.18]} rotation={[0, -0.25, 0]}>
        <mesh position={[0, 0.09, 0]} castShadow>
          <boxGeometry args={[0.34, 0.22, 0.36]} />
          <meshStandardMaterial color="#0F172A" roughness={0.4} />
        </mesh>
        {/* Printer slot accent */}
        <mesh position={[0, 0.205, 0]}>
          <boxGeometry args={[0.24, 0.015, 0.04]} />
          <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={0.6} />
        </mesh>
        {/* Moving Receipt Paper Strip */}
        <mesh ref={receiptPaperRef} position={[0, 0.24, 0]}>
          <boxGeometry args={[0.21, 0.25, 0.012]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
};

/** Cloud Hub & Live Analytics Wall Board Showing Real Analytics Screenshot */
const CloudAnalyticsZone: React.FC<{ activeStep: number; textures: TexturesBundle }> = ({ activeStep, textures }) => {
  const cloudRef = useRef<THREE.Group>(null);
  const barsRef = useRef<THREE.Group>(null);
  const analyticsScreenRef = useRef<THREE.Group>(null);

  const isCloudSync = activeStep === 8;
  const isAnalytics = activeStep === 9;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cloudRef.current) {
      cloudRef.current.position.y = 2.62 + Math.sin(t * 2) * 0.055;
      const targetScale = isCloudSync ? 1.12 : 1.0;
      cloudRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
    }
    if (barsRef.current) {
      barsRef.current.children.forEach((child, idx) => {
        const boost = isAnalytics ? 1.25 + Math.sin(t * 4 + idx) * 0.12 : 1.0;
        child.scale.y = THREE.MathUtils.lerp(child.scale.y, boost, 0.1);
      });
    }
    if (analyticsScreenRef.current) {
      const s = isAnalytics ? 1.08 : 0.98;
      analyticsScreenRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
    }
  });

  return (
    <group>
      {/* 3D Translucent Cloud above POS & Analytics */}
      <group ref={cloudRef} position={[2.1, 2.62, -0.7]}>
        {[
          [0, 0, 0, 0.36],
          [-0.32, -0.06, 0.04, 0.26],
          [0.34, -0.05, -0.02, 0.28],
          [0.12, 0.16, 0.05, 0.24],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} castShadow>
            <sphereGeometry args={[r, 18, 18]} />
            <meshStandardMaterial
              color={isCloudSync ? '#E0F2FE' : '#FFFFFF'}
              emissive={isCloudSync ? '#38BDF8' : '#CBD5E1'}
              emissiveIntensity={isCloudSync ? 0.45 : 0.12}
              roughness={0.25}
            />
          </mesh>
        ))}
      </group>

      {/* Live Analytics Screen on Back-Right Wall Showing REAL Analytics Screenshot */}
      <group ref={analyticsScreenRef} position={[2.15, 1.48, -2.72]}>
        <mesh castShadow>
          <boxGeometry args={[2.1, 1.28, 0.07]} />
          <meshStandardMaterial color="#0F172A" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[1.98, 1.16]} />
          <meshStandardMaterial
            map={textures.analytics}
            emissive="#FFFFFF"
            emissiveMap={textures.analytics}
            emissiveIntensity={isAnalytics ? 0.55 : 0.28}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* 3D Animated Profit Bar Pedestal beside Analytics */}
      <group ref={barsRef} position={[3.35, 0.2, -2.35]}>
        {[
          { h: 0.35, c: '#FF6B35', x: -0.2 },
          { h: 0.55, c: '#FB923C', x: 0 },
          { h: 0.78, c: '#16A34A', x: 0.2 },
        ].map((bar, i) => (
          <mesh key={i} position={[bar.x, bar.h / 2, 0]} castShadow>
            <boxGeometry args={[0.14, bar.h, 0.14]} />
            <meshStandardMaterial
              color={bar.c}
              emissive={bar.c}
              emissiveIntensity={isAnalytics ? 0.55 : 0.15}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};

/** Glowing Particle Stream Traveling Between Real Restaurant Stations */
const WorkflowParticles: React.FC<{ activeStep: number }> = ({ activeStep }) => {
  const routes = useMemo(() => {
    const pToK = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.9, 1.45, 1.15),
      new THREE.Vector3(-2.6, 2.05, -0.2),
      new THREE.Vector3(-1.45, 1.45, -1.2),
    ]);
    const kToPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.25, 1.35, -1.15),
      new THREE.Vector3(0.3, 1.95, 0.0),
      new THREE.Vector3(1.75, 1.35, 1.05),
    ]);
    const posToCloud = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.85, 1.35, 1.0),
      new THREE.Vector3(2.0, 2.05, 0.2),
      new THREE.Vector3(2.1, 2.55, -0.7),
    ]);
    const cloudToAnalytics = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.1, 2.5, -0.75),
      new THREE.Vector3(2.15, 2.1, -1.75),
      new THREE.Vector3(2.15, 1.65, -2.55),
    ]);
    return { pToK, kToPos, posToCloud, cloudToAnalytics };
  }, []);

  const orbsRef = useRef<THREE.Group>(null);

  // Determine which curve & color is active right now
  const activeRoute = useMemo(() => {
    if (activeStep === 3 || activeStep === 4) return { curve: routes.pToK, color: '#FF6B35' };
    if (activeStep === 5 || activeStep === 6) return { curve: routes.kToPos, color: '#16A34A' };
    if (activeStep === 7 || activeStep === 8) return { curve: routes.posToCloud, color: '#38BDF8' };
    if (activeStep === 9) return { curve: routes.cloudToAnalytics, color: '#16A34A' };
    return { curve: routes.pToK, color: '#FF6B35', faint: true };
  }, [activeStep, routes]);

  const tubeGeometry = useMemo(() => new THREE.TubeGeometry(activeRoute.curve, 28, 0.014, 8, false), [activeRoute.curve]);
  useEffect(() => () => tubeGeometry.dispose(), [tubeGeometry]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!orbsRef.current) return;
    orbsRef.current.children.forEach((child, idx) => {
      const progress = (t * 0.65 + idx * 0.25) % 1;
      const pt = activeRoute.curve.getPointAt(progress);
      child.position.copy(pt);
    });
  });

  return (
    <group>
      <mesh geometry={tubeGeometry}>
        <meshBasicMaterial color={activeRoute.color} transparent opacity={activeRoute.faint ? 0.16 : 0.45} />
      </mesh>
      <group ref={orbsRef}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} scale={1 - i * 0.16}>
            <sphereGeometry args={[0.075, 14, 14]} />
            <meshBasicMaterial color={activeRoute.color} />
          </mesh>
        ))}
      </group>
    </group>
  );
};

/** Subtle Damped Isometric Camera Controller (No Spinning) */
const IsometricRig: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const { camera, pointer } = useThree();
  const basePos = useMemo(() => new THREE.Vector3(8.3, 6.45, 8.7), []);
  const lookTarget = useMemo(() => new THREE.Vector3(0, 0.72, -0.15), []);

  useFrame(() => {
    const px = reducedMotion ? 0 : pointer.x * 0.55;
    const py = reducedMotion ? 0 : pointer.y * 0.3;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, basePos.x + px, 0.06);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, basePos.y + py, 0.06);
    camera.lookAt(lookTarget);
  });

  return null;
};

const IsometricRestaurantWorld: React.FC<{ activeStep: number; reducedMotion: boolean }> = ({
  activeStep,
  reducedMotion,
}) => {
  const textures = useRestaurantTextures();
  if (!textures) return null;

  return (
    <>
      <IsometricRig reducedMotion={reducedMotion} />

      {/* Warm Restaurant Lighting */}
      <hemisphereLight args={['#FFFBF2', '#C8A98A', 1.1]} />
      <directionalLight
        position={[7.5, 11.5, 7.5]}
        intensity={2.05}
        color="#FFF2DF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={26}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <directionalLight position={[-6, 5, -4]} intensity={0.45} color="#FFD7B3" />
      <pointLight position={[-2.25, 2.2, 1.45]} intensity={1.8} distance={5} color="#FFB876" />
      <pointLight position={[2.05, 2.2, 0.95]} intensity={1.5} distance={4.5} color="#FFE4B5" />

      <group position={[0, -0.2, 0]}>
        <RestaurantBuilding />
        <DiningZone activeStep={activeStep} textures={textures} />
        <KitchenZone activeStep={activeStep} textures={textures} />
        <PosCounterZone activeStep={activeStep} textures={textures} />
        <CloudAnalyticsZone activeStep={activeStep} textures={textures} />
        <WorkflowParticles activeStep={activeStep} />
      </group>
    </>
  );
};

export const HeroScene3D: React.FC<HeroScene3DProps> = ({
  activeStep,
  reducedMotion,
  isVisible = true,
}) => {
  return (
    <div className="h-full w-full">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        frameloop={isVisible ? 'always' : 'demand'}
        camera={{ position: [8.3, 6.45, 8.7], fov: 33, near: 0.1, far: 45 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
      >
        <IsometricRestaurantWorld activeStep={activeStep} reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
};

export default HeroScene3D;
