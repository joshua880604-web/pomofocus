"use strict";

const timerAudio = (() => {
  let context;
  const tones = {
    classic: { notes: [523.25, 659.25, 783.99], step: 0.14, length: 0.53, gain: 0.16, type: "sine" },
    soft: { notes: [392, 523.25], step: 0.24, length: 0.65, gain: 0.09, type: "sine" },
    bell: { notes: [880, 1174.66, 880], step: 0.18, length: 0.32, gain: 0.15, type: "triangle" },
    single: { notes: [660], step: 0, length: 0.66, gain: 0.18, type: "sine" },
  };

  async function enable() {
    if (!window.AudioContext) return false;
    try {
      context ??= new AudioContext();
      if (context.state !== "running") await context.resume();
      return context.state === "running";
    } catch {
      return false;
    }
  }

  function play(name) {
    if (context?.state !== "running") return;
    const { notes, step, length, gain, type } = Object.hasOwn(tones, name) ? tones[name] : tones.classic;
    const now = context.currentTime;
    notes.forEach((frequency, index) => {
      const start = now + index * step;
      const end = start + length;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = type;
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(gain, start + 0.04);
      volume.gain.exponentialRampToValueAtTime(0.001, end - 0.01);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(end);
    });
  }

  return { enable, play, get ready() { return context?.state === "running"; } };
})();
