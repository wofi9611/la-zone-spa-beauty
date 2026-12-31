import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Sparkles,
  Users,
  Clock,
  UserCheck,
  MessageSquare,
  Settings,
  LogOut,
  Plus,
  Edit3,
  Trash2,
  X,
  Check,
  ArrowLeft,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { apiFetch, setStoredToken } from '../lib/api';
import type {
  BlockedSlot,
  Booking,
  BookingStatus,
  ClientSummary,
  ContactMessage,
  Review,
  Service,
  SiteSettings,
  StaffMember,
  StaffSchedule,
} from '../lib/types';
import { formatDateShortFR, formatDuration, formatPrice, getStatusLabel, todayISO } from '../lib/format';
import { BrandMark } from '../components/BrandMark';
import { useApp } from '../components/AppContext';

type TabKey = 'overview' | 'bookings' | 'services' | 'staff' | 'blocks' | 'clients' | 'feedback' | 'settings';

const DAYS_ORDER = [
  { dow: 1, label: 'Lundi' },
  { dow: 2, label: 'Mardi' },
  { dow: 3, label: 'Mercredi' },
  { dow: 4, label: 'Jeudi' },
  { dow: 5, label: 'Vendredi' },
  { dow: 6, label: 'Samedi' },
  { dow: 0, label: 'Dimanche' },
];

