// BoliBridge translator app: face-to-face, remote room (PeerJS, phone to phone) and text modes.
// Speech: browser Web Speech API. Translation: content/languages.json -> translateEngine ("free" or "worker").
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let CFG = {languages: []};
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const store = {get: (k, d) => localStorage.getItem('bb.' + k) ?? d, set: (k, v) => localStorage.setItem('bb.' + k, v)};
const langBy = x => CFG.languages.find(l => l.id === x) || CFG.languages.find(l => l.code === x) || CFG.languages[0];

function warn(msg) { const w = $('#warn'); w.textContent = msg; w.hidden = false; }

/* ---------- translation ---------- */
const cache = new Map();
async function translate(text, from, to) {
  text = text.trim();
  const fromName = langBy(from).name, toName = langBy(to).name;
  from = langBy(from).code; to = langBy(to).code;
  if (!text || from === to) return text;
  // Indian <-> Indian (e.g. Hindi -> Bangla): direct translation often copies look-alike words
  // (पैसे -> পয়সা instead of টাকা). Going through English gives the natural meaning.
  const indian = c => CFG.languages.some(l => l.code === c && l.group === 'India');
  if (CFG.pivotIndian !== false && from !== 'en' && to !== 'en' && indian(from) && indian(to) && CFG.translateEngine !== 'worker') {
    const en = await translate(text, from, 'en');
    return translate(en, 'en', to);
  }
  const key = `${from}|${to}|${text}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  try {
    if (CFG.translateEngine === 'worker' && CFG.workerUrl) {
      const r = await fetch(CFG.workerUrl, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({text, from: fromName, to: toName})});
      out = (await r.json()).translation;
    }
  } catch (e) { console.warn('worker failed', e); }
  if (!out && CFG.translateEngine === 'google' && CFG.googleApiKey) try {
    // Official Google Cloud Translation API (key restricted to this website in Google Cloud)
    const r = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(CFG.googleApiKey)}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({q: text, ...(from === 'en' ? {} : {source: from}), target: to, format: 'text', model: 'nmt'})});
    const d = await r.json();
    out = d?.data?.translations?.[0]?.translatedText;
    if (!out) console.warn('google api', d?.error?.message);
  } catch (e) { console.warn('google api failed', e); }
  if (!out) try {
    // English side: auto-detect, so Hinglish like "mujhe paise chahiye" is understood as Hindi, not spelled out
    const sl = from === 'en' ? 'auto' : from;
    const u = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(to)}&q=${encodeURIComponent(text)}`;
    const d = await fetch(u).then(r => r.json());
    out = d[0].map(x => x[0]).join('');
  } catch (e) { console.warn('free engine failed', e); }
  if (!out) try {
    const d = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`).then(r => r.json());
    out = d.responseData.translatedText;
  } catch (e) { console.warn('fallback failed', e); }
  if (!out) { warn('Translation failed. Check your internet connection.'); return text; }
  cache.set(key, out);
  return out;
}

/* ---------- consistency helpers ---------- */
// Same sentence always gives the same translation (cache), numbers are made plain digits,
// and a back-translation lets the speaker confirm the meaning.
const DIGITS = '०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
function normalize(t) {
  return t.replace(/\s+/g, ' ').trim()
    .replace(new RegExp('[' + DIGITS + ']', 'g'), d => String(DIGITS.indexOf(d) % 10))
    .replace(/(\d)[ ,](?=\d{3}\b)/g, '$1');
}
async function meaningCheck(tr, to, from, original) {
  if (CFG.meaningCheck === false || !tr || to === from) return '';
  const back = await translate(tr, to, from);
  return back && back.trim() !== original.trim() ? back : '';
}

/* ---------- speech out (voiceover for every message) ---------- */
function speak(text, id) {
  if (!$('#autoSpeak').checked && !speak.force) return;
  const l = langBy(id);
  BBVoice.speak(text, l.speech, l.code, {mode: CFG.voiceMode || 'auto', rate: CFG.voiceRate || .95});
}
const speakNow = (t, c) => { speak.force = true; speak(t, c); speak.force = false; };

/* ---------- speech in ---------- */
let activeRec = null;
function listen(code, btn, onInterim, onFinal) {
  if (!SR) { warn('Voice input is not supported in this browser. Use Chrome on Android or desktop, or type instead.'); return; }
  if (activeRec) { activeRec.stop(); return; }
  BBVoice.stop();
  const r = new SR();
  r.lang = langBy(code).speech; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let final = '';
  r.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      e.results[i].isFinal ? final += t : interim += t;
    }
    onInterim?.(final + interim);
  };
  r.onerror = e => { if (e.error === 'not-allowed') warn('Microphone permission denied. Allow mic access and try again.'); else if (e.error === 'language-not-supported') warn(`Voice input for ${langBy(code).name} is not available in this browser yet. Please type, the translation and voice output still work.`); else if (e.error !== 'no-speech' && e.error !== 'aborted') warn('Voice error: ' + e.error); };
  r.onend = () => { btn.classList.remove('rec'); activeRec = null; onInterim?.(''); if (final.trim()) onFinal(final.trim()); };
  btn.classList.add('rec'); activeRec = r; r.start();
}

/* ---------- UI helpers ---------- */
function fillLangs(sel, def) {
  const groups = [...new Set(CFG.languages.map(l => l.group || 'Languages'))];
  const label = {India: '🇮🇳 Indian languages', World: '🌍 World languages'};
  sel.innerHTML = groups.map(g => `<optgroup label="${esc(label[g] || g)}">${CFG.languages.filter(l => (l.group || 'Languages') === g).map(l => `<option value="${l.id || l.code}">${esc(l.name)}</option>`).join('')}</optgroup>`).join('');
  sel.value = langBy(def).id || langBy(def).code;
}
function addMsg(log, {main, orig, who, mine, sys, lang, origLang, check}) {
  const el = document.createElement('div');
  el.className = 'msg ' + (sys ? 'sys' : mine ? 'mine' : 'theirs');
  el.innerHTML = sys ? esc(main) : `${who ? `<div class="who">${esc(who)}</div>` : ''}<div class="main">${esc(main)}<button class="spk" title="Listen">🔊</button></div>${orig ? `<div class="orig">${esc(orig)}${origLang ? '<button class="spk o" title="Listen">🔊</button>' : ''}</div>` : ''}${check ? `<div class="chk" title="Translation turned back into your language, so you can confirm the meaning">✓ Meaning: ${esc(check)}</div>` : ''}`;
  el.querySelector('.spk')?.addEventListener('click', () => speakNow(main, lang));
  el.querySelector('.spk.o')?.addEventListener('click', () => speakNow(orig, origLang));
  log.append(el); log.scrollTop = log.scrollHeight;
  return el;
}
function interimBubble(log) {
  let el = null;
  return t => {
    if (!t) { el?.remove(); el = null; return; }
    if (!el) { el = document.createElement('div'); el.className = 'msg mine interim'; log.append(el); }
    el.textContent = t; log.scrollTop = log.scrollHeight;
  };
}

/* ---------- face to face ---------- */
function initFace() {
  const A = $('#pA'), B = $('#pB');
  const sides = [A, B];
  fillLangs($('.lang', A), store.get('faceA', 'hi-IN'));
  fillLangs($('.lang', B), store.get('faceB', 'zh-CN'));
  if (store.get('flip2', '0') === '1') B.classList.add('flipped');
  $('.flip', B).onclick = () => { B.classList.toggle('flipped'); store.set('flip2', B.classList.contains('flipped') ? '1' : '0'); };
  $('.lang', A).onchange = e => store.set('faceA', e.target.value);
  $('.lang', B).onchange = e => store.set('faceB', e.target.value);
  sides.forEach((me, i) => {
    const other = sides[1 - i];
    const send = async text => {
      if (!text.trim()) return;
      const from = $('.lang', me).value, to = $('.lang', other).value;
      text = normalize(text);
      const tr = await translate(text, from, to);
      const check = await meaningCheck(tr, to, from, text);
      addMsg($('.log', me), {main: text, orig: tr, mine: true, lang: from, origLang: to, check});
      addMsg($('.log', other), {main: tr, orig: text, mine: false, lang: to, origLang: from});
      speak(tr, to);
    };
    const inp = $('.inp', me);
    $('.send', me).onclick = () => { send(inp.value); inp.value = ''; };
    inp.onkeydown = e => { if (e.key === 'Enter') { send(inp.value); inp.value = ''; } };
    const show = interimBubble($('.log', me));
    $('.mic', me).onclick = e => listen($('.lang', me).value, e.currentTarget, show, send);
  });
}

/* ---------- remote room ---------- */
const room = {peer: null, conn: null, me: {}, partner: null, code: ''};
function roomLink(code) { return location.href.split('#')[0] + '#room=' + code; }
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// Accepts a typed code or a pasted link (…#room=ABC123); keeps only valid code letters.
function cleanCode(v) {
  const m = String(v).match(/room=([A-Z0-9]+)/i);
  return (m ? m[1] : v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
function initRoom() {
  fillLangs($('#roomLang'), store.get('roomLang', 'hi-IN'));
  $('#myName').value = store.get('name', '');
  const codeIn = $('#joinCode');
  const pick = which => { $('#cCreate').classList.toggle('pick', which === 'create'); $('#cJoin').classList.toggle('pick', which === 'join'); $('#cCreate').classList.toggle('dim', which === 'join'); };
  codeIn.oninput = () => { const c = cleanCode(codeIn.value); if (codeIn.value !== c) codeIn.value = c; pick(c ? 'join' : ''); };
  codeIn.onkeydown = e => { if (e.key === 'Enter') $('#joinRoom').click(); };
  $('#createRoom').onclick = () => startRoom(true);
  $('#joinRoom').onclick = () => {
    const c = cleanCode(codeIn.value);
    if (c.length < 6) { codeIn.focus(); pick('join'); return warn('Type the 6-letter room code the other person sent you.'); }
    startRoom(false, c);
  };
  $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(roomLink(room.code)); $('#copyLink').textContent = '✅ Copied'; } catch { prompt('Copy this link', roomLink(room.code)); } setTimeout(() => $('#copyLink').textContent = '📋 Copy link', 1500); };
  if (navigator.share) { $('#nativeShare').hidden = false; $('#nativeShare').onclick = () => navigator.share({title: 'BoliBridge room ' + room.code, text: inviteText(), url: roomLink(room.code)}).catch(() => {}); }
  $('#shareBtn').onclick = () => showInvite($('#waitHint').hidden);
  $('#hideInvite').onclick = () => showInvite(false);
  $('#leave').onclick = () => { if (room.partner && !confirm('Leave this room?')) return; room.peer?.destroy(); location.hash = 'room'; location.reload(); };
  const log = $('#roomLog'), inp = $('#roomInp');
  const send = async text => {
    text = normalize(text.trim()); if (!text) return;
    const from = room.me.lang, to = room.partner?.lang;
    const tr = to ? await translate(text, from, to) : '';
    const check = tr ? await meaningCheck(tr, to, from, text) : '';
    addMsg(log, {main: text, orig: tr, mine: true, lang: from, origLang: to, check});
    if (room.conn?.open && room.partner) room.conn.send({t: 'msg', text, from, to, tr});
    else { (room.pending ||= []).push(text); addMsg(log, {sys: true, main: 'Not connected yet. This message will be sent when the other person joins.'}); }
  };
  $('#roomSend').onclick = () => { send(inp.value); inp.value = ''; };
  inp.onkeydown = e => { if (e.key === 'Enter') { send(inp.value); inp.value = ''; } };
  const show = interimBubble(log);
  $('#roomMic').onclick = e => listen(room.me.lang, e.currentTarget, show, send);
  $('#retryRoom').onclick = () => { $('#retryRoom').hidden = true; room.swaps = 0; room.netFails = 0; room.role === 'host' ? holdRoom() : joinRoom(); };
  // Opened from a shared link or QR (#room=CODE): this person only joins. A returning user
  // (language already saved) joins straight away; a first-time visitor picks a language first.
  const m = location.hash.match(/room=([A-Z0-9]+)/i);
  if (m) {
    const code = cleanCode(m[1]);
    codeIn.value = code; pick('join');
    $('#invite').hidden = false; $('#inviteCode').textContent = code;
    $('#cCreate').hidden = true; $('.choices').style.gridTemplateColumns = '1fr';
    $('.step.out').innerHTML = '<span>2</span> Join the room';
    if (store.get('roomLang', '')) startRoom(false, code);
  }
}
const inviteText = () => `Let's talk on BoliBridge. I speak ${langBy(room.me.lang).name}, you'll hear me in your language. Open this link and tap Join (room code ${room.code}):`;
function showInvite(on) {
  $('#waitHint').hidden = !on;
  $('#hideInvite').hidden = !(on && room.partner);
  $('#live').classList.toggle('waiting', on && !room.partner);
}
function drawQR(text) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); $('#qr').innerHTML = q.createSvgTag({cellSize: 4, margin: 2, scalable: true}); }
  catch { $('#qr').hidden = true; $('.qrh').hidden = true; }
}
// Keep the screen on while in a room: a locked phone drops the connection.
let wakeLock = null;
async function keepAwake() { try { if (!$('#live').hidden && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', keepAwake);
/* PeerJS cloud has no stored rooms: a room exists only while one phone holds its id ("bolibridge-CODE").
   Joining: try to reach the holder a few times. If nobody holds it (host's phone locked, tab closed),
   this phone holds the room itself, so whoever opens the link next connects to it. */
const ROOM_TRIES = 3, ROOM_WAIT = 2000, OPEN_TIMEOUT = 12000, NET_TRIES = 6;
// Room server: blank = free PeerJS cloud. Admin can set an own PeerServer URL, e.g. https://peer.example.com/myapp
function peerOpts() {
  const u = (CFG.peerServer || '').trim();
  if (!u) return {};
  try { const x = new URL(u.includes('://') ? u : 'https://' + u); return {host: x.hostname, port: +x.port || (x.protocol === 'http:' ? 80 : 443), path: x.pathname || '/', secure: x.protocol !== 'http:'}; }
  catch { return {}; }
}
/* Phone-to-phone needs TURN relay when networks block a direct link (mobile data / CGNAT vs WiFi).
   Best: admin sets turnApiUrl (free Metered account, e.g. https://APP.metered.live/api/v1/turn/credentials?apiKey=KEY).
   Fallback: public free relays (may be busy). */
const FREE_ICE = [
  {urls: ['stun:stun.l.google.com:19302', 'stun:stun.relay.metered.ca:80']},
  {urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp'}
];
// Open Relay "static auth" (no signup): time-limited TURN login made from its public shared secret (TURN REST, HMAC-SHA1).
async function openRelayIce() {
  const enc = t => new TextEncoder().encode(t);
  const username = (Math.floor(Date.now() / 1000) + 86400) + ':bolibridge';
  const key = await crypto.subtle.importKey('raw', enc('openrelayprojectsecret'), {name: 'HMAC', hash: 'SHA-1'}, false, ['sign']);
  const credential = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc(username)))));
  const h = 'staticauth.openrelay.metered.ca';
  return {urls: [`turn:${h}:80`, `turn:${h}:80?transport=tcp`, `turn:${h}:443`, `turns:${h}:443?transport=tcp`], username, credential};
}
let ICE = null;
async function loadIce() {
  if (ICE) return;
  let own = [];
  const u = (CFG.turnApiUrl || '').trim();
  if (u) try { own = await fetch(u).then(r => r.json()); } catch {}
  if (Array.isArray(own) && own.length) { ICE = [{urls: 'stun:stun.l.google.com:19302'}, ...own]; return; }
  ICE = [...FREE_ICE];
  try { ICE.splice(1, 0, await openRelayIce()); } catch {}
}
function newPeer(id) { const o = {...peerOpts(), config: {iceServers: ICE || FREE_ICE}}; const p = id ? new Peer(id, o) : new Peer(o); p.on('open', () => { room.netFails = 0; }); return p; }
// state: 'connecting' | 'wait' (room open, other person not here) | 'ok' (connected) | 'bad' (not connected)
const PILL = {connecting: 'Connecting…', wait: 'Waiting', ok: 'Connected', bad: 'Not connected'};
function roomStatus(t, state = 'connecting') {
  if (state === true) state = 'ok';
  $('#pill').dataset.s = state; $('#pillText').textContent = PILL[state];
  $('#status').textContent = state === 'ok' ? '' : t;
}
function roomFail(msg) { room.peer?.destroy(); roomStatus(msg, 'bad'); $('#retryRoom').hidden = false; }
async function startRoom(host, code) {
  if (typeof Peer === 'undefined') return warn('Could not load the room service. Check your internet connection.');
  if (!host && !code) return warn('Enter a room code first.');
  room.me = {name: $('#myName').value.trim() || 'Guest', lang: $('#roomLang').value};
  store.set('name', room.me.name); store.set('roomLang', room.me.lang);
  // Code without look-alike characters (no 0/O, 1/I/L) so it is easy to read out and type.
  room.code = code || Array.from(crypto.getRandomValues(new Uint8Array(6)), n => CODE_CHARS[n % CODE_CHARS.length]).join('');
  room.swaps = 0;
  $('#setup').hidden = true; $('#live').hidden = false; $('#warn').hidden = true;
  $('#code').textContent = $('#code2').textContent = room.code;
  $('#partner').textContent = 'You: ' + langBy(room.me.lang).name;
  $('#waLink').href = 'https://wa.me/?text=' + encodeURIComponent(inviteText() + ' ' + roomLink(room.code));
  drawQR(roomLink(room.code));
  // The person who joins does not need the invite box; it stays one tap away (Invite button).
  showInvite(host);
  keepAwake();
  history.replaceState(null, '', '#room=' + room.code);
  roomStatus('Connecting…');
  await loadIce();
  host ? holdRoom() : joinRoom();
}
function wireConn(c, onFail) {
  const log = $('#roomLog');
  let opened = false, done = false;
  // A failed join attempt is reported once, by the server (peer-unavailable) or by the timeout.
  // 'gone' = nobody holds the room; 'blocked' = the holder got our call but the phones could not link (NAT/firewall).
  c.fail = (why = 'gone') => { if (done || opened || !onFail) return; done = true; clearTimeout(timer); c.close(); onFail(why); };
  const timer = onFail && setTimeout(() => c.fail('blocked'), OPEN_TIMEOUT);
  room.conn = c;
  c.on('open', () => { opened = true; clearTimeout(timer); c.send({t: 'hello', ...room.me}); });
  c.on('data', async d => {
    if (d.t === 'hello') {
      room.partner = d; showInvite(false);
      roomStatus(`Connected with ${d.name}`, 'ok');
      $('#partner').textContent = `${d.name} · ${langBy(d.lang).name}`;
      addMsg(log, {sys: true, main: `${d.name} joined. They speak ${langBy(d.lang).name}. Start talking!`});
      // Send what was typed while waiting.
      for (const text of (room.pending || []).splice(0)) c.send({t: 'msg', text, from: room.me.lang, to: d.lang, tr: await translate(text, room.me.lang, d.lang)});
    } else if (d.t === 'msg') {
      const text = d.to === room.me.lang && d.tr ? d.tr : await translate(d.text, d.from, room.me.lang);
      addMsg(log, {main: text, orig: d.text, who: room.partner?.name, mine: false, lang: room.me.lang, origLang: d.from});
      speak(text, room.me.lang);
    }
  });
  c.on('close', () => {
    if (!opened || room.conn !== c) return;
    addMsg(log, {sys: true, main: `${room.partner?.name || 'The other person'} left. Waiting for them to come back…`});
    roomStatus(`${room.partner?.name || 'The other person'} left or lost internet. They can rejoin with the same code: ${room.code}`, 'bad');
    room.partner = null; showInvite(true);
    // If the holder went away, take over the room so they can come back to it.
    if (room.role === 'join') setTimeout(() => { if (!room.conn?.open) { room.swaps = 0; joinRoom(); } }, ROOM_WAIT);
  });
}
function holdRoom() {
  room.role = 'host'; room.peer?.destroy();
  const p = room.peer = newPeer('bolibridge-' + room.code);
  p.on('open', () => roomStatus(room.swaps ? 'The other person is not online yet. The room is open: they can join now with the same code.' : 'Room is open. Send the code to the other person.', 'wait'));
  p.on('connection', c => { if (room.conn?.open) return c.close(); wireConn(c); });
  // Phone locked or network blip: get back on the room service when possible.
  p.on('disconnected', () => setTimeout(() => { if (room.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
  p.on('error', e => {
    if (room.peer !== p) return;
    if (e.type === 'unavailable-id') {
      // Someone already holds this room: join them instead.
      if (room.swaps++ < ROOM_TRIES) joinRoom();
      else roomFail('That room code is busy. Tap Retry, or Leave and create a new room.');
    } else roomError(e, p);
  });
}
function joinRoom() {
  room.role = 'join'; room.peer?.destroy();
  const p = room.peer = newPeer();
  let tries = 0;
  const retry = why => {
    if (room.peer !== p) return;
    if (why === 'blocked') {
      if (++tries < ROOM_TRIES) { roomStatus(`Found the other device, linking… (${tries + 1}/${ROOM_TRIES})`); return attempt(); }
      return roomFail('Found the other device, but these two networks block a direct link. Tap Retry, or put both devices on the same WiFi.');
    }
    if (++tries < ROOM_TRIES) { roomStatus(`Room creator is not online yet. Trying again (${tries + 1}/${ROOM_TRIES})…`); setTimeout(attempt, ROOM_WAIT); }
    else if (room.swaps++ < ROOM_TRIES) holdRoom();
    else roomFail('The person who created the room is not online. Ask them to keep the room open, then tap Retry.');
  };
  const attempt = () => { if (room.peer !== p) return; if (!tries) roomStatus('Connecting…'); wireConn(p.connect('bolibridge-' + room.code, {reliable: true}), retry); };
  p.on('open', attempt);
  p.on('disconnected', () => setTimeout(() => { if (room.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
  p.on('error', e => {
    if (room.peer !== p) return;
    if (e.type === 'peer-unavailable') room.conn?.fail?.();
    else roomError(e, p);
  });
}
const NET_ERRORS = ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'];
function roomError(e, p) {
  if (!NET_ERRORS.includes(e.type)) return roomFail('Connection problem (' + e.type + '). Tap Retry.');
  // Lost the room service (phone went to WhatsApp, locked, weak 4G/5G). A chat that is already
  // connected keeps working phone-to-phone, so only get back on the service quietly.
  if (room.conn?.open) return setTimeout(() => { if (room.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000);
  room.netFails = (room.netFails || 0) + 1;
  if (room.netFails > NET_TRIES) return roomFail('Cannot reach the room service. Check your internet, then tap Retry.');
  roomStatus(`Reaching the room service… (${room.netFails}/${NET_TRIES})`);
  setTimeout(() => { if (room.peer === p) (room.role === 'host' ? holdRoom : joinRoom)(); }, Math.min(1000 * room.netFails, 5000));
}
// Coming back to the app or getting internet back: try again by itself.
const roomAutoRetry = () => { if (document.visibilityState === 'visible' && !$('#retryRoom').hidden) $('#retryRoom').click(); };
document.addEventListener('visibilitychange', roomAutoRetry);
window.addEventListener('online', roomAutoRetry);

/* ---------- text ---------- */
function initText() {
  fillLangs($('#tFrom'), store.get('tFrom', 'zh-CN'));
  fillLangs($('#tTo'), store.get('tTo', 'hi-IN'));
  const go = async () => {
    store.set('tFrom', $('#tFrom').value); store.set('tTo', $('#tTo').value);
    $('#tOut').value = '…';
    $('#tOut').value = await translate($('#tIn').value, $('#tFrom').value, $('#tTo').value);
    speak($('#tOut').value, $('#tTo').value);
  };
  $('#tGo').onclick = go;
  $('#tIn').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); };
  $('#tSwap').onclick = () => { const f = $('#tFrom').value; $('#tFrom').value = $('#tTo').value; $('#tTo').value = f; [$('#tIn').value, $('#tOut').value] = [$('#tOut').value, $('#tIn').value]; };
  $('#tSpeak').onclick = () => speakNow($('#tOut').value, $('#tTo').value);
  $('#tSpeakIn').onclick = () => speakNow($('#tIn').value, $('#tFrom').value);
  $('#tCopy').onclick = () => navigator.clipboard?.writeText($('#tOut').value);
  $('#tMic').onclick = e => listen($('#tFrom').value, e.currentTarget, t => t && ($('#tIn').value = t), t => { $('#tIn').value = t; go(); });
}

/* ---------- tabs + boot ---------- */
function setMode(m) {
  document.querySelectorAll('.mode').forEach(x => x.classList.toggle('on', x.id === m));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { setMode(b.dataset.mode); if (!location.hash.includes('room=')) history.replaceState(null, '', '#' + b.dataset.mode); });
(async () => {
  CFG = await fetch('../content/languages.json', {cache: 'no-cache'}).then(r => r.json());
  CFG.languages.forEach(l => l.id ||= l.speech || l.code);
  initFace(); initRoom(); initText();
  const h = location.hash.slice(1);
  setMode(h.startsWith('room') ? 'room' : ['face', 'text'].includes(h) ? h : 'face');
  if (!SR) warn('Voice input works best in Chrome (Android or desktop). You can still type in this browser.');
})();
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['face', 'text', 'room'].includes(h)) setMode(h); });
