/**
 * Chunk 0 Tests - Foundation, Adapters, Modes, Theming/i18n
 * PRD §4.1, Chunk 0 test matrix
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SecureCIDGenerator, cidGenerator } from '../lib/cid-generator';
import { InstrumentedDataStore } from '../lib/adapters/datastore';
import { LocalDeviceStore } from '../lib/adapters/local-device-store';
import { i18n } from '../lib/i18n';
import { themeEngine } from '../lib/theme';
import { disclaimerService } from '../lib/disclaimer';
import { migrationService } from '../lib/migration';

// Mock localStorage for Node.js environment
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = String(value); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(global, 'localStorage', { value: localStorageMock });

describe('Chunk 0 - CID Generator (PRD §6)', () => {
  const generator = new SecureCIDGenerator();

  it('generates CID matching pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$', () => {
    const cid = generator.generate();
    expect(cid).toMatch(/^[0-9A-F]{4}-[A-Z0-9]{4}$/);
  });

  it('generates consistent date block for same date', () => {
    const testDate = new Date('2025-08-23');
    const cid1 = generator.generate(testDate);
    const cid2 = generator.generate(testDate);
    
    // Date block should be the same
    const [dateBlock1] = cid1.split('-');
    const [dateBlock2] = cid2.split('-');
    expect(dateBlock1).toBe(dateBlock2);
  });

  it('validates correct CIDs', () => {
    expect(generator.validate('B47C-K90O')).toBe(true);
    expect(generator.validate('1234-ABCD')).toBe(true);
    expect(generator.validate('FFFF-ZZZZ')).toBe(true);
  });

  it('rejects invalid CIDs', () => {
    expect(generator.validate('GHIJ-1234')).toBe(false); // G-J not valid hex
    expect(generator.validate('123-ABCD')).toBe(false); // Too short
    expect(generator.validate('1234-abcd')).toBe(false); // Lowercase
    // Note: 5-char hex is valid for overflow case (year ~2079+)
    expect(generator.validate('12345-ABCD')).toBe(true); // Valid overflow pattern
  });

  it('extracts date from CID', () => {
    const testDate = new Date('2025-08-23T12:00:00Z');
    const cid = generator.generate(testDate);
    const extracted = generator.getDateFromCID(cid);
    
    expect(extracted).not.toBeNull();
    expect(extracted?.toDateString()).toBe(testDate.toDateString());
  });

  it('handles frozen clock scenario', () => {
    // Simulate testing with fixed date
    const freezeDate = new Date('2024-01-15');
    const cid = generator.generate(freezeDate);
    const extracted = generator.getDateFromCID(cid);
    
    expect(extracted?.getFullYear()).toBe(2024);
    expect(extracted?.getMonth()).toBe(0); // January
    expect(extracted?.getDate()).toBe(15);
  });
});

describe('Chunk 0 - Adapter Layer (PRD §4.1)', () => {
  let store: LocalDeviceStore;

  beforeEach(async () => {
    store = new LocalDeviceStore();
    await store.init();
  });

  afterEach(() => {
    // Cleanup
    localStorage.clear();
  });

  it('implements DataStoreAdapter interface', async () => {
    expect(store).toHaveProperty('init');
    expect(store).toHaveProperty('read');
    expect(store).toHaveProperty('find');
    expect(store).toHaveProperty('get');
    expect(store).toHaveProperty('insert');
    expect(store).toHaveProperty('update');
    expect(store).toHaveProperty('delete');
    expect(store).toHaveProperty('withLock');
  });

  it('persists data to localStorage', async () => {
    const testRecord = { id: 'test_1', name: 'Test', createdAt: Date.now(), updatedAt: Date.now() };
    
    await store.insert('TestTable', testRecord);
    const retrieved = await store.find('TestTable', 'test_1');
    
    expect(retrieved).toEqual(testRecord);
  });

  it('supports CRUD operations', async () => {
    const record = { id: 'crud_1', value: 'initial', createdAt: Date.now(), updatedAt: Date.now() };
    
    // Create
    await store.insert('CRUDTest', record);
    
    // Read
    const read = await store.find('CRUDTest', 'crud_1');
    expect(read?.value).toBe('initial');
    
    // Update
    await store.update('CRUDTest', 'crud_1', { value: 'updated' });
    const updated = await store.find('CRUDTest', 'crud_1');
    expect(updated?.value).toBe('updated');
    
    // Delete
    await store.delete('CRUDTest', 'crud_1');
    const deleted = await store.find('CRUDTest', 'crud_1');
    expect(deleted).toBeNull();
  });

  it('acquires and releases locks', async () => {
    let lockAcquired = false;
    
    const result = await store.withLock('test_lock', async () => {
      lockAcquired = true;
      return 'success';
    });
    
    expect(lockAcquired).toBe(true);
    expect(result).toBe('success');
  });
});

describe('Chunk 0 - Quota Instrumentation (PRD §5.3)', () => {
  let instrumented: InstrumentedDataStore;
  let mockDelegate: any;

  beforeEach(() => {
    mockDelegate = {
      init: async () => {},
      read: async () => [],
      find: async () => null,
      get: async () => null,
      insert: async (_t: string, r: any) => r,
      update: async (_t: string, _id: string, r: any) => r,
      delete: async () => {},
      withLock: async (_k: string, fn: any) => fn(),
    };
    instrumented = new InstrumentedDataStore(mockDelegate);
  });

  it('tracks Gmail recipients', () => {
    instrumented.incrementGmailRecipients(5);
    const health = instrumented.getQuotaHealth();
    expect(health.counters.gmailRecipientsToday).toBe(5);
  });

  it('tracks Drive bytes', () => {
    instrumented.addDriveBytes(1024 * 1024); // 1MB
    const health = instrumented.getQuotaHealth();
    expect(health.counters.driveBytesStored).toBe(1024 * 1024);
  });

  it('tracks script runtime', () => {
    instrumented.addScriptRuntime(5);
    const health = instrumented.getQuotaHealth();
    expect(health.counters.scriptRuntimeMinutes24h).toBe(5);
  });

  it('calculates usage percentages', () => {
    instrumented.incrementGmailRecipients(70); // 70% of 100 limit
    const health = instrumented.getQuotaHealth();
    expect(health.gmailUsagePercent).toBe(70);
  });

  it('caps percentages at 100%', () => {
    instrumented.incrementGmailRecipients(150); // Over limit
    const health = instrumented.getQuotaHealth();
    expect(health.gmailUsagePercent).toBe(100);
  });

  it('persists and loads counters', () => {
    instrumented.incrementGmailRecipients(25);
    instrumented.persistCounters();
    
    // Create new instance and load
    const newInstance = new InstrumentedDataStore(mockDelegate);
    newInstance.loadCounters();
    
    const health = newInstance.getQuotaHealth();
    expect(health.counters.gmailRecipientsToday).toBe(25);
  });
});

describe('Chunk 0 - i18n Engine', () => {
  beforeEach(() => {
    localStorage.clear();
    i18n.setLocale('id');
  });

  it('defaults to Indonesian locale', () => {
    const locale = i18n.loadPersistedLocale();
    expect(locale).toBe('id');
  });

  it('switches between EN and ID', () => {
    i18n.setLocale('en');
    expect(i18n.getLocale()).toBe('en');
    
    i18n.setLocale('id');
    expect(i18n.getLocale()).toBe('id');
  });

  it('translates core keys', () => {
    i18n.setLocale('en');
    expect(i18n.t('app.name')).toBe('TAPAK');
    expect(i18n.t('nav.dashboard')).toBe('Dashboard');
    
    i18n.setLocale('id');
    expect(i18n.t('nav.dashboard')).toBe('Dasbor');
  });

  it('persists locale preference', () => {
    i18n.setLocale('en');
    i18n.persistLocale('en');
    
    const loaded = i18n.loadPersistedLocale();
    expect(loaded).toBe('en');
  });

  it('handles parameter substitution', () => {
    // Add a translation with placeholder
    i18n.addTranslations({
      'test.greeting': { en: 'Hello, {name}!', id: 'Halo, {name}!' }
    });
    
    i18n.setLocale('en');
    expect(i18n.t('test.greeting', { name: 'John' })).toBe('Hello, John!');
  });
});

describe('Chunk 0 - Theme Engine', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to system preference', () => {
    expect(themeEngine.getPreference()).toBe('system');
  });

  it('sets and persists theme preference', () => {
    themeEngine.setPreference('night');
    expect(themeEngine.getPreference()).toBe('night');
    expect(localStorage.getItem('talentledger.theme')).toBe('night');
  });

  it('returns active theme based on preference', () => {
    themeEngine.setPreference('day');
    expect(themeEngine.getActiveTheme()).toBe('light');
    
    themeEngine.setPreference('night');
    expect(themeEngine.getActiveTheme()).toBe('dark');
  });

  it('toggles between light and dark', () => {
    themeEngine.setPreference('day');
    themeEngine.toggle();
    expect(themeEngine.getPreference()).toBe('night');
    
    themeEngine.toggle();
    expect(themeEngine.getPreference()).toBe('day');
  });
});

describe('Chunk 0 - Disclaimer Service (PRD §4.1)', () => {
  beforeEach(() => {
    disclaimerService.reset();
    localStorage.clear();
  });

  it('shows on first run', () => {
    expect(disclaimerService.shouldShow()).toBe(true);
  });

  it('hides after acceptance', () => {
    disclaimerService.accept();
    expect(disclaimerService.shouldShow()).toBe(false);
  });

  it('shows on version bump', () => {
    disclaimerService.accept();
    
    // Simulate version change by manually setting old version
    const state = JSON.parse(localStorage.getItem('talentledger.disclaimer') || '{}');
    state.version = '0.9.0';
    localStorage.setItem('talentledger.disclaimer', JSON.stringify(state));
    
    expect(disclaimerService.shouldShow()).toBe(true);
  });

  it('stores acceptance timestamp', () => {
    const before = Date.now();
    disclaimerService.accept();
    const after = Date.now();
    
    const state = disclaimerService.load();
    expect(state.accepted).toBe(true);
    expect(state.acceptedAt).toBeGreaterThanOrEqual(before);
    expect(state.acceptedAt).toBeLessThanOrEqual(after);
  });

  it('stores version number', () => {
    disclaimerService.accept();
    const state = disclaimerService.load();
    expect(state.version).toBe('1.0.0');
  });
});

describe('Chunk 0 - Migration Service (PRD §4.4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('detects pending migration', () => {
    // Without seed data, should return false
    expect(migrationService.hasPendingMigration()).toBe(false);
  });

  it('executes IGNORE choice', async () => {
    const localDB = { companies: [{ id: 'local', name: 'Local' }], positions: [], candidates: [] } as any;
    const seedDB = { companies: [{ id: 'seed', name: 'Seed' }], positions: [], candidates: [] } as any;
    
    const result = await migrationService.executeMigration('IGNORE', localDB, seedDB);
    
    expect(result.choice).toBe('IGNORE');
    expect(result.mergedData).toBe(seedDB);
  });

  it('executes KEEP choice with merge', async () => {
    const localDB = { 
      companies: [{ id: 'local1', name: 'Local Co', address: 'Jakarta' }], 
      positions: [], 
      candidates: [] 
    } as any;
    const seedDB = { 
      companies: [{ id: 'seed1', name: 'Seed Co', address: 'Bandung' }], 
      positions: [], 
      candidates: [] 
    } as any;
    
    const result = await migrationService.executeMigration('KEEP', localDB, seedDB);
    
    expect(result.choice).toBe('KEEP');
    expect(result.mergedData?.companies.length).toBeGreaterThan(0);
  });

  it('executes BLANK choice with export', async () => {
    const localDB = { companies: [], positions: [], candidates: [] } as any;
    const seedDB = { companies: [], positions: [], candidates: [] } as any;
    
    const result = await migrationService.executeMigration('BLANK', localDB, seedDB);
    
    expect(result.choice).toBe('BLANK');
    expect(result.localExport).toBeDefined();
    expect(typeof result.localExport).toBe('string');
  });

  it('audits migration decision', () => {
    migrationService.auditMigration('KEEP', 'User chose to keep local data');
    
    const auditsRaw = localStorage.getItem('talentledger.local.AuditLog');
    expect(auditsRaw).toBeTruthy();
    
    const audits = JSON.parse(auditsRaw || '[]');
    expect(audits[0]?.type).toBe('MIGRATION');
    expect(audits[0]?.choice).toBe('KEEP');
  });
});
