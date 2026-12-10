import React from 'react';
import { MobileInstallTopBanner } from '../common/InstallAppModal';

interface MobileAppShellProps {
  children: React.ReactNode;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-[#faf7f2] flex justify-center film-grain">
      <main className="wv-quiet-editorial w-full min-h-screen max-w-md bg-white border-x border-black/10 text-black relative flex flex-col overflow-x-hidden">
        <MobileInstallTopBanner />
        <div className="flex-1 flex flex-col overflow-y-auto pb-16 relative">
          {children}
        </div>
      </main>
    </div>
  );
};
