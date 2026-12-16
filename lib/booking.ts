// Booking time windows + online booking capacity.
//
// The working day runs 8 AM – 5 PM Central and is split into four three-hour
// windows that overlap by an hour, so a customer who misses one still has a
// later option on the same day.
//
// A window is offered only while it is still ahead: on the current day it
// closes MIN_LEAD_MINUTES before it starts, so nobody can book a window that
// is already running. It also closes once MAX_BOOKINGS_PER_SLOT leads have
// been submitted for it (phone bookings are not counted).

import { cities } from '@/lib/data/cities';
import { counties, type Market } from '@/lib/data/counties';

export type { Market };

export const BUSINESS_TZ = 'America/Chicago';

export interface TimeSlotDef {
  label: string;
  /** minutes from midnight in BUSINESS_TZ */
  startMinutes: number;
  endMinutes: number;
}

export const TIME_SLOT_DEFS: readonly TimeSlotDef[] = [
  { label: '8 AM – 11 AM', startMinutes: 8 * 60, endMinutes: 11 * 60 },
  { label: '10 AM – 1 PM', startMinutes: 10 * 60, endMinutes: 13 * 60 },
  { label: '12 PM – 3 PM', startMinutes: 12 * 60, endMinutes: 15 * 60 },
  { label: '2 PM – 5 PM', startMinutes: 14 * 60, endMinutes: 17 * 60 },
] as const;

export const TIME_SLOTS: readonly string[] = TIME_SLOT_DEFS.map((slot) => slot.label);

export type TimeSlot = string;

export const MAX_BOOKINGS_PER_SLOT = 2;

/** How long before a window starts online booking for it closes. */
export const MIN_LEAD_MINUTES = 60;

export type SlotStatus = 'open' | 'full' | 'closed';

export interface BusinessNow {
  /** YYYY-MM-DD in BUSINESS_TZ */
  date: string;
  /** minutes from midnight in BUSINESS_TZ */
  minutes: number;
}

/**
 * Current date and time in the shop's timezone. The server runs in UTC and a
 * customer's browser can be in any timezone, so both sides ask for Central
 * explicitly and get the same answer.
 */
export function businessNow(now: Date = new Date()): BusinessNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

