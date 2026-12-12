'use client';

import TextBlockAnimation from '@/components/ui/text-block-animation';
import { ArrowDown } from 'lucide-react';

export default function TextBlockAnimationDemo() {
  return <div className="bg-zinc-950 text-zinc-50">
    <section className="min-h-screen flex flex-col items-center justify-center px-6 gap-8">
      <TextBlockAnimation blockColor="#d88ce9" animateOnScroll={false} delay={0.2} duration={0.8}>
        <h1 className="text-5xl md:text-7xl font-black tracking-tighter">BananaSMP<br /><span className="text-fuchsia-300">Trading Hub.</span></h1>
      </TextBlockAnimation>
      <a href="#demo-exchange" className="flex items-center gap-2"><span>Explore the exchange</span><ArrowDown aria-hidden="true" size={20} /></a>
    </section>
    <section id="demo-exchange" className="min-h-[60vh] flex flex-col justify-center px-6 gap-8">
      <TextBlockAnimation blockColor="#9862ca" stagger={0.08}>
        <h2 className="text-3xl font-bold">Find your next rare item.</h2>
        <p>Browse listings, agree on an offer, and complete the exchange in Minecraft.</p>
      </TextBlockAnimation>
    </section>
  </div>;
}
