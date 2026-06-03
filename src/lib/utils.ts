import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generatePNR() {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

export function formatDate(dateStr: any) {
  if (!dateStr) return 'TBA';
  try {
    if (dateStr && typeof dateStr === 'object' && typeof dateStr.toDate === 'function') {
      const d = dateStr.toDate();
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    }
    if (dateStr && typeof dateStr === 'object' && typeof dateStr.seconds === 'number') {
      const d = new Date(dateStr.seconds * 1000);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    }
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return typeof dateStr === 'string' ? dateStr : 'TBA';
    }
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (e) {
    return typeof dateStr === 'string' ? dateStr : 'TBA';
  }
}

export function getStatusColor(status: string = '') {
  const s = status.toLowerCase();
  if (s.includes('approve') || s.includes('complete') || s === 'active') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (s.includes('dispatch') || s.includes('transit') || s === 'on way') return 'bg-blue-100 text-blue-700 border-blue-200';
  if (s.includes('pend') || s.includes('review') || s === 'draft') return 'bg-amber-100 text-amber-700 border-amber-200';
  if (s.includes('reject') || s.includes('cancel') || s === 'expired') return 'bg-rose-100 text-rose-700 border-rose-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}
