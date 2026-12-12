import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type CurrencyMode = 'compressed' | 'compact' | 'end';

function createBlockTexture(type: 'gold' | 'raw' | 'purple' | 'pedestal'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const palettes: Record<typeof type, string[]> = {
      gold: ['#c98512', '#f3b52a', '#ffd95e', '#e5a31c', '#fff2a0'],
      raw: ['#8a4f00', '#a8691c', '#d9983a', '#ffd24a', '#ffe38a'],
      purple: ['#4f1673', '#6a2391', '#8a3bb5', '#b56be0', '#d8a6ff'],
      pedestal: ['#5B4632', '#261c14', '#38291d', '#4a3727'],
    };
    const pal = palettes[type];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || y === 0 || x === 15 || y === 15;
        const innerEdge = x === 1 || y === 1 || x === 14 || y === 14;
        const hash = Math.abs(Math.sin((x + 3) * 12.9898 + (y + 7) * 78.233) * 43758.5453) % 1;
        if (type === 'gold') {
          if (edge) ctx.fillStyle = '#b36b00';
          else if (innerEdge) ctx.fillStyle = '#fff2a0';
          else ctx.fillStyle = pal[1 + Math.floor(hash * 3)];
        } else if (type === 'raw') {
          ctx.fillStyle = pal[Math.floor(hash * pal.length)];
        } else if (type === 'purple') {
          if (edge) ctx.fillStyle = '#3b0f57';
          else if (innerEdge) ctx.fillStyle = '#b56be0';
          else ctx.fillStyle = pal[1 + Math.floor(hash * 3)];
        } else {
          ctx.fillStyle = edge ? pal[0] : pal[1 + Math.floor(hash * 3)];
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

const INFO: Record<CurrencyMode, { label: string; rate: string; desc: string }> = {
  compressed: { label: 'Compressed Coin', rate: 'Base Currency (1×)', desc: 'Enchanted Gold Block — standard BoxPvP trade unit' },
  compact: { label: 'Compact Coin', rate: '9× Compressed Coins', desc: 'Raw Gold Block — high-tier compressed wealth' },
  end: { label: 'End Coin', rate: '4× Compressed Coins', desc: 'Enchanted End Block — rare End realm currency' },
};

export function HeroVoxelScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<CurrencyMode>('compressed');
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const modeRef = useRef<CurrencyMode>('compressed');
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

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    // Defer WebGL context creation by 1 frame so navbar route switches paint instantaneously.
    const initTimer = requestAnimationFrame(() => {
      if (cancelled || !container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
      } catch {
        setWebglFailed(true);
        return;
      }

      const width = container.clientWidth || 380;
      const height = container.clientHeight || 300;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
      camera.position.set(0, 0.4, 4.9);

      scene.add(new THREE.AmbientLight(0xfff1d6, 0.85));
      const keyLight = new THREE.PointLight(0xf4d9a0, 22, 16);
      keyLight.position.set(2.5, 2.5, 3.0);
      scene.add(keyLight);

      const glintLight = new THREE.PointLight(0xb56be0, 16, 14);
      glintLight.position.set(-2.5, 1.0, 2.2);
      scene.add(glintLight);

      const goldTex = createBlockTexture('gold');
      const rawTex = createBlockTexture('raw');
      const purpleTex = createBlockTexture('purple');
      const pedestalTex = createBlockTexture('pedestal');

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      const pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.24, 2.1),
        new THREE.MeshStandardMaterial({ map: pedestalTex, roughness: 0.45, metalness: 0.3 }),
      );
      pedestal.position.y = -1.18;
      rootGroup.add(pedestal);

      // 1. Compressed Coin (Enchanted Gold Block + orbiting mini gold ingots)
      const compressedGroup = new THREE.Group();
      const goldBlock = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 1.42, 1.42),
        new THREE.MeshStandardMaterial({
          map: goldTex, emissive: new THREE.Color('#6b3b8c'), emissiveIntensity: 0.28,
          roughness: 0.22, metalness: 0.72,
        }),
      );
      const goldOrbiters: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const coin = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.24, 0.24),
          new THREE.MeshStandardMaterial({ map: goldTex, emissive: new THREE.Color('#c8792c'), emissiveIntensity: 0.45 }),
        );
        goldOrbiters.push(coin);
        compressedGroup.add(coin);
      }
      compressedGroup.add(goldBlock);
      rootGroup.add(compressedGroup);

      // 2. Compact Compressed Coin (Raw Gold Block + 3x3 stacked aura)
      const compactGroup = new THREE.Group();
      const rawBlock = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.5, 1.5),
        new THREE.MeshStandardMaterial({
          map: rawTex, emissive: new THREE.Color('#6b3c0a'), emissiveIntensity: 0.25,
          roughness: 0.35, metalness: 0.55,
        }),
      );
      const compactFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.66, 1.66, 1.66),
        new THREE.MeshStandardMaterial({ color: 0xf4d9a0, wireframe: true, transparent: true, opacity: 0.45 }),
      );
      compactGroup.add(rawBlock, compactFrame);
      rootGroup.add(compactGroup);

      // 3. Compressed End Coin (Enchanted Purple End Block + End crystal shards)
      const endGroup = new THREE.Group();
      const endBlock = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 1.42, 1.42),
        new THREE.MeshStandardMaterial({
          map: purpleTex, emissive: new THREE.Color('#8a3bb5'), emissiveIntensity: 0.48,
          roughness: 0.2, metalness: 0.65,
        }),
      );
      const endShards: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshStandardMaterial({ color: 0xd8a6ff, emissive: new THREE.Color('#8a3bb5'), emissiveIntensity: 0.7 }),
        );
        endShards.push(s);
        endGroup.add(s);
      }
      endGroup.add(endBlock);
      rootGroup.add(endGroup);

      // Ambient sparkles
      const particleCount = 48;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 4.8;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({ color: 0xf4d9a0, size: 0.055, transparent: true, opacity: 0.7 });
      const particles = new THREE.Points(pGeo, pMat);
      scene.add(particles);

      let dragRotY = 0.5;
      let dragging = false;
      let lastX = 0;
      const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; };
      const onUp = () => { dragging = false; };
      const onMove = (e: PointerEvent) => {
        if (dragging) {
          dragRotY += (e.clientX - lastX) * 0.012;
          lastX = e.clientX;
        }
      };
      container.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp);
      container.addEventListener('pointermove', onMove);

      const onResize = () => {
        const w = container.clientWidth || 380;
        const h = container.clientHeight || 300;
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
        const cur = modeRef.current;

        compressedGroup.visible = cur === 'compressed';
        compactGroup.visible = cur === 'compact';
        endGroup.visible = cur === 'end';

        if (!dragging) dragRotY += 0.006;
        rootGroup.rotation.y = dragRotY;

        if (compressedGroup.visible) {
          goldBlock.position.y = Math.sin(t * 1.8) * 0.12 + 0.14;
          goldBlock.rotation.x = Math.sin(t * 0.7) * 0.12;
          goldOrbiters.forEach((c, idx) => {
            const a = t * 1.25 + (idx / goldOrbiters.length) * Math.PI * 2;
            c.position.set(Math.cos(a) * 1.35, Math.sin(t * 2 + idx) * 0.3 + 0.1, Math.sin(a) * 1.35);
            c.rotation.y = t * 1.6;
          });
          glintLight.color.setHex(0xb56be0);
          pMat.color.setHex(0xf4d9a0);
        } else if (compactGroup.visible) {
          compactGroup.position.y = Math.sin(t * 1.6) * 0.11 + 0.14;
          rawBlock.rotation.x = Math.cos(t * 0.6) * 0.12;
          compactFrame.rotation.copy(rawBlock.rotation);
          glintLight.color.setHex(0xc8792c);
          pMat.color.setHex(0xf4d9a0);
        } else {
          endBlock.position.y = Math.sin(t * 1.9) * 0.13 + 0.14;
          endBlock.rotation.x = Math.sin(t * 0.8) * 0.14;
          endShards.forEach((s, idx) => {
            const a = t * 1.4 + (idx / endShards.length) * Math.PI * 2;
            s.position.set(Math.cos(a) * 1.35, Math.sin(t * 2.4 + idx) * 0.35 + 0.12, Math.sin(a) * 1.35);
            s.rotation.y = t * 2;
          });
          glintLight.color.setHex(0xb56be0);
          pMat.color.setHex(0xd8a6ff);
        }

        particles.rotation.y = t * 0.08;
        renderer.render(scene, camera);
      };
      animate();

      cleanup = () => {
        cancelAnimationFrame(rafId);
        observer?.disconnect();
        window.removeEventListener('resize', onResize);
        container.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        container.removeEventListener('pointermove', onMove);
        scene.traverse(obj => {
          if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach(m => m.dispose());
          else if (mat) mat.dispose();
        });
        goldTex.dispose();
        rawTex.dispose();
        purpleTex.dispose();
        pedestalTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      };
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(initTimer);
      cleanup?.();
    };
  }, [reducedMotion]);

  const activeInfo = INFO[mode];

  return (
    <div className="relative flex flex-col items-center justify-center rounded-3xl border border-[#F4D9A0]/20 bg-[#211912]/88 p-4 shadow-[0_25px_80px_-20px_rgba(200,121,44,0.28)]">
      <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D9A0]">
        <span>3D BoxPvP Currency Showcase</span>
      </div>

      {webglFailed || reducedMotion ? (
        <div className="flex h-[260px] w-full items-center justify-center">
          <span className={`mc-ico lg ${mode === 'compressed' ? 'gold' : mode === 'compact' ? 'raw' : 'purple'}`} />
        </div>
      ) : (
        <div
          ref={mountRef}
          aria-label={`Interactive 3D ${activeInfo.label} showcase — drag to rotate`}
          className="h-[280px] w-full cursor-grab active:cursor-grabbing sm:h-[300px]"
        />
      )}

      <div className="mt-1 text-center">
        <div className="text-sm font-extrabold text-[#FAF3E6]">{activeInfo.label}</div>
        <div className="text-xs font-semibold text-[#F4D9A0]">{activeInfo.rate}</div>
        <p className="mt-0.5 text-[11px] text-[#BCA88E]">{activeInfo.desc}</p>
      </div>

      <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#F4D9A0]/20 bg-[#16110c]/90 p-1">
        {(['compressed', 'compact', 'end'] as const).map(id => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              mode === id
                ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b] shadow-sm'
                : 'text-[#BCA88E] hover:text-[#FAF3E6]'
            }`}
          >
            <span className={`mc-ico !w-3.5 !h-3.5 ${id === 'compressed' ? 'gold' : id === 'compact' ? 'raw' : 'purple'}`} />
            <span>{INFO[id].label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
