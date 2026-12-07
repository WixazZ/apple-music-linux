(() => {
  if (window.__aml) return;
  const mk = () => { try { return window.MusicKit && MusicKit.getInstance(); } catch { return null; } };

  const artURL = (a, s) => {
    if (!a || !a.url) return null;
    try { if (MusicKit.formatArtworkURL) return MusicKit.formatArtworkURL(a, s, s); } catch {}
    return a.url.replace('{w}', s).replace('{h}', s).replace('{f}', 'jpg').replace('{c}', '');
  };

  const snapshot = () => {
    const m = mk();
    if (!m) return null;
    const it = m.nowPlayingItem;
    const at = (it && it.attributes) || {};
    return {
      ready: true,
      playing: !!m.isPlaying,
      id: it ? String(it.id) : null,
      title: it ? (it.title || at.name || '') : '',
      artist: it ? (it.artistName || at.artistName || '') : '',
      album: it ? (it.albumName || at.albumName || '') : '',
      artwork: it ? artURL(it.artwork || at.artwork, 600) : null,
      time: m.currentPlaybackTime || 0,
      duration: m.currentPlaybackDuration || (at.durationInMillis || 0) / 1000,
      volume: typeof m.volume === 'number' ? m.volume : 1,
      shuffle: m.shuffleMode || 0,
      repeat: m.repeatMode || 0,
    };
  };

  let last = '';
  setInterval(() => {
    const s = snapshot();
    if (!s) return;
    const j = JSON.stringify(s);
    if (j !== last) { last = j; window.postMessage({ __aml: 'state', payload: s }, '*'); }
  }, 500);

  const storefront = () => {
    const m = mk();
    const seg = location.pathname.split('/')[1];
    return (m && m.storefrontId) || (/^[a-z]{2}$/.test(seg) ? seg : 'fr');
  };

  const go = (target) => {
    const p = target.startsWith('library/') ? '/' + target : '/' + storefront() + '/' + target;
    // Prefer clicking the sidebar link (in-app navigation, no page reload).
    const links = [...document.querySelectorAll('a[href]')];
    const deep = (root) => { for (const el of root.querySelectorAll('*')) if (el.shadowRoot) { links.push(...el.shadowRoot.querySelectorAll('a[href]')); deep(el.shadowRoot); } };
    deep(document);
    const a = links.find((l) => { try { return new URL(l.href).pathname.replace(/\/$/, '') === p; } catch { return false; } });
    if (a) a.click(); else location.href = 'https://music.apple.com' + p;
  };

  const findSearch = () => {
    const q = 'input[type="search"], input[aria-label*="earch"], input[aria-label*="echerch"], input[placeholder*="echerch"], input[placeholder*="earch"]';
    let el = document.querySelector(q);
    if (el) return el;
    for (const h of document.querySelectorAll('*')) if (h.shadowRoot && (el = h.shadowRoot.querySelector(q))) return el;
    return null;
  };

  const cmds = {
    toggle() { const m = mk(); if (!m) return; m.isPlaying ? m.pause() : m.play(); },
    play() { mk()?.play(); },
    pause() { mk()?.pause(); },
    next() { mk()?.skipToNextItem(); },
    prev() { const m = mk(); if (!m) return; if ((m.currentPlaybackTime || 0) > 3) m.seekToTime(0); else m.skipToPreviousItem(); },
    seek(t) { mk()?.seekToTime(t); },
    volume(d) { const m = mk(); if (m) m.volume = Math.max(0, Math.min(1, Math.round((m.volume + d) * 100) / 100)); },
    setVolume(v) { const m = mk(); if (m) m.volume = Math.max(0, Math.min(1, v)); },
    shuffle() { const m = mk(); if (m) m.shuffleMode = m.shuffleMode ? 0 : 1; },
    repeat() { const m = mk(); if (m) m.repeatMode = ((m.repeatMode || 0) + 1) % 3; },
    search() { const i = findSearch(); if (i) { i.focus(); i.select && i.select(); } },
    back() { history.back(); },
    forward() { history.forward(); },
    go,
  };
  window.__aml = { cmd: (n, a) => { try { cmds[n] && cmds[n](a); } catch (e) { console.warn('[aml]', n, e); } } };

  // Space = play/pause everywhere, except while typing.
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.composedPath()[0];
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault(); e.stopPropagation();
    cmds.toggle();
  }, true);
})();
