export type ServiceType = 'POLICE_CERT' | 'APOSTILLE' | 'FINGERPRINT';

export type WorkflowStage =
  | 'RECEIVED'
  | 'DOCS_CHECKED'
  | 'SUBMITTED'
  | 'ISSUED'
  | 'DELIVERED';

export type Stage = WorkflowStage | 'ON_HOLD';

export type UrgencyStatus = 'LATE' | 'AT_RISK' | 'ON_TRACK' | 'DELIVERED';

export interface EnrichedOrder {
  id: number;
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: WorkflowStage | null;
  holdReason: string | null;
  version: number;
  dueDate: string;
  workingDaysToDue: number;
  urgency: UrgencyStatus;
  flags: string[];
  nextStage: WorkflowStage | null;
}

export interface HistoryEntry {
  id: number;
  actorName: string;
  action: string;
  fromStage: string;
  toStage: string;
  reason: string | null;
  timestamp: string;
}

export interface OrderDetailResponse {
  today: string;
  order: EnrichedOrder;
  history: HistoryEntry[];
}

export interface PriorityItem {
  rank: number;
  reference: string;
  customerName: string;
  service: ServiceType;
  stage: Stage;
  heldFrom: WorkflowStage | null;
  dueDate: string;
  neededBy: string | null;
  effectiveDeadline: string;
  workingDaysLeft: number;
  stagesRemaining: number;
  receivedOn: string;
  urgency: UrgencyStatus;
  label: string | null;
  reason: string;
}

export interface TodaysTenResponse {
  today: string;
  totalOpen: number;
  items: PriorityItem[];
}

export interface CustomerStatusResponse {
  reference: string;
  serviceLabel: string;
  stageLabel: string;
  statusMessage: string;
  estimatedDueDate: string | null;
  isPaused: boolean;
  isDelivered: boolean;
  isDelayed: boolean;
}
