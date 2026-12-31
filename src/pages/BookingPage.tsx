import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Search,
  Sparkles,
  Calendar as CalendarIcon,
  Printer,
  Download,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  User,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type {
  Booking,
  DayAvailability,
  MonthDayStatus,
  Service,
  StaffMember,
} from '../lib/types';
import {
  buildWhatsAppUrl,
  downloadBookingICS,
  formatDateLongFR,
  formatDuration,
  formatPrice,
  getMonthLabelFR,
  todayISO,
} from '../lib/format';
import { useApp } from '../components/AppContext';

const STEP_LABELS = [
  { num: 1, label: 'Prestations' },
  { num: 2, label: 'Praticienne' },
  { num: 3, label: 'Date & heure' },
  { num: 4, label: 'Coordonnées' },
  { num: 5, label: 'Confirmation' },
];

const DOW_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export const BookingPage: React.FC = () => {
  const {
    bootstrap,
    settings,
    selectedServices,
    toggleService,
    removeService,
    clearSelection,
    isSelected,
    totalDuration,
    totalPrice,
    isClubMember,
    setIsClubMember,
  } = useApp();

  const [step, setStep] = useState(1);
  const [allServices, setAllServices] = useState<Service[]>([]);
  const [catFilter, setCatFilter] = useState('all');
  const [svcSearch, setSvcSearch] = useState('');

  // Step 2: Staff
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<number | 'any'>('any');

  // Step 3: Calendar & slots
  const today = todayISO();
  const [calYear, setCalYear] = useState(() => Number(today.slice(0, 4)));
  const [calMonth, setCalMonth] = useState(() => Number(today.slice(5, 7))); // 1..12
  const [monthDays, setMonthDays] = useState<Record<string, MonthDayStatus>>({});
  const [monthLoading, setMonthLoading] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [dayAvailability, setDayAvailability] = useState<DayAvailability | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string>('');

  // Step 4: Client info
  const [clientForm, setClientForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Step 5 & Confirmation
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const categories = bootstrap?.categories || [];
  const selectedCategorySlugs = useMemo(
    () => Array.from(new Set(selectedServices.map((s) => s.category_slug))),
    [selectedServices]
  );

  // Load services catalog
  useEffect(() => {
    apiFetch<{ services: Service[] }>('/api/services')
      .then((res) => setAllServices(res.services))
      .catch(console.error);
  }, []);

  // Load qualified staff whenever selected categories change
  useEffect(() => {
    const query =
      selectedCategorySlugs.length > 0
        ? `?categories=${encodeURIComponent(selectedCategorySlugs.join(','))}`
        : '';
    apiFetch<{ staff: StaffMember[] }>(`/api/staff${query}`)
      .then((res) => {
        setStaffList(res.staff);
        if (selectedStaffId !== 'any' && !res.staff.some((s) => s.id === selectedStaffId)) {
          setSelectedStaffId('any');
        }
      })
      .catch(console.error);
  }, [selectedCategorySlugs.join(',')]);

  // Fetch month availability whenever entering step 3 or changing month/staff/duration
  const loadMonthAvailability = useCallback(async () => {
    if (selectedServices.length === 0) return;
    setMonthLoading(true);
    try {
      const params = new URLSearchParams({
        year: String(calYear),
        month: String(calMonth),
        duration: String(totalDuration || 60),
        staffId: String(selectedStaffId),
        categories: selectedCategorySlugs.join(','),
      });
      const data = await apiFetch<{ days: Record<string, MonthDayStatus> }>(
        `/api/availability/month?${params.toString()}`
      );
      setMonthDays(data.days);
    } catch (err) {
      console.error(err);
    } finally {
      setMonthLoading(false);
    }
  }, [calYear, calMonth, totalDuration, selectedStaffId, selectedCategorySlugs.join(','), selectedServices.length]);

  useEffect(() => {
    if (step === 3) {
      loadMonthAvailability();
    }
  }, [step, loadMonthAvailability]);

  // Fetch day slots when date selected
  const loadDaySlots = useCallback(
    async (dateStr: string) => {
      if (!dateStr || selectedServices.length === 0) return;
      setSlotsLoading(true);
      try {
        const params = new URLSearchParams({
          date: dateStr,
          duration: String(totalDuration || 60),
          staffId: String(selectedStaffId),
          categories: selectedCategorySlugs.join(','),
        });
        const data = await apiFetch<DayAvailability>(`/api/availability?${params.toString()}`);
        setDayAvailability(data);
        if (selectedTime && !data.slots.some((s) => s.time === selectedTime && s.available)) {
          setSelectedTime('');
        }
      } catch (err) {
        console.error(err);
      } finally {
        setSlotsLoading(false);
      }
    },
    [totalDuration, selectedStaffId, selectedCategorySlugs.join(','), selectedServices.length, selectedTime]
  );

  useEffect(() => {
    if (step === 3 && selectedDate) {
      loadDaySlots(selectedDate);
    }
  }, [step, selectedDate, loadDaySlots]);

  // Auto-select first available day if none selected when month loads
  useEffect(() => {
    if (step === 3 && !selectedDate && Object.keys(monthDays).length > 0) {
      const firstOpen = Object.entries(monthDays).find(
        ([, info]) => info.status === 'available' || info.status === 'limited'
      );
      if (firstOpen) {
        setSelectedDate(firstOpen[0]);
      }
    }
  }, [step, selectedDate, monthDays]);

  const filteredServices = useMemo(() => {
    const q = svcSearch.trim().toLowerCase();
    return allServices.filter((s) => {
      if (catFilter !== 'all' && s.category_slug !== catFilter) return false;
      if (q && !`${s.name} ${s.subcategory} ${s.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allServices, catFilter, svcSearch]);

  const selectedStaffObj =
    selectedStaffId === 'any' ? null : staffList.find((s) => s.id === selectedStaffId) || null;

  // Calendar grid helper (Monday start)
  const calendarCells = useMemo(() => {
    const firstUtc = new Date(Date.UTC(calYear, calMonth - 1, 1, 12, 0, 0));
    const firstDow = (firstUtc.getUTCDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    const cells: Array<{ dateStr: string; day: number } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, day: d });
    }
    return cells;
  }, [calYear, calMonth]);

  const prevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 12) {
      setCalYear((y) => y + 1);
      setCalMonth(1);
    } else setCalMonth((m) => m + 1);
  };

  const canGoPrevMonth =
    calYear > Number(today.slice(0, 4)) ||
    (calYear === Number(today.slice(0, 4)) && calMonth > Number(today.slice(5, 7)));

  const morningSlots = (dayAvailability?.slots || []).filter((s) => Number(s.time.slice(0, 2)) < 13);
  const afternoonSlots = (dayAvailability?.slots || []).filter((s) => Number(s.time.slice(0, 2)) >= 13);

  const validateStep4AndNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (clientForm.fullName.trim().length < 2) {
      setFormError('Veuillez renseigner votre nom et prénom.');
      return;
    }
    if (clientForm.phone.trim().length < 8) {
      setFormError('Veuillez saisir un numéro de téléphone valide.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientForm.email.trim())) {
      setFormError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    setFormError(null);
    setStep(5);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmBooking = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiFetch<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          serviceIds: selectedServices.map((s) => s.id),
          staffId: selectedStaffId,
          date: selectedDate,
          startTime: selectedTime,
          client: {
            fullName: clientForm.fullName.trim(),
            phone: clientForm.phone.trim(),
            email: clientForm.email.trim(),
          },
          notes: clientForm.notes.trim(),
          isClubMember,
        }),
      });
      setConfirmedBooking(res.booking);
      clearSelection();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSubmitError(err.message);
        setSelectedTime('');
        await loadDaySlots(selectedDate);
        await loadMonthAvailability();
        setStep(3);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Erreur lors de la réservation.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const goStep = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------------- SUCCESS SCREEN ----------------
  if (confirmedBooking) {
    const waText = `Bonjour La Zone SPA & Beauty, je viens de réserver en ligne.\nRéférence : ${confirmedBooking.reference}\nDate : ${formatDateLongFR(
      confirmedBooking.booking_date
    )} à ${confirmedBooking.start_time}\nSoins : ${confirmedBooking.items
      .map((i) => i.service_name)
      .join(', ')}\nPraticienne : ${confirmedBooking.staff_name}\nNom : ${confirmedBooking.client_name}`;
    const waUrl = buildWhatsAppUrl(settings.whatsapp, waText);

    return (
      <>
        <section className="page-hero">
          <div className="container" style={{ textAlign: 'center', maxWidth: '720px' }}>
            <CheckCircle2 size={46} color="var(--gold)" strokeWidth={1.3} style={{ margin: '0 auto 1rem' }} />
            <div className="overline overline-center" style={{ marginBottom: '0.85rem' }}>
              Rendez-vous confirmé
            </div>
            <h1 className="display-title" style={{ marginBottom: '0.8rem' }}>
              Merci, <em>{confirmedBooking.client_name.split(' ')[0]}</em>
            </h1>
            <p className="lead">
              Votre parenthèse bien-être est enregistrée avec succès. Nous avons hâte de vous accueillir
              chez La Zone SPA &amp; Beauty.
            </p>
          </div>
        </section>

        <section className="section-tight">
          <div className="container" style={{ maxWidth: '760px' }}>
            <div className="wizard-card" style={{ borderColor: 'var(--gold-hairline)' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  paddingBottom: '1.35rem',
                  marginBottom: '1.5rem',
                  borderBottom: '1px solid var(--border-strong)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.68rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                    Référence de réservation
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.1rem', color: 'var(--espresso)', letterSpacing: '0.06em' }}>
                    {confirmedBooking.reference}
                  </div>
                </div>
                <span className="badge badge-confirmed">Confirmé</span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '1.25rem',
                  marginBottom: '1.75rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                    Date &amp; Horaire
                  </div>
                  <div style={{ fontWeight: 500, marginTop: '0.25rem' }}>
                    {formatDateLongFR(confirmedBooking.booking_date)}
                  </div>
                  <div style={{ color: 'var(--gold)', fontWeight: 500 }}>
                    {confirmedBooking.start_time} – {confirmedBooking.end_time} ({formatDuration(confirmedBooking.total_duration_min)})
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                    Praticienne assignée
                  </div>
                  <div style={{ fontWeight: 500, marginTop: '0.25rem' }}>{confirmedBooking.staff_name}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)' }}>{confirmedBooking.staff_role}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                    Vos coordonnées
                  </div>
                  <div style={{ fontWeight: 500, marginTop: '0.25rem' }}>{confirmedBooking.client_phone}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)' }}>{confirmedBooking.client_email}</div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.25rem', marginBottom: '1.5rem' }}>
                <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.75rem' }}>
                  Prestations réservées
                </div>
                {confirmedBooking.items.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      paddingBlock: '0.5rem',
                      borderBottom: '1px dashed var(--border)',
                    }}
                  >
                    <span>
                      {item.service_name}{' '}
                      <span style={{ color: 'var(--taupe)', fontSize: '0.82rem' }}>
                        ({formatDuration(item.duration_min)})
                      </span>
                    </span>
                    <span style={{ fontWeight: 500 }}>{formatPrice(item.price_mad)}</span>
                  </div>
                ))}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    paddingTop: '1rem',
                    fontFamily: 'var(--font-display)',
                    fontSize: '1.65rem',
                  }}
                >
                  <span>Total à régler sur place</span>
                  <span style={{ color: 'var(--espresso)', fontWeight: 500 }}>
                    {formatPrice(confirmedBooking.total_price_mad)}
                  </span>
                </div>
              </div>

              {confirmedBooking.client_notes && (
                <div style={{ backgroundColor: 'var(--ivory-soft)', padding: '0.9rem 1.1rem', fontSize: '0.88rem', marginBottom: '1.5rem' }}>
                  <strong>Note particulière :</strong> {confirmedBooking.client_notes}
                </div>
              )}

              <div style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)', marginBottom: '1.75rem' }}>
                <strong>Adresse :</strong> {settings.address} — Merci de vous présenter 10 minutes avant
                le début de votre rituel.
              </div>

              <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => downloadBookingICS({ ...confirmedBooking, address: settings.address })}
                >
                  <Download size={14} /> Ajouter à l’agenda
                </button>
                <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn btn-gold btn-sm">
                  Envoyer sur WhatsApp
                </a>
                <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Imprimer
                </button>
                <Link to="/" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }}>
                  Retour à l’accueil
                </Link>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="overline" style={{ marginBottom: '0.8rem' }}>
            Réservation en ligne
          </div>
          <h1 className="display-title" style={{ marginBottom: '0.65rem' }}>
            Réservez votre <em>parenthèse</em>
          </h1>
          <p className="lead" style={{ maxWidth: '58ch' }}>
            Disponibilités en temps réel, attribution intelligente sans double réservation et confirmation
            immédiate.
          </p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          {/* Stepper */}
          <div className="stepper" role="navigation" aria-label="Étapes de réservation">
            {STEP_LABELS.map((s) => {
              const isDone = s.num < step;
              const isCurrent = s.num === step;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!isDone}
                  onClick={() => isDone && goStep(s.num)}
                  className={`stepper__item ${isCurrent ? 'is-active' : isDone ? 'is-done' : ''}`}
                >
                  <span className="stepper__num">{isDone ? <Check size={12} /> : s.num}</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {submitError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '1rem 1.25rem',
                backgroundColor: 'var(--rose-bg)',
                border: '1px solid rgba(143, 71, 66, 0.3)',
                color: 'var(--rose)',
                marginBottom: '1.5rem',
              }}
            >
              <AlertCircle size={18} />
              <span>{submitError}</span>
            </div>
          )}

          <div className="booking-layout">
            {/* LEFT MAIN WIZARD */}
            <div className="wizard-card">
              {/* STEP 1: SERVICES */}
              {step === 1 && (
                <div>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>
                      Étape 1 · Choisissez vos prestations
                    </h2>
                    <p style={{ color: 'var(--taupe-dark)', fontSize: '0.92rem' }}>
                      Vous pouvez sélectionner une ou plusieurs prestations à combiner lors de votre visite.
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '1rem', alignItems: 'center' }}>
                    <div style={{ position: 'relative', flex: '1 1 220px' }}>
                      <Search
                        size={15}
                        style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--taupe)' }}
                      />
                      <input
                        type="search"
                        className="input"
                        style={{ paddingLeft: '2.35rem', paddingBlock: '0.6rem', fontSize: '0.88rem' }}
                        placeholder="Filtrer par nom de soin..."
                        value={svcSearch}
                        onChange={(e) => setSvcSearch(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className={`cat-pill ${isClubMember ? 'is-active' : ''}`}
                      onClick={() => setIsClubMember(!isClubMember)}
                    >
                      Membre Club −20%
                    </button>
                  </div>

                  <div className="cat-pills" style={{ marginBottom: '1.25rem' }}>
                    <button
                      type="button"
                      className={`cat-pill ${catFilter === 'all' ? 'is-active' : ''}`}
                      onClick={() => setCatFilter('all')}
                    >
                      Toutes
                    </button>
                    {categories.map((c) => (
                      <button
                        type="button"
                        key={c.slug}
                        className={`cat-pill ${catFilter === c.slug ? 'is-active' : ''}`}
                        onClick={() => setCatFilter(c.slug)}
                      >
                        {c.short_name}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '520px', overflowY: 'auto', paddingRight: '0.25rem' }}>
                    {filteredServices.map((service) => {
                      const active = isSelected(service.id);
                      const price =
                        isClubMember && service.member_price_mad ? service.member_price_mad : service.price_mad;
                      return (
                        <button
                          type="button"
                          key={service.id}
                          onClick={() => toggleService(service)}
                          className={`booking-service-row ${active ? 'is-selected' : ''}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0 }}>
                            <div
                              style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '2px',
                                border: active ? '1px solid var(--espresso)' : '1px solid var(--border-strong)',
                                backgroundColor: active ? 'var(--espresso)' : 'var(--surface)',
                                color: 'var(--ivory)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {active && <Check size={13} />}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 500, color: 'var(--espresso)', fontSize: '0.95rem' }}>
                                {service.name}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--taupe)', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span>{service.subcategory}</span>
                                <span>·</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Clock size={11} /> {formatDuration(service.duration_min)}
                                </span>
                                {service.is_popular && (
                                  <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                    <Sparkles size={10} /> Populaire
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 500, color: 'var(--espresso)' }}>
                              {formatPrice(price, service.price_type)}
                            </div>
                            {service.member_price_mad && !isClubMember && (
                              <div style={{ fontSize: '0.7rem', color: 'var(--gold)' }}>
                                Club : {formatPrice(service.member_price_mad)}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={selectedServices.length === 0}
                      onClick={() => goStep(2)}
                    >
                      <span>Choisir la praticienne</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: STAFF */}
              {step === 2 && (
                <div>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>
                      Étape 2 · Choisissez votre praticienne
                    </h2>
                    <p style={{ color: 'var(--taupe-dark)', fontSize: '0.92rem' }}>
                      Confiez votre moment à l’une de nos expertes ou choisissez « Peu importe » pour accéder
                      au plus grand nombre de créneaux disponibles.
                    </p>
                  </div>

                  <div className="staff-grid">
                    <button
                      type="button"
                      className={`staff-card ${selectedStaffId === 'any' ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedStaffId('any');
                        setSelectedTime('');
                      }}
                    >
                      <div className="avatar-circle avatar-circle--dark">
                        <Sparkles size={16} />
                      </div>
                      <div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: 'var(--espresso)' }}>
                          Peu importe
                        </div>
                        <div style={{ fontSize: '0.74rem', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '0.3rem' }}>
                          Disponibilité maximale
                        </div>
                        <p style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)', lineHeight: 1.5 }}>
                          Nous vous attribuons automatiquement la première praticienne qualifiée disponible.
                        </p>
                      </div>
                    </button>

                    {staffList.map((member) => (
                      <button
                        type="button"
                        key={member.id}
                        className={`staff-card ${selectedStaffId === member.id ? 'is-selected' : ''}`}
                        onClick={() => {
                          setSelectedStaffId(member.id);
                          setSelectedTime('');
                        }}
                      >
                        <div className="avatar-circle">{member.initials}</div>
                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: 'var(--espresso)' }}>
                            {member.name}
                          </div>
                          <div style={{ fontSize: '0.74rem', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.3rem' }}>
                            {member.role}
                          </div>
                          <p style={{ fontSize: '0.83rem', color: 'var(--taupe-dark)', lineHeight: 1.5 }}>
                            {member.bio}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', gap: '1rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline" onClick={() => goStep(1)}>
                      <ArrowLeft size={14} /> Retour
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => goStep(3)}>
                      <span>Choisir la date &amp; l’heure</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: DATE & TIME */}
              {step === 3 && (
                <div>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>
                      Étape 3 · Date &amp; créneau horaire
                    </h2>
                    <p style={{ color: 'var(--taupe-dark)', fontSize: '0.92rem' }}>
                      Les créneaux déjà réservés sont automatiquement verrouillés. Fermé le lundi.
                    </p>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
                    {/* Calendar */}
                    <div className="calendar-box">
                      <div className="calendar-header">
                        <button
                          type="button"
                          onClick={prevMonth}
                          disabled={!canGoPrevMonth}
                          aria-label="Mois précédent"
                          style={{ padding: '0.35rem', opacity: canGoPrevMonth ? 1 : 0.3 }}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
                          {getMonthLabelFR(calYear, calMonth)}
                        </div>
                        <button type="button" onClick={nextMonth} aria-label="Mois suivant" style={{ padding: '0.35rem' }}>
                          <ChevronRight size={18} />
                        </button>
                      </div>

                      <div className="calendar-grid">
                        {DOW_LABELS.map((d) => (
                          <div key={d} className="calendar-dow">
                            {d}
                          </div>
                        ))}
                        {calendarCells.map((cell, i) => {
                          if (!cell) return <div key={`empty-${i}`} />;
                          const info = monthDays[cell.dateStr];
                          const isSelectable = info && (info.status === 'available' || info.status === 'limited');
                          const isSel = selectedDate === cell.dateStr;
                          const cls = [
                            'calendar-day',
                            isSelectable ? 'is-available' : 'is-disabled',
                            info?.status === 'limited' ? 'is-limited' : '',
                            isSel ? 'is-selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <button
                              type="button"
                              key={cell.dateStr}
                              className={cls}
                              disabled={!isSelectable || monthLoading}
                              title={info?.reason || (isSelectable ? `${info?.openSlots} créneaux disponibles` : 'Indisponible')}
                              onClick={() => {
                                setSelectedDate(cell.dateStr);
                                setSelectedTime('');
                              }}
                            >
                              {cell.day}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem', fontSize: '0.72rem', color: 'var(--taupe)' }}>
                        <span>● Disponible</span>
                        <span style={{ color: 'var(--amber)' }}>● Peu de créneaux</span>
                        <span style={{ textDecoration: 'line-through' }}>Complet / Fermé</span>
                      </div>
                    </div>

                    {/* Time slots */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.9rem', fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
                        <CalendarIcon size={16} color="var(--gold)" />
                        <span>{selectedDate ? formatDateLongFR(selectedDate) : 'Choisissez une date'}</span>
                      </div>

                      {slotsLoading ? (
                        <div style={{ padding: '2rem', color: 'var(--taupe)', fontSize: '0.9rem' }}>
                          Vérification des disponibilités...
                        </div>
                      ) : !dayAvailability || !dayAvailability.isOpen ? (
                        <div style={{ padding: '1.5rem', backgroundColor: 'var(--ivory-soft)', border: '1px solid var(--border)', color: 'var(--taupe-dark)', fontSize: '0.9rem' }}>
                          {dayAvailability?.reason || 'Sélectionnez un jour ouvert sur le calendrier.'}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                          {morningSlots.length > 0 && (
                            <div>
                              <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.55rem' }}>
                                Matinée
                              </div>
                              <div className="slots-grid">
                                {morningSlots.map((slot) => (
                                  <button
                                    type="button"
                                    key={slot.time}
                                    disabled={!slot.available}
                                    title={slot.available ? `Disponible (${slot.availableStaffCount} praticienne${slot.availableStaffCount > 1 ? 's' : ''})` : slot.reason || 'Réservé'}
                                    className={`slot-btn ${selectedTime === slot.time ? 'is-selected' : ''}`}
                                    onClick={() => setSelectedTime(slot.time)}
                                  >
                                    {slot.time}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {afternoonSlots.length > 0 && (
                            <div>
                              <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.55rem' }}>
                                Après-midi
                              </div>
                              <div className="slots-grid">
                                {afternoonSlots.map((slot) => (
                                  <button
                                    type="button"
                                    key={slot.time}
                                    disabled={!slot.available}
                                    title={slot.available ? `Disponible (${slot.availableStaffCount} praticienne${slot.availableStaffCount > 1 ? 's' : ''})` : slot.reason || 'Réservé'}
                                    className={`slot-btn ${selectedTime === slot.time ? 'is-selected' : ''}`}
                                    onClick={() => setSelectedTime(slot.time)}
                                  >
                                    {slot.time}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', gap: '1rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline" onClick={() => goStep(2)}>
                      <ArrowLeft size={14} /> Retour
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!selectedDate || !selectedTime}
                      onClick={() => goStep(4)}
                    >
                      <span>Mes coordonnées</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: CLIENT INFO */}
              {step === 4 && (
                <form onSubmit={validateStep4AndNext}>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>
                      Étape 4 · Vos informations personnelles
                    </h2>
                    <p style={{ color: 'var(--taupe-dark)', fontSize: '0.92rem' }}>
                      Ces coordonnées permettent de confirmer votre rendez-vous et de personnaliser votre accueil.
                    </p>
                  </div>

                  {formError && (
                    <div
                      style={{
                        padding: '0.8rem 1rem',
                        backgroundColor: 'var(--rose-bg)',
                        color: 'var(--rose)',
                        marginBottom: '1rem',
                        fontSize: '0.88rem',
                      }}
                    >
                      {formError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                    <div className="field">
                      <label htmlFor="b-name">Nom et prénom *</label>
                      <input
                        id="b-name"
                        className="input"
                        required
                        value={clientForm.fullName}
                        onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })}
                        placeholder="Ex. Nadia Benali"
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                      <div className="field">
                        <label htmlFor="b-phone">Numéro de téléphone *</label>
                        <input
                          id="b-phone"
                          type="tel"
                          className="input"
                          required
                          value={clientForm.phone}
                          onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                          placeholder="06 XX XX XX XX"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="b-email">Adresse e-mail *</label>
                        <input
                          id="b-email"
                          type="email"
                          className="input"
                          required
                          value={clientForm.email}
                          onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                          placeholder="nadia@exemple.ma"
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="b-notes">Commentaires ou demandes particulières</label>
                      <textarea
                        id="b-notes"
                        className="textarea"
                        value={clientForm.notes}
                        onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
                        placeholder="Senteur souhaitée (Jasmin & Vanille, Fleur d’Orient...), sensibilité cutanée, préférence d’intensité..."
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', gap: '1rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline" onClick={() => goStep(3)}>
                      <ArrowLeft size={14} /> Retour
                    </button>
                    <button type="submit" className="btn btn-primary">
                      <span>Vérifier le récapitulatif</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 5: SUMMARY & CONFIRM */}
              {step === 5 && (
                <div>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>
                      Étape 5 · Récapitulatif &amp; confirmation
                    </h2>
                    <p style={{ color: 'var(--taupe-dark)', fontSize: '0.92rem' }}>
                      Vérifiez les détails ci-dessous avant de valider définitivement votre réservation.
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div style={{ padding: '1.25rem', backgroundColor: 'var(--ivory-soft)', border: '1px solid var(--border)' }}>
                      <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '0.65rem' }}>
                        Prestations choisies
                      </div>
                      {selectedServices.map((s) => {
                        const p = isClubMember && s.member_price_mad ? s.member_price_mad : s.price_mad;
                        return (
                          <div
                            key={s.id}
                            style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: '0.4rem', borderBottom: '1px solid var(--border)' }}
                          >
                            <span>
                              {s.name}{' '}
                              <span style={{ color: 'var(--taupe)', fontSize: '0.82rem' }}>
                                ({formatDuration(s.duration_min)})
                              </span>
                            </span>
                            <strong>{formatPrice(p, s.price_type)}</strong>
                          </div>
                        );
                      })}
                      <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.85rem', alignItems: 'baseline' }}>
                        <span>Durée totale : <strong>{formatDuration(totalDuration)}</strong></span>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', color: 'var(--espresso)' }}>
                          {formatPrice(totalPrice)}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
                      <div style={{ padding: '1.2rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)' }}>
                        <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.4rem' }}>
                          Date &amp; heure
                        </div>
                        <div style={{ fontWeight: 500 }}>{formatDateLongFR(selectedDate)}</div>
                        <div style={{ color: 'var(--gold)', fontWeight: 500 }}>{selectedTime}</div>
                      </div>
                      <div style={{ padding: '1.2rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)' }}>
                        <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.4rem' }}>
                          Praticienne
                        </div>
                        <div style={{ fontWeight: 500 }}>
                          {selectedStaffObj ? selectedStaffObj.name : 'Peu importe (attribution automatique)'}
                        </div>
                      </div>
                      <div style={{ padding: '1.2rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)' }}>
                        <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.4rem' }}>
                          Cliente
                        </div>
                        <div style={{ fontWeight: 500 }}>{clientForm.fullName}</div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)' }}>{clientForm.phone}</div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)' }}>{clientForm.email}</div>
                      </div>
                    </div>

                    {clientForm.notes && (
                      <div style={{ padding: '1rem 1.2rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)', fontSize: '0.9rem' }}>
                        <strong>Demande particulière :</strong> {clientForm.notes}
                      </div>
                    )}

                    <div style={{ fontSize: '0.82rem', color: 'var(--taupe-dark)' }}>
                      Règlement sur place le jour de votre soin. Annulation ou modification gratuite auprès de notre équipe.
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', gap: '1rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline" onClick={() => goStep(4)}>
                      <ArrowLeft size={14} /> Modifier
                    </button>
                    <button
                      type="button"
                      className="btn btn-gold"
                      disabled={submitting}
                      onClick={handleConfirmBooking}
                    >
                      <CheckCircle2 size={16} />
                      <span>{submitting ? 'Validation en cours...' : 'Confirmer ma réservation'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT LIVE SUMMARY */}
            <aside className="summary-card" aria-label="Récapitulatif en direct">
              <div className="overline" style={{ marginBottom: '0.6rem' }}>
                Votre sélection
              </div>
              <h3 style={{ fontSize: '1.65rem', marginBottom: '1.1rem' }}>Récapitulatif</h3>

              {selectedServices.length === 0 ? (
                <p style={{ fontSize: '0.88rem', color: 'var(--taupe)', fontStyle: 'italic' }}>
                  Aucun soin sélectionné pour le moment. Choisissez une ou plusieurs prestations à gauche.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.25rem' }}>
                  {selectedServices.map((s) => {
                    const p = isClubMember && s.member_price_mad ? s.member_price_mad : s.price_mad;
                    return (
                      <div
                        key={s.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '0.6rem',
                          paddingBottom: '0.65rem',
                          borderBottom: '1px solid var(--border)',
                          fontSize: '0.88rem',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--espresso)' }}>{s.name}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--taupe)' }}>
                            {formatDuration(s.duration_min)} · {formatPrice(p, s.price_type)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeService(s.id)}
                          aria-label={`Retirer ${s.name}`}
                          style={{ color: 'var(--taupe)', padding: '2px' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.86rem', color: 'var(--taupe-dark)', marginBottom: '1.1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <User size={14} color="var(--gold)" />
                  <span>{selectedStaffObj ? selectedStaffObj.name : 'Praticienne : Peu importe'}</span>
                </div>
                {selectedDate && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CalendarIcon size={14} color="var(--gold)" />
                    <span>
                      {formatDateLongFR(selectedDate)}
                      {selectedTime ? ` à ${selectedTime}` : ''}
                    </span>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Clock size={14} color="var(--gold)" />
                  <span>Durée totale : {formatDuration(totalDuration)}</span>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border-strong)',
                }}
              >
                <span style={{ fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                  Total estimé
                </span>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', color: 'var(--espresso)', fontWeight: 500 }}>
                  {formatPrice(totalPrice)}
                </span>
              </div>
              {isClubMember && (
                <div style={{ marginTop: '0.5rem', fontSize: '0.74rem', color: 'var(--gold)', textAlign: 'right' }}>
                  Tarif privilège Club La Zone appliqué
                </div>
              )}
            </aside>
          </div>
        </div>
      </section>
    </>
  );
};
