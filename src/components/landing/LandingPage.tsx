import React from 'react';
import { ArchitectureComparison } from './ArchitectureComparison';
import { CapabilitiesGrid } from './CapabilitiesGrid';
import { HeroSection } from './HeroSection';
import { LandingFooter } from './LandingFooter';
import { LandingNavbar } from './LandingNavbar';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0A0A0A] text-neutral-950 dark:text-neutral-100">
      <LandingNavbar />
      <main className="flex-1">
        <HeroSection />
        <CapabilitiesGrid />
        <ArchitectureComparison />
      </main>
      <LandingFooter />
    </div>
  );
};
