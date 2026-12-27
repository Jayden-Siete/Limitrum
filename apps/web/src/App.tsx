import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { ArrowLeft, Download } from 'lucide-react';
import { useHashScroll } from './hooks/useHashScroll';
import { useSeo } from './hooks/useSeo';
import { ThemeProvider } from './hooks/useTheme';
import Navigation from './sections/Navigation';
import HeroSection from './sections/HeroSection';
import SolutionSection from './sections/SolutionSection';
import IntegrationsSection from './sections/IntegrationsSection';
import DocumentationSection from './sections/DocumentationSection';
import DemoSection from './sections/DemoSection';
import GuardsSection from './sections/GuardsSection';
import PricingSection from './sections/PricingSection';
import Footer from './sections/Footer';
import ResearchPage from './sections/ResearchPage';
import NotFound from './sections/NotFound';

function Landing() {
  useSeo({
    title: 'Limitrum - Policy Kernel for Autonomous AI Agents',
    description: 'Check tool calls against budgets, allowed domains and approval rules before your agent acts.',
    path: '/',
  });
  const { hash } = useLocation();
  if (hash === '#demo') return <Navigate replace to="/lab" />;

  return (
    <main>
      <HeroSection />
      <SolutionSection />
      <GuardsSection />
      <IntegrationsSection />
      <DocumentationSection />
      <PricingSection />
    </main>
  );
}

function Lab() {
  useSeo({
    title: 'Labs · Interactive policy demo | Limitrum',
    description: 'Try the Limitrum policy evaluator in your browser. Test a payment proposal and export the matched rule and verdict.',
    path: '/lab',
  });

  return (
    <main className="shell max-w-5xl py-8 md:py-14">
      <div className="flex flex-wrap justify-between gap-3 text-sm mb-8">
        <Link to="/" className="inline-flex items-center gap-2 hover:underline">
          <ArrowLeft size={16} /> Back to home
        </Link>
        <a href="/limitrum-lab.html" download className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">
          <Download size={16} /> Download offline lab
        </a>
      </div>
      <DemoSection />
    </main>
  );
}

function App() {
  useHashScroll();
  return (
    <ThemeProvider>
      <Navigation />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/lab" element={<Lab />} />
        <Route path="/labs" element={<Navigate replace to="/lab" />} />
        <Route path="/research" element={<ResearchPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </ThemeProvider>
  );
}

export default App;
