import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Maximize2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  MAX_TEXT_LENGTH,
  MIN_TEXT_LENGTH,
  type Ticket,
  type TicketClassification,
  type TicketStatus,
} from '@/src/types/ticket';
import type { ApiResult } from '@/src/utils/api';
import { formatFullDateTime, getTicketSubject } from '@/src/utils/format';
import { CharacterCounter } from './CharacterCounter';
import { InlineErrorAlert } from './InlineErrorAlert';
import {
  AiClassificationText,
  StatusProgression,
  TicketPriorityText,
  TicketStatusText,
} from './TicketStatusText';

interface TicketConversationProps {
  ticket: Ticket;
  role: 'customer' | 'agent';
  classification?: TicketClassification;
  classifying?: boolean;
  onClassifyTicket?: (ticketId: string) => void;
  onBack?: () => void;
  backLabel?: string;
  onSendMessage: (
    ticketId: string,
    text: string,
  ) => Promise<ApiResult<{ ticket: Ticket }>>;
  onChangeStatus?: (
    ticketId: string,
    status: TicketStatus,
  ) => Promise<ApiResult<{ ticket: Ticket }>>;
}

export function TicketConversation({
  ticket,
  role,
  classification,
  classifying = false,
  onClassifyTicket,
  onBack,
  backLabel = 'Back',
  onSendMessage,
  onChangeStatus,
}: TicketConversationProps) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingStatusRetry, setPendingStatusRetry] = useState<TicketStatus | null>(
    null,
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setReplyText('');
    setValidationError(null);
    setSaveError(null);
    setStatusNotice(null);
    setPendingStatusRetry(null);
    setLightboxOpen(false);
  }, [ticket.id]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const submitReply = async () => {
    setValidationError(null);
    setSaveError(null);
    setPendingStatusRetry(null);
    setStatusNotice(null);

    const trimmed = replyText.trim();
    if (trimmed.length < MIN_TEXT_LENGTH) {
      setValidationError(
        `Please enter at least ${MIN_TEXT_LENGTH} characters before sending.`,
      );
      return;
    }
    if (replyText.length > MAX_TEXT_LENGTH) {
      setValidationError(
        `Replies must be ${MAX_TEXT_LENGTH.toLocaleString()} characters or fewer.`,
      );
      return;
    }

    const previousStatus = ticket.status;
    setSending(true);
    try {
      const result = await onSendMessage(ticket.id, replyText);
      if (!result.ok) {
        setSaveError(result.error);
        return;
      }

      setReplyText('');
      if (role === 'agent') {
        setStatusNotice('Reply sent. Ticket status updated to In progress.');
      } else if (previousStatus === 'Resolved') {
        setStatusNotice('Follow-up added. This ticket has been reopened.');
      } else {
        setStatusNotice('Follow-up sent to Orbit Retail support.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitReply();
  };

  const triggerStatusChange = async (nextStatus: TicketStatus) => {
    if (!onChangeStatus) return;
    setSaveError(null);
    setPendingStatusRetry(null);
    setStatusNotice(null);

    setUpdatingStatus(true);
    try {
      const result = await onChangeStatus(ticket.id, nextStatus);
      if (!result.ok) {
        setSaveError(result.error);
        setPendingStatusRetry(nextStatus);
        return;
      }

      setStatusNotice(
        nextStatus === 'Resolved'
          ? 'Ticket marked as Resolved.'
          : 'Ticket reopened and returned to the Open queue.',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRetry = () => {
    if (pendingStatusRetry) {
      void triggerStatusChange(pendingStatusRetry);
    } else {
      void submitReply();
    }
  };

  const subject = getTicketSubject(ticket, 84);

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="border-b border-[#E2E5EB] px-5 sm:px-6 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer min-h-[36px] shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{backLabel}</span>
              </button>
            )}
            <span className="font-mono text-sm font-medium text-[#1E40AF] tabular-nums shrink-0">
              {ticket.id}
            </span>
          </div>

          {role === 'agent' && onChangeStatus && (
            <div className="flex items-center gap-2 shrink-0">
              {ticket.status !== 'Resolved' ? (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void triggerStatusChange('Resolved')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#15803D] bg-white border border-[#86EFAC] rounded-md hover:bg-[#F0FDF4] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[38px]"
                >
                  {updatingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Resolve ticket
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void triggerStatusChange('Open')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[38px]"
                >
                  {updatingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Reopen ticket
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-semibold text-[#111827] leading-snug text-balance">
            {subject}
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B7280]">
            <TicketStatusText status={ticket.status} />
            <span aria-hidden="true">·</span>
            <span>{ticket.type}</span>
            <span aria-hidden="true">·</span>
            <TicketPriorityText priority={ticket.priority} />
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Created {formatFullDateTime(ticket.createdAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <p className="text-[#4B5563]">
            <span className="font-medium text-[#111827]">{ticket.name}</span>
            <span className="mx-1.5 text-[#CBD1DC]">·</span>
            <span>{ticket.email}</span>
          </p>
          <StatusProgression status={ticket.status} />
        </div>

        {role === 'agent' && (classification || onClassifyTicket) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F5] text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-[#6B7280] font-medium whitespace-nowrap">
                <Sparkles className="h-3.5 w-3.5 text-[#1E40AF]" />
                AI triage:
              </span>
              {classification ? (
                <AiClassificationText classification={classification} />
              ) : (
                <span className="text-[#6B7280]">Not classified yet</span>
              )}
            </div>
            {onClassifyTicket && (
              <button
                type="button"
                disabled={classifying}
                onClick={() => onClassifyTicket(ticket.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:text-[#1E3A8A] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {classifying ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Classifying…
                  </>
                ) : classification ? (
                  'Re-classify'
                ) : (
                  'Classify with AI'
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Thread */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
        <article className="pb-5 border-b border-[#E2E5EB] space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="font-semibold text-[#111827]">
              {ticket.name}
              <span className="ml-2 font-normal text-[#6B7280]">
                {role === 'customer'
                  ? 'You · Original request'
                  : 'Customer · Original request'}
              </span>
            </span>
            <time className="font-mono text-[#6B7280] tabular-nums">
              {formatFullDateTime(ticket.createdAt)}
            </time>
          </div>
          <p className="text-sm sm:text-[15px] leading-relaxed text-[#1F2937] whitespace-pre-wrap break-words max-w-[70ch]">
            {ticket.description}
          </p>

          {ticket.image && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="group inline-flex flex-col gap-1.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E40AF] focus-visible:outline-offset-2 rounded-lg"
              >
                <div className="relative overflow-hidden rounded-lg border border-[#E2E5EB] bg-[#F9FAFB]">
                  <img
                    src={ticket.image}
                    alt={`Proof of issue attached to ${ticket.id}`}
                    referrerPolicy="no-referrer"
                    className="max-h-52 w-auto max-w-full object-contain block"
                  />
                  <span className="inline-flex items-center gap-1 absolute bottom-2 right-2 bg-[#111827]/75 text-white text-xs px-2 py-1 rounded-md opacity-90 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="h-3 w-3" />
                    View full size
                  </span>
                </div>
                <span className="text-xs text-[#6B7280]">Attached proof image</span>
              </button>
            </div>
          )}
        </article>

        {ticket.messages.length === 0 ? (
          <p className="text-sm text-[#6B7280] py-2">
            {role === 'customer'
              ? 'No replies from Orbit Retail yet. You can add a follow-up below if you have extra details.'
              : 'No replies yet. Sending a reply below moves this ticket to In progress.'}
          </p>
        ) : (
          <div className="space-y-5">
            {ticket.messages.map((msg, idx) => {
              const isAgent = msg.from === 'agent';
              return (
                <article
                  key={msg.id || `${msg.at}-${idx}`}
                  className={`rounded-lg border px-4 py-3.5 space-y-2 ${
                    isAgent
                      ? 'border-[#C7D7FE] bg-[#F5F8FF]'
                      : 'border-[#E2E5EB] bg-[#FAFAFB]'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#111827]">
                      {isAgent ? 'Orbit Retail Support' : msg.authorName || ticket.name}
                      <span
                        className={`ml-2 font-normal ${
                          isAgent ? 'text-[#1E40AF]' : 'text-[#6B7280]'
                        }`}
                      >
                        {isAgent
                          ? 'Agent reply'
                          : role === 'customer'
                            ? 'You · Follow-up'
                            : 'Customer · Follow-up'}
                      </span>
                    </span>
                    <time className="font-mono text-[#6B7280] tabular-nums">
                      {formatFullDateTime(msg.at)}
                    </time>
                  </div>
                  <p className="text-sm leading-relaxed text-[#1F2937] whitespace-pre-wrap break-words max-w-[70ch]">
                    {msg.text}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="border-t border-[#E2E5EB] bg-[#F9FAFB] px-5 sm:px-6 py-4 space-y-3"
      >
        {saveError && (
          <InlineErrorAlert message={saveError} onRetry={handleRetry} />
        )}

        {statusNotice && !saveError && (
          <p role="status" className="text-xs font-medium text-[#15803D]">
            {statusNotice}
          </p>
        )}

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor={`reply-${ticket.id}`}
              className="text-sm font-medium text-[#111827]"
            >
              {role === 'agent' ? 'Reply to customer' : 'Add a follow-up'}
            </label>
            <span className="text-xs text-[#6B7280]">
              {role === 'agent'
                ? 'Sets status to In progress'
                : ticket.status === 'Resolved'
                  ? 'Reopens this ticket'
                  : 'Visible to support agents'}
            </span>
          </div>
          <textarea
            id={`reply-${ticket.id}`}
            rows={3}
            disabled={sending}
            value={replyText}
            onChange={(e) => {
              setReplyText(e.target.value);
              if (validationError) setValidationError(null);
              if (statusNotice) setStatusNotice(null);
            }}
            placeholder={
              role === 'agent'
                ? 'Write a clear response with next steps for the customer...'
                : 'Share any new details, updates, or questions about this ticket...'
            }
            className="w-full resize-y rounded-lg border border-[#CBD1DC] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 disabled:opacity-60"
          />
          <CharacterCounter value={replyText} />
          {validationError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {validationError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[42px]"
          >
            {sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {sending
              ? 'Sending...'
              : role === 'agent'
                ? 'Send reply'
                : 'Post follow-up'}
          </button>
        </div>
      </form>

      {/* Proof Image Lightbox */}
      {lightboxOpen && ticket.image && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Proof image for ${ticket.id}`}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-xl overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-[#E2E5EB]">
              <span className="text-sm font-medium text-[#111827]">
                Proof image · <span className="font-mono">{ticket.id}</span>
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close image preview"
                className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-[#F9FAFB] max-h-[80vh] overflow-auto">
              <img
                src={ticket.image}
                alt={`Full-size proof of issue for ${ticket.id}`}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto max-w-full object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
