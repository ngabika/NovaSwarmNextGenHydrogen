import React, { useEffect, useState } from 'react';
import { Bot, Brain, Cpu, ListTodo, MessageSquare, Repeat, Shield } from 'lucide-react';
import { MAIN_MENUS, type MainMenuId } from '../featureManifest';
import { useLocale } from '../locales/translations';

export const DEFAULT_BOTTOM_BAR_MENUS: MainMenuId[] = [
  'chat',
  'agents',
  'tasks',
  'memory',
  'automations',
];

export interface BottomNavBarProps {
  activeMainMenu: MainMenuId;
  items?: MainMenuId[];
  visibleOnDesktop?: boolean;
  onSelectMenu: (menuId: MainMenuId) => void;
}

const ICONS: Record<MainMenuId, React.ReactNode> = {
  chat: <MessageSquare className="h-5 w-5" />,
  agents: <Bot className="h-5 w-5" />,
  tasks: <ListTodo className="h-5 w-5" />,
  memory: <Brain className="h-5 w-5" />,
  automations: <Repeat className="h-5 w-5" />,
  providers: <Cpu className="h-5 w-5" />,
  system: <Shield className="h-5 w-5" />,
};

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeMainMenu,
  items = DEFAULT_BOTTOM_BAR_MENUS,
  visibleOnDesktop = false,
  onSelectMenu,
}) => {
  const { tx } = useLocale();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const onResize = () => {
      setKeyboardOpen(vv.height < window.innerHeight * 0.72);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  if (keyboardOpen) return null;

  const displayed = items.slice(0, 5);

  return (
    <nav
      data-testid="bottom-nav-bar"
      aria-label="Alsó gyorsmenü"
      className={`fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)] ${
        visibleOnDesktop ? '' : 'lg:hidden'
      }`}
    >
      <div className="grid grid-cols-5 max-w-2xl mx-auto">
        {displayed.map((id) => {
          const def = MAIN_MENUS.find((m) => m.id === id);
          if (!def) return null;
          const active = activeMainMenu === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`bottom-nav-${id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectMenu(id)}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                active
                  ? 'text-slate-900 dark:text-sky-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {ICONS[id]}
              <span className="truncate max-w-full">{tx(def.labelHu as never)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
