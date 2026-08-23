/**
 * Adapter Layer Exports (PRD §4.1)
 * Six provider classes: Google ×3, LocalDevice ×3
 */

// DataStore adapters
export type { DataStoreAdapter, StorageAdapter, CalendarAdapter, QuotaCounters, QuotaHealth } from './datastore';
export { InstrumentedDataStore } from './datastore';

// Local/Offline mode providers
export { LocalDeviceStore } from './local-device-store';
export { LocalFileStore } from './local-file-store';
export { LocalCalendarSim } from './local-calendar-sim';

// Note: Google providers (GoogleSheetsStore, GoogleDriveStorage, GoogleCalendarProvider)
// are implemented in the Apps Script backend (appscript/code.gs)
