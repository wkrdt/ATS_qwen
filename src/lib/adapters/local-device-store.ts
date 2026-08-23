/**
 * Local Device Store - Offline Mode DataStore (PRD §4.2)
 * Persists data to localStorage with full feature parity
 */

import type { DataStoreAdapter } from './datastore';

const LS_PREFIX = 'talentledger.local.';

export class LocalDeviceStore implements DataStoreAdapter {
  private memory: Map<string, Record<string, unknown>[]> = new Map();

  async init(): Promise<void> {
    // Load from localStorage
    const tables = ['Users', 'Companies', 'Requisitions', 'Candidates', 'Applications', 
                    'InterviewSlots', 'Interviews', 'InterviewEvaluations', 'Contracts',
                    'SourcingResources', 'AuditLog', 'RetentionLog', 'Reports', 
                    'QuestionnaireDefinitions', 'QuestionnaireResponses', 'Documents',
                    'RequisitionPhaseConfigs', 'PortalSessionTokens', 'Config'];
    
    for (const table of tables) {
      try {
        const raw = localStorage.getItem(LS_PREFIX + table);
        if (raw) {
          this.memory.set(table, JSON.parse(raw));
        } else {
          this.memory.set(table, []);
        }
      } catch {
        this.memory.set(table, []);
      }
    }
  }

  async read(table: string): Promise<Record<string, unknown>[]> {
    return this.memory.get(table) || [];
  }

  async find(table: string, id: string): Promise<Record<string, unknown> | null> {
    const rows = this.memory.get(table) || [];
    return rows.find(r => r.id === id) || null;
  }

  async get(table: string, key: string, value: unknown): Promise<Record<string, unknown> | null> {
    const rows = this.memory.get(table) || [];
    return rows.find(r => r[key] === value) || null;
  }

  async insert(table: string, record: Record<string, unknown>): Promise<Record<string, unknown>> {
    const rows = this.memory.get(table) || [];
    rows.push(record);
    this.memory.set(table, rows);
    this.persist(table);
    return record;
  }

  async update(table: string, id: string, record: Partial<Record<string, unknown>>): Promise<Record<string, unknown>> {
    const rows = this.memory.get(table) || [];
    const index = rows.findIndex(r => r.id === id);
    if (index === -1) {
      throw new Error(`Record ${id} not found in ${table}`);
    }
    const updated = { ...rows[index], ...record, updatedAt: Date.now() };
    rows[index] = updated;
    this.memory.set(table, rows);
    this.persist(table);
    return updated;
  }

  async delete(table: string, id: string): Promise<void> {
    const rows = this.memory.get(table) || [];
    const filtered = rows.filter(r => r.id !== id);
    this.memory.set(table, filtered);
    this.persist(table);
  }

  async withLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
    // Simple in-memory lock for local mode
    // In production Google Sheets mode, this would use LockService
    const lockAcquired = await this.acquireLock(lockKey);
    try {
      return await fn();
    } finally {
      await this.releaseLock(lockKey);
    }
  }

  private async acquireLock(lockKey: string): Promise<boolean> {
    const lockKeyStorage = LS_PREFIX + 'lock.' + lockKey;
    const now = Date.now();
    const LOCK_TIMEOUT = 30000; // 30 seconds
    
    // Try to acquire lock
    for (let i = 0; i < 10; i++) {
      const existing = localStorage.getItem(lockKeyStorage);
      if (!existing) {
        localStorage.setItem(lockKeyStorage, String(now));
        return true;
      }
      const lockTime = parseInt(existing, 10);
      if (now - lockTime > LOCK_TIMEOUT) {
        // Stale lock, override
        localStorage.setItem(lockKeyStorage, String(now));
        return true;
      }
      // Wait and retry
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Could not acquire lock: ${lockKey}`);
  }

  private async releaseLock(lockKey: string): Promise<void> {
    const lockKeyStorage = LS_PREFIX + 'lock.' + lockKey;
    localStorage.removeItem(lockKeyStorage);
  }

  private persist(table: string): void {
    try {
      const rows = this.memory.get(table) || [];
      localStorage.setItem(LS_PREFIX + table, JSON.stringify(rows));
    } catch (e) {
      console.error('Failed to persist table:', table, e);
    }
  }
}
