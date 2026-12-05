const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function utcDate(day: string): Date {
    if (!ISO_DAY.test(day)) throw new RangeError('Fecha de calendario inválida.');
    const date = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
        throw new RangeError('Fecha de calendario inválida.');
    }
    return date;
}

function iso(date: Date): string { return date.toISOString().slice(0, 10); }

// The datepicker and browser clock give a civil date in the user's local zone.
export function localDay(date = new Date()): string {
    if (!Number.isFinite(date.getTime())) throw new RangeError('Fecha de calendario inválida.');
    const two = (value: number) => String(value).padStart(2, '0');
    return String(date.getFullYear()).padStart(4, '0') + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate());
}

export function isCalendarDay(day: string): boolean {
    try { utcDate(day); return true; } catch { return false; }
}

// UTC is used only as a stable arithmetic representation. No clock times are persisted.
export function addCalendarDays(day: string, count: number): string {
    if (!Number.isInteger(count)) throw new RangeError('El número de días debe ser entero.');
    const date = utcDate(day);
    date.setUTCDate(date.getUTCDate() + count);
    return iso(date);
}

export function calendarDayCount(start: string, end: string): number {
    const span = (utcDate(end).getTime() - utcDate(start).getTime()) / DAY_MS + 1;
    if (span < 1) throw new RangeError('El fin de la planificación es anterior al inicio.');
    return span;
}

export function calendarMonthEnd(day: string, offset = 0): string {
    const date = utcDate(day);
    date.setUTCMonth(date.getUTCMonth() + offset + 1, 0);
    return iso(date);
}

export interface CalendarMonth { title: string; year: number; month: number; dates: string[]; }

export function calendarMonths(start: string, end: string): CalendarMonth[] {
    calendarDayCount(start, end);
    const months: CalendarMonth[] = [];
    let first = start;
    const label = new Intl.DateTimeFormat('es-ES', { month:'long', year:'numeric', timeZone:'UTC' });
    while (first <= end) {
        const date = utcDate(first);
        const monthEnd = calendarMonthEnd(first);
        const last = monthEnd < end ? monthEnd : end;
        const leading = (date.getUTCDay() + 6) % 7;
        const dates = Array<string>(leading).fill('');
        for (let day = first; day <= last; day = addCalendarDays(day,1)) dates.push(day);
        while (dates.length % 7) dates.push('');
        months.push({title:label.format(date),year:date.getUTCFullYear(),month:date.getUTCMonth(),dates});
        first = addCalendarDays(last,1);
    }
    return months;
}
