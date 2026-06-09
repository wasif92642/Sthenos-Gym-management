import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { feeAPI, templateAPI } from '../services/api';
import { playNotificationSound, unlockAudio, parseAlertSoundSettings } from '../utils/alertSound';

const FeeAlertContext = createContext(null);
const FULL_SYNC_INTERVAL_MS = 5 * 60 * 1000;

export function FeeAlertProvider({ children }) {
  const [dueToday, setDueToday] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem('alertSound') !== 'false'
  );
  const prevCountRef = useRef(0);
  const lastSoundAtRef = useRef(0);
  const lastFullSyncRef = useRef(0);
  const pollRef = useRef(30);
  const pendingSoundRef = useRef(false);
  const soundConfigRef = useRef(parseAlertSoundSettings());
  const intervalRef = useRef(null);
  const pollingPausedRef = useRef(false);

  const alertCount = dueToday.length + overdue.length;

  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const loadAlertSettings = useCallback(async () => {
    if (!localStorage.getItem('token')) return pollRef.current;

    try {
      const res = await templateAPI.getGymSettings();
      const settings = res.data.data || {};
      pollRef.current = Math.max(15, parseInt(settings.alert_poll_seconds, 10) || 30);
      soundConfigRef.current = parseAlertSoundSettings(settings);

      if (settings.alert_sound_enabled === 'false') {
        localStorage.setItem('alertSound', 'false');
        setSoundEnabled(false);
      }
      return pollRef.current;
    } catch {
      return pollRef.current;
    }
  }, []);

  const tryPlaySound = useCallback(async (force = false) => {
    if (!soundEnabled) return;

    const now = Date.now();
    const pollMs = pollRef.current * 1000;
    const canReplay = force || now - lastSoundAtRef.current >= pollMs;

    if (!canReplay) return;

    await unlockAudio();
    await playNotificationSound(soundConfigRef.current);
    lastSoundAtRef.current = now;
    pendingSoundRef.current = false;
  }, [soundEnabled]);

  const fetchAlerts = useCallback(async (playSound = true, fullSync = false) => {
    if (!localStorage.getItem('token')) {
      stopPolling();
      return;
    }

    const needsFullSync = fullSync || Date.now() - lastFullSyncRef.current >= FULL_SYNC_INTERVAL_MS;

    try {
      const res = await feeAPI.getDueAlerts({ sync: needsFullSync ? 'true' : 'false' });
      if (needsFullSync) lastFullSyncRef.current = Date.now();

      const { dueToday: due, overdue: od } = res.data.data;
      setDueToday(due || []);
      setOverdue(od || []);

      const newCount = (due?.length || 0) + (od?.length || 0);
      const countIncreased = newCount > prevCountRef.current;

      if (playSound && soundEnabled && newCount > 0) {
        if (countIncreased) {
          const dueNames = [...(due || []), ...(od || [])].slice(0, 3).map((f) => f.name).join(', ');
          toast(`Fee due: ${dueNames}${newCount > 3 ? ` +${newCount - 3} more` : ''}`, {
            icon: '🔔',
            duration: 6000,
            style: { border: '1px solid var(--warning)' },
          });
          await tryPlaySound(true);
        } else {
          await tryPlaySound(false);
        }
      } else if (newCount > 0) {
        pendingSoundRef.current = true;
      }

      prevCountRef.current = newCount;
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 429) {
        stopPolling();
      }
    }
  }, [soundEnabled, tryPlaySound, stopPolling]);

  const startPolling = useCallback(() => {
    if (pollingPausedRef.current || !localStorage.getItem('token')) return;

    stopPolling();
    intervalRef.current = setInterval(() => {
      if (document.hidden) return;
      fetchAlerts(true, false);
    }, pollRef.current * 1000);
  }, [fetchAlerts, stopPolling]);

  const reloadAlertSettings = useCallback(async () => {
    await loadAlertSettings();
    startPolling();
  }, [loadAlertSettings, startPolling]);

  useEffect(() => {
    const unlock = () => {
      unlockAudio().then(() => {
        if (pendingSoundRef.current && prevCountRef.current > 0) {
          tryPlaySound(true);
        }
      });
    };

    document.addEventListener('click', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
    };
  }, [tryPlaySound]);

  useEffect(() => {
    const handleVisibility = () => {
      pollingPausedRef.current = document.hidden;
      if (!document.hidden && localStorage.getItem('token')) {
        fetchAlerts(false, false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    loadAlertSettings().then(() => {
      fetchAlerts(true, true);
      startPolling();
    });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopPolling();
    };
  }, [fetchAlerts, loadAlertSettings, startPolling, stopPolling]);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('alertSound', next ? 'true' : 'false');
      toast(next ? 'Alert sound enabled' : 'Alert sound muted', { icon: next ? '🔔' : '🔇', duration: 2000 });
      if (next && prevCountRef.current > 0) {
        unlockAudio().then(() => tryPlaySound(true));
      }
      return next;
    });
  };

  const stopSound = () => {
    localStorage.setItem('alertSound', 'false');
    setSoundEnabled(false);
  };

  return (
    <FeeAlertContext.Provider value={{
      dueToday,
      overdue,
      alertCount,
      soundEnabled,
      toggleSound,
      stopSound,
      refreshAlerts: () => fetchAlerts(true, true),
      reloadAlertSettings,
    }}>
      {children}
    </FeeAlertContext.Provider>
  );
}

export const useFeeAlerts = () => useContext(FeeAlertContext);
