// Один двусторонний звонок на пару. Дорожка тишины резервирует отправителя
// даже у слушателя. replaceTrack не требует нового согласования WebRTC.
export default function voicechat(ctx, peer, name) {
  const { player: p, room, sound } = ctx, peers = new Map();
  let silent, mic, pending, closed = false, ducked = false;
  const box = document.createElement('div');
  box.id = 'voicechat';
  box.innerHTML = '<button type="button" title="Microphone (B)" aria-live="polite"></button><button type="button" aria-expanded="false">Players</button><div hidden></div>';
  document.body.append(box);
  const [button, show, list] = box.children;
  show.onclick = () => { list.hidden = !list.hidden; show.setAttribute('aria-expanded', !list.hidden); show.blur(); };
  function status(text) { button.textContent = text; button.setAttribute('aria-pressed', !!mic); }
  status('Mic off');
  list.textContent = 'Only you';

  function replace(q) {
    const call = q.call, sender = call?.peerConnection?.getSenders().find(s => s.track?.kind === 'audio');
    if (sender) sender.replaceTrack(mic || silent.stream.getAudioTracks()[0]).catch(() => disconnect(q, call));
  }
  function off(text = 'Mic off') {
    pending = null;
    if (mic) {
      mic.onended = null; mic.stop(); mic = null;
      for (const q of peers.values()) replace(q);
    }
    status(text);
  }
  async function toggle() {
    button.blur();
    if (closed) return;
    if (mic || pending) return off();
    if (!window.isSecureContext) return status('Mic needs HTTPS');
    if (!navigator.mediaDevices?.getUserMedia) return status('Mic unavailable');
    const request = pending = {};
    status('Mic …');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false
      });
      if (pending !== request) return stream.getTracks().forEach(t => t.stop());
      pending = null;
      mic = stream.getAudioTracks()[0];
      if (!mic) return status('No mic');
      mic.onended = () => off('Mic lost');
      for (const q of peers.values()) replace(q);
      status('Mic on'); resume();
    } catch (e) {
      if (pending !== request) return;
      pending = null;
      status(e.name === 'NotAllowedError' ? 'Mic blocked' : e.name === 'NotFoundError' ? 'No mic' : 'Mic unavailable');
    }
  }
  button.onclick = toggle;
  function key(e) {
    if (e.code !== 'KeyB' || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey ||
        e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    e.preventDefault(); toggle();
  }
  function resume() {
    const a = sound?.voiceOut?.context;
    if (a && sound.on && !document.hidden && a.state !== 'running') a.resume().catch(() => {});
    for (const q of peers.values()) if (q.audio?.paused) q.audio.play().catch(() => {});
  }
  addEventListener('keydown', key);
  for (const event of ['touchend', 'pointerup', 'keydown']) addEventListener(event, resume, true);

  function roster(players) {
    const heroes = room.taken();
    if (!Array.isArray(players) || players.length !== heroes.length ||
        !players.every(q => q && heroes.includes(q.hero) && typeof q.id === 'string' && q.id && typeof q.voice === 'boolean') ||
        new Set(players.map(q => q.id)).size !== heroes.length || new Set(players.map(q => q.hero)).size !== heroes.length ||
        !players.some(q => q.id === peer.id && q.hero === room.me)) return;
    for (const [id, q] of peers) {
      if (players.some(v => v.id === id && v.voice === q.voice)) continue;
      disconnect(q); peers.delete(id);
    }
    list.replaceChildren();
    for (const { id, hero, voice } of players) {
      if (id === peer.id) continue;
      let q = peers.get(id);
      if (!q) {
        q = { id, hero, voice, muted: false, connected: false, volume: 0, speaking: false, next: 0 };
        peers.set(id, q);
      }
      // При смене героя тот же участник сохраняет звонок и локальный Mute.
      q.hero = hero;
      const row = document.createElement('div'), mute = document.createElement('button');
      q.label = document.createElement('span'); q.label.textContent = name(hero);
      mute.type = 'button'; mute.textContent = q.muted ? 'Unmute' : 'Mute';
      mute.onclick = () => { q.muted = !q.muted; mute.textContent = q.muted ? 'Unmute' : 'Mute'; mute.blur(); tick(); };
      row.append(q.label, mute); list.append(row);
    }
    if (!peers.size) list.textContent = 'Only you';
    tick();
  }

  function silence() {
    if (!silent) {
      silent = sound.voiceOut.context.createMediaStreamDestination();
      silent.stream.getAudioTracks()[0].enabled = false;
    }
    return silent.stream;
  }
  function disconnect(q, call = q.call) {
    if (call !== q.call) return;
    q.call = null; q.connected = q.speaking = false; q.volume = q.until = 0;
    q.next = performance.now() + 2500;
    if (q.audio) {
      q.audio.pause();
      for (const track of q.audio.srcObject.getTracks()) { track.onended = null; track.stop(); }
      q.audio.srcObject = null; q.audio.remove(); q.audio = null;
      for (const k of ['source', 'meter', 'gain', 'pan']) { q[k]?.disconnect(); q[k] = null; }
    }
    call?.close();
  }
  function connect(q, incoming) {
    try {
      const call = q.call = incoming || peer.call(q.id, silence());
      q.started = performance.now();
      const failed = () => disconnect(q, call);
      call.on('close', failed); call.on('error', failed);
      call.on('stream', stream => {
        if (q.call !== call || q.audio) return;
        const track = stream.getAudioTracks()[0];
        if (!track) return failed();
        track.onended = failed;
        try {
          const a = sound.voiceOut.context, audio = q.audio = document.createElement('audio');
          audio.muted = true; audio.setAttribute('playsinline', ''); audio.srcObject = stream;
          audio.play().catch(() => {});
          q.source = a.createMediaStreamSource(stream);
          q.meter = a.createAnalyser(); q.meter.fftSize = 1024;
          q.samples = new Float32Array(q.meter.fftSize);
          q.gain = a.createGain(); q.gain.gain.value = 0;
          q.pan = a.createStereoPanner();
          q.source.connect(q.meter).connect(q.pan).connect(q.gain).connect(sound.voiceOut);
        } catch { failed(); }
      });
      if (incoming) call.answer(silence());
      if (mic) replace(q);
    } catch { disconnect(q); incoming?.close(); }
  }
  function answer(call) {
    const q = peers.get(call.peer);
    if (closed || !q?.voice || call.peer >= peer.id || !sound?.voiceOut) return call.close();
    if (q.call) disconnect(q);
    connect(q, call);
  }

  function position(q, o) {
    if (q.muted) return 0;
    // Кто-то из двоих ещё в лобби: расстояния нет, слышно ровно.
    const apart = !p.active || !o?.seen || o.npc;
    if (apart || ctx.drive?.on && o.pose < 0) {
      q.pan?.pan.setTargetAtTime(0, q.pan.context.currentTime, .06);
      return 1;
    }
    const x = o.x - p.x, z = o.z - p.z, y = o.y - p.y, d = Math.hypot(x, y, z);
    if (d >= 25) return 0;
    const right = (x * Math.cos(p.yaw) - z * Math.sin(p.yaw)) / Math.max(.5, Math.hypot(x, z));
    q.pan.pan.setTargetAtTime(.85 * right, q.pan.context.currentTime, .06);
    const wall = sound.nodeAt(o.x, o.y + 1, o.z) !== sound.nodeAt(p.x, p.y + 1, p.z);
    return Math.min(1, (25 - d) / 23) ** 2 * (Math.abs(y) > 2.4 ? .3 : wall ? .6 : 1);
  }
  function tick() {
    const now = performance.now();
    let talking = false;
    for (const q of peers.values()) {
      if (!q.call && q.voice && peer.id < q.id && now >= q.next && peer.open && sound?.voiceOut) connect(q);
      const pc = q.call?.peerConnection, state = pc?.iceConnectionState;
      q.connected = !!q.audio && (state === 'connected' || state === 'completed');
      if (q.connected) q.started = now;
      else if (q.call && (state === 'failed' || state === 'closed' || now - q.started > 12000)) disconnect(q);
      const o = room.others.get(q.hero);
      q.volume = q.connected && sound.on && !document.hidden ? position(q, o) * sound.voiceVolume : 0;
      if (q.gain) {
        q.gain.gain.setTargetAtTime(q.volume, q.gain.context.currentTime, .055);
        q.meter.getFloatTimeDomainData(q.samples);
        let sum = 0;
        for (const v of q.samples) sum += v * v;
        if (sum > .0001 * q.samples.length) q.until = now + 280;
      }
      q.speaking = q.connected && now < q.until;
      q.label.classList.toggle('speaking', q.speaking);
      if (o && !o.npc) o.el.classList.toggle('speaking', q.speaking);
      if (q.speaking && q.volume > .04) talking = true;
    }
    if (talking !== ducked) sound.duck(ducked = talking);
  }
  const timer = setInterval(tick, 80);
  function close() {
    closed = true; clearInterval(timer);
    removeEventListener('keydown', key);
    for (const event of ['touchend', 'pointerup', 'keydown']) removeEventListener(event, resume, true);
    for (const q of peers.values()) disconnect(q);
    peers.clear(); off(); silent?.stream.getTracks().forEach(t => t.stop());
    if (ducked) sound.duck(false);
    box.remove();
  }
  return { roster, answer, close, get mic() { return !!mic; },
    get players() { return [...peers.values()].map(({ hero, connected, volume, speaking, muted }) => ({ hero, connected, volume, speaking, muted })); } };
}
