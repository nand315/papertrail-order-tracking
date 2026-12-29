export type ServiceType = 'POLICE_CERT' | 'APOSTILLE' | 'FINGERPRINT';

export type WorkflowStage =
  | 'RECEIVED'
  | 'DOCS_CHECKED'
  | 'SUBMITTED'
  | 'ISSUED'
  | 'DELIVERED';

export type Stage = WorkflowStage | 'ON_HOLD';

export type UrgencyStatus = 'LATE' | 'AT_RISK' | 'ON_TRACK' | 'DELIVERED';

export type HistoryAction = 'ADVANCE' | 'HOLD' | 'UNHOLD';

export type OrderFlag =
  | 'possible duplicate'
  | 'reason missing'
  | 'needed before due date';

export interface OrderRecord {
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
