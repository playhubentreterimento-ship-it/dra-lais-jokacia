// ============================================================================
// Componentes Primitivos shadcn/ui customizados para os dois temas do sistema:
// 1. Público Editorial Dark Noir (#0B0A09 + #D4B98A)
// 2. Painel Clínico Creme (#F6EFE6 + superfícies brancas + modo escuro opcional)
// ============================================================================

import React, { createContext, useCallback, useContext, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

// ----------------------------------------------------------------------------
// BUTTON
// ----------------------------------------------------------------------------
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'gold' | 'panel-primary' | 'panel-outline' | 'ghost' | 'danger' | 'subtle-rose';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'panel-primary', size = 'md', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      gold: 'bg-gold-shimmer text-noir font-semibold uppercase tracking-cta border border-gold-light/40 shadow-gold-glow hover:shadow-gold-glow-strong rounded-full',
      'panel-primary':
        'bg-[#1C1816] text-[#F6EFE6] dark:bg-gold dark:text-noir hover:bg-[#2B2522] dark:hover:bg-gold-light font-medium rounded-xl shadow-sm',
      'panel-outline':
        'border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#181512] text-[#1C1816] dark:text-[#F5EFE6] hover:bg-[#EFE6DA]/60 dark:hover:bg-gold/10 font-medium rounded-xl',
      ghost:
        'bg-transparent text-[#6B5F55] dark:text-[#B8AE9F] hover:text-[#1C1816] dark:hover:text-[#F5EFE6] hover:bg-black/5 dark:hover:bg-white/5 rounded-xl',
      danger:
        'bg-[#9E3B3B] text-white hover:bg-[#842F2F] font-medium rounded-xl shadow-sm',
      'subtle-rose':
        'bg-[#E9CFC6]/55 text-[#1C1816] border border-[#D9B6AA] hover:bg-[#E9CFC6]/85 font-medium rounded-xl',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3.5 text-xs gap-1.5',
      md: 'h-10 px-4 text-sm gap-2',
      lg: 'h-12 px-6 text-sm gap-2.5',
      icon: 'h-9 w-9 p-0 justify-center',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center transition-all duration-150 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none select-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

// ----------------------------------------------------------------------------
// BADGE
// ----------------------------------------------------------------------------
export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'gold' | 'emerald' | 'amber' | 'rose' | 'neutral' | 'blue';
  className?: string;
}> = ({ children, tone = 'neutral', className }) => {
  const tones = {
    gold: 'bg-[#D4B98A]/20 text-[#7C5E2B] dark:text-gold-light border-[#D4B98A]/45',
    emerald: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
    rose: 'bg-[#E9CFC6]/60 text-[#6F3A30] dark:bg-rose-500/20 dark:text-rose-200 border-[#D9B6AA] dark:border-rose-400/30',
    blue: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30',
    neutral: 'bg-black/5 dark:bg-white/10 text-[#6B5F55] dark:text-[#B8AE9F] border-black/10 dark:border-white/10',
  }[tone];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        tones,
        className
      )}
    >
      {children}
    </span>
  );
};

// ----------------------------------------------------------------------------
// SWITCH (Radix UI)
// ----------------------------------------------------------------------------
export const Switch: React.FC<{
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}> = ({ checked, onCheckedChange, disabled, id, ariaLabel }) => (
  <SwitchPrimitive.Root
    id={id}
    aria-label={ariaLabel}
    checked={checked}
    onCheckedChange={onCheckedChange}
    disabled={disabled}
    className={cn(
      'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45',
      checked ? 'bg-[#A88B5A] dark:bg-gold' : 'bg-[#D6CBC0] dark:bg-white/20'
    )}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        'pointer-events-none block h-5 w-5 rounded-full bg-white dark:bg-noir shadow-md ring-0 transition-transform',
        checked ? 'translate-x-5' : 'translate-x-0'
      )}
    />
  </SwitchPrimitive.Root>
);

