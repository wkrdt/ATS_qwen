export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

import type { Candidate } from "../types";

export function timeAgo(ts: number): string {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function isThisMonth(ts: number): boolean {
  const d = new Date(ts);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
}

/** Counts per week (oldest → newest) over the last `weeks` weeks, keyed on createdAt. */
export function weekBuckets(items: { createdAt: number }[], weeks: number): number[] {
  const buckets = new Array<number>(weeks).fill(0);
  const now = Date.now();
  const WEEK = 7 * 24 * 3600 * 1000;
  for (const it of items) {
    const diff = now - it.createdAt;
    if (diff < 0) continue;
    const idx = weeks - 1 - Math.floor(diff / WEEK);
    if (idx >= 0 && idx < weeks) buckets[idx] += 1;
  }
  return buckets;
}

export interface HasId {
  id: string;
  createdAt: number;
  updatedAt: number;
}

/** Union two collections; on id collision the most recently updated record wins. */
export function mergeById<T extends HasId>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const r of remote) map.set(r.id, r);
  for (const l of local) {
    const r = map.get(l.id);
    if (!r || l.updatedAt > r.updatedAt) map.set(l.id, l);
  }
  return [...map.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/** Normalises a user-typed web address; returns a valid absolute URL or null. */
export function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
}

export function addedThisWeek(items: { createdAt: number }[]): number {
  const WEEK = 7 * 24 * 3600 * 1000;
  const cutoff = Date.now() - WEEK;
  return items.filter((i) => i.createdAt >= cutoff).length;
}

/** Format salary in jt IDR (divide by 1,000,000, one decimal place) */
export function fmtJtIDR(min: number, max: number): string {
  const minJt = (min / 1_000_000).toFixed(1);
  const maxJt = (max / 1_000_000).toFixed(1);
  return `${minJt} – ${maxJt} jt IDR`;
}

/** Parse salary input that may be full integer or "jt" shorthand, returns full integer IDR */
export function parseSalaryInput(value: string): number {
  const v = value.trim().toLowerCase();
  if (!v) return 0;
  // Handle "X.X jt" format
  const jtMatch = v.match(/^([\d.]+)\s*jt$/);
  if (jtMatch) {
    return Math.round(parseFloat(jtMatch[1]) * 1_000_000);
  }
  // Handle plain integer
  const num = parseInt(v.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(num) ? num : 0;
}

/** Calculate days remaining until a target date (negative if overdue) */
export function daysUntil(targetTs: number): number {
  const now = Date.now();
  const diff = targetTs - now;
  return Math.ceil(diff / (24 * 3600 * 1000));
}

/** Check if a date is in the past */
export function isPast(ts: number): boolean {
  return ts < Date.now();
}

/** Format currency in IDR with thousand separators */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Generate CID (Candidate ID) with pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$ per PRD §6 */
export function generateCID(): string {
  const hex = "0123456789ABCDEF";
  const alnum = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 4; i++) part1 += hex[Math.floor(Math.random() * 16)];
  for (let i = 0; i < 4; i++) part2 += alnum[Math.floor(Math.random() * 36)];
  return `${part1}-${part2}`;
}

/** Validate CID format per PRD §6 pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$ */
export function isValidCID(cid: string): boolean {
  return /^[0-9A-F]{4}-[A-Z0-9]{4}$/.test(cid);
}

/** Normalize phone to E.164 format per PRD §7 Candidates - returns null if invalid */
export function normalizePhoneE164(phone: string): string | null {
  const raw = phone.trim();
  if (!raw) return null;
  // Remove common separators
  const cleaned = raw.replace(/[\s\-\.\(\)]/g, "");
  // Check if starts with + or convert local ID numbers
  let normalized = cleaned;
  if (!normalized.startsWith("+")) {
    // Handle Indonesian local format (0xxx -> +62xxx)
    if (normalized.startsWith("0")) {
      normalized = "+62" + normalized.slice(1);
    } else if (/^\d+$/.test(normalized) && normalized.length >= 10 && normalized.length <= 13) {
      // Assume Indonesian mobile without country code
      normalized = "+62" + normalized;
    } else {
      return null; // Invalid format
    }
  }
  // Basic E.164 validation: + followed by 7-15 digits
  if (!/^\+\d{7,15}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/** Format phone for display (E.164 to readable format) */
export function formatPhoneDisplay(phone: string): string {
  if (!phone) return "";
  const normalized = normalizePhoneE164(phone);
  if (!normalized) return phone;
  // Simple formatting: +XX XXXX XXXX
  const digits = normalized.replace(/\D/g, "");
  if (digits.length > 11) {
    return `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6, 10)} ${digits.slice(10)}`;
  }
  return `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
}

/** Generate WhatsApp wa.me link from E.164 phone number */
export function makeWhatsAppLink(phone: string): string | null {
  const normalized = normalizePhoneE164(phone);
  if (!normalized) return null;
  const digits = normalized.replace(/\D/g, "");
  return `https://wa.me/${digits}`;
}

/** Check for candidate duplication based on phone or email */
export function findDuplicateCandidates(
  candidates: Candidate[],
  phone: string,
  email?: string
): Candidate[] {
  const normalizedPhone = normalizePhoneE164(phone);
  const normalizedEmail = email?.trim().toLowerCase();
  
  return candidates.filter((c) => {
    if (normalizedPhone && normalizePhoneE164(c.phone) === normalizedPhone) return true;
    if (normalizedEmail && c.email?.toLowerCase() === normalizedEmail) return true;
    return false;
  });
}
