import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function ItemPedestal3D({ category }: { category: string }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }

    const w = container.clientWidth || 220;
    const h = container.clientHeight || 200;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 30);
    camera.position.set(0, 0.35, 4.1);

    scene.add(new THREE.AmbientLight(0xfff1c2, 0.85));
    const light = new THREE.PointLight(0xf4d9a0, 22, 14);
    light.position.set(2, 2.5, 2.5);
    scene.add(light);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4d9a0, emissive: new THREE.Color('#7a4312'), metalness: 0.78, roughness: 0.22 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x5b4632, metalness: 0.4, roughness: 0.45 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 1.7), darkMat);
    base.position.y = -0.95;
    scene.add(base);

    const geo = category === 'Rare'
      ? new THREE.OctahedronGeometry(0.85, 0)
      : category === 'Keys'
        ? new THREE.TorusKnotGeometry(0.55, 0.16, 48, 8)
        : new THREE.BoxGeometry(1.15, 1.15, 1.15);
    const mesh = new THREE.Mesh(geo, goldMat);
    scene.add(mesh);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const t = clock.getElapsedTime();
      mesh.rotation.y = t * 0.85;
      mesh.rotation.x = Math.sin(t * 0.7) * 0.25;
      mesh.position.y = 0.12 + Math.sin(t * 1.8) * 0.12;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      geo.dispose();
      base.geometry.dispose();
      goldMat.dispose();
      darkMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [category]);

  return <div ref={mountRef} className="h-[200px] w-full" aria-hidden="true" />;
}
