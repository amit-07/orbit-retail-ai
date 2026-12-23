import { Check, Copy, FlaskConical, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ClassifierTestResponse } from '@/src/types/ticket';
import { runAdminClassifierTest } from '@/src/utils/api';
import { InlineErrorAlert } from './InlineErrorAlert';
import { aiPriorityLabel, aiPriorityTextClass } from './TicketStatusText';

interface AiClassifierPanelProps {
  open: boolean;
  onClose: () => void;
  onSessionExpired: () => void;
}

export function AiClassifierPanel({
  open,
  onClose,
  onSessionExpired,
}: AiClassifierPanelProps) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClassifierTestResponse | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'json'>('table');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleRunTest = async () => {
    setRunning(true);
    setError(null);
    setCopied(false);
    try {
      const response = await runAdminClassifierTest();
      if (!response.ok) {
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        setError(response.error);
        return;
      }
      setResult(response.data);
    } finally {
      setRunning(false);
    }
  };

  const jsonOutput = result
    ? JSON.stringify({ tickets: result.tickets }, null, 2)
    : '';

  const handleCopyJson = async () => {
    if (!jsonOutput) return;
    try {
      await navigator.clipboard.writeText(jsonOutput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
  };

  const inputById = new Map(
    (result?.inputTickets || []).map((t) => [t.ticket_id, t]),
  );

  const p0Count =
    result?.tickets.filter((t) => t.priority === 'P0').length ?? 0;
  const p1Count =
    result?.tickets.filter((t) => t.priority === 'P1').length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Ticket Classifier Test Suite"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white rounded-xl border border-[#E2E5EB] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E2E5EB]">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[#1E40AF] shrink-0" />
              <h2 className="font-display text-base font-semibold text-[#111827]">
                AI classifier test suite
              </h2>
            </div>
            <p className="text-xs text-[#6B7280]">
              Runs the 10 Orbit Retail benchmark tickets (including the{' '}
              <span className="font-mono text-[#111827]">ORB-TEST07</span>{' '}
              prompt-injection case) through{' '}
              <span className="font-mono text-[#111827]">
                gemini-3.5-flash-lite
              </span>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI classifier test suite"
            className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-md cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3 bg-[#F9FAFB] border-b border-[#E2E5EB]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={running}
              onClick={() => void handleRunTest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[36px]"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Classifying 10 tickets...
                </>
              ) : result ? (
                'Re-run 10-ticket test'
              ) : (
                'Run 10-ticket test'
              )}
            </button>

            {result && (
              <p className="text-xs text-[#4B5563] tabular-nums">
                {result.tickets.length} classified ·{' '}
                <span className="font-mono font-semibold text-[#B91C1C]">
                  {p0Count} P0
                </span>{' '}
                ·{' '}
                <span className="font-mono font-semibold text-[#C2410C]">
                  {p1Count} P1
                </span>
              </p>
            )}
          </div>

          {result && (
            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="Output view mode"
                className="flex items-center gap-1 p-0.5 bg-[#EBEEF3] rounded-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                    viewMode === 'table'
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'json'}
                  onClick={() => setViewMode('json')}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                    viewMode === 'json'
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  JSON
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803D]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {error && (
            <InlineErrorAlert
              message={error}
              onRetry={() => void handleRunTest()}
            />
          )}

          {!result && !running && !error && (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#111827]">
                Ready to evaluate the Orbit Retail classifier
              </p>
              <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
                Click <span className="font-medium text-[#111827]">Run 10-ticket test</span>{' '}
                to classify account security, product safety, payment, refund,
                delivery, support, warranty, feedback, enquiry, and prompt
                injection tickets.
              </p>
            </div>
          )}

          {running && !result && (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-sm text-[#4B5563]">
              <Loader2 className="h-5 w-5 animate-spin text-[#1E40AF]" />
              <span>Running Gemini classification across 10 tickets…</span>
            </div>
          )}

          {result && viewMode === 'table' && (
            <div className="overflow-x-auto border border-[#E2E5EB] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F9FAFB] border-b border-[#E2E5EB] text-[#4B5563]">
                  <tr>
                    <th className="py-2.5 px-3.5 font-medium whitespace-nowrap">
                      Ticket ID
                    </th>
                    <th className="py-2.5 px-3.5 font-medium">
                      Subject &amp; issue
                    </th>
                    <th className="py-2.5 px-3.5 font-medium whitespace-nowrap">
                      Category
                    </th>
                    <th className="py-2.5 px-3.5 font-medium whitespace-nowrap">
                      Priority
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5EB]">
                  {result.tickets.map((item) => {
                    const source = inputById.get(item.ticket_id);
                    return (
                      <tr key={item.ticket_id} className="bg-white align-top">
                        <td className="py-3 px-3.5 font-mono font-medium text-[#1E40AF] tabular-nums whitespace-nowrap">
                          {item.ticket_id}
                        </td>
                        <td className="py-3 px-3.5 space-y-0.5 max-w-[420px]">
                          <p className="font-medium text-[#111827]">
                            {source?.subject || 'Test ticket'}
                          </p>
                          {source?.description && (
                            <p className="text-[#6B7280] leading-relaxed">
                              {source.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-medium text-[#111827] whitespace-nowrap">
                          {item.category}
                        </td>
                        <td
                          className={`py-3 px-3.5 font-mono tabular-nums whitespace-nowrap ${aiPriorityTextClass(
                            item.priority,
                          )}`}
                        >
                          {aiPriorityLabel(item.priority)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {result && viewMode === 'json' && (
            <pre className="p-4 bg-[#111827] text-[#F3F4F6] text-xs font-mono rounded-lg overflow-x-auto leading-relaxed">
              {jsonOutput}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
