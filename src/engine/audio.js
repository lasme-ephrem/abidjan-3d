// Abidjan 3D — Édition Ultime · Système Audio Procédural & Audio-Guide Français
// 100 % Web Audio API procédural (zéro fichier externe) + SpeechSynthesis (fr-FR)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function createNoiseBuffer(ctx, type = 'pink', seconds = 4) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    if (type === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.025 * w) / 1.025;
        out[i] = clamp(last * 3.2, -1, 1);
      }
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
        out[i] = clamp(p * 0.11, -1, 1);
      }
    } else {
      for (let i = 0; i < len; i++) out[i] = Math.random() * 2 - 1;
    }

    // Smooth loop crossfade at ends to eliminate seam clicks
    const fade = Math.min(2048, Math.floor(len * 0.05));
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      const tailIdx = len - fade + i;
      out[i] = out[i] * k + out[tailIdx] * (1 - k);
    }
  }
  return buf;
}

export function createAudioSystem() {
  let ctx = null;
  let initialized = false;
  let ambientOn = false;
  let masterVol = 0.65;
  let speaking = false;
  let currentUtterance = null;
  let cachedFrenchVoice = null;

  // Audio graph nodes
  let masterGain = null;
  let duckGain = null;
  let layers = null;
  let brownBuf = null;
  let pinkBuf = null;

  // Event timers (seconds in audio clock)
  let nextThunderAt = 0;
  let nextBioChirpAt = 0;
  let lastWeather = 'sun';

  function pickFrenchVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (!voices.length) return cachedFrenchVoice;
      const fr = voices.filter(v => (v.lang || '').toLowerCase().startsWith('fr'));
      if (!fr.length) return null;
      // Prefer high-quality French voices (Google, Microsoft Natural/Denise/Henri, Apple Thomas/Amélie)
      const ranked = fr.slice().sort((a, b) => {
        const score = v => {
          const n = (v.name || '').toLowerCase();
          const l = (v.lang || '').toLowerCase();
          let s = 0;
          if (l === 'fr-fr' || l === 'fr_fr') s += 20;
          if (l === 'fr-ci') s += 25;
          if (n.includes('natural') || n.includes('neural') || n.includes('online')) s += 30;
          if (n.includes('google') || n.includes('denise') || n.includes('henri') || n.includes('hortense') || n.includes('thomas') || n.includes('amélie')) s += 15;
          if (!v.localService) s += 4;
          return s;
        };
        return score(b) - score(a);
      });
      cachedFrenchVoice = ranked[0];
      return cachedFrenchVoice;
    } catch {
      return null;
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      pickFrenchVoice();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', pickFrenchVoice);
      }
    } catch { /* ignore */ }
  }

  function makeLoopSource(buffer, playbackRate = 1.0) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = playbackRate;
    src.start(0, Math.random() * Math.max(0.1, buffer.duration - 0.1));
    return src;
  }

  function makeLfo(freq, depth, targetParam, baseOffset = null) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = depth;
    osc.connect(g);
    g.connect(targetParam);
    if (baseOffset !== null) targetParam.value = baseOffset;
    osc.start();
    return { osc, gain: g };
  }

  function initGraph() {
    if (initialized) return true;
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      brownBuf = createNoiseBuffer(ctx, 'brown', 5);
      pinkBuf = createNoiseBuffer(ctx, 'pink', 4);

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      duckGain = ctx.createGain();
      duckGain.gain.value = 1.0;

      // Subtle warm limiter/compressor so layers always blend silkily
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3;
      comp.attack.value = 0.015;
      comp.release.value = 0.2;

      duckGain.connect(masterGain);
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      // 1. High-altitude tropical breeze (warm sculpted pink noise)
      const windSrc = makeLoopSource(pinkBuf, 0.92);
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.75;
      makeLfo(0.09, 130, windFilter.frequency);
      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(duckGain);

      // 2. Ébrié Lagoon gentle lapping water
      const lagoonSrc = makeLoopSource(pinkBuf, 0.76);
      const lagoonFilter = ctx.createBiquadFilter();
      lagoonFilter.type = 'lowpass';
      lagoonFilter.frequency.value = 340;
      lagoonFilter.Q.value = 1.1;
      const lagoonMod = ctx.createGain();
      lagoonMod.gain.value = 0.75;
      makeLfo(0.19, 0.22, lagoonMod.gain);
      const lagoonGain = ctx.createGain();
      lagoonGain.gain.value = 0.06;
      lagoonSrc.connect(lagoonFilter);
      lagoonFilter.connect(lagoonMod);
      lagoonMod.connect(lagoonGain);
      lagoonGain.connect(duckGain);

      // 3. Atlantic Ocean surf ("La Barre" at Port-Bouët)
      const oceanBodySrc = makeLoopSource(brownBuf, 0.85);
      const oceanLP = ctx.createBiquadFilter();
      oceanLP.type = 'lowpass';
      oceanLP.frequency.value = 280;
      const oceanFoamSrc = makeLoopSource(pinkBuf, 1.04);
      const oceanBP = ctx.createBiquadFilter();
      oceanBP.type = 'bandpass';
      oceanBP.frequency.value = 820;
      oceanBP.Q.value = 0.65;
      const oceanFoamGain = ctx.createGain();
      oceanFoamGain.gain.value = 0.24;
      const oceanSwell = ctx.createGain();
      oceanSwell.gain.value = 0.68;
      makeLfo(0.125, 0.32, oceanSwell.gain);
      makeLfo(0.125, 110, oceanLP.frequency);
      const oceanGain = ctx.createGain();
      oceanGain.gain.value = 0.0001;

      oceanBodySrc.connect(oceanLP);
      oceanLP.connect(oceanSwell);
      oceanFoamSrc.connect(oceanBP);
      oceanBP.connect(oceanFoamGain);
      oceanFoamGain.connect(oceanSwell);
      oceanSwell.connect(oceanGain);
      oceanGain.connect(duckGain);

      // 4. Subtle urban hum near Le Plateau
      const urbanSrc = makeLoopSource(brownBuf, 0.72);
      const urbanFilter = ctx.createBiquadFilter();
      urbanFilter.type = 'bandpass';
      urbanFilter.frequency.value = 115;
      urbanFilter.Q.value = 0.85;
      const urbanGain = ctx.createGain();
      urbanGain.gain.value = 0.0001;
      urbanSrc.connect(urbanFilter);
      urbanFilter.connect(urbanGain);
      urbanGain.connect(duckGain);

      // 5. Tropical Rain hiss (for 'storm' weather)
      const rainSrc = makeLoopSource(pinkBuf, 1.28);
      const rainHP = ctx.createBiquadFilter();
      rainHP.type = 'highpass';
      rainHP.frequency.value = 780;
      const rainLP = ctx.createBiquadFilter();
      rainLP.type = 'lowpass';
      rainLP.frequency.value = 5400;
      const rainMod = ctx.createGain();
      rainMod.gain.value = 0.88;
      makeLfo(0.24, 0.1, rainMod.gain);
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainHP);
      rainHP.connect(rainLP);
      rainLP.connect(rainMod);
      rainMod.connect(rainGain);
      rainGain.connect(duckGain);

      // 6. Banco rainforest canopy rustle bed
      const forestSrc = makeLoopSource(pinkBuf, 1.1);
      const forestBP = ctx.createBiquadFilter();
      forestBP.type = 'bandpass';
      forestBP.frequency.value = 1450;
      forestBP.Q.value = 1.1;
      const forestGain = ctx.createGain();
      forestGain.gain.value = 0.0001;
      forestSrc.connect(forestBP);
      forestBP.connect(forestGain);
      forestGain.connect(duckGain);

      layers = {
        windFilter, windGain,
        lagoonFilter, lagoonGain,
        oceanGain,
        urbanGain,
        rainGain,
        forestGain,
      };

      nextThunderAt = ctx.currentTime + 4 + Math.random() * 6;
      nextBioChirpAt = ctx.currentTime + 1.5 + Math.random() * 3;
      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  function triggerThunder() {
    if (!ctx || !initialized || !ambientOn || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = brownBuf;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(160, now);
      lp.frequency.exponentialRampToValueAtTime(52, now + 3.4);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.26, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.11, now + 0.65);
      g.gain.linearRampToValueAtTime(0.17, now + 0.95);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

      src.connect(lp);
      lp.connect(g);
      g.connect(duckGain);

      src.start(now, Math.random() * 2);
      src.stop(now + 3.8);
    } catch { /* ignore */ }
  }

  function triggerForestVoice(proximity) {
    if (!ctx || !initialized || !ambientOn || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const isCricket = Math.random() < 0.45;
      const gainLevel = clamp(proximity, 0, 1) * (isCricket ? 0.018 : 0.026);
      if (gainLevel < 0.002) return;

      if (isCricket) {
        // Gentle tropical evening cricket pulse cluster (3-4 soft pings)
        const pulses = 3 + Math.floor(Math.random() * 3);
        const baseFreq = 3900 + Math.random() * 650;
        for (let i = 0; i < pulses; i++) {
          const t0 = now + i * 0.065;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, t0);
          osc.frequency.linearRampToValueAtTime(baseFreq * 1.03, t0 + 0.035);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(gainLevel, t0 + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
          osc.connect(g);
          g.connect(duckGain);
          osc.start(t0);
          osc.stop(t0 + 0.055);
        }
      } else {
        // Soft tropical forest bird call (2-note melodic chirp)
        const f1 = 2100 + Math.random() * 1100;
        const f2 = f1 * (Math.random() < 0.5 ? 1.28 : 0.82);
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f1, now);
        osc.frequency.exponentialRampToValueAtTime(f2, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(f1 * 1.08, now + 0.26);

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = f1;
        filt.Q.value = 2.0;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainLevel, now + 0.025);
        g.gain.exponentialRampToValueAtTime(gainLevel * 0.45, now + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);

        osc.connect(filt);
        filt.connect(g);
        g.connect(duckGain);
        osc.start(now);
        osc.stop(now + 0.32);
      }
    } catch { /* ignore */ }
  }

  function syncMasterGain(immediate = false) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const target = ambientOn ? Math.max(0.0001, masterVol) : 0.0001;
    try {
      masterGain.gain.cancelScheduledValues(now);
      if (immediate) {
        masterGain.gain.setValueAtTime(target, now);
      } else {
        masterGain.gain.setTargetAtTime(target, now, 0.22);
      }
    } catch { /* ignore */ }
  }

  function setDuck(ducked) {
    if (!ctx || !duckGain) return;
    try {
      const now = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(now);
      duckGain.gain.setTargetAtTime(ducked ? 0.32 : 1.0, now, 0.18);
    } catch { /* ignore */ }
  }

  function toggleAmbient(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !ambientOn;
    if (next) {
      if (!initGraph()) {
        ambientOn = false;
        return false;
      }
      ambientOn = true;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      syncMasterGain(false);
    } else {
      ambientOn = false;
      syncMasterGain(false);
    }
    return ambientOn;
  }

  function isAmbientOn() {
    return ambientOn;
  }

  function setVolume(v) {
    masterVol = clamp(Number(v) || 0, 0, 1);
    syncMasterGain(false);
  }

  function getVolume() {
    return masterVol;
  }

  function update(altM = 1200, weather = 'sun', distToOcean = 6000, distToBanco = 6000, distToPlateau = 3000) {
    lastWeather = weather || 'sun';
    if (!ambientOn || !initialized || !ctx || !layers) return;
    if (ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const alt = Math.max(0, Number(altM) || 0);
    const highFactor = clamp((alt - 120) / 1800, 0, 1);
    const lowFactor = 1 - clamp((alt - 80) / 2200, 0, 1);
    const isStorm = lastWeather === 'storm';
    const isHarmattan = lastWeather === 'harmattan';
    const isNight = lastWeather === 'clear_night';

    // 1. Tropical breeze — warmer and broader up high or during Harmattan/storm
    const windTarget = (0.045 + highFactor * 0.16) * (isStorm ? 1.55 : isHarmattan ? 1.35 : 1.0);
    const windFreq = isHarmattan ? 310 : isStorm ? 560 : 380 + highFactor * 220;
    layers.windGain.gain.setTargetAtTime(windTarget, now, 0.25);
    layers.windFilter.frequency.setTargetAtTime(windFreq, now, 0.35);

    // 2. Ébrié Lagoon gentle lapping (present across central Abidjan at low/mid altitudes)
    const lagoonTarget = (0.025 + lowFactor * 0.11) * (isStorm ? 1.25 : isNight ? 0.85 : 1.0);
    layers.lagoonGain.gain.setTargetAtTime(lagoonTarget, now, 0.25);

    // 3. Atlantic surf waves near Port-Bouët / Vridi coastline
    const oceanProx = 1 - clamp((Number(distToOcean) || 9999) / 6500, 0, 1);
    const oceanTarget = Math.pow(oceanProx, 1.45) * (0.28 * lowFactor + 0.06) * (isStorm ? 1.4 : 1.0);
    layers.oceanGain.gain.setTargetAtTime(Math.max(0.0001, oceanTarget), now, 0.28);

    // 4. Subtle urban hum near Le Plateau
    const plateauProx = 1 - clamp((Number(distToPlateau) || 9999) / 4800, 0, 1);
    const urbanTarget = Math.pow(plateauProx, 1.3) * lowFactor * (isNight ? 0.055 : 0.11);
    layers.urbanGain.gain.setTargetAtTime(Math.max(0.0001, urbanTarget), now, 0.3);

    // 5. Tropical storm rain + distant thunder
    const rainTarget = isStorm ? (0.14 + lowFactor * 0.11) : 0.0001;
    layers.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);

    if (isStorm && now >= nextThunderAt) {
      triggerThunder();
      nextThunderAt = now + 8.5 + Math.random() * 11;
    } else if (!isStorm && now > nextThunderAt) {
      nextThunderAt = now + 3 + Math.random() * 4;
    }

    // 6. Parc du Banco rainforest rustle & birds/crickets
    const bancoProx = 1 - clamp((Number(distToBanco) || 9999) / 4800, 0, 1);
    const forestBed = Math.pow(bancoProx, 1.3) * lowFactor * (isStorm ? 0.03 : 0.065);
    layers.forestGain.gain.setTargetAtTime(Math.max(0.0001, forestBed), now, 0.3);

    if (bancoProx > 0.12 && lowFactor > 0.18 && !isStorm && now >= nextBioChirpAt) {
      triggerForestVoice(bancoProx * lowFactor);
      nextBioChirpAt = now + 1.8 + Math.random() * 3.8;
    } else if (now > nextBioChirpAt) {
      nextBioChirpAt = now + 1.5;
    }
  }

  function speakPlace(place) {
    if (!place || typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      stopSpeech();
      const title = place.n || place.name || '';
      const body = place.audioScript || place.d || place.desc || '';
      const text = [title, body].filter(Boolean).join('. ').trim();
      if (!text) return false;

      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'fr-FR';
      utt.rate = 0.98;
      utt.pitch = 1.0;
      utt.volume = clamp(masterVol * 1.2, 0.45, 1.0);

      const voice = pickFrenchVoice();
      if (voice) utt.voice = voice;

      utt.onstart = () => {
        speaking = true;
        setDuck(true);
      };
      utt.onend = () => {
        if (currentUtterance === utt) {
          speaking = false;
          currentUtterance = null;
          setDuck(false);
        }
      };
      utt.onerror = () => {
        if (currentUtterance === utt) {
          speaking = false;
          currentUtterance = null;
          setDuck(false);
        }
      };

      currentUtterance = utt;
      speaking = true;
      setDuck(true);
      window.speechSynthesis.speak(utt);
      return true;
    } catch {
      speaking = false;
      setDuck(false);
      return false;
    }
  }

  function stopSpeech() {
    speaking = false;
    currentUtterance = null;
    setDuck(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch { /* ignore */ }
    }
  }

  function isSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        return speaking || Boolean(window.speechSynthesis.speaking);
      } catch {
        return speaking;
      }
    }
    return speaking;
  }

  function playClick(kind = 'tap') {
    if (!ambientOn || !initialized || !ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = kind === 'confirm' ? 'triangle' : 'sine';
      const f0 = kind === 'confirm' ? 880 : 660;
      const f1 = kind === 'confirm' ? 1120 : 420;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.032);

      const amp = Math.max(0.0001, 0.045 * masterVol);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.048);
    } catch { /* ignore */ }
  }

  return {
    toggleAmbient,
    isAmbientOn,
    setVolume,
    getVolume,
    update,
    speakPlace,
    stopSpeech,
    isSpeaking,
    playClick,
  };
}