export const isValidDateISO = (dateISO: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(dateISO);

/** Day of the week, 0 = Sunday … 6 = Saturday. Built in UTC so the weekday never shifts. */
export const weekdayISO = (dateISO: string): number | null => {
  if (!isValidDateISO(dateISO)) return null;
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

export const addDaysISO = (dateISO: string, days: number): string => {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

export type BookingForm = 'appliance' | 'gym';

// Houston = every ZIP on a Houston-market city page (lib/data/cities.ts) plus any
// other 77xxx code (Greater Houston). Dallas-Fort Worth ZIPs are all 75xxx/76xxx.
const HOUSTON_ZIPS = new Set(
  cities
    .filter((city) => counties.find((county) => county.slug === city.county)?.market === 'houston')
    .flatMap((city) => city.zipCodes ?? [])
);

/**
 * Which market a customer's ZIP belongs to. A missing, partial or unknown ZIP
 * counts as Dallas-Fort Worth: the site is DFW-first, and the ZIP field sits
 * right above the date, so a Houston customer is recognised before submitting.
 */
export function marketForZip(zip: string | null | undefined): Market {
  const digits = String(zip ?? '').replace(/\D/g, '');
  if (digits.length !== 5) return 'dfw';
  return HOUSTON_ZIPS.has(digits) || digits.startsWith('77') ? 'houston' : 'dfw';
}

/**
 * Online booking days (Taras 2026-11-19). Sunday is closed everywhere.
 * Saturday is open for the gym form (gym is Dallas-Fort Worth only) and for
 * appliance customers in Dallas-Fort Worth; Houston appliance visits stay
 * Monday to Friday.
 */
export function isBookingDay(
  dateISO: string,
  formType: BookingForm = 'appliance',
  market: Market = 'dfw'
): boolean {
  const day = weekdayISO(dateISO);
  if (day === null || day === 0) return false;
  if (day === 6) return formType === 'gym' || market !== 'houston';
  return true;
}

/** Customer-facing reason a date has no online booking at all, or null if it is a booking day. */
export function dayOffMessage(
  dateISO: string,
  formType: BookingForm = 'appliance',
  market: Market = 'dfw'
): string | null {
  if (!isValidDateISO(dateISO) || isBookingDay(dateISO, formType, market)) return null;
  return weekdayISO(dateISO) === 6
    ? 'Houston visits are booked Monday to Friday. Please choose a weekday, or call us.'
    : 'We do not book online on Sundays. Please choose another day, or call us.';
}

/** The booking days line shown under the date field. */
export function bookingDaysHint(formType: BookingForm = 'appliance', market: Market = 'dfw'): string {
  if (formType === 'gym') return 'We book Monday to Saturday, 8 AM to 5 PM.';
  if (market === 'houston') return 'Houston: we book Monday to Friday, 8 AM to 5 PM.';
  return 'Monday to Saturday, 8 AM to 5 PM. Houston: Monday to Friday.';
}

export interface ClosedRange {
  /** first closed day, YYYY-MM-DD in BUSINESS_TZ */
  from: string;
  /** last closed day, inclusive */
  to: string;
  /** shown to the customer, e.g. "Nov 30 – Dec 4" */
  label: string;
  /** which form the closure applies to */
  forms: readonly BookingForm[];
}

/**
 * Days with no online booking (time off, holidays). Phone calls still work.
 * To close days add a range; to reopen remove it. Past ranges are harmless.
 */
export const CLOSED_DATE_RANGES: readonly ClosedRange[] = [
  // Taras 2026-11-07: Texas gym booking Nov 30 – Dec 4 reopened (closure was Denver-only).
  // Taras 2026-11-23: Thanksgiving, technicians off Thu Nov 26 – Sat Nov 28 (ads paused the same days).
  { from: '2026-11-26', to: '2026-11-28', label: 'Nov 26–28', forms: ['appliance', 'gym'] },
  // Taras 2026-12-16: holidays Dec 24-25 and Dec 31 - Jan 1 (ads paused the same days).
  { from: '2026-12-24', to: '2026-12-25', label: 'Dec 24–25', forms: ['appliance', 'gym'] },
  { from: '2026-12-31', to: '2027-01-01', label: 'Dec 31 – Jan 1', forms: ['appliance', 'gym'] },
];

export const closedRangeFor = (
  dateISO: string,
  formType: BookingForm = 'appliance'
): ClosedRange | null =>
  CLOSED_DATE_RANGES.find(
    (range) => range.forms.includes(formType) && dateISO >= range.from && dateISO <= range.to
  ) ?? null;

/** Closures that still matter today, for the hint under the date field. */
export const upcomingClosures = (
  today: string,
  formType: BookingForm = 'appliance'
): ClosedRange[] =>
  CLOSED_DATE_RANGES.filter((range) => range.forms.includes(formType) && range.to >= today);

/**
 * Can this window still be booked on this date? Capacity is checked separately
 * against the counter DB — this is the calendar side only.
 */
export function isSlotOpen(
  dateISO: string,
  slotLabel: string,
  now: BusinessNow = businessNow(),
  formType: BookingForm = 'appliance',
  market: Market = 'dfw'
): boolean {
  const slot = TIME_SLOT_DEFS.find((def) => def.label === slotLabel);
  if (!slot) return false;
  if (!isValidDateISO(dateISO) || !isBookingDay(dateISO, formType, market)) return false;
  if (closedRangeFor(dateISO, formType)) return false;
  if (dateISO < now.date) return false;
  if (dateISO > now.date) return true;
  return slot.startMinutes - MIN_LEAD_MINUTES >= now.minutes;
}

export const hasOpenSlots = (
  dateISO: string,
  now: BusinessNow = businessNow(),
  formType: BookingForm = 'appliance',
  market: Market = 'dfw'
): boolean => TIME_SLOT_DEFS.some((slot) => isSlotOpen(dateISO, slot.label, now, formType, market));

/**
 * Earliest date still worth offering: today while a window is open, otherwise
 * the next booking day. Used as the `min` of the date picker.
 */
export function firstBookableDate(
  now: BusinessNow = businessNow(),
  formType: BookingForm = 'appliance',
  market: Market = 'dfw'
): string {
  let date = now.date;
  for (let i = 0; i < 30; i += 1) {
    if (hasOpenSlots(date, now, formType, market)) return date;
    date = addDaysISO(date, 1);
  }
  return date;
}

/**
 * Gym and appliance bookings share reporting.hprime_tx_slots but count capacity
 * separately. The DB role cannot ALTER the table, and time_slot is a free text
 * column in the (booking_date, time_slot) primary key, so gym rows are stored
 * under a namespaced key: 'gym|8 AM – 11 AM'. Appliance rows keep the bare label,
 * exactly as before, so the appliance counter is untouched.
 */
export const GYM_SLOT_PREFIX = 'gym|';

export const slotKeyFor = (slotLabel: string, formType: 'appliance' | 'gym'): string =>
  formType === 'gym' ? `${GYM_SLOT_PREFIX}${slotLabel}` : slotLabel;

/** Map a stored time_slot back to its label for one form type, or null if it belongs to the other. */
export function slotLabelFromKey(key: string, formType: 'appliance' | 'gym'): string | null {
  const isGymKey = key.startsWith(GYM_SLOT_PREFIX);
  if (formType === 'gym') return isGymKey ? key.slice(GYM_SLOT_PREFIX.length) : null;
  return isGymKey ? null : key;
}
