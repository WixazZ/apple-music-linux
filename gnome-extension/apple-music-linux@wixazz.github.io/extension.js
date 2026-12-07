// Apple Music Controls: previous / play-pause / next for Apple Music for Linux in the GNOME top bar.
// It talks to the app over MPRIS (D-Bus), so it needs no extra permission and works on any distribution.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const DESKTOP_ID = 'apple-music-linux.desktop';
const MPRIS_PREFIX = 'org.mpris.MediaPlayer2.';
const MPRIS_PATH = '/org/mpris/MediaPlayer2';
// The Electron app registers as "apple-music-linux"; also accept "Apple Music".
const IDENTITY = /apple[\s-]?music/i;

const RootProxy = Gio.DBusProxy.makeProxyWrapper(`<node>
  <interface name="org.mpris.MediaPlayer2">
    <property name="Identity" type="s" access="read"/>
  </interface>
</node>`);

const PlayerProxy = Gio.DBusProxy.makeProxyWrapper(`<node>
  <interface name="org.mpris.MediaPlayer2.Player">
    <method name="PlayPause"/>
    <method name="Next"/>
    <method name="Previous"/>
    <property name="PlaybackStatus" type="s" access="read"/>
    <property name="Metadata" type="a{sv}" access="read"/>
  </interface>
</node>`);

const unpack = (v) => (v instanceof GLib.Variant ? v.deepUnpack() : v);

/** Reads the track info we display from an MPRIS player proxy. */
function readTrack(proxy) {
    const raw = proxy?.Metadata ?? {};
    const meta = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, unpack(v)]));
    return {
        status: proxy?.PlaybackStatus ?? 'Stopped',
        title: meta['xesam:title'] || '',
        artist: [].concat(meta['xesam:artist'] || []).join(', '),
        artUrl: meta['mpris:artUrl'] || '',
    };
}

const Controls = GObject.registerClass(
class AppleMusicControls extends PanelMenu.Button {
    _init() {
        super._init(0.5, 'Apple Music', true);
        this.add_style_class_name('aml-controls');
        this._player = null;
        this._artUrl = '';

        const box = new St.BoxLayout({style_class: 'aml-box', y_align: Clutter.ActorAlign.CENTER});
        this.add_child(box);

        this._art = new St.Icon({style_class: 'aml-art', icon_size: 18, icon_name: 'audio-x-generic-symbolic'});
        this._label = new St.Label({style_class: 'aml-label', y_align: Clutter.ActorAlign.CENTER});
        this._label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        const info = new St.BoxLayout({y_align: Clutter.ActorAlign.CENTER});
        info.add_child(this._art);
        info.add_child(this._label);
        this._info = new St.Button({style_class: 'aml-info', child: info, can_focus: true});
        this._info.connect('clicked', () => Shell.AppSystem.get_default().lookup_app(DESKTOP_ID)?.activate());

        this._prev = this._makeButton('media-skip-backward-symbolic', 'Previous');
        this._play = this._makeButton('media-playback-start-symbolic', 'PlayPause');
        this._next = this._makeButton('media-skip-forward-symbolic', 'Next');

        for (const w of [this._info, this._prev, this._play, this._next])
            box.add_child(w);

        this.visible = false;
    }

    _makeButton(iconName, method) {
        const button = new St.Button({
            style_class: 'aml-btn',
            can_focus: true,
            child: new St.Icon({icon_name: iconName, style_class: 'system-status-icon'}),
        });
        button.connect('clicked', () => {
            this._player?.call(method, null, Gio.DBusCallFlags.NONE, -1, null, null);
        });
        return button;
    }

    sync(player) {
        this._player = player;
        const t = readTrack(player);
        this.visible = !!player && !!t.title && t.status !== 'Stopped';
        if (!this.visible)
            return;

        this._label.text = t.artist ? `${t.title} · ${t.artist}` : t.title;
        this._play.child.icon_name = t.status === 'Playing'
            ? 'media-playback-pause-symbolic'
            : 'media-playback-start-symbolic';

        if (t.artUrl !== this._artUrl) {
            this._artUrl = t.artUrl;
            if (t.artUrl.startsWith('file://'))
                this._art.gicon = Gio.FileIcon.new(Gio.File.new_for_uri(t.artUrl));
            else
                this._art.icon_name = 'audio-x-generic-symbolic';
        }
    }
});

export default class AppleMusicControlsExtension extends Extension {
    enable() {
        this._indicator = new Controls();
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');

        this._bus = Gio.DBus.session;
        this._busName = null;
        this._player = null;
        this._propsId = 0;

        // Follow players appearing and disappearing on the session bus.
        this._ownerSub = this._bus.signal_subscribe(
            'org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged', '/org/freedesktop/DBus',
            null, Gio.DBusSignalFlags.NONE,
            (_conn, _sender, _path, _iface, _signal, params) => {
                const [name, , newOwner] = params.deepUnpack();
                if (!name.startsWith(MPRIS_PREFIX))
                    return;
                if (newOwner)
                    this._probe(name);
                else if (name === this._busName)
                    this._detach(true);
            });

        this._scan();
    }

    disable() {
        if (this._ownerSub) {
            this._bus.signal_unsubscribe(this._ownerSub);
            this._ownerSub = 0;
        }
        this._detach(false);
        this._indicator?.destroy();
        this._indicator = null;
        this._bus = null;
    }

    _scan() {
        this._bus.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames',
            null, new GLib.VariantType('(as)'), Gio.DBusCallFlags.NONE, -1, null,
            (bus, res) => {
                try {
                    const [names] = bus.call_finish(res).deepUnpack();
                    names.filter(n => n.startsWith(MPRIS_PREFIX)).forEach(n => this._probe(n));
                } catch (e) {
                    console.error('[Apple Music Controls]', e);
                }
            });
    }

    _probe(name) {
        if (this._busName || !this._bus)
            return;
        new RootProxy(this._bus, name, MPRIS_PATH, (root, error) => {
            if (error || !this._indicator || this._busName)
                return;
            if (IDENTITY.test(root.Identity ?? ''))
                this._attach(name);
        });
    }

    _attach(name) {
        this._busName = name;
        new PlayerProxy(this._bus, name, MPRIS_PATH, (player, error) => {
            if (error || !this._indicator || this._busName !== name) {
                if (error && this._busName === name)
                    this._busName = null;
                return;
            }
            this._player = player;
            this._propsId = player.connect('g-properties-changed', () => this._indicator?.sync(player));
            this._indicator.sync(player);
        });
    }

    _detach(rescan) {
        if (this._player && this._propsId)
            this._player.disconnect(this._propsId);
        this._player = null;
        this._propsId = 0;
        this._busName = null;
        this._indicator?.sync(null);
        if (rescan && this._bus)
            this._scan();
    }
}