// ----------------------------------------------------------------------------
// DIALOG / MODAL (Radix UI)
// ----------------------------------------------------------------------------
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;

export const DialogContent: React.FC<{
  children: React.ReactNode;
  title: string;
  description?: string;
  className?: string;
  theme?: 'panel' | 'dark';
}> = ({ children, title, description, className, theme = 'panel' }) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm animate-in fade-in duration-150" />
    <DialogPrimitive.Content
      className={cn(
        'fixed left-1/2 top-1/2 z-[85] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl focus:outline-none',
        theme === 'dark'
          ? 'bg-noir-elevated border border-gold/25 text-ink-light'
          : 'bg-white dark:bg-[#171412] border border-[#E2D7C8] dark:border-gold/20 text-[#1C1816] dark:text-[#F5EFE6]',
        className
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-black/10 dark:border-white/10 pb-3.5">
        <div>
          <DialogPrimitive.Title className="font-serif text-2xl font-medium leading-tight">
            {title}
          </DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description className="mt-1 text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
              {description}
            </DialogPrimitive.Description>
          )}
        </div>
        <DialogPrimitive.Close
          aria-label="Fechar janela"
          className="rounded-lg p-1.5 opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </div>
      <div className="mt-4">{children}</div>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);

// ----------------------------------------------------------------------------
// TABS (Radix UI)
// ----------------------------------------------------------------------------
export const Tabs = TabsPrimitive.Root;
export const TabsList: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <TabsPrimitive.List
    className={cn(
      'inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#EAE0D3] dark:bg-[#1E1A17] p-1',
      className
    )}
  >
    {children}
  </TabsPrimitive.List>
);

export const TabsTrigger: React.FC<{
  value: string;
  children: React.ReactNode;
  className?: string;
}> = ({ value, children, className }) => (
  <TabsPrimitive.Trigger
    value={value}
    className={cn(
      'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-[#2A241F] data-[state=active]:text-[#1C1816] dark:data-[state=active]:text-gold-light data-[state=active]:shadow-sm text-[#6B5F55] dark:text-[#B8AE9F]',
      className
    )}
  >
    {children}
  </TabsPrimitive.Trigger>
);

export const TabsContent = TabsPrimitive.Content;

// ----------------------------------------------------------------------------
// SKELETON & EMPTY STATE
// ----------------------------------------------------------------------------
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    className={cn(
      'animate-pulse rounded-xl bg-[#E5DACB]/70 dark:bg-white/10',
      className
    )}
  />
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  dark?: boolean;
}> = ({ icon, title, description, action, dark }) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center',
      dark
        ? 'border-gold/20 bg-noir-elevated/50 text-ink-light'
        : 'border-[#D9CCBC] dark:border-gold/20 bg-[#FAF6F0] dark:bg-[#161311] text-[#1C1816] dark:text-[#F5EFE6]'
    )}
  >
    {icon && (
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 text-[#A88B5A] dark:text-gold-light">
        {icon}
      </div>
    )}
    <h3 className="font-serif text-xl font-medium">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[#6B5F55] dark:text-[#B8AE9F]">
      {description}
    </p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

// ----------------------------------------------------------------------------
// SISTEMA DE TOASTS (Feedback visual de cada ação em Português)
// ----------------------------------------------------------------------------
interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'error' | 'info';
}

interface ToastContextValue {
  toast: (t: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => undefined,
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Math.random().toString(36).slice(2, 9);
    setItems((prev) => [...prev, { ...t, id }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border p-4 shadow-xl backdrop-blur-md transition-all',
              item.variant === 'error'
                ? 'border-red-400/40 bg-[#261212]/95 text-red-100'
                : 'border-gold/35 bg-[#171411]/95 text-[#F5EFE6]'
            )}
          >
            {item.variant === 'error' ? (
              <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            ) : item.variant === 'info' ? (
              <Info className="h-5 w-5 text-gold shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-snug">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-xs text-[#C7BEB0] leading-relaxed">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              className="opacity-60 hover:opacity-100"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
