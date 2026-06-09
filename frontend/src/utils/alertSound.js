let sharedAudioContext = null;
let customAudio = null;

export const ALERT_SOUND_OPTIONS = [
  { value: 'chime', label: 'Chime (default)' },
  { value: 'beep', label: 'Single Beep' },
  { value: 'bell', label: 'Bell' },
  { value: 'urgent', label: 'Urgent Alert' },
  { value: 'custom', label: 'Custom Upload' },
];

export const DEFAULT_ALERT_SOUND = {
  type: 'chime',
  duration: 1.5,
  customPath: '',
};

function getAudioContext() {
  if (!sharedAudioContext) {
    sharedAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return sharedAudioContext;
}

function playTone(ctx, freq, start, duration, volume = 0.25) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + start + duration);
  oscillator.start(ctx.currentTime + start);
  oscillator.stop(ctx.currentTime + start + duration);
}

function playBuiltInSound(ctx, type, duration) {
  const d = Math.max(0.5, Math.min(10, duration));

  if (type === 'beep') {
    playTone(ctx, 660, 0, d * 0.8, 0.3);
    return;
  }

  if (type === 'bell') {
    playTone(ctx, 523, 0, d * 0.35, 0.22);
    playTone(ctx, 659, d * 0.08, d * 0.35, 0.2);
    playTone(ctx, 784, d * 0.16, d * 0.45, 0.18);
    playTone(ctx, 1047, d * 0.28, d * 0.55, 0.15);
    return;
  }

  if (type === 'urgent') {
    const beepLen = Math.min(0.12, d / 8);
    const gap = beepLen * 0.6;
    let t = 0;
    while (t < d) {
      playTone(ctx, 920, t, beepLen, 0.28);
      t += beepLen + gap;
    }
    return;
  }

  // chime (default)
  const part = d / 3;
  playTone(ctx, 880, 0, part * 0.45);
  playTone(ctx, 1100, part * 0.35, part * 0.5);
  playTone(ctx, 880, part * 0.85, part * 0.55);
}

async function playCustomSound(customPath, duration) {
  if (customAudio) {
    customAudio.pause();
    customAudio.currentTime = 0;
  }

  customAudio = new Audio(`/uploads/${customPath}`);
  customAudio.volume = 0.85;

  await customAudio.play();

  if (duration > 0) {
    setTimeout(() => {
      if (customAudio) {
        customAudio.pause();
        customAudio.currentTime = 0;
      }
    }, duration * 1000);
  }
}

/** Call once after a user gesture so browsers allow alert audio */
export function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      return ctx.resume();
    }
  } catch {
    /* ignore */
  }
  return Promise.resolve();
}

export async function playNotificationSound(options = {}) {
  const {
    type = DEFAULT_ALERT_SOUND.type,
    duration = DEFAULT_ALERT_SOUND.duration,
    customPath = DEFAULT_ALERT_SOUND.customPath,
  } = options;

  try {
    await unlockAudio();

    if (type === 'custom' && customPath) {
      await playCustomSound(customPath, duration);
      return;
    }

    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    playBuiltInSound(ctx, type, duration);
  } catch {
    /* silent fail */
  }
}

export function parseAlertSoundSettings(settings = {}) {
  return {
    type: settings.alert_sound_type || DEFAULT_ALERT_SOUND.type,
    duration: parseFloat(settings.alert_sound_duration) || DEFAULT_ALERT_SOUND.duration,
    customPath: settings.alert_sound_path || DEFAULT_ALERT_SOUND.customPath,
  };
}
