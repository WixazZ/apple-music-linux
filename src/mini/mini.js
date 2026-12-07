'use strict';
const $ = (id) => document.getElementById(id);
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let st = {};

window.aml.onState((s) => {
  st = s || {};
  $('title').textContent = st.title || 'Music';
  $('artist').textContent = [st.artist, st.album].filter(Boolean).join(' — ') || 'Not Playing';
  const art = $('art');
  if (st.artwork) { const u = 'url("' + st.artwork + '")'; if (art.style.backgroundImage !== u) art.style.backgroundImage = u; art.classList.remove('placeholder'); }
  else { art.style.backgroundImage = ''; art.classList.add('placeholder'); }
  $('i-play').hidden = !!st.playing;
  $('i-pause').hidden = !st.playing;
  document.body.classList.toggle('paused', !st.playing);
  $('shuffle').classList.toggle('on', !!st.shuffle);
  $('repeat').classList.toggle('on', !!st.repeat);
  $('repeat').classList.toggle('one', st.repeat === 1);
  const d = st.duration || 0, t = st.time || 0;
  $('fill').style.width = d ? (100 * t / d) + '%' : '0';
  $('cur').textContent = fmt(t);
  $('rem').textContent = '-' + fmt(d - t);
});

$('play').onclick = () => window.aml.cmd('toggle');
$('next').onclick = () => window.aml.cmd('next');
$('prev').onclick = () => window.aml.cmd('prev');
$('shuffle').onclick = () => window.aml.cmd('shuffle');
$('repeat').onclick = () => window.aml.cmd('repeat');
$('expand').onclick = () => window.aml.cmd('expand');
$('close').onclick = () => window.aml.cmd('closeMini');
$('bar').onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  if (st.duration) window.aml.cmd('seek', st.duration * (e.clientX - r.left) / r.width);
};
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); window.aml.cmd('toggle'); }
  else if (e.ctrlKey && e.key === 'ArrowRight') window.aml.cmd('next');
  else if (e.ctrlKey && e.key === 'ArrowLeft') window.aml.cmd('prev');
  else if (e.ctrlKey && e.key === 'ArrowUp') window.aml.cmd('volume', 0.1);
  else if (e.ctrlKey && e.key === 'ArrowDown') window.aml.cmd('volume', -0.1);
  else if (e.key === 'Escape' || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm')) window.aml.cmd('expand');
});
