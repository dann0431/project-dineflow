let audioContext;

async function playFrequencies(frequencies, type, volume, spacing, duration) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error('Audio playback is not supported by this browser.');

  audioContext = audioContext || new AudioContext();
  if (audioContext.state === 'suspended') await audioContext.resume();

  frequencies.forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const start = audioContext.currentTime + index * spacing;
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration - 0.02);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  });
}

export function playChime() {
  return playFrequencies([880, 1174], 'sine', 0.13, 0.13, 0.3);
}

export function playAlertChime() {
  return playFrequencies([740, 494, 740], 'triangle', 0.17, 0.18, 0.16);
}
