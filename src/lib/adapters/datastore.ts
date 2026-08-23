/**
 * Adapter Layer - DataStore Interface (PRD §4.1)
 * Business logic never calls SpreadsheetApp/DriveApp/CalendarApp directly
 */

export interface DataStoreAdapter {
  init(): Promise<void>;
  read(table: string): Promise<Record<string, unknown>[]>;
  find(table: string, id: string): Promise<Record<string, unknown> | null>;
  get(table: string, key: string, value: unknown): Promise<Record<string, unknown> | null>;
  insert(table: string, record: Record<string, unknown>): Promise<Record<string, unknown>>;
  update(table: string, id: string, record: Partial<Record<string, unknown>>): Promise<Record<string, unknown>>;
  delete(table: string, id: string): Promise<void>;
  withLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T>;
}

export interface StorageAdapter {
  ensureFolder(path: string): Promise<string>;
  saveFile(folderId: string, fileName: string, content: Blob | ArrayBuffer, mimeType?: string): Promise<{ fileId: string; url: string }>;
  getFile(fileId: string): Promise<ArrayBuffer>;
  deleteFile(fileId: string): Promise<void>;
}

export interface CalendarAdapter {
  createEvent(summary: string, startTime: Date, endTime: Date, attendees?: string[], meetLink?: boolean): Promise<{ eventId: string; meetLink?: string }>;
  deleteEvent(eventId: string): Promise<void>;
  getBusy(startTime: Date, endTime: Date): Promise<{ start: Date; end: Date }[]>;
}

export interface QuotaCounters {
  gmailRecipientsToday: number;
  driveBytesStored: number;
  scriptRuntimeMinutes24h: number;
}

export interface QuotaHealth {
  gmailLimit: number; // ~100/day
  driveLimit: number; // 15GB pooled
  scriptRuntimeLimit: number; // ~30 min/day
  counters: QuotaCounters;
  gmailUsagePercent: number;
  driveUsagePercent: number;
  scriptRuntimePercent: number;
}

/**
 * Wraps adapter calls with quota instrumentation (PRD §5.3)
 */
export class InstrumentedDataStore implements DataStoreAdapter {
  private delegate: DataStoreAdapter;
  private counters: QuotaCounters = {
    gmailRecipientsToday: 0,
    driveBytesStored: 0,
    scriptRuntimeMinutes24h: 0,
  };
  private lastCounterPersist: number = 0;

  constructor(delegate: DataStoreAdapter) {
    this.delegate = delegate;
  }

  async init(): Promise<void> {
    await this.delegate.init();
  }

  async read(table: string): Promise<Record<string, unknown>[]> {
    return this.delegate.read(table);
  }

  async find(table: string, id: string): Promise<Record<string, unknown> | null> {
    return this.delegate.find(table, id);
  }

  async get(table: string, key: string, value: unknown): Promise<Record<string, unknown> | null> {
    return this.delegate.get(table, key, value);
  }

  async insert(table: string, record: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.delegate.insert(table, record);
  }

  async update(table: string, id: string, record: Partial<Record<string, unknown>>): Promise<Record<string, unknown>> {
    return this.delegate.update(table, id, record);
  }

  async delete(table: string, id: string): Promise<void> {
    return this.delegate.delete(table, id);
  }

  async withLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
    return this.delegate.withLock(lockKey, fn);
  }

  incrementGmailRecipients(count: number): void {
    this.counters.gmailRecipientsToday += count;
  }

  addDriveBytes(bytes: number): void {
    this.counters.driveBytesStored += bytes;
  }

  addScriptRuntime(minutes: number): void {
    this.counters.scriptRuntimeMinutes24h += minutes;
  }

  getQuotaHealth(): QuotaHealth {
    const gmailLimit = 100;
    const driveLimit = 15 * 1024 * 1024 * 1024; // 15GB
    const scriptRuntimeLimit = 30;

    return {
      gmailLimit,
      driveLimit,
      scriptRuntimeLimit,
      counters: { ...this.counters },
      gmailUsagePercent: Math.min(100, (this.counters.gmailRecipientsToday / gmailLimit) * 100),
      driveUsagePercent: Math.min(100, (this.counters.driveBytesStored / driveLimit) * 100),
      scriptRuntimePercent: Math.min(100, (this.counters.scriptRuntimeMinutes24h / scriptRuntimeLimit) * 100),
    };
  }

  persistCounters(): void {
    // Persist counters to storage (called daily)
    localStorage.setItem('talentledger.quota.counters', JSON.stringify({
      ...this.counters,
      persistedAt: Date.now(),
    }));
    this.lastCounterPersist = Date.now();
  }

  loadCounters(): void {
    try {
      const raw = localStorage.getItem('talentledger.quota.counters');
      if (raw) {
        const data = JSON.parse(raw);
        // Reset daily counters if new day
        const lastDate = new Date(data.persistedAt || 0);
        const today = new Date();
        if (lastDate.toDateString() !== today.toDateString()) {
          this.counters.gmailRecipientsToday = 0;
          this.counters.scriptRuntimeMinutes24h = 0;
        } else {
          this.counters.gmailRecipientsToday = data.gmailRecipientsToday || 0;
          this.counters.scriptRuntimeMinutes24h = data.scriptRuntimeMinutes24h || 0;
        }
        this.counters.driveBytesStored = data.driveBytesStored || 0;
      }
    } catch {
      // Ignore errors
    }
  }
}
