import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Inbox,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ISSUE_TYPES,
  type IssueType,
  MAX_TEXT_LENGTH,
  MIN_TEXT_LENGTH,
  PRIORITIES,
  type Priority,
  type Ticket,
  type UserProfile,
} from '@/src/types/ticket';
import {
  createCustomerTicket,
  fetchCustomerTickets,
  sendCustomerFollowUp,
} from '@/src/utils/api';
import {
  formatRelativeAge,
  formatTimestamp,
  getTicketSubject,
  sortTicketsForCustomer,
} from '@/src/utils/format';
import { CharacterCounter } from './CharacterCounter';
import { ImageUploader } from './ImageUploader';
import { InlineErrorAlert } from './InlineErrorAlert';
import { TicketConversation } from './TicketConversation';
import { TicketStatusText } from './TicketStatusText';

type CustomerView = 'submit' | 'list';

interface FormErrors {
  type?: string;
  priority?: string;
  description?: string;
}

interface CustomerPortalProps {
  user: UserProfile;
  onSignOut: () => void;
  onSessionExpired: () => void;
  restrictedNotice?: string | null;
}

export function CustomerPortal({
  user,
  onSignOut,
  onSessionExpired,
  restrictedNotice,
}: CustomerPortalProps) {
  const [view, setView] = useState<CustomerView>('submit');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  const [type, setType] = useState<IssueType | ''>('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState<string | undefined>(undefined);
  const [imageSize, setImageSize] = useState<number | undefined>(undefined);

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<Ticket | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    setLoadError(null);
    const result = await fetchCustomerTickets();
    if (!result.ok) {
      if (result.status === 401) {
        onSessionExpired();
        return;
      }
      setLoadError(result.error);
      setLoadingTickets(false);
      return;
    }
    setTickets(result.data.tickets);
    setLoadingTickets(false);
  }, [onSessionExpired]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const sortedTickets = useMemo(() => sortTicketsForCustomer(tickets), [tickets]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId],
  );

  const validate = (): FormErrors => {
    const errors: FormErrors = {};
    if (!type) errors.type = 'Please select an issue type.';
    if (!priority) errors.priority = 'Please select a priority.';

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      errors.description = 'Please describe the issue.';
    } else if (trimmedDesc.length < MIN_TEXT_LENGTH) {
      errors.description = `Please enter at least ${MIN_TEXT_LENGTH} characters.`;
    } else if (description.length > MAX_TEXT_LENGTH) {
      errors.description = `Description must be ${MAX_TEXT_LENGTH.toLocaleString()} characters or fewer.`;
    }
    return errors;
  };

  const performSubmit = async () => {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError(null);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      const result = await createCustomerTicket({
        type: type as IssueType,
        priority: priority as Priority,
        description,
        image,
      });

      if (!result.ok) {
        if (result.status === 401) {
          onSessionExpired();
          return;
        }
        setSubmitError(result.error);
        return;
      }

      const created = result.data.ticket;
      setTickets((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      setType('');
      setPriority('');
      setDescription('');
      setImage(undefined);
      setImageName(undefined);
      setImageSize(undefined);
      setSubmittedTicket(created);
      setCopiedId(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void performSubmit();
  };

  const handleRaiseAnother = () => {
    setSubmittedTicket(null);
    setFieldErrors({});
    setSubmitError(null);
    setView('submit');
    setSelectedTicketId(null);
  };

  const handleOpenMyTickets = () => {
    setView('list');
    setSelectedTicketId(null);
    void loadTickets();
  };

  const handleCopyTicketId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  };

  const handleSendFollowUp = async (ticketId: string, text: string) => {
    const result = await sendCustomerFollowUp(ticketId, text);
    if (!result.ok) {
      if (result.status === 401) {
        onSessionExpired();
      }
      return result;
    }
    const updated = result.data.ticket;
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    return result;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      {/* Top Bar Contract: 3 clean zones, no /admin link for customers */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E5EB]">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('submit');
              setSelectedTicketId(null);
            }}
            className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E40AF] focus-visible:outline-offset-4 rounded"
          >
            Orbit Retail
          </button>

          {/* Zone 2: Navigation links */}
          <nav
            aria-label="Customer support navigation"
            className="hidden sm:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => {
                setView('submit');
                setSelectedTicketId(null);
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                view === 'submit'
                  ? 'text-[#111827] border-[#1E40AF]'
                  : 'text-[#6B7280] border-transparent hover:text-[#111827]'
              }`}
            >
              Submit ticket
            </button>
            <button
              type="button"
              onClick={handleOpenMyTickets}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                view === 'list'
                  ? 'text-[#111827] border-[#1E40AF]'
                  : 'text-[#6B7280] border-transparent hover:text-[#111827]'
              }`}
            >
              My tickets
              {tickets.length > 0 && (
                <span className="ml-1.5 font-mono text-xs text-[#6B7280] tabular-nums">
                  {tickets.length}
                </span>
              )}
            </button>
          </nav>

          {/* Zone 3: Account & sign out */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#4B5563] max-w-[180px] truncate">
              {user.name}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Mobile tab switcher */}
      <div className="sm:hidden bg-white border-b border-[#E2E5EB] px-4 py-2">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F0F2F5] rounded-md">
          <button
            type="button"
            onClick={() => {
              setView('submit');
              setSelectedTicketId(null);
            }}
            className={`py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
              view === 'submit'
                ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                : 'text-[#4B5563]'
            }`}
          >
            Submit ticket
          </button>
          <button
            type="button"
            onClick={handleOpenMyTickets}
            className={`py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
              view === 'list'
                ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                : 'text-[#4B5563]'
            }`}
          >
            My tickets{tickets.length > 0 ? ` (${tickets.length})` : ''}
          </button>
        </div>
      </div>

      <main className="flex-1 mx-auto w-full max-w-[1120px] px-4 sm:px-6 py-8 sm:py-10">
        {restrictedNotice && (
          <div className="mb-6">
            <InlineErrorAlert message={restrictedNotice} />
          </div>
        )}

        {view === 'submit' ? (
          submittedTicket ? (
            <section className="max-w-xl mx-auto bg-white border border-[#E2E5EB] rounded-xl p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-[#15803D] text-sm font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Ticket submitted
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] text-balance">
                  We have received your request
                </h1>
                <p className="text-sm text-[#4B5563] leading-relaxed">
                  Your ticket is saved to your account. You can view replies and add
                  follow-ups from any device under <strong>My tickets</strong>.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#E2E5EB] bg-[#F9FAFB] rounded-lg px-5 py-4">
                <div className="space-y-1">
                  <span className="text-xs text-[#6B7280]">Ticket ID</span>
                  <p className="font-mono text-2xl font-medium text-[#1E40AF] tabular-nums tracking-tight">
                    {submittedTicket.id}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-left sm:text-right">
                    <span className="block text-xs text-[#6B7280]">Status</span>
                    <span className="text-sm">
                      <TicketStatusText status={submittedTicket.status} />
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyTicketId(submittedTicket.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                  >
                    {copiedId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy ID
                      </>
                    )}
                  </button>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm pt-1 border-t border-[#E2E5EB]">
                <div className="pt-3">
                  <dt className="text-xs text-[#6B7280]">Issue type</dt>
                  <dd className="font-medium text-[#111827] mt-0.5">
                    {submittedTicket.type}
                  </dd>
                </div>
                <div className="pt-3">
                  <dt className="text-xs text-[#6B7280]">Priority</dt>
                  <dd className="font-medium text-[#111827] mt-0.5">
                    {submittedTicket.priority}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6B7280]">Email</dt>
                  <dd className="text-[#111827] mt-0.5 break-all">
                    {submittedTicket.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6B7280]">Submitted</dt>
                  <dd className="font-mono text-[#111827] mt-0.5 tabular-nums text-xs sm:text-sm">
                    {formatTimestamp(submittedTicket.createdAt)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleRaiseAnother}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <Plus className="h-4 w-4" />
                  Raise another
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('list');
                    setSelectedTicketId(submittedTicket.id);
                    setSubmittedTicket(null);
                  }}
                  className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  View this ticket
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedTicket(null);
                    handleOpenMyTickets();
                  }}
                  className="inline-flex items-center justify-center px-3 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  My tickets
                </button>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-4 space-y-6 lg:pt-2">
                <div className="space-y-3">
                  <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight text-[#111827] leading-[1.15] text-balance">
                    How can we help with your order?
                  </h1>
                  <p className="text-[15px] text-[#4B5563] leading-relaxed">
                    Submit a request below and track every update from our support
                    team. Only you and Orbit Retail support can see your tickets.
                  </p>
                </div>

                <div className="border-t border-[#E2E5EB] pt-5 space-y-4 text-sm">
                  <div className="space-y-1">
                    <h2 className="font-semibold text-[#111827]">
                      One issue per ticket
                    </h2>
                    <p className="text-[#4B5563] leading-relaxed">
                      If you have two separate problems (for example, a delivery
                      delay and a payment question), please raise a separate ticket
                      for each so our team handles both quickly.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-semibold text-[#111827]">
                      Private to your account
                    </h2>
                    <p className="text-[#4B5563] leading-relaxed">
                      Signed in as{' '}
                      <span className="font-medium text-[#111827]">
                        {user.email}
                      </span>
                      . Your ticket history syncs across devices whenever you sign in.
                    </p>
                  </div>
                </div>
              </div>

              <section className="lg:col-span-8 bg-white border border-[#E2E5EB] rounded-xl p-5 sm:p-8">
                <div className="pb-5 mb-6 border-b border-[#E2E5EB]">
                  <h2 className="text-lg font-semibold text-[#111827]">
                    Submit a support ticket
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Please submit one issue per ticket. Proof image is optional.
                  </p>
                </div>

                <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
                  {submitError && (
                    <InlineErrorAlert
                      message={submitError}
                      onRetry={() => void performSubmit()}
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[#6B7280]">
                        Name
                      </span>
                      <p className="rounded-md border border-[#E2E5EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] min-h-[42px] flex items-center">
                        {user.name}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[#6B7280]">
                        Email address
                      </span>
                      <p className="rounded-md border border-[#E2E5EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] min-h-[42px] flex items-center break-all">
                        {user.email}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="issue-type"
                        className="block text-sm font-medium text-[#111827]"
                      >
                        Issue type
                      </label>
                      <select
                        id="issue-type"
                        value={type}
                        disabled={submitting}
                        onChange={(e) => {
                          setType(e.target.value as IssueType | '');
                          if (fieldErrors.type) {
                            setFieldErrors((prev) => ({ ...prev, type: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.type)}
                        className={`w-full rounded-md border bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 min-h-[42px] cursor-pointer disabled:opacity-60 ${
                          type ? 'text-[#111827]' : 'text-[#6B7280]'
                        } ${
                          fieldErrors.type
                            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                            : 'border-[#CBD1DC] focus:border-[#1E40AF] focus:ring-[#1E40AF]/15'
                        }`}
                      >
                        <option value="">Select an issue type</option>
                        {ISSUE_TYPES.map((option) => (
                          <option
                            key={option}
                            value={option}
                            className="text-[#111827]"
                          >
                            {option}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.type && (
                        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                          {fieldErrors.type}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <span
                        id="priority-group-label"
                        className="block text-sm font-medium text-[#111827]"
                      >
                        Priority
                      </span>
                      <div
                        role="radiogroup"
                        aria-labelledby="priority-group-label"
                        className="grid grid-cols-3 gap-1 p-1 bg-[#F0F2F5] rounded-md min-h-[42px]"
                      >
                        {PRIORITIES.map((option) => {
                          const isSelected = priority === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              disabled={submitting}
                              onClick={() => {
                                setPriority(option);
                                if (fieldErrors.priority) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    priority: undefined,
                                  }));
                                }
                              }}
                              className={`text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 min-h-[34px] ${
                                isSelected
                                  ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                                  : 'text-[#4B5563] hover:text-[#111827]'
                              }`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                      {fieldErrors.priority && (
                        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                          {fieldErrors.priority}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="issue-description"
                      className="block text-sm font-medium text-[#111827]"
                    >
                      Description
                    </label>
                    <textarea
                      id="issue-description"
                      rows={5}
                      disabled={submitting}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        if (fieldErrors.description) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            description: undefined,
                          }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.description)}
                      placeholder="Include your order number (if applicable) and explain what happened so our team can resolve this single issue faster."
                      className={`w-full resize-y rounded-md border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 disabled:opacity-60 ${
                        fieldErrors.description
                          ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                          : 'border-[#CBD1DC] focus:border-[#1E40AF] focus:ring-[#1E40AF]/15'
                      }`}
                    />
                    <CharacterCounter value={description} />
                    {fieldErrors.description && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {fieldErrors.description}
                      </p>
                    )}
                  </div>

                  <ImageUploader
                    value={image}
                    fileName={imageName}
                    fileSize={imageSize}
                    disabled={submitting}
                    onChange={(nextImage, nextName, nextSize) => {
                      setImage(nextImage);
                      setImageName(nextName);
                      setImageSize(nextSize);
                      if (submitError) setSubmitError(null);
                    }}
                  />

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#E2E5EB]">
                    <p className="text-xs text-[#6B7280]">
                      Saved securely to your Orbit Retail account.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[44px]"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {submitting ? 'Submitting...' : 'Submit ticket'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )
        ) : selectedTicket ? (
          <section className="max-w-3xl mx-auto bg-white border border-[#E2E5EB] rounded-xl overflow-hidden">
            <TicketConversation
              ticket={selectedTicket}
              role="customer"
              backLabel="All my tickets"
              onBack={() => setSelectedTicketId(null)}
              onSendMessage={handleSendFollowUp}
            />
          </section>
        ) : (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                  My tickets
                </h1>
                <p className="text-sm text-[#4B5563]">
                  Only tickets submitted by{' '}
                  <span className="font-medium text-[#111827]">{user.email}</span>{' '}
                  appear here.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  disabled={loadingTickets}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 min-h-[38px]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingTickets ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleRaiseAnother}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New ticket
                </button>
              </div>
            </div>

            {loadError && (
              <InlineErrorAlert
                message={loadError}
                onRetry={() => void loadTickets()}
              />
            )}

            {loadingTickets && tickets.length === 0 ? (
              <div className="bg-white border border-[#E2E5EB] rounded-xl divide-y divide-[#E2E5EB]">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div className="h-4 w-20 bg-[#E2E5EB] rounded" />
                      <div className="h-4 w-1/2 bg-[#E2E5EB] rounded" />
                    </div>
                    <div className="h-4 w-16 bg-[#E2E5EB] rounded" />
                  </div>
                ))}
              </div>
            ) : sortedTickets.length === 0 ? (
              <div className="bg-white border border-[#E2E5EB] rounded-xl px-6 py-16 text-center space-y-4">
                <Inbox className="h-8 w-8 text-[#9CA3AF] mx-auto" />
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h2 className="text-lg font-semibold text-[#111827]">
                    No tickets yet
                  </h2>
                  <p className="text-sm text-[#4B5563]">
                    When you submit a support request, it appears here with its ID,
                    status, and replies from our team.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRaiseAnother}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  <Plus className="h-4 w-4" />
                  Submit a ticket
                </button>
              </div>
            ) : (
              <div className="bg-white border border-[#E2E5EB] rounded-xl overflow-hidden">
                <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 border-b border-[#E2E5EB] bg-[#F9FAFB] text-xs font-medium text-[#6B7280]">
                  <div className="col-span-2">ID</div>
                  <div className="col-span-5">Subject</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-3 text-right">Last update</div>
                </div>

                <ul className="divide-y divide-[#E2E5EB]">
                  {sortedTickets.map((ticket) => {
                    const replyCount = ticket.messages.length;
                    return (
                      <li key={ticket.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedTicketId(ticket.id)}
                          className="w-full text-left px-5 py-4 hover:bg-[#F9FAFB] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1E40AF]"
                        >
                          <div className="hidden md:grid grid-cols-12 gap-4 items-center">
                            <div className="col-span-2 font-mono text-sm font-medium text-[#1E40AF] tabular-nums">
                              {ticket.id}
                            </div>
                            <div className="col-span-5 min-w-0 space-y-0.5">
                              <p className="text-sm font-medium text-[#111827] truncate group-hover:text-[#1E40AF] transition-colors">
                                {getTicketSubject(ticket, 72)}
                              </p>
                              <p className="text-xs text-[#6B7280]">
                                {ticket.type}
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                {ticket.priority} priority
                                {replyCount > 0 && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="tabular-nums">
                                      {replyCount}{' '}
                                      {replyCount === 1 ? 'message' : 'messages'}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                            <div className="col-span-2 text-xs">
                              <TicketStatusText status={ticket.status} />
                            </div>
                            <div className="col-span-3 flex items-center justify-end gap-2 text-xs text-[#6B7280] font-mono tabular-nums">
                              <span title={formatTimestamp(ticket.updatedAt)}>
                                {formatRelativeAge(ticket.updatedAt)}
                              </span>
                              <ChevronRight className="h-4 w-4 text-[#9CA3AF] group-hover:text-[#111827] transition-colors shrink-0" />
                            </div>
                          </div>

                          <div className="md:hidden space-y-1.5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-mono text-sm font-medium text-[#1E40AF] tabular-nums">
                                {ticket.id}
                              </span>
                              <span className="text-xs">
                                <TicketStatusText status={ticket.status} />
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[#111827] line-clamp-2">
                              {getTicketSubject(ticket, 80)}
                            </p>
                            <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                              <span>
                                {ticket.type}
                                {replyCount > 0 && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    {replyCount}{' '}
                                    {replyCount === 1 ? 'message' : 'messages'}
                                  </>
                                )}
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatRelativeAge(ticket.updatedAt)}
                              </span>
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-[#E2E5EB] bg-white mt-auto">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7280]">
          <span>Orbit Retail Support</span>
          <span>Signed in as {user.email}</span>
        </div>
      </footer>
    </div>
  );
}
