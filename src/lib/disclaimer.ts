/**
 * Disclaimer Modal Service (PRD §4.1, Chunk 0)
 * Version-stamped acceptance - shows on first run and version bumps
 */

const LS_DISCLAIMER_KEY = 'talentledger.disclaimer';
const CURRENT_VERSION = '1.0.0';

export interface DisclaimerState {
  accepted: boolean;
  acceptedAt?: number;
  version?: string;
}

class DisclaimerService {
  private state: DisclaimerState = { accepted: false };
  
  /**
   * Load disclaimer state from localStorage
   */
  load(): DisclaimerState {
    try {
      const raw = localStorage.getItem(LS_DISCLAIMER_KEY);
      if (raw) {
        this.state = JSON.parse(raw);
      }
    } catch {
      // Ignore errors
    }
    return this.state;
  }
  
  /**
   * Check if disclaimer should be shown
   * Shows if: not accepted, or version changed since last acceptance
   */
  shouldShow(): boolean {
    this.load();
    
    // Never accepted
    if (!this.state.accepted) {
      return true;
    }
    
    // Version bump check - show again if version changed
    if (this.state.version !== CURRENT_VERSION) {
      return true;
    }
    
    return false;
  }
  
  /**
   * Mark disclaimer as accepted
   */
  accept(): void {
    this.state = {
      accepted: true,
      acceptedAt: Date.now(),
      version: CURRENT_VERSION,
    };
    localStorage.setItem(LS_DISCLAIMER_KEY, JSON.stringify(this.state));
  }
  
  /**
   * Get current version
   */
  getVersion(): string {
    return CURRENT_VERSION;
  }
  
  /**
   * Reset (for testing/debugging)
   */
  reset(): void {
    this.state = { accepted: false };
    localStorage.removeItem(LS_DISCLAIMER_KEY);
  }
}

// Singleton instance
export const disclaimerService = new DisclaimerService();
