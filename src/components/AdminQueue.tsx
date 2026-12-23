import {
  Inbox,
  LogOut,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ISSUE_TYPES,
  type IssueType,
  PRIORITIES,
  type Priority,
  STATUSES,
  type Ticket,
  type TicketStatus,
  type UserProfile,
} from '@/src/types/ticket';
import {
  fetchAdminTickets,
  seedAdminSampleTickets,
  sendAdminReply,
  updateAdminTicketStatus,
} from '@/src/utils/api';
import {
  formatRelativeAge,
  getTicketSubject,
  sortTicketsForAdmin,
} from '@/src/utils/format';
import { InlineErrorAlert } from './InlineErrorAlert';
import { TicketConversation } from './TicketConversation';
import { TicketPriorityText, TicketStatusText } from './TicketStatusText';

interface AdminQueueProps {
  user: UserProfile;
  onSignOut: () => void;
  onSessionExpired: () => void;
}

export function AdminQueue({
  user,
  onSignOut,
  onSessionExpired,
}: AdminQueueProps) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'All'>('All');
  const [typeFilter, setTypeFilter] = useState<IssueType | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await fetchAdminTickets();
    if (!result.ok) {
      if (result.status === 401) {
        onSessionExpired();
        return;
      }
      setLoadError(result.error);
      setLoading(false);
      return;
    }
    setTickets(result.data.tickets);
    setLoading(false);
  }, [onSessionExpired]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const sortedTickets = useMemo(() => sortTicketsForAdmin(tickets), [tickets]);

  const counts = useMemo(() => {
    const result = {
      All: tickets.length,
      Open: 0,
      'In progress': 0,
      Resolved: 0,
      highOpen: 0,
    };
    for (const t of tickets) {
      result[t.status] += 1;
      if (t.status === 'Open' && t.priority === 'High') {
        result.highOpen += 1;
      }
    }
    return result;
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedTickets.filter((ticket) => {
      if (statusFilter !== 'All' && ticket.status !== statusFilter) return false;
      if (typeFilter !== 'All' && ticket.type !== typeFilter) return false;
      if (priorityFilter !== 'All' && ticket.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        ticket.id,
        ticket.name,
        ticket.email,
        ticket.type,
        ticket.description,
        ...ticket.messages.map((m) => m.text),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sortedTickets, statusFilter, typeFilter, priorityFilter, searchQuery]);

  useEffect(() => {
    if (filteredTickets.length === 0) {
      setSelectedTicketId(null);
      return;
    }
    const stillExists = filteredTickets.some((t) => t.id === selectedTicketId);
    if (!stillExists) {
      setSelectedTicketId(filteredTickets[0].id);
    }
  }, [filteredTickets, selectedTicketId]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId],
  );

  const hasActiveFilters =
    statusFilter !== 'All' ||
    typeFilter !== 'All' ||
    priorityFilter !== 'All' ||
    searchQuery.trim() !== '';

  const clearFilters = () => {
    setStatusFilter('All');
    setTypeFilter('All');
    setPriorityFilter('All');
    setSearchQuery('');
  };

  const handleAgentReply = async (ticketId: string, text: string) => {
    const result = await sendAdminReply(ticketId, text);
    if (!result.ok) {
      if (result.status === 401) onSessionExpired();
      return result;
    }
    const updated = result.data.ticket;
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    return result;
  };

  const handleStatusChange = async (ticketId: string, status: TicketStatus) => {
    const result = await updateAdminTicketStatus(ticketId, status);
    if (!result.ok) {
      if (result.status === 401) onSessionExpired();
      return result;
    }
    const updated = result.data.ticket;
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    return result;
  };

  const handleSelectTicket = (id: string) => {
    setSelectedTicketId(id);
    setMobileDetailOpen(true);
  };

  const handleLoadSamples = async () => {
    setSeeding(true);
    setLoadError(null);
    setSeedMessage(null);
    const result = await seedAdminSampleTickets();
    setSeeding(false);
    if (!result.ok) {
      if (result.status === 401) {
        onSessionExpired();
        return;
      }
      setLoadError(result.error);
      return;
    }
    setTickets(result.data.tickets);
    setSeedMessage(
      result.data.added > 0
        ? `Added ${result.data.added} sample tickets to Supabase.`
        : 'All sample tickets are already in the queue.',
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      {/* Agent Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E5EB]">
        <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-base font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0">
              Orbit Retail
            </span>
            <span aria-hidden="true" className="text-[#CBD1DC]">
              /
            </span>
            <span className="text-sm font-medium text-[#4B5563] whitespace-nowrap truncate">
              Agent queue
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#6B7280] max-w-[200px] truncate">
              {user.email}
            </span>
            <button
              type="button"
              onClick={() => void handleLoadSamples()}
              disabled={seeding || loading}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E40AF] bg-white border border-[#C7D7FE] hover:bg-[#EFF4FF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[34px]"
            >
              {seeding ? 'Loading...' : 'Load samples'}
            </button>
            <button
              type="button"
              onClick={() => void loadTickets()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[34px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Summary & Filters Toolbar */}
      <section className="bg-white border-b border-[#E2E5EB] px-4 sm:px-6 py-4 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm">
            <div>
              <span className="text-[#6B7280] text-xs mr-2">Open</span>
              <span className="font-mono font-medium text-[#B45309] tabular-nums">
                {counts.Open}
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] text-xs mr-2">In progress</span>
              <span className="font-mono font-medium text-[#1D4ED8] tabular-nums">
                {counts['In progress']}
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] text-xs mr-2">Resolved</span>
              <span className="font-mono font-medium text-[#15803D] tabular-nums">
                {counts.Resolved}
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] text-xs mr-2">High priority open</span>
              <span className="font-mono font-medium text-[#B91C1C] tabular-nums">
                {counts.highOpen}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#6B7280] tabular-nums">
            Baseline: 19h median first response · Pilot goal: &lt;4h
          </p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter tickets by status"
            className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-md overflow-x-auto shrink-0"
          >
            {(['All', ...STATUSES] as const).map((status) => {
              const isActive = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                    isActive
                      ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {status}
                  <span className="ml-1.5 font-mono text-[11px] text-[#6B7280] tabular-nums">
                    {counts[status]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-1 flex-wrap sm:flex-nowrap items-center gap-2.5 min-w-0">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search tickets by ID, email, or text"
                placeholder="Search ID, email, or message text"
                className="w-full rounded-md border border-[#CBD1DC] bg-white pl-9 pr-8 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[40px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as IssueType | 'All')}
              aria-label="Filter by issue type"
              className="rounded-md border border-[#CBD1DC] bg-white px-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[40px] cursor-pointer shrink-0"
            >
              <option value="All">All types</option>
              {ISSUE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as Priority | 'All')
              }
              aria-label="Filter by priority"
              className="rounded-md border border-[#CBD1DC] bg-white px-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[40px] cursor-pointer shrink-0"
            >
              <option value="All">All priorities</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-[#1E40AF] hover:text-[#1E3A8A] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer px-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {loadError && (
        <div className="px-4 sm:px-6 pt-4">
          <InlineErrorAlert
            message={loadError}
            onRetry={() => void loadTickets()}
          />
        </div>
      )}

      {seedMessage && !loadError && (
        <p
          role="status"
          className="px-4 sm:px-6 py-2 bg-[#F0FDF4] border-b border-[#BBF7D0] text-xs font-medium text-[#15803D]"
        >
          {seedMessage}
        </p>
      )}

      {/* Main Queue Split Workspace */}
      <main className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-[540px]">
        {loading && tickets.length === 0 ? (
          <div className="lg:col-span-5 xl:col-span-4 border-r border-[#E2E5EB] bg-white divide-y divide-[#E2E5EB]">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="px-5 py-4 space-y-2 animate-pulse">
                <div className="flex justify-between">
                  <div className="h-3 w-24 bg-[#E2E5EB] rounded" />
                  <div className="h-3 w-12 bg-[#E2E5EB] rounded" />
                </div>
                <div className="h-4 w-3/4 bg-[#E2E5EB] rounded" />
                <div className="h-3 w-1/2 bg-[#E2E5EB] rounded" />
              </div>
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="lg:col-span-12 flex items-center justify-center p-8">
            <div className="max-w-md text-center space-y-4 py-12">
              <Inbox className="h-9 w-9 text-[#9CA3AF] mx-auto" />
              <div className="space-y-1.5">
                <h1 className="text-lg font-semibold text-[#111827]">
                  No support tickets yet
                </h1>
                <p className="text-sm text-[#4B5563] leading-relaxed">
                  Tickets submitted by signed-in customers will appear here across
                  all accounts. Use Refresh to check for new submissions.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleLoadSamples()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 min-h-[42px]"
                >
                  {seeding ? 'Adding sample tickets...' : 'Load sample tickets'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#CBD1DC] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh queue
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <aside
              aria-label="Support ticket queue"
              className={`lg:col-span-5 xl:col-span-4 border-r border-[#E2E5EB] bg-white overflow-y-auto lg:max-h-[calc(100vh-165px)] ${
                mobileDetailOpen ? 'hidden lg:block' : 'block'
              }`}
            >
              {filteredTickets.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm font-medium text-[#111827]">
                    No tickets match these filters
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    Try widening your status, type, priority, or search query.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-4 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] rounded-md hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E2E5EB]">
                  {filteredTickets.map((ticket) => {
                    const isSelected = ticket.id === selectedTicketId;
                    return (
                      <li key={ticket.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectTicket(ticket.id)}
                          aria-current={isSelected ? 'true' : undefined}
                          className={`w-full text-left px-4 sm:px-5 py-3.5 transition-colors cursor-pointer space-y-1.5 ${
                            isSelected
                              ? 'bg-[#EFF4FF]'
                              : 'bg-white hover:bg-[#F9FAFB]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-medium text-[#1E40AF] tabular-nums shrink-0">
                                {ticket.id}
                              </span>
                              <span aria-hidden="true" className="text-[#CBD1DC]">
                                ·
                              </span>
                              <TicketStatusText status={ticket.status} />
                            </div>
                            <span className="font-mono text-[#6B7280] tabular-nums shrink-0">
                              {formatRelativeAge(ticket.createdAt)}
                            </span>
                          </div>

                          <p className="text-sm font-medium text-[#111827] truncate">
                            {getTicketSubject(ticket, 70)}
                          </p>

                          <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                            <span className="truncate">
                              {ticket.name}
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              {ticket.type}
                            </span>
                            <TicketPriorityText priority={ticket.priority} />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            <section
              aria-label="Selected ticket details"
              className={`lg:col-span-7 xl:col-span-8 bg-white lg:max-h-[calc(100vh-165px)] lg:overflow-y-auto ${
                mobileDetailOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              {selectedTicket ? (
                <TicketConversation
                  ticket={selectedTicket}
                  role="agent"
                  backLabel="Back to queue"
                  onBack={
                    mobileDetailOpen ? () => setMobileDetailOpen(false) : undefined
                  }
                  onSendMessage={handleAgentReply}
                  onChangeStatus={handleStatusChange}
                />
              ) : (
                <div className="h-full min-h-[320px] flex items-center justify-center p-8 text-center">
                  <p className="text-sm text-[#6B7280]">
                    Select a ticket from the queue to review details and reply.
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
