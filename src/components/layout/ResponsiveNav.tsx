import React from 'react';
import { ActiveTab } from '../../domain/types';
import { CalendarDays, Clock, Contact, LayoutGrid, Mail } from 'lucide-react';

interface ResponsiveNavProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  pendingRequestsCount: number;
  isManagerMode: boolean;
}

export const ResponsiveNav: React.FC<ResponsiveNavProps> = ({
  activeTab,
  onChangeTab,
  pendingRequestsCount,
  isManagerMode,
}) => {
  const tabs: Array<{
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: React.ElementType;
    badge?: number;
  }> = [
    {
      id: 'today',
      label: 'Oggi in Sede',
      mobileLabel: 'Oggi',
      icon: Clock,
    },
    ...(!isManagerMode
      ? [
          {
            id: 'my-shifts' as ActiveTab,
            label: 'I Miei Turni',
            mobileLabel: 'Turni',
            icon: CalendarDays,
          },
        ]
      : []),
    {
      id: 'planner',
      label: isManagerMode ? 'Tabellone Pianificatore' : 'Settimana Completa',
      mobileLabel: 'Tabellone',
      icon: LayoutGrid,
    },
    {
      id: 'requests',
      label: 'Richieste & Ferie',
      mobileLabel: 'Richieste',
      icon: Mail,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined,
    },
    ...(isManagerMode
      ? [
          {
            id: 'personnel' as ActiveTab,
            label: 'Personale & Competenze',
            mobileLabel: 'Personale',
            icon: Contact,
          },
        ]
      : []),
  ];

  return (
    <>
      {/* --- DESKTOP / TABLET TOP TAB BAR --- */}
      <nav className="hidden md:flex items-center justify-between border-b border-nicora-sage-border bg-nicora-card/95 backdrop-blur-sm px-6 py-2 shadow-clean sticky top-[57px] z-20">
        <div className="flex items-center gap-1.5 max-w-7xl mx-auto w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              tab.id === 'personnel'
                ? activeTab === 'personnel' || activeTab === 'skills' || activeTab === 'staff'
                : activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-nicora-teal-dark text-white shadow-sm'
                    : 'text-nicora-muted hover:text-nicora-title hover:bg-nicora-sage-light'
                }`}
              >
                <Icon size={15} className={isActive ? 'text-nicora-orange-light' : 'text-nicora-muted'} />
                <span>{tab.label}</span>

                {Boolean(tab.badge && tab.badge > 0) && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ml-1 ${
                      isActive ? 'bg-nicora-orange text-white' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* --- MOBILE FLOATING BOTTOM DOCK (iPhone-first + Android) --- */}
      <nav
        aria-label="Navigazione principale"
        className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] left-4 right-4 z-40 pointer-events-none flex justify-center"
      >
        <div className="pointer-events-auto w-full max-w-[396px] h-16 rounded-full bg-nicora-teal-dark/95 backdrop-blur-xl border border-white/15 shadow-dock px-1.5 flex items-center">
          <div className="grid grid-flow-col auto-cols-fr items-center w-full gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive =
                tab.id === 'personnel'
                  ? activeTab === 'personnel' || activeTab === 'skills' || activeTab === 'staff'
                  : activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative min-h-[48px] h-12 rounded-full flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-150 active:scale-95 touch-manipulation cursor-pointer ${
                    isActive
                      ? 'bg-nicora-orange text-white shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon size={19} strokeWidth={isActive ? 2.3 : 1.8} />
                    {Boolean(tab.badge && tab.badge > 0) && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border ${
                          isActive
                            ? 'bg-white text-nicora-orange border-nicora-orange'
                            : 'bg-rose-500 text-white border-nicora-teal-dark'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold tracking-tight leading-none truncate max-w-full">
                    {tab.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
};
