/**
 * CID Generator - Candidate ID per PRD §6
 * Pattern: ^[0-9A-F]{4}-[A-Z0-9]{4}$
 * Block 1: hex date serial (DEC2HEX(TODAY()) equivalent)
 * Block 2: random 4 chars [A-Z0-9] via CSPRNG
 */

export interface CIDGenerator {
  generate(dateOverride?: Date): string;
  validate(cid: string): boolean;
  getDateFromCID(cid: string): Date | null;
}

/**
 * Generates secure non-incremental Candidate IDs (CWE-385)
 */
export class SecureCIDGenerator implements CIDGenerator {
  // Convert date to Sheets-style date serial number
  private dateToSerial(date: Date): number {
    // Sheets uses December 30, 1899 as day 0
    const sheetsEpoch = new Date(1899, 11, 30);
    const diffMs = date.getTime() - sheetsEpoch.getTime();
    const diffDays = Math.floor(diffMs / (24 * 3600 * 1000));
    return diffDays;
  }

  // Convert serial number to 4-char uppercase hex (5 chars if overflow > 0xFFFF)
  private serialToHex(serial: number): string {
    if (serial < 0 || serial > 0xFFFFF) {
      // Overflow case: year ~2079+, use 5 digits
      return serial.toString(16).toUpperCase().padStart(5, '0');
    }
    return serial.toString(16).toUpperCase().padStart(4, '0');
  }

  // Generate random 4-char alphanumeric block using crypto-safe RNG
  private generateRandomBlock(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    
    // Use crypto.getRandomValues if available for CSPRNG
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const array = new Uint32Array(4);
      crypto.getRandomValues(array);
      for (let i = 0; i < 4; i++) {
        result += chars[array[i] % chars.length];
      }
    } else {
      // Fallback to Math.random (less secure but functional)
      for (let i = 0; i < 4; i++) {
        result += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    
    return result;
  }

  generate(dateOverride?: Date): string {
    const date = dateOverride || new Date();
    const serial = this.dateToSerial(date);
    const hexBlock = this.serialToHex(serial);
    const randomBlock = this.generateRandomBlock();
    
    return `${hexBlock}-${randomBlock}`;
  }

  validate(cid: string): boolean {
    // Standard pattern: 4 hex + dash + 4 alphanumeric
    if (/^[0-9A-F]{4}-[A-Z0-9]{4}$/.test(cid)) {
      return true;
    }
    // Overflow pattern: 5 hex + dash + 4 alphanumeric
    if (/^[0-9A-F]{5}-[A-Z0-9]{4}$/.test(cid)) {
      return true;
    }
    return false;
  }

  getDateFromCID(cid: string): Date | null {
    if (!this.validate(cid)) {
      return null;
    }
    
    const hexPart = cid.split('-')[0];
    const serial = parseInt(hexPart, 16);
    
    if (isNaN(serial)) {
      return null;
    }
    
    // Convert serial back to date
    const sheetsEpoch = new Date(1899, 11, 30);
    const ms = serial * 24 * 3600 * 1000;
    return new Date(sheetsEpoch.getTime() + ms);
  }
}

// Singleton instance
export const cidGenerator = new SecureCIDGenerator();
