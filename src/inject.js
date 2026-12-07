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

  // MiniPlayer buttons: top-right of the full-screen player (mirroring its close button)
  // and in the player bar, next to "Up Next". Re-added whenever the web player re-renders.
  const MINI_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">'
    + '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>'
    + '<rect x="11.5" y="11" width="7.5" height="6" rx="1.2" fill="currentColor"/></svg>';
  const makeMiniButton = (variant) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'aml-mini-btn aml-mini-btn--' + variant;
    b.title = 'MiniPlayer (Ctrl+Shift+M)';
    b.setAttribute('aria-label', 'MiniPlayer');
    b.innerHTML = MINI_ICON;
    b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      window.postMessage({ __aml: 'cmd', payload: { name: 'mini' } }, '*');
    });
    return b;
  };
  const addMiniButtons = () => {
    const modal = document.querySelector('[data-testid="lyrics-fullscreen-modal"]');
    if (modal && !modal.querySelector('.aml-mini-btn')) modal.appendChild(makeMiniButton('fullscreen'));
    const upNext = document.querySelector('[data-testid="up-next-button"]');
    if (upNext && upNext.parentElement && !upNext.parentElement.querySelector('.aml-mini-btn')) {
      const b = makeMiniButton('bar');
      b.style.color = getComputedStyle(upNext).color;
      upNext.parentElement.insertBefore(b, upNext);
    }
  };
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    // setTimeout rather than requestAnimationFrame: rAF never fires while the window is hidden.
    setTimeout(() => { scheduled = false; addMiniButtons(); }, 50);
  }).observe(document.documentElement, { childList: true, subtree: true });
  addMiniButtons();

  // Space = play/pause everywhere, except while typing.
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.composedPath()[0];
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault(); e.stopPropagation();
    cmds.toggle();
  }, true);
})();
