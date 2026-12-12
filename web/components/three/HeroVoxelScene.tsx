import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type RelicMode = 'crystal' | 'core' | 'vault';

function createPixelTexture(palette: string[], seedOffset = 0): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const border = x === 0 || y === 0 || x === 15 || y === 15;
        const hash = Math.abs(Math.sin((x + 1 + seedOffset) * 12.9898 + (y + 1) * 78.233) * 43758.5453);
        const idx = border ? 0 : Math.floor((hash % 1) * (palette.length - 1)) + 1;
        ctx.fillStyle = palette[idx % palette.length];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

export function HeroVoxelScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<RelicMode>('crystal');
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const modeRef = useRef<RelicMode>('crystal');
  modeRef.current = mode;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || reducedMotion) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 340;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 0.35, 5.2);

    const ambient = new THREE.AmbientLight(0xd9c2ff, 0.75);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0xb968ff, 22, 16);
    keyLight.position.set(2.6, 2.4, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xff5db1, 18, 16);
    rimLight.position.set(-2.8, -1.6, 2.6);
    scene.add(rimLight);

    const goldLight = new THREE.PointLight(0xffd166, 8, 12);
    goldLight.position.set(0, 3.0, -2.0);
    scene.add(goldLight);

    // Pedestal obsidian slab
    const obsidianTex = createPixelTexture(['#1e172c', '#120e1c', '#171225', '#271e3d'], 1);
    const amethystTex = createPixelTexture(['#f4b8ff', '#8f3dff', '#b968ff', '#d68fff', '#ff5db1'], 7);
    const goldTex = createPixelTexture(['#ffe89c', '#d49d2a', '#ffd166', '#b87d14'], 13);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const pedestalGeo = new THREE.BoxGeometry(2.1, 0.28, 2.1);
    const pedestalMat = new THREE.MeshStandardMaterial({ map: obsidianTex, roughness: 0.45, metalness: 0.35 });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -1.25;
    rootGroup.add(pedestal);

    // Group 1: End Crystal
    const crystalGroup = new THREE.Group();
    const innerCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.92, 0),
      new THREE.MeshStandardMaterial({
        map: amethystTex, emissive: new THREE.Color('#8e36ff'), emissiveIntensity: 0.55,
        roughness: 0.18, metalness: 0.5, transparent: true, opacity: 0.92,
      }),
    );
    const frameRing1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 1.48, 1.48),
      new THREE.MeshStandardMaterial({ color: 0xff5db1, wireframe: true, transparent: true, opacity: 0.35 }),
    );
    const frameRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.032, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: new THREE.Color('#ffd166'), emissiveIntensity: 0.35, metalness: 0.8, roughness: 0.25 }),
    );
    crystalGroup.add(innerCrystal, frameRing1, frameRing2);
    rootGroup.add(crystalGroup);

    // Group 2: Enchanted Core
    const coreGroup = new THREE.Group();
    const coreCube = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.35, 1.35),
      new THREE.MeshStandardMaterial({ map: obsidianTex, emissive: new THREE.Color('#3b1566'), emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.6 }),
    );
    const coreTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 1.42, 1.42),
      new THREE.MeshStandardMaterial({ map: goldTex, wireframe: true, transparent: true, opacity: 0.65 }),
    );
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.26, 0.26),
        new THREE.MeshStandardMaterial({ map: amethystTex, emissive: new THREE.Color('#b968ff'), emissiveIntensity: 0.6 }),
      );
      shards.push(shard);
      coreGroup.add(shard);
    }
    coreGroup.add(coreCube, coreTrim);
    rootGroup.add(coreGroup);

    // Group 3: Amethyst Vault
    const vaultGroup = new THREE.Group();
    const vaultMain = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.02, 0),
      new THREE.MeshStandardMaterial({ map: amethystTex, emissive: new THREE.Color('#9f4dff'), emissiveIntensity: 0.42, roughness: 0.2, metalness: 0.65 }),
    );
    const vaultHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.04, 6, 6),
      new THREE.MeshStandardMaterial({ map: goldTex, emissive: new THREE.Color('#ff5db1'), emissiveIntensity: 0.35 }),
    );
    vaultGroup.add(vaultMain, vaultHalo);
    rootGroup.add(vaultGroup);

    // Ambient portal particles
    const particleCount = 65;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 5.2;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 4.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({ color: 0xd99eff, size: 0.06, transparent: true, opacity: 0.75 });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    let pointerX = 0;
    let pointerY = 0;
    let dragRotY = 0;
    let dragging = false;
    let lastClientX = 0;

    const onPointerDown = (e: PointerEvent) => { dragging = true; lastClientX = e.clientX; };
    const onPointerUp = () => { dragging = false; };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (dragging) {
        dragRotY += (e.clientX - lastClientX) * 0.012;
        lastClientX = e.clientX;
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let visible = true;
    const observer = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(entries => { visible = entries.some(e => e.isIntersecting); }, { threshold: 0.05 })
      : null;
    observer?.observe(container);

    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !visible) return;
      const t = clock.getElapsedTime();
      const activeMode = modeRef.current;

      crystalGroup.visible = activeMode === 'crystal';
      coreGroup.visible = activeMode === 'core';
      vaultGroup.visible = activeMode === 'vault';

      rootGroup.rotation.y += ((pointerX * 0.35 + dragRotY) - rootGroup.rotation.y) * 0.06;
      rootGroup.rotation.x += ((pointerY * 0.18) - rootGroup.rotation.x) * 0.06;

      if (crystalGroup.visible) {
        crystalGroup.position.y = Math.sin(t * 1.8) * 0.14 + 0.15;
        innerCrystal.rotation.y = t * 0.7;
        frameRing1.rotation.x = t * 0.4;
        frameRing1.rotation.y = -t * 0.5;
        frameRing2.rotation.x = Math.PI / 2.4 + Math.sin(t * 0.8) * 0.25;
        frameRing2.rotation.z = t * 0.6;
      } else if (coreGroup.visible) {
        coreGroup.position.y = Math.sin(t * 1.6) * 0.12 + 0.15;
        coreCube.rotation.y = t * 0.5;
        coreCube.rotation.x = Math.sin(t * 0.7) * 0.2;
        coreTrim.rotation.copy(coreCube.rotation);
        shards.forEach((shard, idx) => {
          const angle = t * 1.1 + (idx / shards.length) * Math.PI * 2;
          shard.position.set(Math.cos(angle) * 1.45, Math.sin(t * 2 + idx) * 0.35, Math.sin(angle) * 1.45);
          shard.rotation.y = t * 1.5;
          shard.rotation.x = t * 0.9;
        });
      } else {
        vaultGroup.position.y = Math.sin(t * 1.5) * 0.13 + 0.15;
        vaultMain.rotation.y = t * 0.55;
        vaultMain.rotation.z = Math.cos(t * 0.6) * 0.15;
        vaultHalo.rotation.x = Math.PI / 3;
        vaultHalo.rotation.z = -t * 0.45;
      }

      particles.rotation.y = t * 0.08;
      keyLight.position.x = Math.cos(t * 0.7) * 3;
      keyLight.position.z = Math.sin(t * 0.7) * 3;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointermove', onPointerMove);
      scene.traverse(obj => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach(m => m.dispose());
        else if (mat) mat.dispose();
      });
      obsidianTex.dispose();
      amethystTex.dispose();
      goldTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [reducedMotion]);

  const labels: Array<{ id: RelicMode; label: string }> = [
    { id: 'crystal', label: 'End Crystal' },
    { id: 'core', label: 'Enchanted Core' },
    { id: 'vault', label: 'Amethyst Vault' },
  ];

  return (
    <div className="relative flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-[#0d0c16]/80 p-4 shadow-[0_25px_80px_-20px_rgba(185,104,255,0.28)] backdrop-blur-md">
      <div className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-b from-[#b968ff]/10 via-transparent to-[#ff5db1]/10" />
      {webglFailed || reducedMotion ? (
        <div className="flex h-[300px] w-full items-center justify-center sm:h-[340px]">
          <div className="flex flex-col items-center gap-3 text-center">
            <img src="/logo.png" alt="BananaSMP Trading Hub" className="h-28 w-28 rounded-2xl object-contain shadow-[0_0_40px_rgba(185,104,255,0.4)]" />
            <p className="text-xs text-[#9b95ad]">Interactive 3D showcase paused for reduced motion</p>
          </div>
        </div>
      ) : (
        <div
          ref={mountRef}
          aria-label="Interactive 3D Minecraft artifact showcase — drag to rotate"
          className="h-[300px] w-full cursor-grab active:cursor-grabbing sm:h-[340px]"
        />
      )}

      <div className="relative z-10 mt-2 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/10 bg-[#07070b]/80 p-1">
        {labels.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              mode === item.id
                ? 'bg-gradient-to-r from-[#b968ff] to-[#ff5db1] text-[#07070b] shadow-sm'
                : 'text-[#b5aec8] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
