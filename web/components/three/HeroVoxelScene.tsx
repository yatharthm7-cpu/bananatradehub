import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type RelicMode = 'crate' | 'relic' | 'dragon';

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
  const [mode, setMode] = useState<RelicMode>('crate');
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const modeRef = useRef<RelicMode>('crate');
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

    const ambient = new THREE.AmbientLight(0xfff1c2, 0.8);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0xf4d9a0, 24, 16);
    keyLight.position.set(2.6, 2.4, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xc8792c, 20, 16);
    rimLight.position.set(-2.8, -1.6, 2.6);
    scene.add(rimLight);

    const emeraldLight = new THREE.PointLight(0x5fd38a, 8, 12);
    emeraldLight.position.set(0, 3.0, -2.0);
    scene.add(emeraldLight);

    const obsidianTex = createPixelTexture(['#5B4632', '#241b13', '#38291d', '#4a3727'], 1);
    const goldTex = createPixelTexture(['#FFF2D2', '#F4D9A0', '#C8792C', '#9E5B1B'], 7);
    const emeraldTex = createPixelTexture(['#a8ffcb', '#5fd38a', '#2ea860', '#80e5a8'], 13);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Obsidian & gold stepped pedestal
    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.28, 2.2),
      new THREE.MeshStandardMaterial({ map: obsidianTex, roughness: 0.4, metalness: 0.45 }),
    );
    pedestal.position.y = -1.25;
    rootGroup.add(pedestal);

    // Mode 1: Golden Crate Key & Vault
    const crateGroup = new THREE.Group();
    const crateCube = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 1.36, 1.36),
      new THREE.MeshStandardMaterial({ map: obsidianTex, roughness: 0.35, metalness: 0.55 }),
    );
    const crateTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 1.44, 1.44),
      new THREE.MeshStandardMaterial({ map: goldTex, wireframe: true, transparent: true, opacity: 0.85 }),
    );
    const crateRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.045, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xf4d9a0, emissive: new THREE.Color('#c8792c'), emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.2 }),
    );
    const keyHead = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ map: goldTex, emissive: new THREE.Color('#c8792c'), emissiveIntensity: 0.65, metalness: 0.7, roughness: 0.2 }),
    );
    keyHead.position.set(1.45, 0, 0);
    crateGroup.add(crateCube, crateTrim, crateRing, keyHead);
    rootGroup.add(crateGroup);

    // Mode 2: Enchanted BoxPvP Relic
    const relicGroup = new THREE.Group();
    const relicCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({
        map: goldTex, emissive: new THREE.Color('#ffb700'), emissiveIntensity: 0.5,
        roughness: 0.18, metalness: 0.75,
      }),
    );
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.26, 0.26),
        new THREE.MeshStandardMaterial({
          map: i % 2 === 0 ? emeraldTex : goldTex,
          emissive: new THREE.Color(i % 2 === 0 ? '#5fd38a' : '#F4D9A0'),
          emissiveIntensity: 0.55,
        }),
      );
      shards.push(shard);
      relicGroup.add(shard);
    }
    relicGroup.add(relicCore);
    rootGroup.add(relicGroup);

    // Mode 3: Dragon Trophy Egg
    const dragonGroup = new THREE.Group();
    const eggMain = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.0, 0),
      new THREE.MeshStandardMaterial({
        map: obsidianTex, emissive: new THREE.Color('#473500'), emissiveIntensity: 0.55,
        roughness: 0.25, metalness: 0.7,
      }),
    );
    eggMain.scale.set(0.86, 1.18, 0.86);
    const crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.05, 6, 8),
      new THREE.MeshStandardMaterial({ map: goldTex, emissive: new THREE.Color('#F4D9A0'), emissiveIntensity: 0.5, metalness: 0.85, roughness: 0.2 }),
    );
    dragonGroup.add(eggMain, crownHalo);
    rootGroup.add(dragonGroup);

    // Golden ambient particles
    const particleCount = 65;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 5.2;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 4.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({ color: 0xf4d9a0, size: 0.06, transparent: true, opacity: 0.75 });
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

      crateGroup.visible = activeMode === 'crate';
      relicGroup.visible = activeMode === 'relic';
      dragonGroup.visible = activeMode === 'dragon';

      rootGroup.rotation.y += ((pointerX * 0.35 + dragRotY) - rootGroup.rotation.y) * 0.06;
      rootGroup.rotation.x += ((pointerY * 0.18) - rootGroup.rotation.x) * 0.06;

      if (crateGroup.visible) {
        crateGroup.position.y = Math.sin(t * 1.7) * 0.13 + 0.14;
        crateCube.rotation.y = t * 0.45;
        crateTrim.rotation.copy(crateCube.rotation);
        crateRing.rotation.x = Math.PI / 2.3 + Math.sin(t * 0.8) * 0.22;
        crateRing.rotation.z = t * 0.55;
        keyHead.position.set(Math.cos(t * 1.3) * 1.45, Math.sin(t * 2) * 0.35, Math.sin(t * 1.3) * 1.45);
        keyHead.rotation.y = t * 1.6;
      } else if (relicGroup.visible) {
        relicGroup.position.y = Math.sin(t * 1.6) * 0.12 + 0.15;
        relicCore.rotation.y = t * 0.65;
        shards.forEach((shard, idx) => {
          const angle = t * 1.15 + (idx / shards.length) * Math.PI * 2;
          shard.position.set(Math.cos(angle) * 1.45, Math.sin(t * 2 + idx) * 0.35, Math.sin(angle) * 1.45);
          shard.rotation.y = t * 1.5;
          shard.rotation.x = t * 0.9;
        });
      } else {
        dragonGroup.position.y = Math.sin(t * 1.5) * 0.13 + 0.16;
        eggMain.rotation.y = t * 0.5;
        crownHalo.rotation.x = Math.PI / 2.6;
        crownHalo.rotation.z = -t * 0.5;
        crownHalo.position.y = 0.72 + Math.sin(t * 2.2) * 0.08;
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
      goldTex.dispose();
      emeraldTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [reducedMotion]);

  const labels: Array<{ id: RelicMode; label: string }> = [
    { id: 'crate', label: 'Crate Vault' },
    { id: 'relic', label: 'Golden Relic' },
    { id: 'dragon', label: 'Dragon Trophy' },
  ];

  return (
    <div className="relative flex flex-col items-center justify-center rounded-3xl border border-[#F4D9A0]/20 bg-[#211912]/85 p-4 shadow-[0_25px_80px_-20px_rgba(200,121,44,0.28)] backdrop-blur-md">
      <div className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-b from-[#F4D9A0]/10 via-transparent to-[#C8792C]/10" />
      {webglFailed || reducedMotion ? (
        <div className="flex h-[300px] w-full items-center justify-center sm:h-[340px]">
          <div className="flex flex-col items-center gap-3 text-center">
            <img src="/logo.png" alt="BananaSMP Trading Hub" className="h-28 w-28 rounded-2xl object-contain shadow-[0_0_40px_rgba(244,217,160,0.35)]" />
            <p className="text-xs text-[#BCA88E]">Interactive 3D showcase paused for reduced motion</p>
          </div>
        </div>
      ) : (
        <div
          ref={mountRef}
          aria-label="Interactive 3D BoxPvP relic showcase — drag to rotate"
          className="h-[300px] w-full cursor-grab active:cursor-grabbing sm:h-[340px]"
        />
      )}

      <div className="relative z-10 mt-2 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#F4D9A0]/20 bg-[#16110c]/90 p-1">
        {labels.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              mode === item.id
                ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b] shadow-sm'
                : 'text-[#BCA88E] hover:text-[#FAF3E6]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
