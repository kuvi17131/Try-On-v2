import { Sparkles } from 'lucide-react';

interface TryOnButtonProps {
  enabled: boolean;
  unavailableReason?: string;
  label?: string;
  accentColor?: string;
  onClick: () => void;
}

export function TryOnButton({
  enabled,
  unavailableReason,
  label = 'Try It On Yourself',
  accentColor,
  onClick,
}: TryOnButtonProps) {
  if (!enabled) {
    return (
      <button
        type="button"
        disabled
        title={unavailableReason || 'Virtual try-on is not available for this item'}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-100 px-5 py-3 text-sm font-medium text-stone-400 cursor-not-allowed"
      >
        <Sparkles className="h-4 w-4" />
        {unavailableReason || 'Try On Unavailable for This Item'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      style={accentColor ? { borderColor: accentColor, color: accentColor } : undefined}
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-900 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition hover:bg-stone-100"
    >
      <Sparkles className="h-4 w-4" />
      {label}
    </button>
  );
}
