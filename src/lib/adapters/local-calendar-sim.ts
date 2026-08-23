/**
 * Calendar Adapter Layer - Local Calendar Simulator for Offline Mode (PRD §4.1, §4.2)
 * Simulates calendar events with Meet links in offline/demo mode
 */

import type { CalendarAdapter } from './datastore';

const LS_CALENDAR_PREFIX = 'talentledger.calendar.';
const LS_EVENTS_KEY = LS_CALENDAR_PREFIX + 'events';

interface CalendarEvent {
  eventId: string;
  summary: string;
  startTime: number;
  endTime: number;
  attendees: string[];
  meetLink?: string;
  createdAt: number;
}

export class LocalCalendarSim implements CalendarAdapter {
  private events: Map<string, CalendarEvent> = new Map();

  constructor() {
    this.loadEvents();
  }

  async createEvent(
    summary: string,
    startTime: Date,
    endTime: Date,
    attendees?: string[],
    meetLink?: boolean
  ): Promise<{ eventId: string; meetLink?: string }> {
    const eventId = `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Generate a simulated Meet link if requested
    const generatedMeetLink = meetLink 
      ? `https://meet.google.com/${this.generateMeetCode()}`
      : undefined;

    const event: CalendarEvent = {
      eventId,
      summary,
      startTime: startTime.getTime(),
      endTime: endTime.getTime(),
      attendees: attendees || [],
      meetLink: generatedMeetLink,
      createdAt: Date.now(),
    };

    this.events.set(eventId, event);
    this.persistEvents();

    return { eventId, meetLink: generatedMeetLink };
  }

  async deleteEvent(eventId: string): Promise<void> {
    this.events.delete(eventId);
    this.persistEvents();
  }

  async getBusy(startTime: Date, endTime: Date): Promise<{ start: Date; end: Date }[]> {
    const startMs = startTime.getTime();
    const endMs = endTime.getTime();

    const busySlots: { start: Date; end: Date }[] = [];

    for (const event of this.events.values()) {
      // Check if event overlaps with the requested time range
      if (event.startTime < endMs && event.endTime > startMs) {
        busySlots.push({
          start: new Date(Math.max(event.startTime, startMs)),
          end: new Date(Math.min(event.endTime, endMs)),
        });
      }
    }

    return busySlots;
  }

  /**
   * Get all upcoming events
   */
  getUpcomingEvents(fromDate?: Date): CalendarEvent[] {
    const from = fromDate ? fromDate.getTime() : Date.now();
    
    return Array.from(this.events.values())
      .filter(e => e.startTime >= from)
      .sort((a, b) => a.startTime - b.startTime);
  }

  /**
   * Get event by ID
   */
  getEvent(eventId: string): CalendarEvent | null {
    return this.events.get(eventId) || null;
  }

  /**
   * Update event attendees
   */
  async updateAttendees(eventId: string, attendees: string[]): Promise<void> {
    const event = this.events.get(eventId);
    if (event) {
      event.attendees = attendees;
      this.persistEvents();
    }
  }

  private generateMeetCode(): string {
    // Generate a realistic-looking Meet code (3 parts of 4 lowercase letters)
    const chars = 'abcdefghjkmnpqrstuvwxyz'; // exclude i, l, o for clarity
    let code = '';
    for (let i = 0; i < 3; i++) {
      if (i > 0) code += '-';
      for (let j = 0; j < 4; j++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    return code;
  }

  private loadEvents(): void {
    try {
      const raw = localStorage.getItem(LS_EVENTS_KEY);
      if (raw) {
        const events: CalendarEvent[] = JSON.parse(raw);
        this.events = new Map(events.map(e => [e.eventId, e]));
      }
    } catch {
      this.events = new Map();
    }
  }

  private persistEvents(): void {
    try {
      const events = Array.from(this.events.values());
      localStorage.setItem(LS_EVENTS_KEY, JSON.stringify(events));
    } catch (e) {
      console.error('Failed to persist calendar events:', e);
    }
  }

  /**
   * Clear all events (for testing/reset)
   */
  clearAll(): void {
    this.events.clear();
    localStorage.removeItem(LS_EVENTS_KEY);
  }
}
