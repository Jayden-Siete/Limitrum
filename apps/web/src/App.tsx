import { useEffect, useRef } from 'react';
import { Routes, Route } from 'react-router';
import Lenis from 'lenis';
import { useHashScroll } from './hooks/useHashScroll';
import { ThemeProvider } from './hooks/useTheme';
import ParticleBackground from './sections/ParticleBackground';
import Navigation from './sections/Navigation';
import HeroSection from './sections/HeroSection';
import ProblemSection from './sections/ProblemSection';
import SolutionSection from './sections/SolutionSection';
import IntegrationsSection from './sections/IntegrationsSection';
import DocumentationSection from './sections/DocumentationSection';
import DemoSection from './sections/DemoSection';
import GuardsSection from './sections/GuardsSection';
import PricingSection from './sections/PricingSection';
import CTASection from './sections/CTASection';
import Footer from './sections/Footer';
import ResearchPage from './sections/ResearchPage';

function Landing() {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });
    lenisRef.current = lenis;

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useHashScroll((id) => {
    const element = document.getElementById(id);
    if (!element) return;

    const lenis = lenisRef.current;
    if (lenis) {
      try {
        lenis.scrollTo(element, { offset: -96, duration: 1.2 });
        return;
      } catch {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  return (
    <>
      <ParticleBackground />
      <Navigation />
      <main className="relative z-10">
        <HeroSection />
        <ProblemSection />
        <SolutionSection />
        <IntegrationsSection />
        <DocumentationSection />
        <DemoSection />
        <GuardsSection />
        <PricingSection />
        <CTASection />
      </main>
      <Footer />
    </>
  );
}

function App() {
  return (
    <ThemeProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/research" element={<ResearchPage />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </ThemeProvider>
  );
}

export default App;