export const AdminPage: React.FC = () => {
  const { bootstrap, refreshBootstrap, showToast } = useApp();
  const [authUser, setAuthUser] = useState<{ id: number; email: string; name: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>('overview');

  // Data stores
  const [overview, setOverview] = useState<any>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingFilter, setBookingFilter] = useState({ status: 'all', search: '', date: '' });
  const [services, setServices] = useState<Service[]>([]);
  const [serviceCatFilter, setServiceCatFilter] = useState('all');
  const [serviceSearch, setServiceSearch] = useState('');
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [blocks, setBlocks] = useState<BlockedSlot[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientDetail, setSelectedClientDetail] = useState<{ client: any; bookings: Booking[] } | null>(null);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings>({});
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  // Modals
  const [editingService, setEditingService] = useState<Partial<Service> | null>(null);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    booking_date: '',
    start_time: '',
    staff_id: 0,
    status: 'confirmed' as BookingStatus,
    admin_notes: '',
  });
  const [editingStaff, setEditingStaff] = useState<Partial<StaffMember> | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<{ member: StaffMember; schedules: StaffSchedule[] } | null>(null);
  const [blockForm, setBlockForm] = useState({
    staff_id: '',
    block_date: todayISO(),
    start_time: '10:00',
    end_time: '20:00',
    reason: '',
  });

  const categories = bootstrap?.categories || [];

  // Check session
  useEffect(() => {
    apiFetch<{ user: any }>('/api/auth/me')
      .then((res) => setAuthUser(res.user))
      .catch(() => setAuthUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const loadAll = useCallback(async () => {
    if (!authUser) return;
    try {
      const [ov, bk, sv, st, bl, cl, mg, rv, se] = await Promise.all([
        apiFetch<any>('/api/admin/overview'),
        apiFetch<{ bookings: Booking[] }>('/api/admin/bookings'),
        apiFetch<{ services: Service[] }>('/api/admin/services'),
        apiFetch<{ staff: StaffMember[] }>('/api/admin/staff'),
        apiFetch<{ blockedSlots: BlockedSlot[] }>('/api/admin/blocked-slots'),
        apiFetch<{ clients: ClientSummary[] }>('/api/admin/clients'),
        apiFetch<{ messages: ContactMessage[] }>('/api/admin/messages'),
        apiFetch<{ reviews: Review[] }>('/api/admin/reviews'),
        apiFetch<{ settings: SiteSettings }>('/api/admin/settings'),
      ]);
      setOverview(ov);
      setBookings(bk.bookings);
      setServices(sv.services);
      setStaff(st.staff);
      setBlocks(bl.blockedSlots);
      setClients(cl.clients);
      setMessages(mg.messages);
      setReviews(rv.reviews);
      setSettingsForm(se.settings);
    } catch (err: any) {
      if (err.status === 401) {
        setAuthUser(null);
        setStoredToken(null);
      } else {
        showToast(err.message || 'Erreur lors du chargement des données.');
      }
    }
  }, [authUser, showToast]);

  useEffect(() => {
    if (authUser) loadAll();
  }, [authUser, loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await apiFetch<{ token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      setStoredToken(res.token);
      setAuthUser(res.user);
      setLoginForm({ email: '', password: '' });
    } catch (err: any) {
      setLoginError(err.message || 'Connexion impossible.');
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    setAuthUser(null);
  };

  // ---- Booking actions ----
  const updateBookingStatus = async (id: number, status: BookingStatus) => {
    try {
      await apiFetch(`/api/admin/bookings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Statut mis à jour : ${getStatusLabel(status)}`);
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const openReschedule = (b: Booking) => {
    setEditingBooking(b);
    setRescheduleForm({
      booking_date: b.booking_date,
      start_time: b.start_time,
      staff_id: b.staff_id,
      status: b.status,
      admin_notes: b.admin_notes || '',
    });
  };

  const saveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    try {
      await apiFetch(`/api/admin/bookings/${editingBooking.id}`, {
        method: 'PATCH',
        body: JSON.stringify(rescheduleForm),
      });
      showToast('Rendez-vous mis à jour avec succès.');
      setEditingBooking(null);
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const deleteBooking = async (id: number) => {
    if (!window.confirm('Supprimer définitivement ce rendez-vous ?')) return;
    try {
      await apiFetch(`/api/admin/bookings/${id}`, { method: 'DELETE' });
      showToast('Rendez-vous supprimé.');
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  // ---- Service actions ----
  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    try {
      if (editingService.id) {
        await apiFetch(`/api/admin/services/${editingService.id}`, {
          method: 'PATCH',
          body: JSON.stringify(editingService),
        });
        showToast('Prestation modifiée.');
      } else {
        await apiFetch('/api/admin/services', {
          method: 'POST',
          body: JSON.stringify(editingService),
        });
        showToast('Nouvelle prestation ajoutée.');
      }
      setEditingService(null);
      await Promise.all([loadAll(), refreshBootstrap()]);
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const deleteService = async (id: number) => {
    if (!window.confirm('Supprimer cette prestation du catalogue ?')) return;
    try {
      await apiFetch(`/api/admin/services/${id}`, { method: 'DELETE' });
      showToast('Prestation supprimée.');
      await Promise.all([loadAll(), refreshBootstrap()]);
    } catch (err: any) {
      showToast(err.message);
    }
  };

  // ---- Staff & Schedule actions ----
  const saveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    try {
      if (editingStaff.id) {
        await apiFetch(`/api/admin/staff/${editingStaff.id}`, {
          method: 'PATCH',
          body: JSON.stringify(editingStaff),
        });
        showToast('Membre mis à jour.');
      } else {
        await apiFetch('/api/admin/staff', {
          method: 'POST',
          body: JSON.stringify(editingStaff),
        });
        showToast('Membre ajouté à l’équipe.');
      }
      setEditingStaff(null);
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const deleteStaff = async (id: number) => {
    if (!window.confirm('Supprimer cette praticienne ?')) return;
    try {
      await apiFetch(`/api/admin/staff/${id}`, { method: 'DELETE' });
      showToast('Praticienne supprimée.');
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const saveSchedules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    try {
      await apiFetch(`/api/admin/staff/${scheduleTarget.member.id}/schedules`, {
        method: 'PUT',
        body: JSON.stringify({ schedules: scheduleTarget.schedules }),
      });
      showToast(`Horaires enregistrés pour ${scheduleTarget.member.name}.`);
      setScheduleTarget(null);
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  // ---- Blocked slots ----
  const createBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/blocked-slots', {
        method: 'POST',
        body: JSON.stringify({
          staff_id: blockForm.staff_id ? Number(blockForm.staff_id) : null,
          block_date: blockForm.block_date,
          start_time: blockForm.start_time,
          end_time: blockForm.end_time,
          reason: blockForm.reason,
        }),
      });
      showToast('Indisponibilité ajoutée.');
      setBlockForm({ ...blockForm, reason: '' });
      await loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const removeBlock = async (id: number) => {
    await apiFetch(`/api/admin/blocked-slots/${id}`, { method: 'DELETE' });
    showToast('Blocage retiré.');
    await loadAll();
  };

  // ---- Clients ----
  const openClient = async (id: number) => {
    try {
      const data = await apiFetch<{ client: any; bookings: Booking[] }>(`/api/admin/clients/${id}`);
      setSelectedClientDetail(data);
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const saveClientNotes = async () => {
    if (!selectedClientDetail) return;
    await apiFetch(`/api/admin/clients/${selectedClientDetail.client.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ notes: selectedClientDetail.client.notes }),
    });
    showToast('Notes cliente enregistrées.');
    await loadAll();
  };

  // ---- Settings ----
  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: settingsForm }),
      });
      await refreshBootstrap();
      showToast('Paramètres enregistrés avec succès.');
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      showToast('Mot de passe mis à jour.');
    } catch (err: any) {
      showToast(err.message);
    }
  };

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--taupe)' }}>
        Chargement de l’espace administration...
      </div>
    );
  }

  // ---------------- LOGIN SCREEN ----------------
  if (!authUser) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          backgroundColor: 'var(--espresso)',
          backgroundImage: 'radial-gradient(circle at 30% 20%, rgba(180,146,87,0.14), transparent 50%)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            backgroundColor: 'var(--ivory)',
            border: '1px solid var(--gold-hairline)',
            padding: '2.6rem 2.2rem',
            boxShadow: 'var(--shadow-elevated)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={{ display: 'inline-flex', color: 'var(--espresso)', marginBottom: '0.75rem' }}>
              <BrandMark size={46} />
            </div>
            <h1 style={{ fontSize: '2rem', marginBottom: '0.35rem' }}>Espace Direction</h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)' }}>
              La Zone SPA &amp; Beauty · Administration sécurisée
            </p>
          </div>

          {loginError && (
            <div
              style={{
                padding: '0.75rem 1rem',
                backgroundColor: 'var(--rose-bg)',
                color: 'var(--rose)',
                fontSize: '0.85rem',
                marginBottom: '1.1rem',
              }}
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <div className="field">
              <label htmlFor="admin-email">E-mail</label>
              <input
                id="admin-email"
                type="email"
                className="input"
                required
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                placeholder="admin@lazonespa.ma"
              />
            </div>
            <div className="field">
              <label htmlFor="admin-pw">Mot de passe</label>
              <input
                id="admin-pw"
                type="password"
                className="input"
                required
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                placeholder="••••••••"
              />
            </div>
            <button className="btn btn-primary" style={{ marginTop: '0.4rem' }}>
              <ShieldCheck size={15} /> Se connecter
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '1.75rem' }}>
            <Link to="/" style={{ fontSize: '0.8rem', color: 'var(--taupe-dark)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <ArrowLeft size={13} /> Retour au site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Filtered views
  const filteredBookings = bookings.filter((b) => {
    if (bookingFilter.status !== 'all' && b.status !== bookingFilter.status) return false;
    if (bookingFilter.date && b.booking_date !== bookingFilter.date) return false;
    if (bookingFilter.search.trim()) {
      const q = bookingFilter.search.toLowerCase();
      if (!`${b.reference} ${b.client_name} ${b.client_phone} ${b.staff_name}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const filteredServices = services.filter((s) => {
    if (serviceCatFilter !== 'all' && s.category_slug !== serviceCatFilter) return false;
    if (serviceSearch.trim() && !`${s.name} ${s.subcategory}`.toLowerCase().includes(serviceSearch.toLowerCase())) return false;
    return true;
  });

  const filteredClients = clients.filter((c) => {
    if (!clientSearch.trim()) return true;
    return `${c.full_name} ${c.email} ${c.phone}`.toLowerCase().includes(clientSearch.toLowerCase());
  });

  const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: any; badge?: number }> = [
    { key: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
    { key: 'bookings', label: 'Rendez-vous', icon: Calendar, badge: overview?.kpis?.upcomingBookings },
    { key: 'services', label: 'Prestations', icon: Sparkles },
    { key: 'staff', label: 'Équipe & Horaires', icon: Users },
    { key: 'blocks', label: 'Disponibilités', icon: Clock },
    { key: 'clients', label: 'Clientes', icon: UserCheck },
    { key: 'feedback', label: 'Avis & Messages', icon: MessageSquare, badge: overview?.kpis?.unreadMessages || undefined },
    { key: 'settings', label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="admin-shell">
      {/* Sidebar */}
      <aside className="admin-sidebar">
        <Link to="/" className="nav__brand" style={{ marginBottom: '2rem', color: 'var(--ivory)' }}>
          <BrandMark size={34} />
          <span className="nav__brand-text">
            <span className="nav__brand-name" style={{ fontSize: '1.2rem' }}>La Zone</span>
            <span className="nav__brand-sub">Administration</span>
          </span>
        </Link>

        <nav style={{ flex: 1 }}>
          {NAV_ITEMS.map(({ key, label, icon: Icon, badge }) => (
            <button
              key={key}
              className={`admin-nav-btn ${tab === key ? 'is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              <Icon size={16} strokeWidth={1.6} />
              <span style={{ flex: 1 }}>{label}</span>
              {badge != null && badge > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    padding: '0.1rem 0.45rem',
                    borderRadius: '999px',
                    backgroundColor: tab === key ? 'rgba(33,23,18,0.18)' : 'rgba(200,171,117,0.22)',
                    color: tab === key ? 'var(--espresso)' : 'var(--gold-light)',
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '1.2rem', marginTop: '1.5rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--champagne)', marginBottom: '0.2rem' }}>
            {authUser.name}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'rgba(250,247,242,0.52)', marginBottom: '1rem' }}>
            {authUser.email}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Link to="/" className="btn btn-outline-light btn-sm" style={{ flex: 1, padding: '0.5rem' }}>
              Site
            </Link>
            <button className="btn btn-outline-light btn-sm" style={{ flex: 1, padding: '0.5rem' }} onClick={handleLogout}>
              <LogOut size={13} /> Sortir
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="admin-main">
        {/* OVERVIEW */}
        {tab === 'overview' && overview && (
          <div>
            <div style={{ marginBottom: '1.8rem' }}>
              <div className="overline" style={{ marginBottom: '0.5rem' }}>Tableau de bord</div>
              <h1 style={{ fontSize: '2.2rem' }}>Vue d’ensemble</h1>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-card__label">Rendez-vous aujourd’hui</div>
                <div className="kpi-card__val">{overview.kpis.todayBookings}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-card__label">Rendez-vous à venir</div>
                <div className="kpi-card__val">{overview.kpis.upcomingBookings}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-card__label">Chiffre d’affaires réservé</div>
                <div className="kpi-card__val">{formatPrice(overview.kpis.totalRevenue)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-card__label">Clientes enregistrées</div>
                <div className="kpi-card__val">{overview.kpis.clientsCount}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
              <div className="admin-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.1rem' }}>
                  <h2 style={{ fontSize: '1.5rem' }}>Prochains rendez-vous</h2>
                  <button className="btn btn-ghost btn-sm" onClick={() => setTab('bookings')}>Tout voir</button>
                </div>
                {overview.nextAppointments.length === 0 ? (
                  <p style={{ color: 'var(--taupe)' }}>Aucun rendez-vous à venir.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {overview.nextAppointments.map((b: Booking) => (
                      <div
                        key={b.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '1rem',
                          padding: '0.9rem',
                          border: '1px solid var(--border)',
                          backgroundColor: 'var(--ivory)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--espresso)' }}>{b.client_name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--taupe-dark)' }}>
                            {formatDateShortFR(b.booking_date)} · {b.start_time} avec <strong>{b.staff_name}</strong>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--taupe)' }}>
                            {b.items.map((i) => i.service_name).join(', ')}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span className={`badge badge-${b.status}`}>{getStatusLabel(b.status)}</span>
                          <div style={{ fontWeight: 500, marginTop: '0.35rem', fontSize: '0.88rem' }}>
                            {formatPrice(b.total_price_mad)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="admin-panel">
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1.1rem' }}>Soins les plus demandés</h2>
                {overview.topServices.length === 0 ? (
                  <p style={{ color: 'var(--taupe)' }}>Aucune donnée pour le moment.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    {overview.topServices.map((ts: any) => (
                      <div
                        key={ts.service_name}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingBottom: '0.65rem',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 500 }}>{ts.service_name}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--taupe)' }}>
                            {ts.bookings_count} réservation{ts.bookings_count > 1 ? 's' : ''}
                          </div>
                        </div>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem' }}>
                          {formatPrice(ts.revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* BOOKINGS */}
        {tab === 'bookings' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <div className="overline" style={{ marginBottom: '0.5rem' }}>Agenda</div>
                <h1 style={{ fontSize: '2.2rem' }}>Rendez-vous ({filteredBookings.length})</h1>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <input
                  className="input"
                  style={{ width: '210px', paddingBlock: '0.55rem' }}
                  placeholder="Rechercher..."
                  value={bookingFilter.search}
                  onChange={(e) => setBookingFilter({ ...bookingFilter, search: e.target.value })}
                />
                <input
                  type="date"
                  className="input"
                  style={{ width: '165px', paddingBlock: '0.55rem' }}
                  value={bookingFilter.date}
                  onChange={(e) => setBookingFilter({ ...bookingFilter, date: e.target.value })}
                />
                <select
                  className="select"
                  style={{ width: '160px', paddingBlock: '0.55rem' }}
                  value={bookingFilter.status}
                  onChange={(e) => setBookingFilter({ ...bookingFilter, status: e.target.value })}
                >
                  <option value="all">Tous statuts</option>
                  <option value="confirmed">Confirmés</option>
                  <option value="pending">En attente</option>
                  <option value="completed">Terminés</option>
                  <option value="cancelled">Annulés</option>
                </select>
              </div>
            </div>

            <div className="admin-panel">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Référence</th>
                    <th>Cliente</th>
                    <th>Prestations</th>
                    <th>Praticienne</th>
                    <th>Date &amp; heure</th>
                    <th>Total</th>
                    <th>Statut</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{b.reference}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{b.client_name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--taupe)' }}>{b.client_phone}</div>
                      </td>
                      <td style={{ maxWidth: '240px', fontSize: '0.84rem' }}>
                        {b.items.map((i) => i.service_name).join(', ')}
                        <div style={{ color: 'var(--taupe)', fontSize: '0.75rem' }}>
                          {formatDuration(b.total_duration_min)}
                        </div>
                      </td>
                      <td>{b.staff_name}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {formatDateShortFR(b.booking_date)}
                        <div style={{ color: 'var(--gold)', fontSize: '0.82rem' }}>
                          {b.start_time} – {b.end_time}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>{formatPrice(b.total_price_mad)}</td>
                      <td>
                        <select
                          className="select"
                          style={{ padding: '0.3rem 0.5rem', fontSize: '0.78rem', width: '120px' }}
                          value={b.status}
                          onChange={(e) => updateBookingStatus(b.id, e.target.value as BookingStatus)}
                        >
                          <option value="pending">En attente</option>
                          <option value="confirmed">Confirmé</option>
                          <option value="completed">Terminé</option>
                          <option value="cancelled">Annulé</option>
                        </select>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          <button className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem' }} onClick={() => openReschedule(b)} title="Modifier">
                            <Edit3 size={13} />
                          </button>
                          <button className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem', color: 'var(--rose)' }} onClick={() => deleteBooking(b.id)} title="Supprimer">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SERVICES CRUD */}
        {tab === 'services' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <div className="overline" style={{ marginBottom: '0.5rem' }}>Catalogue</div>
                <h1 style={{ fontSize: '2.2rem' }}>Prestations ({filteredServices.length})</h1>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <input
                  className="input"
                  style={{ width: '210px', paddingBlock: '0.55rem' }}
                  placeholder="Rechercher..."
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                />
                <select
                  className="select"
                  style={{ width: '190px', paddingBlock: '0.55rem' }}
                  value={serviceCatFilter}
                  onChange={(e) => setServiceCatFilter(e.target.value)}
                >
                  <option value="all">Toutes catégories</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setEditingService({
                      category_slug: categories[0]?.slug || 'hammam',
                      subcategory: '',
                      name: '',
                      description: '',
                      duration_min: 60,
                      price_mad: 200,
                      price_type: 'FIXED',
                      member_price_mad: null,
                      image_url: '',
                      is_popular: false,
                      is_active: true,
                    })
                  }
                >
                  <Plus size={14} /> Ajouter
                </button>
              </div>
            </div>

            <div className="admin-panel">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Prestation</th>
                    <th>Catégorie</th>
                    <th>Durée</th>
                    <th>Tarif</th>
                    <th>Club</th>
                    <th>Statut</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredServices.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 500, color: 'var(--espresso)' }}>
                          {s.name}{' '}
                          {s.is_popular && <span className="badge badge-gold" style={{ marginLeft: '6px' }}>Top</span>}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--taupe)' }}>{s.subcategory}</div>
                      </td>
                      <td>{categories.find((c) => c.slug === s.category_slug)?.short_name || s.category_slug}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDuration(s.duration_min)}</td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>{formatPrice(s.price_mad, s.price_type)}</td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--gold)' }}>
                        {s.member_price_mad ? formatPrice(s.member_price_mad) : '—'}
                      </td>
                      <td>
                        <span className={`badge ${s.is_active ? 'badge-confirmed' : 'badge-cancelled'}`}>
                          {s.is_active ? 'Actif' : 'Masqué'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          <button className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem' }} onClick={() => setEditingService(s)}>
                            <Edit3 size={13} />
                          </button>
                          <button className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem', color: 'var(--rose)' }} onClick={() => deleteService(s.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STAFF & SCHEDULES */}
        {tab === 'staff' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <div className="overline" style={{ marginBottom: '0.5rem' }}>Ressources humaines</div>
                <h1 style={{ fontSize: '2.2rem' }}>Équipe &amp; horaires ({staff.length})</h1>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() =>
                  setEditingStaff({ name: '', role: '', bio: '', specialty_categories: ['hammam'], is_active: true })
                }
              >
                <Plus size={14} /> Ajouter une praticienne
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.15rem' }}>
              {staff.map((m) => (
                <div key={m.id} className="admin-panel" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem', marginBottom: '0.85rem' }}>
                    <div className="avatar-circle">{m.initials}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', color: 'var(--espresso)' }}>
                        {m.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--taupe)' }}>{m.role}</div>
                    </div>
                    <span className={`badge ${m.is_active ? 'badge-confirmed' : 'badge-cancelled'}`}>
                      {m.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--taupe-dark)', marginBottom: '0.9rem' }}>{m.bio}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '1rem' }}>
                    {m.specialty_categories.map((slug) => (
                      <span key={slug} className="badge badge-completed">
                        {categories.find((c) => c.slug === slug)?.short_name || slug}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setScheduleTarget({ member: m, schedules: m.schedules || [] })}
                    >
                      <Clock size={13} /> Horaires
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => setEditingStaff(m)}>
                      <Edit3 size={13} /> Modifier
                    </button>
                    <button className="btn btn-outline btn-sm" style={{ color: 'var(--rose)' }} onClick={() => deleteStaff(m.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BLOCKED SLOTS */}
        {tab === 'blocks' && (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <div className="overline" style={{ marginBottom: '0.5rem' }}>Calendrier</div>
              <h1 style={{ fontSize: '2.2rem' }}>Indisponibilités &amp; blocages</h1>
            </div>

            <form onSubmit={createBlock} className="admin-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem', alignItems: 'end' }}>
              <div className="field">
                <label>Portée</label>
                <select className="select" value={blockForm.staff_id} onChange={(e) => setBlockForm({ ...blockForm, staff_id: e.target.value })}>
                  <option value="">Tout le spa (fermeture)</option>
                  {staff.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Date</label>
                <input type="date" className="input" required value={blockForm.block_date} onChange={(e) => setBlockForm({ ...blockForm, block_date: e.target.value })} />
              </div>
              <div className="field">
                <label>Début</label>
                <input type="time" className="input" required value={blockForm.start_time} onChange={(e) => setBlockForm({ ...blockForm, start_time: e.target.value })} />
              </div>
              <div className="field">
                <label>Fin</label>
                <input type="time" className="input" required value={blockForm.end_time} onChange={(e) => setBlockForm({ ...blockForm, end_time: e.target.value })} />
              </div>
              <div className="field">
                <label>Motif</label>
                <input className="input" placeholder="Ex. Congé, formation..." value={blockForm.reason} onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })} />
              </div>
              <button className="btn btn-primary btn-sm" style={{ height: '44px' }}>
                <Plus size={14} /> Bloquer
              </button>
            </form>

            <div className="admin-panel">
              {blocks.length === 0 ? (
                <p style={{ color: 'var(--taupe)' }}>Aucun créneau bloqué actuellement.</p>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Plage horaire</th>
                      <th>Concerne</th>
                      <th>Motif</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {blocks.map((bl) => (
                      <tr key={bl.id}>
                        <td>{formatDateShortFR(bl.block_date)}</td>
                        <td>{bl.start_time} – {bl.end_time}</td>
                        <td>{bl.staff_name || 'Tout l’établissement'}</td>
                        <td>{bl.reason}</td>
                        <td>
                          <button className="btn btn-outline btn-sm" style={{ color: 'var(--rose)' }} onClick={() => removeBlock(bl.id)}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* CLIENTS */}
        {tab === 'clients' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <div className="overline" style={{ marginBottom: '0.5rem' }}>CRM</div>
                <h1 style={{ fontSize: '2.2rem' }}>Clientes ({filteredClients.length})</h1>
              </div>
              <input
                className="input"
                style={{ width: '260px', paddingBlock: '0.55rem' }}
                placeholder="Rechercher par nom, téléphone..."
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
              />
            </div>

            <div className="admin-panel">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Contact</th>
                    <th>Visites</th>
                    <th>Total dépensé</th>
                    <th>Dernière visite</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((c) => (
                    <tr key={c.id}>
                      <td style={{ fontWeight: 500 }}>{c.full_name}</td>
                      <td>
                        <div>{c.phone}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--taupe)' }}>{c.email}</div>
                      </td>
                      <td>{c.bookings_count}</td>
                      <td style={{ fontWeight: 500 }}>{formatPrice(c.total_spent)}</td>
                      <td>{c.last_visit ? formatDateShortFR(c.last_visit) : '—'}</td>
                      <td>
                        <button className="btn btn-outline btn-sm" onClick={() => openClient(c.id)}>
                          Dossier
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REVIEWS & MESSAGES */}
        {tab === 'feedback' && (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <div className="overline" style={{ marginBottom: '0.5rem' }}>Relation client</div>
              <h1 style={{ fontSize: '2.2rem' }}>Messages &amp; avis</h1>
            </div>

            <div className="admin-panel">
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Messages de contact ({messages.length})</h2>
              {messages.length === 0 ? (
                <p style={{ color: 'var(--taupe)' }}>Aucun message reçu.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '1rem',
                        border: '1px solid var(--border)',
                        backgroundColor: m.is_read ? 'var(--ivory)' : 'var(--champagne)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.4rem' }}>
                        <div>
                          <strong>{m.full_name}</strong> · <span style={{ color: 'var(--taupe-dark)', fontSize: '0.84rem' }}>{m.email} {m.phone && `· ${m.phone}`}</span>
                        </div>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/admin/messages/${m.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ is_read: !m.is_read }),
                            });
                            await loadAll();
                          }}
                        >
                          {m.is_read ? 'Marquer non lu' : <><Check size={12} /> Marquer traité</>}
                        </button>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--gold)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '0.35rem' }}>
                        {m.subject}
                      </div>
                      <p style={{ fontSize: '0.9rem' }}>{m.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="admin-panel">
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Avis clientes ({reviews.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {reviews.map((r) => (
                  <div key={r.id} style={{ padding: '1rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <strong>{r.author_name}</strong>
                        <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                          {r.rating} <Star size={12} fill="currentColor" />
                        </span>
                        {r.is_featured && <span className="badge badge-gold">Mis en avant</span>}
                      </div>
                      <p style={{ fontSize: '0.88rem', color: 'var(--chocolate)' }}>{r.text}</p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          await apiFetch(`/api/admin/reviews/${r.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ is_featured: !r.is_featured }),
                          });
                          await Promise.all([loadAll(), refreshBootstrap()]);
                        }}
                      >
                        {r.is_featured ? 'Retirer une' : 'Mettre en une'}
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        style={{ color: 'var(--rose)' }}
                        onClick={async () => {
                          await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE' });
                          await Promise.all([loadAll(), refreshBootstrap()]);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <div className="overline" style={{ marginBottom: '0.5rem' }}>Configuration</div>
              <h1 style={{ fontSize: '2.2rem' }}>Paramètres de l’établissement</h1>
            </div>

            <form onSubmit={saveSettings} className="admin-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.1rem' }}>
              {[
                { key: 'salon_name', label: 'Nom du spa' },
                { key: 'salon_tagline', label: 'Signature' },
                { key: 'address', label: 'Adresse complète' },
                { key: 'phone', label: 'Téléphone' },
                { key: 'whatsapp', label: 'WhatsApp (chiffres sans +)' },
                { key: 'email', label: 'E-mail de contact' },
                { key: 'instagram_handle', label: 'Identifiant Instagram' },
                { key: 'instagram_url', label: 'Lien Instagram' },
                { key: 'hours_summary', label: 'Résumé des horaires' },
                { key: 'open_time', label: 'Heure d’ouverture (HH:MM)' },
                { key: 'close_time', label: 'Heure de fermeture (HH:MM)' },
                { key: 'map_query', label: 'Recherche Google Maps' },
              ].map((item) => (
                <div key={item.key} className="field">
                  <label>{item.label}</label>
                  <input
                    className="input"
                    value={settingsForm[item.key] || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, [item.key]: e.target.value })}
                  />
                </div>
              ))}
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button className="btn btn-primary">Enregistrer les paramètres</button>
              </div>
            </form>

            <form onSubmit={changePassword} className="admin-panel" style={{ maxWidth: '520px' }}>
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Sécurité · Changer le mot de passe</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div className="field">
                  <label>Mot de passe actuel</label>
                  <input
                    type="password"
                    className="input"
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Nouveau mot de passe (8 caractères min.)</label>
                  <input
                    type="password"
                    className="input"
                    required
                    minLength={8}
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  />
                </div>
                <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }}>
                  Mettre à jour le mot de passe
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* MODALS */}
      {/* Edit / Add Service */}
      {editingService && (
        <div className="modal-backdrop" onClick={() => setEditingService(null)}>
          <div className="modal-panel" style={{ padding: '2rem', maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.8rem' }}>{editingService.id ? 'Modifier la prestation' : 'Nouvelle prestation'}</h2>
              <button onClick={() => setEditingService(null)}><X size={20} /></button>
            </div>
            <form onSubmit={saveService} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              <div className="field">
                <label>Nom de la prestation *</label>
                <input className="input" required value={editingService.name || ''} onChange={(e) => setEditingService({ ...editingService, name: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div className="field">
                  <label>Catégorie</label>
                  <select className="select" value={editingService.category_slug} onChange={(e) => setEditingService({ ...editingService, category_slug: e.target.value })}>
                    {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Sous-catégorie</label>
                  <input className="input" value={editingService.subcategory || ''} onChange={(e) => setEditingService({ ...editingService, subcategory: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.9rem' }}>
                <div className="field">
                  <label>Durée (min)</label>
                  <input type="number" min={5} className="input" required value={editingService.duration_min ?? 60} onChange={(e) => setEditingService({ ...editingService, duration_min: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>Prix (MAD)</label>
                  <input type="number" min={0} className="input" required value={editingService.price_mad ?? 0} onChange={(e) => setEditingService({ ...editingService, price_mad: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>Prix Club (MAD)</label>
                  <input type="number" min={0} className="input" value={editingService.member_price_mad ?? ''} onChange={(e) => setEditingService({ ...editingService, member_price_mad: e.target.value ? Number(e.target.value) : null })} />
                </div>
              </div>
              <div className="field">
                <label>Description</label>
                <textarea className="textarea" value={editingService.description || ''} onChange={(e) => setEditingService({ ...editingService, description: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.88rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={Boolean(editingService.is_popular)} onChange={(e) => setEditingService({ ...editingService, is_popular: e.target.checked })} />
                  Mettre en avant (populaire)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={editingService.is_active !== false} onChange={(e) => setEditingService({ ...editingService, is_active: e.target.checked })} />
                  Visible sur le site
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.7rem', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingService(null)}>Annuler</button>
                <button className="btn btn-primary btn-sm">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Booking */}
      {editingBooking && (
        <div className="modal-backdrop" onClick={() => setEditingBooking(null)}>
          <div className="modal-panel" style={{ padding: '2rem', maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.75rem' }}>Modifier {editingBooking.reference}</h2>
              <button onClick={() => setEditingBooking(null)}><X size={20} /></button>
            </div>
            <form onSubmit={saveReschedule} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div className="field">
                  <label>Date</label>
                  <input type="date" className="input" required value={rescheduleForm.booking_date} onChange={(e) => setRescheduleForm({ ...rescheduleForm, booking_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>Heure</label>
                  <input type="time" className="input" required value={rescheduleForm.start_time} onChange={(e) => setRescheduleForm({ ...rescheduleForm, start_time: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>Praticienne</label>
                <select className="select" value={rescheduleForm.staff_id} onChange={(e) => setRescheduleForm({ ...rescheduleForm, staff_id: Number(e.target.value) })}>
                  {staff.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Statut</label>
                <select className="select" value={rescheduleForm.status} onChange={(e) => setRescheduleForm({ ...rescheduleForm, status: e.target.value as BookingStatus })}>
                  <option value="pending">En attente</option>
                  <option value="confirmed">Confirmé</option>
                  <option value="completed">Terminé</option>
                  <option value="cancelled">Annulé</option>
                </select>
              </div>
              <div className="field">
                <label>Notes internes</label>
                <textarea className="textarea" value={rescheduleForm.admin_notes} onChange={(e) => setRescheduleForm({ ...rescheduleForm, admin_notes: e.target.value })} />
              </div>
              <button className="btn btn-primary btn-sm">Enregistrer la modification</button>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Add Staff */}
      {editingStaff && (
        <div className="modal-backdrop" onClick={() => setEditingStaff(null)}>
          <div className="modal-panel" style={{ padding: '2rem', maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.75rem' }}>{editingStaff.id ? 'Modifier la praticienne' : 'Nouvelle praticienne'}</h2>
              <button onClick={() => setEditingStaff(null)}><X size={20} /></button>
            </div>
            <form onSubmit={saveStaff} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="field">
                <label>Prénom &amp; nom *</label>
                <input className="input" required value={editingStaff.name || ''} onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Rôle / titre *</label>
                <input className="input" required value={editingStaff.role || ''} onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value })} />
              </div>
              <div className="field">
                <label>Présentation</label>
                <textarea className="textarea" value={editingStaff.bio || ''} onChange={(e) => setEditingStaff({ ...editingStaff, bio: e.target.value })} />
              </div>
              <div className="field">
                <label>Spécialités</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {categories.map((c) => {
                    const checked = (editingStaff.specialty_categories || []).includes(c.slug);
                    return (
                      <button
                        type="button"
                        key={c.slug}
                        className={`cat-pill ${checked ? 'is-active' : ''}`}
                        onClick={() => {
                          const curr = editingStaff.specialty_categories || [];
                          setEditingStaff({
                            ...editingStaff,
                            specialty_categories: checked ? curr.filter((x) => x !== c.slug) : [...curr, c.slug],
                          });
                        }}
                      >
                        {c.short_name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button className="btn btn-primary btn-sm">Enregistrer</button>
            </form>
          </div>
        </div>
      )}

      {/* Staff Schedules Modal */}
      {scheduleTarget && (
        <div className="modal-backdrop" onClick={() => setScheduleTarget(null)}>
          <div className="modal-panel" style={{ padding: '2rem', maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.75rem' }}>Horaires · {scheduleTarget.member.name}</h2>
              <button onClick={() => setScheduleTarget(null)}><X size={20} /></button>
            </div>
            <form onSubmit={saveSchedules} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {DAYS_ORDER.map(({ dow, label }) => {
                const sc = scheduleTarget.schedules.find((s) => s.day_of_week === dow) || {
                  day_of_week: dow,
                  is_working: dow !== 1,
                  start_time: '10:00',
                  end_time: '20:00',
                };
                const updateDay = (patch: Partial<StaffSchedule>) => {
                  const next = DAYS_ORDER.map(({ dow: d }) => {
                    const cur = scheduleTarget.schedules.find((s) => s.day_of_week === d) || {
                      day_of_week: d,
                      is_working: d !== 1,
                      start_time: '10:00',
                      end_time: '20:00',
                    };
                    return d === dow ? { ...cur, ...patch } : cur;
                  });
                  setScheduleTarget({ ...scheduleTarget, schedules: next });
                };
                return (
                  <div key={dow} style={{ display: 'grid', gridTemplateColumns: '110px 80px 1fr 1fr', gap: '0.6rem', alignItems: 'center', paddingBlock: '0.35rem', borderBottom: '1px solid var(--border)' }}>
                    <strong>{label}</strong>
                    <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <input type="checkbox" checked={sc.is_working} onChange={(e) => updateDay({ is_working: e.target.checked })} />
                      Actif
                    </label>
                    <input type="time" className="input" style={{ padding: '0.4rem' }} disabled={!sc.is_working} value={sc.start_time} onChange={(e) => updateDay({ start_time: e.target.value })} />
                    <input type="time" className="input" style={{ padding: '0.4rem' }} disabled={!sc.is_working} value={sc.end_time} onChange={(e) => updateDay({ end_time: e.target.value })} />
                  </div>
                );
              })}
              <button className="btn btn-primary btn-sm" style={{ marginTop: '0.75rem' }}>
                Enregistrer les horaires
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Client Detail Modal */}
      {selectedClientDetail && (
        <div className="modal-backdrop" onClick={() => setSelectedClientDetail(null)}>
          <div className="modal-panel" style={{ padding: '2rem', maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.9rem' }}>{selectedClientDetail.client.full_name}</h2>
                <div style={{ fontSize: '0.84rem', color: 'var(--taupe)' }}>
                  {selectedClientDetail.client.phone} · {selectedClientDetail.client.email}
                </div>
              </div>
              <button onClick={() => setSelectedClientDetail(null)}><X size={20} /></button>
            </div>
            <div className="field" style={{ marginBottom: '1.25rem' }}>
              <label>Notes &amp; préférences cliente</label>
              <textarea
                className="textarea"
                value={selectedClientDetail.client.notes || ''}
                onChange={(e) =>
                  setSelectedClientDetail({
                    ...selectedClientDetail,
                    client: { ...selectedClientDetail.client, notes: e.target.value },
                  })
                }
              />
              <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start', marginTop: '0.4rem' }} onClick={saveClientNotes}>
                Sauvegarder les notes
              </button>
            </div>
            <h3 style={{ fontSize: '1.35rem', marginBottom: '0.7rem' }}>
              Historique ({selectedClientDetail.bookings.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {selectedClientDetail.bookings.map((b) => (
                <div key={b.id} style={{ padding: '0.8rem', border: '1px solid var(--border)', backgroundColor: 'var(--ivory)', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 500 }}>{formatDateShortFR(b.booking_date)} · {b.start_time}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--taupe-dark)' }}>
                      {b.items.map((i) => i.service_name).join(', ')} ({b.staff_name})
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge badge-${b.status}`}>{getStatusLabel(b.status)}</span>
                    <div style={{ fontWeight: 500, fontSize: '0.84rem', marginTop: '0.2rem' }}>{formatPrice(b.total_price_mad)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
