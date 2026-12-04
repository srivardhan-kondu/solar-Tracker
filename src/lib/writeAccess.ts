import { TableName } from './tables';
import { UserRole } from '@/types';

/**
 * Which lists each kind of person may change from their phone, the same rules the server applies
 * (see applyChangesAs in server/scope.ts). The phone never tries to send anything else, so field staff
 * are not shown "not accepted by the server" for lists they were only given to read
 * (their own account, their villages).
 */
const FIELD_WRITES: Partial<Record<UserRole, TableName[]>> = {
  Installer: ['consumers', 'surveys', 'installations', 'inventory', 'exceptions', 'audit_logs'],
  'Service Engineer': ['service_tickets', 'exceptions', 'audit_logs'],
};

export interface WriteAccess {
  /** May this person send changes to this list at all? */
  canWrite: (t: TableName) => boolean;
  /** May they delete records? (Field staff never can) */
  canDelete: boolean;
}

export const writeAccessFor = (role: UserRole | undefined): WriteAccess => {
  const tables = role ? FIELD_WRITES[role] : undefined;
  if (!tables) return { canWrite: () => true, canDelete: true }; // office staff (the server still checks)
  return { canWrite: (t) => tables.includes(t), canDelete: false };
};
