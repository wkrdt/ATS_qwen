/**
 * Audit Logger (PRD §7 - AuditLog table)
 * Append-only audit trail for all system actions
 */

export interface AuditEntry {
  id: string;
  type: string;
  actorId?: string;
  actorEmail?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  previousState?: Record<string, unknown>;
  newState?: Record<string, unknown>;
  reason?: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

const LS_AUDIT_KEY = 'talentledger.local.AuditLog';
const MAX_AUDIT_ENTRIES = 1000;

class AuditLogger {
  private entries: AuditEntry[] = [];

  constructor() {
    this.loadEntries();
  }

  /**
   * Log an audit event
   */
  log(entry: Omit<AuditEntry, 'id' | 'timestamp'>): AuditEntry {
    const fullEntry: AuditEntry = {
      ...entry,
      id: `aud_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
    };

    this.entries.unshift(fullEntry);
    
    // Trim to max size
    if (this.entries.length > MAX_AUDIT_ENTRIES) {
      this.entries = this.entries.slice(0, MAX_AUDIT_ENTRIES);
    }

    this.persistEntries();
    return fullEntry;
  }

  /**
   * Get audit entries with optional filtering
   */
  getEntries(filters?: {
    type?: string;
    actorId?: string;
    targetType?: string;
    targetId?: string;
    fromDate?: number;
    toDate?: number;
  }): AuditEntry[] {
    let result = [...this.entries];

    if (filters) {
      if (filters.type) {
        result = result.filter(e => e.type === filters.type);
      }
      if (filters.actorId) {
        result = result.filter(e => e.actorId === filters.actorId);
      }
      if (filters.targetType) {
        result = result.filter(e => e.targetType === filters.targetType);
      }
      if (filters.targetId) {
        result = result.filter(e => e.targetId === filters.targetId);
      }
      if (filters.fromDate) {
        result = result.filter(e => e.timestamp >= filters.fromDate!);
      }
      if (filters.toDate) {
        result = result.filter(e => e.timestamp <= filters.toDate!);
      }
    }

    return result;
  }

  /**
   * Get recent entries (for dashboard widget)
   */
  getRecent(limit: number = 50): AuditEntry[] {
    return this.entries.slice(0, limit);
  }

  /**
   * Export audit log as JSON
   */
  exportJSON(): string {
    return JSON.stringify(this.entries, null, 2);
  }

  /**
   * Clear audit log (admin only, with confirmation)
   */
  clear(): void {
    this.entries = [];
    localStorage.removeItem(LS_AUDIT_KEY);
  }

  private loadEntries(): void {
    try {
      const raw = localStorage.getItem(LS_AUDIT_KEY);
      if (raw) {
        this.entries = JSON.parse(raw);
      }
    } catch {
      this.entries = [];
    }
  }

  private persistEntries(): void {
    try {
      localStorage.setItem(LS_AUDIT_KEY, JSON.stringify(this.entries));
    } catch (e) {
      console.error('Failed to persist audit log:', e);
    }
  }

  /**
   * Convenience method for CRUD operations
   */
  logCRUD(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    targetType: string,
    targetId: string,
    actorId: string,
    newState?: Record<string, unknown>,
    previousState?: Record<string, unknown>,
    reason?: string
  ): AuditEntry {
    return this.log({
      type: 'CRUD',
      actorId,
      action,
      targetType,
      targetId,
      newState,
      previousState,
      reason,
    });
  }

  /**
   * Log authentication events
   */
  logAuth(
    action: 'LOGIN' | 'LOGOUT' | 'FAILED_LOGIN' | 'BOOTSTRAP',
    actorEmail: string,
    actorId?: string,
    metadata?: Record<string, unknown>
  ): AuditEntry {
    return this.log({
      type: 'AUTH',
      actorId,
      actorEmail,
      action,
      metadata,
    });
  }

  /**
   * Log migration events
   */
  logMigration(
    choice: string,
    reason?: string,
    actorId?: string
  ): AuditEntry {
    return this.log({
      type: 'MIGRATION',
      actorId,
      action: choice,
      reason,
      metadata: { choice },
    });
  }

  /**
   * Log visibility changes (Admin only)
   */
  logVisibilityChange(
    targetId: string,
    targetType: string,
    actorId: string,
    previousVisibleTo: unknown,
    newVisibleTo: unknown,
    reason?: string
  ): AuditEntry {
    return this.log({
      type: 'VISIBILITY',
      actorId,
      action: 'CHANGE_VISIBILITY',
      targetType,
      targetId,
      previousState: { visibleTo: previousVisibleTo },
      newState: { visibleTo: newVisibleTo },
      reason,
    });
  }
}

// Singleton instance
export const auditLogger = new AuditLogger();
