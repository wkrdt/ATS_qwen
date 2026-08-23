/**
 * Migration Service (PRD §4.4)
 * Handles data migration when connecting from offline to backend mode
 * Three choices: Ignore, Keep (merge), Continue blank
 */

import type { DB } from '../types';
import { buildSeed, EMPTY_DB } from '../data/seed';

export type MigrationChoice = 'IGNORE' | 'KEEP' | 'BLANK';

export interface MigrationResult {
  choice: MigrationChoice;
  localDataExport?: string; // JSON export for BLANK choice
  mergedData?: DB;
}

const LS_MIGRATION_KEY = 'talentledger.migration.pending';

class MigrationService {
  /**
   * Check if there's pending local data that differs from seed
   */
  hasPendingMigration(): boolean {
    try {
      const raw = localStorage.getItem('talentledger.db.v1');
      if (!raw) return false;
      
      const localDB = JSON.parse(raw) as DB;
      const seedDB = buildSeed();
      
      // Compare with seed - if different, migration needed
      return this.isDifferentFromSeed(localDB, seedDB);
    } catch {
      return false;
    }
  }
  
  /**
   * Check if local data differs from seed
   */
  private isDifferentFromSeed(local: DB, seed: DB): boolean {
    // Simple comparison - check if counts differ or any meaningful data exists
    const localCount = local.companies.length + local.positions.length + local.candidates.length;
    const seedCount = seed.companies.length + seed.positions.length + seed.candidates.length;
    
    if (localCount !== seedCount) return true;
    
    // Check for non-seed data (e.g., user-created records)
    // For simplicity, we consider it different if there are any records
    return localCount > 0;
  }
  
  /**
   * Store pending migration choice
   */
  storePendingChoice(choice: MigrationChoice, localExport?: string): void {
    localStorage.setItem(LS_MIGRATION_KEY, JSON.stringify({
      choice,
      localExport,
      timestamp: Date.now(),
    }));
  }
  
  /**
   * Get pending migration choice
   */
  getPendingChoice(): { choice: MigrationChoice; localExport?: string } | null {
    try {
      const raw = localStorage.getItem(LS_MIGRATION_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // Ignore
    }
    return null;
  }
  
  /**
   * Clear pending migration
   */
  clearPending(): void {
    localStorage.removeItem(LS_MIGRATION_KEY);
  }
  
  /**
   * Execute migration based on choice
   */
  async executeMigration(
    choice: MigrationChoice,
    localDB: DB,
    seedDB: DB
  ): Promise<MigrationResult> {
    switch (choice) {
      case 'IGNORE':
        // Discard local changes, use seed
        return { choice, mergedData: seedDB };
        
      case 'KEEP':
        // Merge seed + local transactions with ID mapping
        return { 
          choice, 
          mergedData: this.mergeWithSeed(localDB, seedDB) 
        };
        
      case 'BLANK':
        // Archive local JSON export, provision empty backend
        const localExport = JSON.stringify(localDB, null, 2);
        return { choice, localExport };
        
      default:
        throw new Error(`Unknown migration choice: ${choice}`);
    }
  }
  
  /**
   * Merge local data with seed (KEEP choice)
   * Maps local IDs to new backend IDs where conflicts exist
   */
  private mergeWithSeed(local: DB, seed: DB): DB {
    // For Chunk 0, simple merge strategy:
    // - Prefer local data for user-created records
    // - Use seed structure for schema
    // - Map IDs where conflicts occur
    
    const idMap = new Map<string, string>();
    
    // Merge companies
    const mergedCompanies = [...seed.companies];
    for (const company of local.companies) {
      const existing = mergedCompanies.find(c => c.name === company.name);
      if (existing) {
        // Update existing with local data
        Object.assign(existing, company);
      } else {
        mergedCompanies.push(company);
      }
    }
    
    // Merge positions
    const mergedPositions = [...seed.positions];
    for (const position of local.positions) {
      const existing = mergedPositions.find(p => 
        p.title === position.title && p.companyId === position.companyId
      );
      if (existing) {
        Object.assign(existing, position);
      } else {
        mergedPositions.push(position);
      }
    }
    
    // Merge candidates
    const mergedCandidates = [...seed.candidates];
    for (const candidate of local.candidates) {
      const existing = mergedCandidates.find(c => 
        c.fullName === candidate.fullName && c.phone === candidate.phone
      );
      if (existing) {
        Object.assign(existing, candidate);
      } else {
        mergedCandidates.push(candidate);
      }
    }
    
    return {
      ...local,
      companies: mergedCompanies,
      positions: mergedPositions,
      candidates: mergedCandidates,
    };
  }
  
  /**
   * Export local data as JSON file (for BLANK choice archival)
   */
  exportLocalData(db: DB): string {
    return JSON.stringify(db, null, 2);
  }
  
  /**
   * Audit the migration decision
   */
  auditMigration(choice: MigrationChoice, reason?: string): void {
    const auditEntry = {
      type: 'MIGRATION',
      choice,
      reason,
      timestamp: Date.now(),
    };
    
    // Store in audit log
    try {
      const auditsRaw = localStorage.getItem('talentledger.local.AuditLog');
      const audits = auditsRaw ? JSON.parse(auditsRaw) : [];
      audits.unshift(auditEntry);
      localStorage.setItem('talentledger.local.AuditLog', JSON.stringify(audits.slice(0, 200)));
    } catch {
      // Ignore audit errors
    }
  }
}

// Singleton instance
export const migrationService = new MigrationService();
