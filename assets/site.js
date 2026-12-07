// Renders the landing page from content/site.json (edited in /admin/).
(async () => {
  const S = await fetch('content/site.json', {cache: 'no-cache'}).then(r => r.json());
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const get = p => p.split('.').reduce((o, k) => o?.[k], S);
  document.querySelectorAll('[data-k]').forEach(el => el.textContent = get(el.dataset.k) ?? '');
  const root = document.documentElement.style;
  if (S.brand.primaryColor) root.setProperty('--p', S.brand.primaryColor);
  if (S.brand.accentColor) root.setProperty('--a', S.brand.accentColor);
  if (S.seo?.title) document.title = S.seo.title;
  if (S.seo?.description) document.querySelector('meta[name=description]').content = S.seo.description;
  // Headline: last line gets the gradient
  const lines = (S.hero.title || '').split('\n');
  h1.innerHTML = lines.map((l, i) => i === lines.length - 1 && lines.length > 1 ? `<span class="grad">${esc(l)}</span>` : esc(l)).join('\n');
  // Demo bubbles (looping)
  const playDemo = () => {
    demo.innerHTML = (S.hero.demo || []).map((d, i) => `<div class="bub ${d.side}" style="animation-delay:${i * 1.6}s"><small>🎙️ Spoken · ${esc(d.lang)}</small>${esc(d.text)}<div class="heard"><small>🔊 They hear · ${esc(d.heardLang)}</small>${esc(d.heard)}</div></div>`).join('');
  };
  playDemo(); let demoTimer = setInterval(playDemo, 9000);
  // Demo voiceover: reads each spoken line, then what the other person hears
  let playing = false;
  demoPlay.onclick = async () => {
    if (playing) { playing = false; BBVoice.stop(); demoPlay.classList.remove('on'); return; }
    playing = true; demoPlay.classList.add('on'); clearInterval(demoTimer); playDemo();
    const code = t => (t || 'en').startsWith('zh') ? t : t.split('-')[0];
    for (const d of S.hero.demo || []) {
      if (!playing) break;
      await BBVoice.speak(d.text, d.voice || 'hi-IN', code(d.voice || 'hi-IN'));
      if (!playing) break;
      await BBVoice.speak(d.heard, d.heardVoice || 'zh-CN', code(d.heardVoice || 'zh-CN'));
    }
    playing = false; demoPlay.classList.remove('on'); demoTimer = setInterval(playDemo, 9000);
  };
  document.querySelector('.wave').innerHTML = Array.from({length: 26}, (_, i) => `<span style="animation-delay:${(i % 7) * .12}s"></span>`).join('');
  const card = (x, extra = '') => `<div class="card reveal ${extra}"><div class="ic">${esc(x.icon)}</div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>${x.link ? `<a class="go" href="${esc(x.link)}">Try it →</a>` : ''}</div>`;
  stats.innerHTML = S.stats.map(s => `<div class="stat"><b class="grad">${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('');
  steps.innerHTML = S.steps.map((s, i) => card(s, 'step').replace('</div>', `</div><span class="n">0${i + 1}</span>`)).join('');
  modesGrid.innerHTML = S.modes.map(m => card(m)).join('');
  uc.innerHTML = S.usecases.map(u => card(u)).join('');
  feat.innerHTML = S.features.map(f => card(f)).join('');
  const contact = S.brand.whatsapp ? `https://wa.me/${S.brand.whatsapp.replace(/\D/g, '')}` : `mailto:${S.brand.contactEmail}`;
  price.innerHTML = S.pricing.map(p => `<div class="card price reveal ${p.highlight ? 'hl' : ''}"><h3>${esc(p.name)}</h3><div class="amt">${esc(p.price)} <small>${esc(p.period)}</small></div><ul>${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul><a class="btn ${p.highlight ? 'primary' : 'ghost'}" href="${p.name === 'Free' ? 'app/' : contact}">${esc(p.cta)}</a></div>`).join('');
  faqs.innerHTML = S.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
  flinks.innerHTML = S.footer.links.map(l => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join('') + `<a href="${contact}">Contact</a>`;
  try {
    const L = await fetch('content/languages.json', {cache: 'no-cache'}).then(r => r.json());
    const chips = g => L.languages.filter(l => l.group === g).map(l => `<span class="chip">${esc(l.name)}</span>`).join('');
    lIndia.innerHTML = chips('India'); lWorld.innerHTML = chips('World');
  } catch (e) { console.warn(e); }
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('on')), {threshold: .12});
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
})();
