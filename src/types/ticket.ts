export type IssueType =
  | 'Order'
  | 'Delivery'
  | 'Payment'
  | 'Return or refund'
  | 'Product'
  | 'Other';

export type Priority = 'Low' | 'Medium' | 'High';

export type TicketStatus = 'Open' | 'In progress' | 'Resolved';

export type UserRole = 'customer' | 'admin';

export type MessageAuthor = 'customer' | 'agent';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface TicketMessage {
  id?: string;
  from: MessageAuthor;
  authorName?: string;
  text: string;
  at: string;
}

export interface Ticket {
  id: string;
  userId: string;
  name: string;
  email: string;
  type: IssueType;
  priority: Priority;
  description: string;
  image?: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
}

export interface HealthStatus {
  configured: boolean;
  schemaReady: boolean;
  missingSecrets: string[];
  urlIssue?: string | null;
  autoSchemaAttempted?: boolean;
  autoSchemaError?: string | null;
  hasDatabaseUrl?: boolean;
}

export const ISSUE_TYPES: readonly IssueType[] = [
  'Order',
  'Delivery',
  'Payment',
  'Return or refund',
  'Product',
  'Other',
];

export const PRIORITIES: readonly Priority[] = ['Low', 'Medium', 'High'];

export const STATUSES: readonly TicketStatus[] = ['Open', 'In progress', 'Resolved'];

export const MIN_TEXT_LENGTH = 10;
export const MAX_TEXT_LENGTH = 2000;
export const MAX_IMAGE_BYTES = 500 * 1024;
export const MIN_PASSWORD_LENGTH = 8;
