export function formatPrice(amount: number, priceType: 'FIXED' | 'STARTS_AT' = 'FIXED'): string {
  const rounded = Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace('.', ',');
  const formatted = rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return priceType === 'STARTS_AT' ? `dès ${formatted} MAD` : `${formatted} MAD`;
}

export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '0 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

const MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export function formatDateLongFR(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayName = DAYS_FR[dt.getUTCDay()];
  return `${dayName} ${d} ${MONTHS_FR[m - 1]} ${y}`;
}

export function formatDateShortFR(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function getMonthLabelFR(year: number, month1Based: number): string {
  const m = MONTHS_FR[month1Based - 1] || '';
  return `${m.charAt(0).toUpperCase() + m.slice(1)} ${year}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildWhatsAppUrl(phoneDigits: string, message: string): string {
  const clean = (phoneDigits || '212679640217').replace(/[^\d]/g, '');
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmé';
    case 'pending':
      return 'En attente';
    case 'completed':
      return 'Terminé';
    case 'cancelled':
      return 'Annulé';
    default:
      return status;
  }
}

export function downloadBookingICS(booking: {
  reference: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  staff_name: string;
  items: { service_name: string }[];
  address?: string;
}) {
  const d = booking.booking_date.replace(/-/g, '');
  const st = booking.start_time.replace(':', '') + '00';
  const et = booking.end_time.replace(':', '') + '00';
  const summary = `La Zone SPA & Beauty — ${booking.items.map((i) => i.service_name).join(', ')}`;
  const desc = `Référence : ${booking.reference}\\nPraticienne : ${booking.staff_name}\\nSoins : ${booking.items
    .map((i) => i.service_name)
    .join(', ')}`;
  const loc = booking.address || 'Lotissement Maamoura, Lot N° E Hssaine, Sala Al Jadida, 11102, Maroc';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//La Zone SPA & Beauty//Booking//FR',
    'BEGIN:VEVENT',
    `UID:${booking.reference}@lazonespa.ma`,
    `DTSTART:${d}T${st}`,
    `DTEND:${d}T${et}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    `LOCATION:${loc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `la-zone-spa-${booking.reference}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
