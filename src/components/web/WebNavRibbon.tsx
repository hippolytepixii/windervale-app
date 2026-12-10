import React from 'react';
import { Compass, Users, FolderKanban, User, Search, Settings as SettingsIcon, LogOut } from 'lucide-react';
import { MobileTab } from '../mobile/MobileNav';

interface WebNavRibbonProps {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  pendingConnectionsCount?: number;
  onOpenSearch?: () => void;
  onOpenSettings?: () => void;
  onLogout?: () => void;
  showBrandLogo?: boolean;
}

export const WebNavRibbon: React.FC<WebNavRibbonProps> = ({
  activeTab,
  onSelectTab,
  pendingConnectionsCount = 0,
  onOpenSearch,
  onOpenSettings,
  onLogout,
  showBrandLogo = false,
}) => {
  const tabs: { id: MobileTab; num: string; label: string; icon: React.ReactNode }[] = [
    {
      id: 'map',
      num: '01',
      label: 'Human Map',
      icon: <Compass className="w-3.5 h-3.5 stroke-[1.75]" />,
    },
    {
      id: 'connections',
      num: '02',
      label: 'Network',
      icon: <Users className="w-3.5 h-3.5 stroke-[1.75]" />,
    },
    {
      id: 'workspace',
      num: '03',
      label: 'Workspace',
      icon: <FolderKanban className="w-3.5 h-3.5 stroke-[1.75]" />,
    },
    {
      id: 'profile',
      num: '04',
      label: 'Profile',
      icon: <User className="w-3.5 h-3.5 stroke-[1.75]" />,
    },
  ];

  return (
    <nav className="w-full bg-white border-b border-black/15 select-none sticky top-0 z-40">
      <div
        className={`${
          showBrandLogo
            ? 'w-full px-4 sm:px-6 flex items-center justify-between gap-4 h-14'
            : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 h-13'
        }`}
      >
        {/* Left: Clean Editorial Brand Wordmark + Borderless Hairline Tabs */}
        <div className="flex items-center gap-6 sm:gap-8 h-full min-w-0">
          {showBrandLogo && (
            <button
              type="button"
              onClick={() => onSelectTab('map')}
              className="flex items-baseline gap-2.5 cursor-pointer select-none group shrink-0 pr-5 border-r border-black/12 focus:outline-none"
              title="Windervale : Studio Operating Environment"
            >
              <span className="font-brand text-3xl text-black tracking-normal leading-none lowercase group-hover:text-[#722F37] transition-colors">
                windervale
              </span>
              <span className="hidden lg:inline font-mono text-[9px] tracking-[0.2em] uppercase text-black/45">
                Atelier
              </span>
            </button>
          )}

          {/* Primary 4 Quiet Editorial Tabs (No Boxes — Clean Underline Indicator) */}
          <div className="flex items-center gap-1 sm:gap-2 h-full overflow-x-auto">
            {tabs.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => onSelectTab(t.id)}
                  className={`relative h-full flex items-center gap-2 px-3 sm:px-4 transition-colors focus:outline-none cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-black'
                      : 'text-black/55 hover:text-black'
                  }`}
                >
                  <span className="font-mono text-[10px] text-black/35 tracking-wider">
                    {t.num}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className={isActive ? 'text-black' : 'text-black/45'}>
                      {t.icon}
                    </span>
                    <span className={`font-mono text-xs tracking-[0.06em] uppercase ${isActive ? 'font-bold text-black' : 'font-medium'}`}>
                      {t.label}
                    </span>
                  </span>

                  {t.id === 'connections' && pendingConnectionsCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 bg-[#722F37] text-white rounded-full font-mono text-[9px] font-bold leading-none">
                      {pendingConnectionsCount}
                    </span>
                  )}

                  {/* Crisp Active Bottom Hairline */}
                  {isActive && (
                    <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-black" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Quiet Unboxed Utility Links */}
        <div className="hidden sm:flex items-center gap-1 shrink-0">
          {onOpenSearch && (
            <button
              onClick={onOpenSearch}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-black/65 hover:text-black hover:bg-black/5 rounded-sm font-mono text-[11px] uppercase tracking-wider transition-colors cursor-pointer"
              title="Search (⌘K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="text-[9px] text-black/45 px-1 border border-black/15 rounded-xs hidden xl:inline">
                ⌘K
              </kbd>
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="px-2.5 py-1.5 text-black/65 hover:text-black hover:bg-black/5 rounded-sm transition-colors cursor-pointer flex items-center gap-1.5"
              title="Settings & Legal"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline font-mono text-[11px] uppercase tracking-wider">
                Settings
              </span>
            </button>
          )}

          {onLogout && (
            <button
              onClick={onLogout}
              className="px-2.5 py-1.5 text-black/55 hover:text-[#722F37] hover:bg-[#722F37]/5 rounded-sm transition-colors cursor-pointer flex items-center gap-1.5"
              title="Disconnect Session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline font-mono text-[11px] uppercase tracking-wider">
                Exit
              </span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
};
