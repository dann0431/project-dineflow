import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, Ban, Bell, CalendarDays, Check, CheckCircle2,
  ChefHat, ChevronDown, CircleHelp, Clock3, CookingPot, Expand,
  FileText, Flame, Grid2X2, LayoutDashboard, ListFilter, Menu, Package,
  PanelLeftClose, PanelLeftOpen, Pencil, Plus, Search, ShieldCheck, ShoppingBasket,
  UserRound, Users, Utensils, Volume2, VolumeX, Wifi, WifiOff, X, RefreshCw,
} from 'lucide-react';
import translations from './i18n/translations.js';
import { apiRequest, clearSession, getSession, saveSession } from './api.js';
import {
  acknowledgeOrderUpdate, addTestOrder, API_ENDPOINTS, confirmServed, getActiveDishCounts,
  activateShift, checkIn, checkOut, fetchAttendance, fetchShifts, getApiBaseUrl, getOrderSla, getState, listVenues,
  markReady, recallLast, setHandoverNotes, setPreference,
  setAttendance, setShiftAssignment, setVenue, SHIFT_SCHEDULE, simulateOrderCancellation,
  simulateOrderModification, STATIONS,
  startPreparing, subscribe, toggleItem, fetchDisplayOrders, fetchDisplayInventory, fetchInventory,
  fetchOrders, replaceOrdersFromApi, setConnectionStatus, setInventory, setShifts, setVenues,
  updateBackendKitchenStatus, updateInventoryItem, updateInventoryStatus, restockInventoryItem,
} from './services/kitchenApi.js';
import { playAlertChime, playChime } from './utils/sound.js';

const LOCAL_DISPLAY_MODE = import.meta.env.DEV && import.meta.env.VITE_KDS_DISPLAY_MODE !== 'false';

function getDisplayVenueId() {
  const queryVenueId = new URLSearchParams(window.location.search).get('venue_id');
  const venueId = Number(queryVenueId || import.meta.env.VITE_VENUE_ID || 1);
  if (!Number.isSafeInteger(venueId) || venueId < 1) throw new Error('The local display venue_id must be a positive integer.');
  return String(venueId);
}

const navigation = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'queue', icon: CookingPot },
  { id: 'inventory', icon: Package },
  { id: 'shifts', icon: CalendarDays },
  { id: 'profile', icon: UserRound },
];

const stationNames = {
  'Hot kitchen': 'hotKitchen',
  Grill: 'grill',
  'Cold & Bar': 'coldBar',
  'Bakery & Injera': 'bakery',
};

function useKitchenState() {
  const [data, setData] = useState(() => getState());
  useEffect(() => {
    const unsubscribe = subscribe(() => setData({ ...getState() }));
    return () => {
      unsubscribe();
    };
  }, []);
  return data;
}

