import { Sparkles } from 'lucide-react';

interface TryOnButtonProps {
  enabled: boolean;
  onClick: () => void;
}

export function TryOnButton({ enabled, onClick }: TryOnButtonProps) {
  if (!enabled) {
    return (
      <button
        type="button"
        disabled
        title="Virtual try-on is not available for this item"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-100 px-5 py-3 text-sm font-medium text-stone-400 cursor-not-allowed"
      >
        <Sparkles className="h-4 w-4" />
        Try On Unavailable for This Item
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-900 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition hover:bg-stone-100"
    >
      <Sparkles className="h-4 w-4" />
      Try It On Yourself
    </button>
  );
}
