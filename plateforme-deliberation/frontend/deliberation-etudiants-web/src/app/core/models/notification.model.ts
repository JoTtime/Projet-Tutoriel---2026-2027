/** In-app notification (class Notification of module M1). Notifications stay in-app (they are not sent by e-mail). */
export type NotificationType =
  | 'JURY_APPOINTED'
  | 'RESIT_MARKS_RECORDED'
  | 'PARAMETERS_CHANGED'
  | 'DELIBERATION_CLOSED'
  | 'DELIBERATION_REOPENED';

export interface AppNotification {
  id: number;
  type: NotificationType;
  message: string;
  createdAt: string;
  readAt: string | null;
  /** Related deliberation, kept as a plain value. */
  deliberationId: number | null;
  /** Short tag of the deliberation shown next to the message, e.g. "N1". */
  deliberationTag: string | null;
}
