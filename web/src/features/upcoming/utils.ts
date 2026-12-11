import type { UpcomingProject } from "./types";

export const DAY_MS = 86_400_000;

export const flag = (cc: string) =>
  cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

export const daysUntil = (iso: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - today.getTime()) / DAY_MS);
};

export const relativeDays = (n: number) =>
  n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;

export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", opts);

export const spotsLeft = (p: UpcomingProject) => Math.max(0, p.spots - p.travellers.length);

export const originCountries = (p: UpcomingProject) =>
  Array.from(new Set(p.travellers.map((t) => t.home_country)));

export const initials = (name: string) =>
  name.split(/\s+/).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

/** Great-circle distance in km between two [lon, lat] points. */
export function distanceKm([lon1, lat1]: [number, number], [lon2, lat2]: [number, number]) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
