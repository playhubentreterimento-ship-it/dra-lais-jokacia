import React, { useEffect } from 'react';
import Lenis from 'lenis';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Marquee } from './components/Marquee';
import { About } from './components/About';
import { Services } from './components/Services';
import { HowItWorks } from './components/HowItWorks';
import { OnlineConsult } from './components/OnlineConsult';
import { Content } from './components/Content';
import { Recognize } from './components/Recognize';
import { FAQ } from './components/FAQ';
import { FinalCTA } from './components/FinalCTA';
import { Footer } from './components/Footer';
import { SectionDivider } from './components/SectionDivider';
import { WhatsAppFloat } from './components/WhatsAppFloat';
import { CustomCursor } from './components/CustomCursor';

export const App: React.FC = () => {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReducedMotion) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="min-h-screen bg-noir text-ink-light selection:bg-gold/30 selection:text-ink-light">
      <CustomCursor />
      <Navbar />

      <main>
        <Hero />
        <Marquee />

        {/* Smooth editorial gradient + drawn gold line from Dark -> Cream */}
        <SectionDivider from="dark" to="cream" />
        <About />

        {/* Smooth editorial gradient + drawn gold line from Cream -> Dark */}
        <SectionDivider from="cream" to="dark" />
        <Services />
        <HowItWorks />
        <OnlineConsult />

        {/* Smooth editorial gradient + drawn gold line from Dark -> Cream */}
        <SectionDivider from="dark" to="cream" />
        <Content />

        {/* Smooth editorial gradient + drawn gold line from Cream -> Dark */}
        <SectionDivider from="cream" to="dark" />
        <Recognize />
        <FAQ />
        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloat />
    </div>
  );
};

export default App;
