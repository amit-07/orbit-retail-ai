import { MAX_TEXT_LENGTH, MIN_TEXT_LENGTH } from '@/src/types/ticket';

interface CharacterCounterProps {
  value: string;
  min?: number;
  max?: number;
}

export function CharacterCounter({
  value,
  min = MIN_TEXT_LENGTH,
  max = MAX_TEXT_LENGTH,
}: CharacterCounterProps) {
  const length = value.trim().length;
  const rawLength = value.length;
  const isOver = rawLength > max;
  const isUnder = length > 0 && length < min;

  let tone = 'text-[#6B7280]';
  let hint: string | null = null;

  if (isOver) {
    tone = 'text-[#B91C1C] font-medium';
    hint = `${(rawLength - max).toLocaleString()} over limit`;
  } else if (isUnder) {
    tone = 'text-[#B45309]';
    hint = `${min - length} more needed`;
  }

  return (
    <div className="flex items-center justify-between gap-3 text-xs leading-snug">
      <span className={hint ? tone : 'text-[#6B7280]'}>
        {hint ?? `${min}–${max.toLocaleString()} characters`}
      </span>
      <span className={`font-mono tabular-nums shrink-0 ${tone}`} aria-live="polite">
        {rawLength.toLocaleString()} / {max.toLocaleString()}
      </span>
    </div>
  );
}
