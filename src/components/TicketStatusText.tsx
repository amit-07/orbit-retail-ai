import type { Priority, TicketStatus } from '@/src/types/ticket';

export function statusTextClass(status: TicketStatus): string {
  switch (status) {
    case 'Open':
      return 'text-[#B45309] font-semibold';
    case 'In progress':
      return 'text-[#1D4ED8] font-semibold';
    case 'Resolved':
      return 'text-[#15803D] font-semibold';
  }
}

export function priorityTextClass(priority: Priority): string {
  switch (priority) {
    case 'High':
      return 'text-[#B91C1C] font-semibold';
    case 'Medium':
      return 'text-[#92400E] font-medium';
    case 'Low':
      return 'text-[#475569] font-normal';
  }
}

export function TicketStatusText({ status }: { status: TicketStatus }) {
  return (
    <span className={`whitespace-nowrap ${statusTextClass(status)}`}>
      {status}
    </span>
  );
}

export function TicketPriorityText({ priority }: { priority: Priority }) {
  return (
    <span className={`whitespace-nowrap ${priorityTextClass(priority)}`}>
      {priority} priority
    </span>
  );
}

export function StatusProgression({ status }: { status: TicketStatus }) {
  const steps: TicketStatus[] = ['Open', 'In progress', 'Resolved'];
  const activeIdx = steps.indexOf(status);

  return (
    <div
      className="flex items-center gap-2 text-xs"
      aria-label={`Ticket status: ${status}`}
    >
      {steps.map((step, index) => {
        const isCurrent = index === activeIdx;
        const isDone = index < activeIdx;
        return (
          <div key={step} className="flex items-center gap-2">
            <span
              className={`whitespace-nowrap ${
                isCurrent
                  ? statusTextClass(step)
                  : isDone
                    ? 'text-[#374151] font-medium'
                    : 'text-[#9CA3AF]'
              }`}
            >
              {step}
            </span>
            {index < steps.length - 1 && (
              <span aria-hidden="true" className="text-[#CBD1DC]">
                →
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
