import { AlertCircle, RotateCcw } from 'lucide-react';

interface InlineErrorAlertProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function InlineErrorAlert({
  message,
  onRetry,
  retryLabel = 'Try again',
}: InlineErrorAlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C1C]" />
        <p className="font-medium leading-snug">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-3.5 py-1.5 text-xs font-medium text-[#991B1B] bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}