function App() {
  const data = useKitchenState();
  const language = data.preferences.language || 'en';
  const [page, setPage] = useState(LOCAL_DISPLAY_MODE ? 'queue' : 'overview');
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeType, setNoticeType] = useState('success');
  const [refreshSequence, setRefreshSequence] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [authSession, setAuthSession] = useState(getSession);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [attendanceSubmitting, setAttendanceSubmitting] = useState(false);
  const alertSequence = useRef(data.alertSequence || 0);
  const orderSyncInitialized = useRef(false);
  const audioUnlocked = useRef(false);
  const t = translations[language];
  const setLanguage = (value) => setPreference('language', value);
  const venue = listVenues().find((item) => item.id === data.activeVenueId) || listVenues()[0];
  const activeShift = SHIFT_SCHEDULE.find((shift) => shift.id === data.activeShiftId);
  const onDutyAssignment = activeShift ? data.shiftAssignments[activeShift.id] : null;
  const displayName = authSession?.user?.name || onDutyAssignment?.staff || t.kitchenStaff;
  const displayStation = onDutyAssignment?.station || '';
  const onDutyInitials = displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  const showNotice = (message, type = 'success') => {
    setNoticeType(type);
    setNotice(message);
  };

  useEffect(() => {
    document.title = 'DineFlow | Kitchen Display (KDS)';
    document.documentElement.lang = language === 'am' ? 'am' : 'en';
  }, [language]);

  useEffect(() => {
    if (!authSession?.token && !LOCAL_DISPLAY_MODE) return undefined;
    let active = true;
    apiRequest('/api/venues', { includeAuth: !LOCAL_DISPLAY_MODE }).then((rows) => {
      if (!Array.isArray(rows)) throw new Error('The venues endpoint returned an unexpected response.');
      const venueId = LOCAL_DISPLAY_MODE ? Number(getDisplayVenueId()) : Number(authSession.user?.venueId);
      const assignedVenues = rows.filter((row) => Number(row.id) === venueId);
      if (!assignedVenues.length) throw new Error(LOCAL_DISPLAY_MODE
        ? `Local display venue ${venueId} was not found.`
        : 'No venue is assigned to this kitchen account.');
      if (active) setVenues(assignedVenues);
    }).catch((error) => {
      if (active) showNotice(`Live venues unavailable: ${error.message}`);
    });
    return () => { active = false; };
  }, [authSession?.token]);

  useEffect(() => {
    if (LOCAL_DISPLAY_MODE || !authSession?.token || !data.activeVenueId) return undefined;
    let active = true;
    fetchShifts(data.activeVenueId).then((rows) => {
      if (!Array.isArray(rows)) throw new Error('The shifts endpoint returned an unexpected response.');
      if (active) setShifts(rows);
    }).catch((error) => {
      if (active) showNotice(`Live shifts unavailable: ${error.message}`);
    });
    return () => { active = false; };
  }, [authSession?.token, data.activeVenueId]);

  useEffect(() => {
    if (LOCAL_DISPLAY_MODE || !authSession?.token || !data.activeVenueId) return undefined;
    let active = true;
    fetchAttendance().then((attendance) => {
      if (active) setAttendance(attendance);
    }).catch((error) => {
      if (active) showNotice(`Live shift attendance unavailable: ${error.message}`);
    });
    return () => { active = false; };
  }, [authSession?.token, data.activeVenueId]);

  useEffect(() => {
    if ((!authSession?.token && !LOCAL_DISPLAY_MODE) || !data.activeVenueId) return undefined;
    let disposed = false;
    let lastError = '';
    const syncOrders = async () => {
      if (!disposed) setRefreshing(true);
      try {
        const orders = LOCAL_DISPLAY_MODE
          ? await fetchDisplayOrders(data.activeVenueId)
          : await fetchOrders();
        if (disposed) return;
        const newOrderIds = replaceOrdersFromApi(orders, data.activeVenueId, orderSyncInitialized.current);
        setConnectionStatus('ONLINE');
        if (orderSyncInitialized.current && newOrderIds.length) {
          let message = `${newOrderIds.length} ${t.newTicket}`;
          if (data.preferences.sound) {
            if (!audioUnlocked.current) {
              message += ` · ${t.testChimeFirst}`;
            } else {
              try {
                await playAlertChime();
              } catch (error) {
                message += ` · ${t.chimeFailed}: ${error.message}`;
              }
            }
          }
          showNotice(message);
        }
        orderSyncInitialized.current = true;
        lastError = '';
      } catch (error) {
        if (!disposed && lastError !== error.message) {
          lastError = error.message;
          setConnectionStatus('OFFLINE');
          showNotice(`Live orders unavailable: ${error.message}`);
        }
      } finally {
        if (!disposed) setRefreshing(false);
      }
    };
    syncOrders();
    const interval = window.setInterval(syncOrders, 5000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [authSession?.token, data.activeVenueId, refreshSequence, data.preferences.sound, t]);

  useEffect(() => {
    if ((!authSession?.token && !LOCAL_DISPLAY_MODE) || !data.activeVenueId) return undefined;
    let disposed = false;
    let lastError = '';
    const syncInventory = async () => {
      try {
        const rows = LOCAL_DISPLAY_MODE
          ? await fetchDisplayInventory(data.activeVenueId)
          : await fetchInventory(data.activeVenueId);
        if (disposed) return;
        setInventory(rows);
        lastError = '';
      } catch (error) {
        if (!disposed && lastError !== error.message) {
          lastError = error.message;
          showNotice(`Live stock unavailable: ${error.message}`, 'error');
        }
      }
    };
    syncInventory();
    const interval = window.setInterval(syncInventory, 10000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [authSession?.token, data.activeVenueId, refreshSequence]);

  const changeInventoryStatus = async (itemId, stockStatus) => {
    try {
      const updated = await updateInventoryStatus(itemId, stockStatus, LOCAL_DISPLAY_MODE, data.activeVenueId);
      if (!updated || String(updated.id) !== String(itemId)) {
        throw new Error('The inventory endpoint returned an unexpected item.');
      }
      updateInventoryItem(updated);
      showNotice(updated.admin_notified ? t.adminNotified : t.stockUpdated);
      return Boolean(updated.admin_notified);
    } catch (error) {
      showNotice(`${t.stockUpdateFailed}: ${error.message}`, 'error');
      return false;
    }
  };

  const restockStockItem = async (itemId, quantity) => {
    try {
      const updated = await restockInventoryItem(itemId, quantity, LOCAL_DISPLAY_MODE, data.activeVenueId);
      if (!updated || String(updated.id) !== String(itemId)) {
        throw new Error('The inventory endpoint returned an unexpected item.');
      }
      updateInventoryItem(updated);
      showNotice(updated.admin_notified ? t.adminNotified : t.stockRestocked);
      return Boolean(updated.admin_notified);
    } catch (error) {
      showNotice(`${t.stockUpdateFailed}: ${error.message}`, 'error');
      return false;
    }
  };

  useEffect(() => {
    const handleNavigate = (event) => setPage(event.detail);
    window.addEventListener('kds-navigate', handleNavigate);
    return () => window.removeEventListener('kds-navigate', handleNavigate);
  }, []);

  useEffect(() => {
    let disposed = false;
    let wakeLock;
    const requestWakeLock = async () => {
      if (!navigator.wakeLock || document.visibilityState !== 'visible' || wakeLock && !wakeLock.released) return;
      try {
        const nextLock = await navigator.wakeLock.request('screen');
        if (disposed) {
          await nextLock.release();
          return;
        }
        wakeLock = nextLock;
      } catch (error) {
        if (!disposed) console.warn('DineFlow could not acquire a screen wake lock.', error);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock && !wakeLock.released) wakeLock.release().catch((error) => {
        console.warn('DineFlow could not release the screen wake lock.', error);
      });
    };
  }, []);

  useEffect(() => {
    if (!data.lastAlert || data.lastAlert.sequence <= alertSequence.current) return;
    alertSequence.current = data.lastAlert.sequence;
    const alertMessage = data.lastAlert.type === 'CANCELLED'
      ? `${data.lastAlert.orderId} · ${t.cancelledAlert}`
      : `${data.lastAlert.orderId} · ${t.modifiedAlert}`;
    if (data.preferences.sound && audioUnlocked.current) {
      playAlertChime().catch((error) => showNotice(`${t.chimeFailed}: ${error.message}`));
    }
    showNotice(alertMessage);
  }, [data.lastAlert, data.preferences.sound, t]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 2800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const toggleSound = () => {
    setPreference('sound', !data.preferences.sound);
    showNotice(data.preferences.sound ? t.soundOff : t.soundOn);
  };
  const handleTestChime = async () => {
    if (!data.preferences.sound) {
      showNotice(t.soundEnableFirst);
      return;
    }
    try {
      await playChime();
      audioUnlocked.current = true;
      showNotice(t.chimePlayed);
    } catch (error) {
      showNotice(`${t.chimeFailed}: ${error.message}`);
    }
  };
  const handleRecall = () => {
    showNotice(recallLast() ? t.recalled : t.nothingToRecall);
  };
  const handleKitchenStatus = async (id, status, transition) => {
    try {
      const updated = await updateBackendKitchenStatus(id, status, LOCAL_DISPLAY_MODE, data.activeVenueId);
      if (String(updated?.kitchen_status || '').toLowerCase() !== status) {
        throw new Error(`Backend did not confirm the requested ${status} status.`);
      }
      if (String(updated?.venue_id) !== String(data.activeVenueId)) {
        throw new Error('Backend response venue did not match the active kitchen venue.');
      }
    } catch (error) {
      showNotice(`Kitchen status was not updated: ${error.message}`, 'error');
      return;
    }
    try {
      transition();
    } catch (error) {
      showNotice(`Kitchen status was saved, but the display did not update: ${error.message}`, 'error');
    }
  };
  const handleServed = (id) => {
    handleKitchenStatus(id, 'completed', () => {
      if (confirmServed(id)) showNotice(t.served);
    });
  };
  const handleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  };
  const handleAttendance = async (action) => {
    setAttendanceSubmitting(true);
    try {
      if (action === 'check-in') await checkIn();
      else await checkOut();
      setAttendance(await fetchAttendance());
      showNotice(action === 'check-in' ? t.checkedIn : t.checkedOut);
    } catch (error) {
      showNotice(`Shift attendance was not updated: ${error.message}`);
    } finally {
      setAttendanceSubmitting(false);
    }
  };

  async function submitLogin(event) {
    event.preventDefault();
    try {
      const session = saveSession(await apiRequest('/api/auth/login/kds', {
        method: 'POST', body: { email: loginEmail, password: loginPassword },
      }));
      setAuthSession(session);
      setLoginPassword('');
    } catch (error) {
      showNotice(`Sign in failed: ${error.message}`);
    }
  }

  if (!authSession?.token) {
    if (LOCAL_DISPLAY_MODE) {
      if (!venue) return <main className="app-shell"><section className="panel content-panel" style={{ maxWidth: 520, margin: '12vh auto' }}><p role="status">{notice || t.loadingVenue}</p></section></main>;
    } else {
    return <main className="app-shell"><section className="panel content-panel" style={{ maxWidth: 420, margin: '12vh auto', padding: 28 }}>
      <h1>{t.brand} {t.kitchenDisplay}</h1><p>{t.signInPrompt}</p>
      <form onSubmit={submitLogin} style={{ display: 'grid', gap: 12 }}>
        <label>{t.email}<input type="email" autoComplete="username" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required /></label>
        <label>{t.password}<input type="password" autoComplete="current-password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} required /></label>
        <button className="button button-primary" type="submit">{t.signIn}</button>
      </form>{notice && <p role="alert">{notice}</p>}
    </section></main>;
    }
  }
  if (!venue) return <main className="app-shell"><p role="status">{notice || t.loadingVenues}</p></main>;

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}${drawerOpen ? ' drawer-open' : ''}`}>
      {drawerOpen && <button className="drawer-scrim" aria-label={t.closeNavigation} onClick={() => setDrawerOpen(false)} />}
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark"><ChefHat size={20} strokeWidth={2.2} /></div>
          <span className="brand-name">{t.brand}<span className="brand-dot">.</span></span>
          <button className="icon-button sidebar-collapse" aria-label={collapsed ? t.expandNavigation : t.collapseNavigation} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button className="icon-button mobile-close" aria-label={t.closeNavigation} onClick={() => setDrawerOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-label">{t.workspace}</div>
        <nav className="sidebar-nav" aria-label={t.workspace}>
          {navigation.filter(({ id }) => !LOCAL_DISPLAY_MODE || ['overview', 'queue', 'inventory'].includes(id)).map(({ id, icon: Icon }) => {
            const count = id === 'queue' ? data.orders.filter((order) => order.venueId === venue.id).length
              : id === 'inventory' ? data.inventory.filter((item) => item.low && !item.read).length : 0;
            return (
              <button
                className={`nav-item${page === id ? ' active' : ''}`}
                key={id}
                onClick={() => { setPage(id); setDrawerOpen(false); }}
                title={collapsed ? t[id] : undefined}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span className="nav-text">{t[id]}</span>
                {count > 0 && <span className="nav-count">{count}</span>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><CircleHelp size={17} /><span>{t.builtFor}</span></div>
          <div className="sidebar-version">DINEFLOW KDS <span>v1.0</span></div>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" aria-label={t.openNavigation} onClick={() => setDrawerOpen(true)}><Menu size={20} /></button>
            <label className="venue-select-wrap">
              <span className="venue-avatar">{venue.initials}</span>
              <span className="venue-select-text">
                <small>{t.venue}</small>
                <select value={venue.id} onChange={(event) => setVenue(event.target.value)} aria-label={t.venue}>
                  {listVenues().map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
                </select>
              </span>
              <ChevronDown className="venue-chevron" size={15} />
            </label>
          </div>
          <div className="topbar-actions">
            <button className="top-action recall-action" aria-label={t.recall} onClick={handleRecall}><ArrowLeft size={15} /><span>{t.recall}</span></button>
            <button className="top-action sound-action" onClick={toggleSound} aria-label={data.preferences.sound ? t.soundOn : t.soundOff}>
              {data.preferences.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span>{data.preferences.sound ? t.soundOn : t.soundOff}</span>
            </button>
            <button className="top-action test-chime-action" onClick={handleTestChime} aria-label={t.testChime} title={!data.preferences.sound ? t.soundEnableFirst : t.testChime}>
              <Bell size={16} /><span>{t.testChime}</span>
            </button>
            <button className="top-action refresh-action" onClick={() => setRefreshSequence((sequence) => sequence + 1)} aria-label={t.refresh} title={t.refresh} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'refresh-spin' : ''} /><span>{refreshing ? t.refreshing : t.refresh}</span>
            </button>
            <div className={`sync-indicator ${data.connectionStatus === 'ONLINE' ? 'sync-online' : 'sync-offline'}`} title={data.pendingSync.length ? `${data.pendingSync.length} ${t.pendingSync}` : t.connectionStatus}>
              {data.connectionStatus === 'ONLINE' ? <Wifi size={14} /> : <WifiOff size={14} />}
              <strong>{data.connectionStatus === 'ONLINE' ? t.online : t.offline}</strong>
              {data.pendingSync.length > 0 && <span>{data.pendingSync.length}</span>}
            </div>
            <div className="language-toggle" aria-label={t.language}>
              <button className={language === 'en' ? 'selected' : ''} onClick={() => setLanguage('en')}>EN</button>
              <span />
              <button className={language === 'am' ? 'selected' : ''} onClick={() => setLanguage('am')}>አማ</button>
            </div>
            <button className="top-action fullscreen-action" aria-label={t.fullscreen} onClick={handleFullscreen}><Expand size={16} /><span>{t.fullscreen}</span></button>
            <div className="profile-chip">
              <div className="profile-avatar">{onDutyInitials}<span className="presence-dot" /></div>
              <div className="profile-copy"><strong>{displayName}</strong><small>{displayStation ? (t[stationNames[displayStation]] || displayStation) : t.kitchenStaff} <i /> {t.available}</small></div>
              {!LOCAL_DISPLAY_MODE && <button className="icon-button" aria-label={t.signOut} onClick={() => { clearSession(); setAuthSession(null); }}>↪</button>}
            </div>
          </div>
        </header>

        <section className="page-content">
          {page === 'overview' && <Overview data={data} venue={venue} t={t} setPage={setPage} showNotice={showNotice} onServed={handleServed} onKitchenStatus={handleKitchenStatus} />}
          {page === 'queue' && <OrderQueue data={data} venue={venue} t={t} showNotice={showNotice} onServed={handleServed} onKitchenStatus={handleKitchenStatus} />}
          {page === 'inventory' && <Inventory data={data} t={t} onStockStatus={changeInventoryStatus} onRestock={restockStockItem} showNotice={showNotice} />}
          {page === 'shifts' && <Shifts data={data} t={t} attendanceSubmitting={attendanceSubmitting} onCheckIn={() => handleAttendance('check-in')} onCheckOut={() => handleAttendance('check-out')} />}
          {page === 'profile' && <Profile venue={venue} t={t} />}
        </section>
      </main>
      {notice && <div className={`toast${noticeType === 'error' ? ' toast-error' : ''}`} role={noticeType === 'error' ? 'alert' : 'status'}>{noticeType === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}{notice}</div>}
    </div>
  );
}

function PageHeading({ eyebrow, title, copy, right }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {copy && <p>{copy}</p>}
      </div>
      {right && <div className="heading-right">{right}</div>}
    </div>
  );
}

function ReadyBanner({ orders, t, onServed }) {
  if (!orders.length) return null;
  return (
    <section className="ready-banner">
      <div className="ready-banner-icon"><CheckCircle2 size={22} /></div>
      <div className="ready-banner-heading">
        <div className="ready-heading-line"><h2>{t.readyTitle}</h2><span className="ready-count">{orders.length} {orders.length === 1 ? t.order : t.orders}</span></div>
        <p>{t.readySubtitle}</p>
      </div>
      <div className="ready-orders">
        {orders.map((order) => (
          <div className="ready-ticket" key={order.id}>
            <div className="ready-ticket-copy">
              <strong>{formatOrderLocation(order, t)}</strong>
              <span>{order.zone} <b>·</b> {order.id}</span>
            </div>
            <button className="button button-ready" onClick={() => onServed(order.id)}><Check size={15} />{t.confirmServed}</button>
          </div>
        ))}
      </div>
    </section>
  );
}

function KpiCards({ orders, t }) {
  const active = orders.filter((order) => !['COMPLETED', 'CANCELLED'].includes(order.status));
  const uniqueStations = new Set(active.flatMap((order) => order.items.map((item) => item.station)));
  const assigned = active.reduce((sum, order) => sum + order.items.length, 0);
  const cards = [
    { label: t.assigned, value: assigned, helper: `${active.length} ${t.liveOrders.toLowerCase()}`, icon: Utensils, tone: 'teal' },
    { label: t.preparing, value: orders.filter((order) => order.status === 'PREPARING').length, helper: t.liveOrders, icon: Flame, tone: 'amber' },
    { label: t.stationReady, value: orders.filter((order) => order.status === 'READY').length, helper: t.readyTitle, icon: CheckCircle2, tone: 'green' },
    { label: t.unassigned, value: Math.max(0, STATIONS.length - uniqueStations.size), helper: t.stationTotal, icon: Users, tone: 'violet' },
  ];
  return <div className="kpi-grid">{cards.map(({ label, value, helper, icon: Icon, tone }) => (
    <div className="kpi-card" key={label}>
      <div className="kpi-top"><span>{label}</span><span className={`kpi-icon ${tone}`}><Icon size={17} /></span></div>
      <div className="kpi-bottom"><strong>{value.toString().padStart(2, '0')}</strong><span>{helper}</span></div>
    </div>
  ))}</div>;
}

function Overview({ data, venue, t, setPage, showNotice, onServed, onKitchenStatus }) {
  const orders = data.orders.filter((order) => order.venueId === venue.id);
  const readyOrders = orders.filter((order) => order.status === 'READY');
  const activeOrders = orders.filter((order) => !['COMPLETED', 'CANCELLED'].includes(order.status));
  const dishCounts = getActiveDishCounts(activeOrders);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <>
      <PageHeading eyebrow={t.workspace} title={t.overviewTitle} copy={t.overviewCopy}
        right={<span className="live-indicator"><i /> {t.online} <span>·</span> {venue.name}</span>} />
      <ReadyBanner orders={readyOrders} t={t} onServed={onServed} />
      <KpiCards orders={orders} t={t} />
      <ActiveDishStrip counts={dishCounts} t={t} />
      <div className="overview-lower">
        <section className="panel station-panel">
          <div className="panel-heading"><div><h2>{t.stationPulse}</h2><p>{t.stationWorkload}</p></div><button className="text-button" onClick={() => setPage('queue')}>{t.viewQueue}<ArrowRight size={15} /></button></div>
          <div className="station-list">
            {STATIONS.map((station, index) => {
              const stationItems = activeOrders.flatMap((order) => order.items).filter((item) => item.station === station);
              const done = stationItems.filter((item) => item.checked).length;
              return <div className="station-row" key={station}>
                <span className={`station-dot station-${index}`} />
                <div className="station-name"><strong>{t[stationNames[station]]}</strong><small>{stationItems.length ? `${stationItems.length} ${t.items}` : t.allClear}</small></div>
                <div className="station-progress"><span style={{ width: `${stationItems.length ? (done / stationItems.length) * 100 : 100}%` }} /></div>
                <strong className="station-count">{stationItems.length.toString().padStart(2, '0')}</strong>
              </div>;
            })}
          </div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading"><div><h2>{t.recentActivity}</h2><p>{t.kitchenUpdates}</p></div><span className="activity-icon"><Activity size={17} /></span></div>
          <div className="activity-list">
            {data.activity.slice(0, 4).map((activity, index) => <div className="activity-row" key={activity.id}>
              <span className={`activity-marker activity-${index}`} />
              <div><strong>{activity.text}</strong><small>{formatRelative(activity.time, t)}</small></div>
            </div>)}
          </div>
        </section>
      </div>
      <OrderQueue data={data} venue={venue} t={t} compact showHeading={false} showNotice={showNotice} onServed={onServed} onKitchenStatus={onKitchenStatus} now={now} />
    </>
  );
}

function ActiveDishStrip({ counts, t }) {
  const entries = Object.entries(counts);
  return (
    <section className="all-day-strip">
      <div className="all-day-label"><span className="all-day-icon"><ShoppingBasket size={15} /></span><span><strong>{t.allDay}</strong><small>{t.activeDishCount}</small></span></div>
      <div className="all-day-items">{entries.length ? entries.map(([name, count]) => <span className="dish-count-chip" key={name}>{translateDish(name, t)}<b>×{count}</b></span>) : <span className="muted-copy">{t.allClear}</span>}</div>
    </section>
  );
}

function OrderQueue({ data, venue, t, compact = false, showHeading = true, showNotice, onServed, onKitchenStatus, now: providedNow }) {
  const [search, setSearch] = useState('');
  const [station, setStation] = useState('all');
  const [status, setStatus] = useState('all');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (providedNow) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [providedNow]);
  const currentTime = providedNow || now;
  const orders = useMemo(() => data.orders.filter((order) => {
    if (order.venueId !== venue.id) return false;
    if (status !== 'all' && order.status !== status) return false;
    if (station !== 'all' && !order.items.some((item) => item.station === station)) return false;
    const query = search.trim().toLowerCase();
    return !query || [order.id, order.guest, order.location, ...order.items.map((item) => item.name)].join(' ').toLowerCase().includes(query);
  }), [data.orders, venue.id, search, station, status]);
  return (
    <section className={`queue-section${compact ? ' compact-queue' : ''}`}>
      {showHeading && <PageHeading eyebrow={t.workspace} title={t.queue} copy={`${data.orders.filter((order) => order.venueId === venue.id).length} ${t.activeTickets} · ${venue.name}`} />}
      {showHeading && <ReadyBanner orders={data.orders.filter((order) => order.venueId === venue.id && order.status === 'READY')} t={t} onServed={onServed} />}
      {!showHeading && <div className="panel-heading queue-short-heading"><div><h2>{t.liveOrders}</h2><p>{t.nextUp}</p></div><button className="text-button" onClick={() => window.dispatchEvent(new CustomEvent('kds-navigate', { detail: 'queue' }))}>{t.viewQueue}<ArrowRight size={15} /></button></div>}
      <div className="queue-toolbar">
        <div className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} aria-label={t.search} />{search && <button aria-label={t.clearSearch} onClick={() => setSearch('')}><X size={14} /></button>}</div>
        <label className="select-field"><ListFilter size={15} /><select value={station} onChange={(event) => setStation(event.target.value)} aria-label={t.station}><option value="all">{t.allStations}</option>{STATIONS.map((item) => <option value={item} key={item}>{t[stationNames[item]]}</option>)}</select><ChevronDown size={14} /></label>
        <label className="select-field"><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label={t.allStatuses}><option value="all">{t.allStatuses}</option><option value="SENT_TO_KITCHEN">{t.sent}</option><option value="PREPARING">{t.preparing}</option><option value="READY">{t.ready}</option></select><ChevronDown size={14} /></label>
      </div>
      {orders.length ? <div className={`order-grid${data.preferences.compact ? ' dense' : ''}`}>
        {orders.map((order) => <OrderCard order={order} key={order.id} t={t} now={currentTime} onServed={onServed} onKitchenStatus={onKitchenStatus} showNotice={showNotice} />)}
      </div> : <div className="empty-state"><div><Search size={22} /></div><strong>{t.noOrders}</strong><span>{t.noOrdersHint}</span></div>}
    </section>
  );
}

function OrderCard({ order, t, now, onServed, onKitchenStatus, showNotice }) {
  const sla = getOrderSla(order, now);
  const allChecked = order.items.every((item) => item.checked);
  const isCancelled = order.status === 'CANCELLED';
  const statusLabel = isCancelled ? t.cancelled : order.status === 'SENT_TO_KITCHEN' ? t.sent : order.status === 'PREPARING' ? t.preparing : t.ready;
  return (
    <article className={`order-card status-${order.status.toLowerCase()}${order.changeType === 'MODIFIED' ? ' order-modified' : ''}${order.highlightedUntil > now ? ' order-new' : ''}`}>
      <div className="order-card-top">
        <div className="order-identity"><span className="order-id">{order.id}</span><span className="order-separator">·</span><span className="order-guest">{order.guest || t.guest}</span></div>
        {isCancelled
          ? <span className="sla-pill sla-cancelled"><Ban size={13} />{t.cancelled}</span>
          : <span className={`sla-pill sla-${sla.level}`}><Clock3 size={13} />{t[sla.level]} <b>{formatTime(Math.max(0, sla.remaining))}</b></span>}
      </div>
      <div className="order-meta">
        <span className={`status-badge badge-${order.status.toLowerCase()}`}><i />{statusLabel}</span>
        {order.changeType === 'MODIFIED' && <span className="change-badge"><Pencil size={11} />{t.modified}</span>}
        {isCancelled && <span className="change-badge cancelled-badge"><Ban size={11} />{t.cancelled}</span>}
        <span className="meta-divider" />
        <span className="order-source">{order.source === 'QR Web' ? <Grid2X2 size={13} /> : <Activity size={13} />}{t[order.source === 'QR Web' ? 'qrWeb' : 'mobileApp']}</span>
        <span className="service-badge">{t[{ 'Dine-In': 'dineIn', 'Room Service': 'roomService', Takeaway: 'takeaway' }[order.service]]}</span>
      </div>
      {order.changeType && <div className={`order-change-alert ${order.changeType === 'CANCELLED' ? 'cancelled-alert' : 'modified-alert'}`}>
        <AlertTriangle size={15} />
        <span><strong>{order.changeType === 'CANCELLED' ? t.cancelledAlert : t.modifiedAlert}</strong><small>{t[order.changeReason] || order.changeReason}</small></span>
      </div>}
      <div className="order-location"><span><ArrowRight size={13} />{formatOrderLocation(order, t)}</span><i /> <span>{order.zone}</span></div>
      {order.items.some((item) => item.allergy) && <div className="allergy-alert"><span className="allergy-symbol">!</span><strong>{t.allergy}</strong>{order.items.filter((item) => item.allergy).map((item) => <span key={item.id}>{t[item.allergy] || item.allergy}</span>)}</div>}
      <div className="order-items">
        {order.items.map((item) => (
          <label className={`order-item${item.checked ? ' item-checked' : ''}${isCancelled ? ' cancelled-item' : ''}`} key={item.id}>
            {order.status === 'PREPARING' && !order.changeType ? <input type="checkbox" checked={item.checked} onChange={() => toggleItem(order.id, item.id)} aria-label={`${translateDish(item.name, t)} ${t.items}`} /> : <span className="item-bullet"><i /></span>}
            <span className="item-quantity">{item.quantity}×</span>
            <span className="item-name">{translateDish(item.name, t)}</span>
            <span className="item-station">{t[stationNames[item.station]]}</span>
            <span className="item-prep-time" title={t.prepTime}><Clock3 size={10} />~{item.prepMins} {t.min}</span>
            {item.allergy && <span className="allergy-mini">!</span>}
          </label>
        ))}
      </div>
      {!!order.notes.length && <div className="prep-notes"><span>{t.prepNotes}</span>{order.notes.map((note) => <em key={note}>{translateNote(note, t)}</em>)}</div>}
      <div className="order-card-footer">
        <span><Clock3 size={13} /> {Math.floor(sla.elapsed / 60)} {t.min} {t.elapsed}</span>
        {isCancelled && <button className="button button-danger card-action" onClick={() => acknowledgeOrderUpdate(order.id)}><Check size={15} />{t.dismissCancellation}</button>}
        {!isCancelled && order.changeType === 'MODIFIED' && <button className="button button-warning card-action" onClick={() => acknowledgeOrderUpdate(order.id)}><Check size={15} />{t.reviewChange}</button>}
        {!isCancelled && !order.changeType && order.status === 'SENT_TO_KITCHEN' && <button className="button button-primary card-action" onClick={() => onKitchenStatus(order.id, 'preparing', () => startPreparing(order.id))}><Flame size={15} />{t.start}</button>}
        {!isCancelled && !order.changeType && order.status === 'PREPARING' && <button className="button button-primary card-action" disabled={!allChecked} title={!allChecked ? t.completeStationItems : ''} onClick={() => {
          onKitchenStatus(order.id, 'ready', () => {
            if (!markReady(order.id)) throw new Error(`${order.id} is no longer in the local order queue`);
            showNotice(`${order.id} · ${t.readyTitle}`);
          });
        }}><Check size={15} />{t.markReady}</button>}
        {!isCancelled && !order.changeType && order.status === 'READY' && <button className="button button-ready card-action" onClick={() => onServed(order.id)}><Check size={15} />{t.confirmServed}</button>}
      </div>
    </article>
  );
}

function Inventory({ data, t, onStockStatus, onRestock, showNotice }) {
  const [adminNotified, setAdminNotified] = useState(false);
  const [busyItem, setBusyItem] = useState('');
  const alerts = data.inventory.filter((item) => item.low);
  const outCount = data.inventory.filter((item) => item.stockStatus === 'out').length;
  const lowCount = data.inventory.filter((item) => item.stockStatus === 'low').length;
  const inStockCount = data.inventory.filter((item) => item.stockStatus === 'full').length;
  const stockLabel = (status) => ({
    full: t.fullStock,
    low: t.lowStockLabel,
    out: t.outOfStock,
    untracked: t.untracked,
  })[status] || t.untracked;
  const handleStatus = async (itemId, status) => {
    setBusyItem(String(itemId));
    try {
      setAdminNotified(await onStockStatus(itemId, status));
    } finally {
      setBusyItem('');
    }
  };
  const handleRestock = async (item) => {
    const entered = window.prompt(t.restockPrompt, '1');
    if (entered === null) return;
    const quantity = Number(entered);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      showNotice(t.invalidRestock, 'error');
      return;
    }
    setBusyItem(item.id);
    setAdminNotified(false);
    try {
      setAdminNotified(await onRestock(item.id, quantity));
    } finally {
      setBusyItem('');
    }
  };
  return <>
    <PageHeading eyebrow={t.workspace} title={t.inventory} copy={t.lowStockCopy} right={<span className="inventory-alert-count"><Bell size={15} />{alerts.length} {t.alerts}</span>} />
    <div className="stock-summary-grid">
      <article className="stock-summary-card stock-summary-out"><span><Ban size={17} />{t.stockOutSummary}</span><strong>{outCount}</strong></article>
      <article className="stock-summary-card stock-summary-low"><span><AlertTriangle size={17} />{t.stockLowSummary}</span><strong>{lowCount}</strong></article>
      <article className="stock-summary-card stock-summary-full"><span><CheckCircle2 size={17} />{t.stockInSummary}</span><strong>{inStockCount}</strong></article>
    </div>
    {adminNotified && <div className="stock-notification-confirmation" role="status"><CheckCircle2 size={17} /><strong>{t.adminNotified}</strong></div>}
    <section className="panel content-panel">
      <div className="panel-heading"><div><h2>{t.lowStock}</h2><p>{t.lowStockCopy}</p></div><span className="subtle-count">{alerts.length} {t.alerts}</span></div>
      <div className="alert-list">{alerts.map((item) => <div className={`inventory-alert-row${item.read ? ' read' : ''}`} key={item.id}>
        <div className={`inventory-item-icon${item.out ? ' out' : ''}`}><Package size={18} /></div>
        <div className="inventory-alert-copy"><strong>{item.name}</strong><span>{item.count === null ? t.untracked : `${t.onHand}: ${item.count}`}</span></div>
        <span className={`stock-state${item.out ? ' stock-out' : ''}`}><i />{stockLabel(item.stockStatus)}</span>
      </div>)}</div>
    </section>
    <section className="panel content-panel inventory-table-panel">
      <div className="panel-heading"><div><h2>{t.inventoryItems}</h2><p>{t.toggleInventoryInstruction}</p></div><span className="subtle-count">{data.inventory.length} {t.items}</span></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>{t.item}</th><th>{t.onHand}</th><th>{t.stockStatus}</th><th>{t.actions}</th></tr></thead>
        <tbody>{data.inventory.map((item) => <tr key={item.id}><td><span className="checkpoint-icon"><ShoppingBasket size={16} /></span><strong>{item.name}</strong></td><td>{item.count === null ? '—' : item.count}</td><td><span className={`stock-state stock-${item.stockStatus}`}><i />{stockLabel(item.stockStatus)}</span></td><td><div className="stock-actions">
          <button type="button" className="text-button" disabled={busyItem === item.id || item.stockStatus === 'low' || item.count === 0} onClick={() => handleStatus(item.id, 'low')}>{t.markLow}</button>
          <button type="button" className="text-button" disabled={busyItem === item.id || item.out} onClick={() => handleStatus(item.id, 'out')}>{t.markOut}</button>
          <button type="button" className="text-button" disabled={busyItem === item.id || item.stockStatus === 'full' || item.stockStatus === 'untracked' || item.count === 0} onClick={() => handleStatus(item.id, 'full')}>{t.markAvailable}</button>
          <button type="button" className="text-button" disabled={busyItem === item.id} onClick={() => handleRestock(item)}>{t.restock}</button>
        </div></td></tr>)}</tbody>
      </table></div>
    </section>
  </>;
}

function Shifts({ data, t, showNotice, attendanceSubmitting, onCheckIn, onCheckOut }) {
  const activeShift = SHIFT_SCHEDULE.find((shift) => shift.id === data.activeShiftId);
  const stationLabel = (station) => t[stationNames[station]] || station;

  if (!SHIFT_SCHEDULE.length) return <>
    <PageHeading eyebrow={t.workspace} title={t.shiftsTitle} copy={t.shiftsCopy} />
    <ShiftAttendance attendance={data.attendance} t={t} submitting={attendanceSubmitting} onCheckIn={onCheckIn} onCheckOut={onCheckOut} />
    <section className="panel content-panel"><p>{t.noLiveShifts}</p></section>
  </>;

  return <>
    <PageHeading eyebrow={t.workspace} title={t.shiftsTitle} copy={t.shiftsCopy} />
    <ShiftAttendance attendance={data.attendance} t={t} submitting={attendanceSubmitting} onCheckIn={onCheckIn} onCheckOut={onCheckOut} />
    <div className="shifts-layout">
      <section className="panel active-shift-panel">
        <div className="panel-heading">
          <div><h2>{t.activeShift}</h2><p>{t.assignedTeam}</p></div>
          <span className="settings-icon"><CalendarDays size={17} /></span>
        </div>
        <div className="shift-current-banner">
          <span>{t.shiftActive}</span>
          <h3>{activeShift.staff.join(', ')}</h3>
          <p><Clock3 size={15} />{activeShift.startTime} – {activeShift.endTime}</p>
        </div>
        <div className="shift-roster">
          <strong>{t.assignedTeam}</strong>
          <div className="shift-chip-list">
            {activeShift.stations.map((station) => <span className="shift-chip station-chip" key={station}>{stationLabel(station)}</span>)}
            {activeShift.staff.map((staff) => <span className="shift-chip staff-chip" key={staff}><UserRound size={13} />{staff}</span>)}
          </div>
        </div>
      </section>

      <section className="panel shift-schedule-panel">
        <div className="panel-heading">
          <div><h2>{t.shiftSchedule}</h2><p>{t.shiftsCopy}</p></div>
          <Clock3 size={18} className="muted-icon" />
        </div>
        <div className="shift-schedule-list">
          {SHIFT_SCHEDULE.map((shift) => {
            const isActive = shift.id === activeShift.id;
            return <article className={`shift-schedule-entry${isActive ? ' selected' : ''}`} key={shift.id}>
              <div className="shift-schedule-title">
                <h3>{shift.staff.join(', ')}</h3>
                <span><Clock3 size={13} />{shift.startTime} – {shift.endTime}</span>
              </div>
              <p>{shift.staff.join(' · ')}</p>
              <div className="shift-chip-list">
                {shift.stations.map((station) => <span className="shift-chip station-chip" key={station}>{stationLabel(station)}</span>)}
              </div>
              <button
                className={`button ${isActive ? 'button-quiet' : 'button-primary'} shift-activate`}
                disabled={isActive}
                onClick={() => {
                  activateShift(shift.id);
                  showNotice(t.shiftActivated);
                }}
              >
                {isActive ? t.shiftActive : t.activateShift}
              </button>
            </article>;
          })}
        </div>
      </section>
    </div>
    <section className="panel shift-handover-panel">
      <div className="panel-heading">
        <div><h2>{t.handoverNotes}</h2><p>{t.handoverCopy}</p></div>
        <span className="settings-icon"><FileText size={17} /></span>
      </div>
      <label className="handover-field" htmlFor="shift-handover-notes">
        <span className="sr-only">{t.handoverNotes}</span>
        <textarea
          id="shift-handover-notes"
          maxLength={500}
          placeholder={t.handoverPlaceholder}
          value={data.handoverNotes}
          onChange={(event) => setHandoverNotes(event.target.value)}
        />
      </label>
      <div className="handover-footer">
        <span><CheckCircle2 size={14} />{t.handoverSaved}</span>
        <span>{data.handoverNotes.length}/500 {t.characters}</span>
      </div>
    </section>
  </>;
}

function ShiftAttendance({ attendance, t, submitting, onCheckIn, onCheckOut }) {
  const active = attendance?.active;
  const records = attendance?.records || [];
  const shift = attendance?.shift;
  const lastRecord = records[0] || null;
  const formatTime = (value) => value
    ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
  const formatShiftTime = (value) => {
    if (!value) return '—';
    const timeMatch = String(value).match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
    if (timeMatch) return `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  };
  return <section className="panel content-panel">
    <div className="panel-heading">
      <div><h2>{t.attendanceTitle}</h2><p>{t.attendanceCopy}</p></div>
      <span className="settings-icon"><Clock3 size={17} /></span>
    </div>
    <div className="shift-current-banner">
      <span>{active ? t.checkedInStatus : t.checkedOutStatus}</span>
      <h3>{active ? t.attendanceOnDuty : t.attendanceOff}</h3>
      <p><Clock3 size={15} />{t.checkInTime}: {formatTime(active?.check_in_at)}</p>
      {lastRecord?.check_out_at && <p><Clock3 size={15} />{t.checkOut}: {formatTime(lastRecord.check_out_at)}</p>}
      {shift && <p><Clock3 size={15} />{t.shiftTime}: {formatShiftTime(shift.start_time)} – {formatShiftTime(shift.end_time)}</p>}
    </div>
    <button className={`button ${active ? 'button-quiet' : 'button-primary'}`} disabled={submitting} onClick={active ? onCheckOut : onCheckIn}>
      {submitting ? t.attendanceSaving : active ? t.checkOut : t.checkIn}
    </button>
    {records.length > 0 && <div className="shift-schedule-list">
      {records.slice(0, 5).map((record) => <article className="shift-schedule-entry" key={record.id}>
        <div className="shift-schedule-title">
          <h3>{record.status}</h3>
          <span>{t.checkIn}: {formatTime(record.check_in_at)}</span>
        </div>
        <p>{t.checkOut}: {formatTime(record.check_out_at)}</p>
      </article>)}
    </div>}
  </section>;
}

function Profile({ venue, t, user }) {
  const base = getApiBaseUrl();
  return <>
    <PageHeading eyebrow={t.workspace} title={t.profileTitle} copy={t.profileCopy} />
    <div className="profile-layout">
      <section className="panel staff-profile-card">
        <div className="staff-profile-top"><div className="staff-profile-avatar">{String(user?.name || 'K').slice(0, 2).toUpperCase()}<span className="presence-dot" /></div><div><h2>{user?.name || 'Kitchen staff'}</h2><p>{user?.role || 'Kitchen staff'} · {venue.name}</p></div></div>
        <div className="profile-divider" />
        <div className="profile-detail-row"><span>{t.station}</span><strong>{t.hotKitchen}, {t.grill}</strong></div>
        <div className="profile-detail-row"><span>{t.availability}</span><strong className="available-state"><i />{t.available}</strong></div>
        <div className="profile-detail-row"><span>{t.account}</span><strong>{t.kitchenStaff}</strong></div>
        <div className="profile-badge"><ShieldCheck size={15} />{t.kitchenStaffAccess}</div>
      </section>
    </div>
    <section className="panel content-panel endpoints-panel">
      <div className="panel-heading"><div><h2>{t.backend}</h2><p>REST contract · {base || 'VITE_API_URL not configured'}</p></div><span className="api-status"><i />{base ? 'Configured' : t.frontendOnly}</span></div>
      <div className="endpoint-list">{API_ENDPOINTS.map(({ method, name, path }) => <div className="endpoint-row" key={path}><span className="http-method">{method}</span><strong>{name}</strong><code>{base}{path}</code><ArrowRight size={15} /></div>)}</div>
      <div className="endpoint-footnote"><CircleHelp size={15} />{t.backendFootnote}</div>
    </section>
  </>;
}

function formatTime(seconds) {
  const absolute = Math.abs(seconds);
  const minutes = Math.floor(absolute / 60).toString().padStart(2, '0');
  const remaining = (absolute % 60).toString().padStart(2, '0');
  return seconds < 0 ? `+${minutes}:${remaining}` : `${minutes}:${remaining}`;
}

function formatOrderLocation(order, t) {
  if (order.service === 'Room Service') return `${t.roomService} ${order.roomNumber}`.trim();
  if (order.service === 'Takeaway') return `${t.takeaway}${order.pickupReference ? ` · ${order.pickupReference}` : ''}`;
  return `${t.table} ${order.tableNumber}${order.seatNumber ? ` · ${t.seat} ${order.seatNumber}` : ''}`.trim();
}

function translateDish(name, t) {
  const key = `dish${name.split(/[^A-Za-z]+/).filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join('')}`;
  return t[key] || name;
}

function translateNote(note, t) {
  const keys = {
    'Extra spicy': 'noteExtraSpicy',
    'No butter': 'noteNoButter',
    'Extra injera on side': 'noteExtraInjera',
    'Medium spice': 'noteMediumSpice',
    'Dressing on side': 'noteDressingSide',
  };
  return t[keys[note]] || note;
}

function formatRelative(timestamp, t) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return t.justNow;
  if (minutes < 60) return `${minutes} ${t.minuteUnit} ${t.ago}`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ${t.hourUnit} ${t.ago}`;
}

export default App;
