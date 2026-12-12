import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function applySkinUV(geometry: THREE.BoxGeometry, texW: number, texH: number, u: number, v: number, w: number, h: number, d: number) {
  // Three.js BoxGeometry face order: +x (right), -x (left), +y (top), -y (bottom), +z (front), -z (back)
  const mapFace = (px: number, py: number, pw: number, ph: number): [number, number, number, number] => [
    px / texW,
    1 - (py + ph) / texH,
    (px + pw) / texW,
    1 - py / texH,
  ];
  const faces: Array<[number, number, number, number]> = [
    mapFace(u + d + w, v + d, d, h),     // +x
    mapFace(u, v + d, d, h),             // -x
    mapFace(u + d, v, w, d),             // +y
    mapFace(u + d + w, v, w, d),         // -y
    mapFace(u + d, v + d, w, h),         // +z (front)
    mapFace(u + d + w + d, v + d, w, h), // -z (back)
  ];
  const uv = geometry.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const [u0, v0, u1, v1] = faces[f];
    const base = f * 4;
    uv.setXY(base + 0, u0, v1);
    uv.setXY(base + 1, u1, v1);
    uv.setXY(base + 2, u0, v0);
    uv.setXY(base + 3, u1, v0);
  }
  uv.needsUpdate = true;
}

function buildFallbackSkinCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  // Base obsidian armor
  ctx.fillStyle = '#1d1a12';
  ctx.fillRect(0, 0, 64, 64);
  // Head (0..32, 0..16) - face at (8,8,8,8)
  ctx.fillStyle = '#ffd426';
  ctx.fillRect(8, 8, 8, 8);
  ctx.fillStyle = '#1a1400';
  ctx.fillRect(9, 11, 2, 2);
  ctx.fillRect(13, 11, 2, 2);
  ctx.fillStyle = '#ffae00';
  ctx.fillRect(8, 7, 8, 2);
  // Torso (16..40, 16..32)
  ctx.fillStyle = '#2a2518';
  ctx.fillRect(20, 20, 8, 12);
  ctx.fillStyle = '#ffd426';
  ctx.fillRect(22, 22, 4, 8);
  // Arms & legs gold cuffs
  ctx.fillStyle = '#ffd426';
  ctx.fillRect(44, 28, 4, 4);
  ctx.fillRect(36, 60, 4, 4);
  ctx.fillRect(4, 28, 4, 4);
  ctx.fillRect(20, 60, 4, 4);
  return c;
}

export function SkinModel3D({ ign }: { ign: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || reducedMotion) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }

    const w = container.clientWidth || 260;
    const h = container.clientHeight || 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 40);
    camera.position.set(0, 0.25, 4.4);

    scene.add(new THREE.AmbientLight(0xfff5d6, 1.1));
    const keyLight = new THREE.PointLight(0xffd426, 14, 14);
    keyLight.position.set(2.5, 2.5, 3);
    scene.add(keyLight);

    const fallbackCanvas = buildFallbackSkinCanvas();
    const texture = new THREE.CanvasTexture(fallbackCanvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        texture.image = c;
        texture.needsUpdate = true;
      }
    };
    img.src = `/api/minecraft/${encodeURIComponent(ign)}/skin`;

    const mat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.65, metalness: 0.1 });
    const player = new THREE.Group();
    scene.add(player);

    // Pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0x201d14, metalness: 0.6, roughness: 0.35 }),
    );
    pedestal.position.y = -1.28;
    scene.add(pedestal);

    const scale = 0.062;
    const part = (pw: number, ph: number, pd: number, u: number, v: number) => {
      const geo = new THREE.BoxGeometry(pw * scale, ph * scale, pd * scale);
      applySkinUV(geo, 64, 64, u, v, pw, ph, pd);
      return new THREE.Mesh(geo, mat);
    };

    const head = part(8, 8, 8, 0, 0);
    head.position.y = 0.92;
    const body = part(8, 12, 4, 16, 16);
    body.position.y = 0.30;

    const rightArm = part(4, 12, 4, 40, 16);
    rightArm.position.set(-0.375, 0.30, 0);
    const leftArm = part(4, 12, 4, 32, 48);
    leftArm.position.set(0.375, 0.30, 0);

    const rightLeg = part(4, 12, 4, 0, 16);
    rightLeg.position.set(-0.125, -0.45, 0);
    const leftLeg = part(4, 12, 4, 16, 48);
    leftLeg.position.set(0.125, -0.45, 0);

    player.add(head, body, rightArm, leftArm, rightLeg, leftLeg);

    let dragRot = 0.35;
    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; };
    const onUp = () => { dragging = false; };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        dragRot += (e.clientX - lastX) * 0.015;
        lastX = e.clientX;
      }
    };
    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    container.addEventListener('pointermove', onMove);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const t = clock.getElapsedTime();
      if (!dragging) dragRot += 0.005;
      player.rotation.y = dragRot;
      rightArm.rotation.x = Math.sin(t * 2) * 0.22;
      leftArm.rotation.x = -Math.sin(t * 2) * 0.22;
      rightLeg.rotation.x = -Math.sin(t * 2) * 0.16;
      leftLeg.rotation.x = Math.sin(t * 2) * 0.16;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointermove', onMove);
      scene.traverse(obj => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      mat.dispose();
      texture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [ign, reducedMotion]);

  if (reducedMotion) {
    return (
      <div className="flex h-[300px] items-center justify-center rounded-2xl border border-[#ffd426]/20 bg-[#0f0e0a]">
        <img src={`/api/minecraft/${encodeURIComponent(ign)}/body`} alt={ign} className="h-44 object-contain" />
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border border-[#ffd426]/20 bg-[#0f0e0a] p-2">
      <div ref={mountRef} className="h-[300px] w-full cursor-grab active:cursor-grabbing" aria-label={`3D skin preview for ${ign}`} />
      <div className="pb-1 text-center text-[11px] text-[#a39c82]">Drag to rotate 3D character</div>
    </div>
  );
}
