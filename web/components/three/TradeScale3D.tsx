import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface TradeScale3DProps {
  giveTotal: number;
  getTotal: number;
}

export function TradeScale3D({ giveTotal, getTotal }: TradeScale3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const targetTiltRef = useRef(0);

  const total = giveTotal + getTotal;
  const ratio = total > 0 ? (getTotal - giveTotal) / total : 0;
  // Negative Z tilt lowers the right pan (You Get) when you're winning, positive lowers left pan
  targetTiltRef.current = Math.max(-0.34, Math.min(0.34, -ratio * 0.45));

  useEffect(() => {
    const container = mountRef.current;
    if (!container || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }

    const w = container.clientWidth || 260;
    const h = container.clientHeight || 150;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 30);
    camera.position.set(0, 0.6, 4.3);

    scene.add(new THREE.AmbientLight(0xfff1c2, 0.9));
    const goldLight = new THREE.PointLight(0xf4d9a0, 20, 12);
    goldLight.position.set(1.5, 2.2, 2.5);
    scene.add(goldLight);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4d9a0, emissive: new THREE.Color('#6b3c10'), emissiveIntensity: 0.35, metalness: 0.75, roughness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x5b4632, metalness: 0.4, roughness: 0.45 });
    const leftMat = new THREE.MeshStandardMaterial({ color: 0xff6b5e, emissive: new THREE.Color('#4a140f'), metalness: 0.4, roughness: 0.3 });
    const rightMat = new THREE.MeshStandardMaterial({ color: 0x5fd38a, emissive: new THREE.Color('#0f3d21'), metalness: 0.4, roughness: 0.3 });

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.18), darkMat);
    pillar.position.y = -0.25;
    scene.add(pillar);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.7), goldMat);
    base.position.y = -0.95;
    scene.add(base);

    const beamGroup = new THREE.Group();
    beamGroup.position.y = 0.52;
    scene.add(beamGroup);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.11, 0.14), goldMat);
    const leftPan = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), leftMat);
    leftPan.position.set(-1.25, -0.45, 0);
    const rightPan = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), rightMat);
    rightPan.position.set(1.25, -0.45, 0);
    beamGroup.add(beam, leftPan, rightPan);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      beamGroup.rotation.z += (targetTiltRef.current - beamGroup.rotation.z) * 0.08;
      leftPan.rotation.z = -beamGroup.rotation.z;
      rightPan.rotation.z = -beamGroup.rotation.z;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      scene.traverse(obj => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      goldMat.dispose();
      darkMat.dispose();
      leftMat.dispose();
      rightMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="flex flex-col items-center">
      <div ref={mountRef} className="h-[140px] w-full max-w-[260px]" aria-hidden="true" />
      <div className="mt-1 flex w-full max-w-[260px] items-center justify-between gap-4 px-2 text-[11px] font-semibold">
        <span className="text-[#ff6b5e]">Give</span>
        <span className="text-[#BCA88E]">3D Balance</span>
        <span className="text-[#5fd38a]">Get</span>
      </div>
    </div>
  );
}
