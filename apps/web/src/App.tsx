import { useEffect } from 'react';
import { Routes, Route } from 'react-router';
import Lenis from 'lenis';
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
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    return () => lenis.destroy();
  }, []);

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
