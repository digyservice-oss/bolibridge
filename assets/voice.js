// BoliBridge voiceover: reads any text aloud.
// 1) Uses the phone/laptop's own voice for that language if installed.
// 2) Otherwise falls back to an online voice (Google TTS audio), so every language gets sound.
window.BBVoice = (() => {
  let voices = [];
  const load = () => voices = window.speechSynthesis?.getVoices?.() || [];
  if ('speechSynthesis' in window) { load(); speechSynthesis.onvoiceschanged = load; }
  let audio = null, token = 0;
  const findVoice = tag => {
    const base = tag.split('-')[0].toLowerCase();
    return voices.find(v => v.lang.replace('_', '-').toLowerCase() === tag.toLowerCase()) ||
           voices.find(v => v.lang.toLowerCase().startsWith(base + '-') || v.lang.toLowerCase().startsWith(base + '_') || v.lang.toLowerCase() === base);
  };
  const chunks = text => {
    const parts = [], words = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?।。！？,，;:])\s*|\s+/);
    let cur = '';
    for (const w of words) { if ((cur + ' ' + w).length > 180) { if (cur) parts.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    if (cur) parts.push(cur);
    return parts;
  };
  function stop() { token++; window.speechSynthesis?.cancel(); if (audio) { audio.pause(); audio = null; } }
  function cloud(text, code, my) {
    const tl = (code || 'en').replace('mni-Mtei', 'mni');
    const list = chunks(text);
    return new Promise(res => {
      const next = i => {
        if (my !== token || i >= list.length) return res(true);
        audio = new Audio(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(list[i])}`);
        audio.onended = () => next(i + 1);
        audio.onerror = () => res(false);
        audio.play().catch(() => res(false));
      };
      next(0);
    });
  }
  // text, speech tag (e.g. hi-IN), translate code (e.g. hi), options {rate, mode: auto|device|cloud}
  function speak(text, tag, code, opt = {}) {
    if (!text?.trim()) return Promise.resolve(false);
    stop(); const my = token;
    const mode = opt.mode || 'auto';
    const v = mode !== 'cloud' && 'speechSynthesis' in window ? findVoice(tag) : null;
    if (v) return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = opt.rate || .95;
      u.onend = () => res(true); u.onerror = () => res(false);
      speechSynthesis.speak(u);
    });
    if (mode === 'device') return Promise.resolve(false);
    return cloud(text, code, my);
  }
  return {speak, stop, hasDeviceVoice: tag => !!findVoice(tag)};
})();
