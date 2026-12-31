import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { BootstrapData, Service, SiteSettings } from '../lib/types';
import { apiFetch } from '../lib/api';

interface AppContextValue {
  bootstrap: BootstrapData | null;
  settings: SiteSettings;
  refreshBootstrap: () => Promise<void>;
  selectedServices: Service[];
  toggleService: (service: Service) => void;
  addService: (service: Service) => void;
  removeService: (serviceId: number) => void;
  clearSelection: () => void;
  isSelected: (serviceId: number) => boolean;
  isClubMember: boolean;
  setIsClubMember: (v: boolean) => void;
  totalDuration: number;
  totalPrice: number;
  toast: string | null;
  showToast: (msg: string) => void;
}

const DEFAULT_SETTINGS: SiteSettings = {
  salon_name: 'La Zone SPA & Beauty',
  salon_tagline: 'Sanctuaire Bien-Être 100% Femme',
  address: 'Lotissement Maamoura, Lot N° E Hssaine, Sala Al Jadida, 11102, Maroc',
  phone: '+212 6 79 64 02 17',
  phone_display: '06 79 64 02 17',
  whatsapp: '212679640217',
  email: 'contact@lazonespa.ma',
  instagram_handle: '@lazonespa.beauty',
  instagram_url: 'https://www.instagram.com/lazonespa.beauty/',
  club_website: 'https://lazoneclub.com',
  hours_summary: 'Mardi – Dimanche · 10h00 – 20h00',
  closed_day_label: 'Fermé le Lundi',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [selectedServices, setSelectedServices] = useState<Service[]>(() => {
    try {
      const saved = sessionStorage.getItem('lz_selected_services');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isClubMember, setIsClubMember] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapData>('/api/bootstrap');
      setBootstrap(data);
    } catch (err) {
      console.error('Failed to load bootstrap:', err);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    try {
      sessionStorage.setItem('lz_selected_services', JSON.stringify(selectedServices));
    } catch {
      // ignore
    }
  }, [selectedServices]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const toggleService = useCallback(
    (service: Service) => {
      setSelectedServices((prev) => {
        const exists = prev.some((s) => s.id === service.id);
        if (exists) {
          showToast(`« ${service.name} » retiré de votre sélection`);
          return prev.filter((s) => s.id !== service.id);
        }
        showToast(`« ${service.name} » ajouté à votre réservation`);
        return [...prev, service];
      });
    },
    [showToast]
  );

  const addService = useCallback((service: Service) => {
    setSelectedServices((prev) => (prev.some((s) => s.id === service.id) ? prev : [...prev, service]));
  }, []);

  const removeService = useCallback((serviceId: number) => {
    setSelectedServices((prev) => prev.filter((s) => s.id !== serviceId));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedServices([]);
  }, []);

  const isSelected = useCallback(
    (serviceId: number) => selectedServices.some((s) => s.id === serviceId),
    [selectedServices]
  );

  const totalDuration = selectedServices.reduce((sum, s) => sum + s.duration_min, 0);
  const totalPrice = selectedServices.reduce((sum, s) => {
    const p = isClubMember && s.member_price_mad ? s.member_price_mad : s.price_mad;
    return sum + p;
  }, 0);

  const settings = bootstrap?.settings || DEFAULT_SETTINGS;

  return (
    <AppContext.Provider
      value={{
        bootstrap,
        settings,
        refreshBootstrap,
        selectedServices,
        toggleService,
        addService,
        removeService,
        clearSelection,
        isSelected,
        isClubMember,
        setIsClubMember,
        totalDuration,
        totalPrice,
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span style={{ color: 'var(--gold-light)' }}>✦</span>
          <span>{toast}</span>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
