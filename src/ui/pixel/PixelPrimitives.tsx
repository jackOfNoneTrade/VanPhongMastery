import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';
import { PixelIcon, type PixelIconName } from './PixelIcon';

export interface PixelButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  children: ReactNode;
}

/**
 * Crisp retro-OS PixelButton:
 * - primary: Blue Raspberry (#006EE9) fill + Paper (#FAF8F5) text
 * - secondary: Paper (#FAF8F5) fill + Night Skies (#000181) border & text
 * - danger: Error (#E5174F) fill + Paper (#FAF8F5) text
 * Strictly zero border-radius, zero glow, zero arrows, normal-case pixel label.
 */
export function PixelButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: PixelButtonProps) {
  const variantClasses =
    variant === 'danger'
      ? 'bg-[#E5174F] text-[#FAF8F5] border-[#000181] hover:bg-[#000181] hover:text-[#FAF8F5]'
      : variant === 'secondary'
        ? 'bg-[#FAF8F5] text-[#000181] border-[#000181] hover:bg-[#D0FFA4] hover:text-[#000181]'
        : 'bg-[#006EE9] text-[#FAF8F5] border-[#000181] hover:bg-[#000181] hover:text-[#FAF8F5]';

  const sizeClasses =
    size === 'sm' ? 'px-3 py-1.5 text-sm gap-1.5' : 'px-4 py-2 text-base gap-2';

  return (
    <button
      type="button"
      {...props}
      className={`font-pixel inline-flex items-center justify-center border-2 font-semibold shadow-[3px_3px_0_#000181] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${variantClasses} ${sizeClasses} ${className}`.trim()}
    >
      {children}
    </button>
  );
}

export interface PixelTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: PixelIconName;
}

export function PixelTabs<T extends string>({
  tabs,
  activeId,
  onSelect,
  ariaLabel = 'Chuyển tab',
}: {
  tabs: readonly PixelTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1 border-2 border-[#000181] bg-[#FAF8F5] p-1"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(tab.id)}
            className={`font-pixel inline-flex items-center gap-1.5 border-2 px-3 py-1 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'border-[#000181] bg-[#006EE9] text-[#FAF8F5]'
                : 'border-transparent bg-[#FAF8F5] text-[#000181] hover:border-[#000181] hover:bg-[#D0FFA4]'
            }`}
          >
            {tab.icon && <PixelIcon name={tab.icon} size={16} />}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PixelModal({
  open,
  title,
  accent = 'blue',
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  accent?: 'blue' | 'violet' | 'lime' | 'error';
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) {
    return null;
  }

  const barClasses =
    accent === 'lime'
      ? 'bg-[#D0FFA4] text-[#000181]'
      : accent === 'violet'
        ? 'bg-[#E8A0FF] text-[#000181]'
        : accent === 'error'
          ? 'bg-[#E5174F] text-[#FAF8F5]'
          : 'bg-[#006EE9] text-[#FAF8F5]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#000181]/60 p-4"
    >
      <div className="w-full max-w-lg border-4 border-[#000181] bg-[#FAF8F5] shadow-[6px_6px_0_#000181]">
        {/* Retro OS dialog title bar */}
        <div
          className={`flex items-center justify-between gap-3 border-b-2 border-[#000181] px-3 py-2 ${barClasses}`}
        >
          <h2 className="font-pixel text-base font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-7 w-7 items-center justify-center border-2 border-[#000181] bg-[#FAF8F5] text-[#000181] hover:bg-[#E5174F] hover:text-[#FAF8F5] cursor-pointer"
          >
            <PixelIcon name="x" size={16} />
          </button>
        </div>
        <div className="p-5 text-base text-[#000181]">{children}</div>
      </div>
    </div>
  );
}

export function PixelInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full border-2 border-[#000181] bg-[#FAF8F5] px-3 py-2 text-base text-[#000181] placeholder:text-[#000181]/55 focus:bg-[#FAF8F5] focus:outline-none disabled:opacity-50 ${className}`.trim()}
    />
  );
}

export function PixelTextarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full border-2 border-[#000181] bg-[#FAF8F5] px-3.5 py-2.5 text-base leading-relaxed text-[#000181] placeholder:text-[#000181]/55 focus:bg-[#FAF8F5] focus:outline-none disabled:opacity-50 ${className}`.trim()}
    />
  );
}

/**
 * Segmented square-cell pixel progress bar (Powdered Lime cells on Night Skies track).
 */
export function PixelProgressBar({
  value,
  max = 100,
  segments = 10,
  label,
  compact = false,
}: {
  value: number;
  max?: number;
  segments?: number;
  label?: string;
  compact?: boolean;
}) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const filled = Math.round(ratio * segments);
  const percent = Math.round(ratio * 100);

  return (
    <div
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? 'Tiến độ'}
      className="flex items-center gap-2"
    >
      <div
        className={`flex flex-1 gap-[3px] border-2 border-[#000181] bg-[#000181] ${
          compact ? 'p-[2px]' : 'p-1'
        }`}
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            className={`${compact ? 'h-2' : 'h-3'} flex-1 ${
              i < filled ? 'bg-[#D0FFA4]' : 'bg-[#FAF8F5]/20'
            }`}
          />
        ))}
      </div>
      <span
        className={`font-pixel font-semibold tabular-nums ${
          compact ? 'text-xs' : 'text-sm w-11 text-right'
        }`}
      >
        {percent}%
      </span>
    </div>
  );
}

export function PixelBadge({
  children,
  tone = 'lime',
  className = '',
}: {
  children: ReactNode;
  tone?: 'lime' | 'blue' | 'violet' | 'night' | 'error' | 'paper' | 'sunny';
  className?: string;
}) {
  const styles =
    tone === 'blue'
      ? 'bg-[#006EE9] text-[#FAF8F5] border-[#000181]'
      : tone === 'violet'
        ? 'bg-[#E8A0FF] text-[#000181] border-[#000181]'
        : tone === 'night'
          ? 'bg-[#000181] text-[#FAF8F5] border-[#000181]'
          : tone === 'error'
            ? 'bg-[#E5174F] text-[#FAF8F5] border-[#000181]'
            : tone === 'sunny'
              ? 'bg-[#83E7FF] text-[#000181] border-[#000181]'
              : tone === 'paper'
                ? 'bg-[#FAF8F5] text-[#000181] border-[#000181]'
                : 'bg-[#D0FFA4] text-[#000181] border-[#000181]';

  return (
    <span
      className={`font-pixel inline-flex items-center gap-1 border-2 px-2 py-0.5 text-xs font-bold whitespace-nowrap ${styles} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export function PixelToast({
  message,
  tone = 'lime',
  onDismiss,
}: {
  message: string | null;
  tone?: 'lime' | 'blue' | 'error';
  onDismiss?: () => void;
}) {
  if (!message) {
    return null;
  }

  const toneClasses =
    tone === 'error'
      ? 'bg-[#E5174F] text-[#FAF8F5]'
      : tone === 'blue'
        ? 'bg-[#006EE9] text-[#FAF8F5]'
        : 'bg-[#D0FFA4] text-[#000181]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-16 right-5 z-50 flex items-center gap-3 border-2 border-[#000181] px-4 py-2.5 shadow-[4px_4px_0_#000181] ${toneClasses}`}
    >
      <span className="font-pixel text-sm font-bold">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="inline-flex h-6 w-6 items-center justify-center border border-[#000181] bg-[#FAF8F5] text-[#000181] cursor-pointer"
        >
          <PixelIcon name="x" size={16} />
        </button>
      )}
    </div>
  );
}
