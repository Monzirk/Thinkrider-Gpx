/*
 * GPX Ride native bridge.
 *
 * The Android app shell (a WebView) has no Web Bluetooth, no Web Share with files,
 * no <a download>, and no Screen Wake Lock. index.html uses all four, so in the
 * Android app this file puts small stand-ins for them on top of Capacitor plugins.
 * In an ordinary browser (Chrome on a laptop) it does nothing, so the same
 * index.html keeps working there unchanged.
 */
import { Capacitor } from '@capacitor/core';
import { BleClient, numberToUUID } from '@capacitor-community/bluetooth-le';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { KeepAwake } from '@capacitor-community/keep-awake';

/* ---------- UUID helpers (Web Bluetooth accepts numbers and names) ---------- */
const NAMED = {
  heart_rate: 0x180d,
  heart_rate_measurement: 0x2a37,
  cycling_power: 0x1818,
  fitness_machine: 0x1826,
  indoor_bike_data: 0x2ad2,
  fitness_machine_control_point: 0x2ad9,
};
export function toUUID(id) {
  if (typeof id === 'number') return numberToUUID(id);
  const s = String(id).toLowerCase();
  if (s in NAMED) return numberToUUID(NAMED[s]);
  if (/^[0-9a-f]{4}$/.test(s)) return numberToUUID(parseInt(s, 16));
  return s;
}

function domError(name, message) {
  const e = new Error(message);
  e.name = name;
  return e;
}

/* ---------- Web Bluetooth stand-in ---------- */
class BTCharacteristic extends EventTarget {
  constructor(device, service, uuid) {
    super();
    this._device = device; this.service = service; this.uuid = uuid; this.value = null;
  }
  async startNotifications() {
    await BleClient.startNotifications(this._device.id, this.service.uuid, this.uuid, dv => {
      this.value = dv;
      this.dispatchEvent(new Event('characteristicvaluechanged'));
    });
    return this;
  }
  async stopNotifications() {
    await BleClient.stopNotifications(this._device.id, this.service.uuid, this.uuid);
    return this;
  }
  async readValue() {
    this.value = await BleClient.read(this._device.id, this.service.uuid, this.uuid);
    return this.value;
  }
  _dv(bytes) {
    if (bytes instanceof DataView) return bytes;
    if (ArrayBuffer.isView(bytes)) return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return new DataView(bytes);
  }
  writeValueWithResponse(bytes) { return BleClient.write(this._device.id, this.service.uuid, this.uuid, this._dv(bytes)); }
  writeValueWithoutResponse(bytes) { return BleClient.writeWithoutResponse(this._device.id, this.service.uuid, this.uuid, this._dv(bytes)); }
  writeValue(bytes) { return this.writeValueWithResponse(bytes); }
}

class BTService {
  constructor(device, uuid) { this.device = device; this.uuid = uuid; this.isPrimary = true; }
  async getCharacteristic(id) { return new BTCharacteristic(this.device, this, toUUID(id)); }
}

class BTServer {
  constructor(device) { this.device = device; this.connected = false; }
  async connect() {
    if (this.connected) return this;
    await BleClient.connect(this.device.id, () => {
      this.connected = false;
      this.device.dispatchEvent(new Event('gattserverdisconnected'));
    });
    this.connected = true;
    return this;
  }
  disconnect() {
    this.connected = false;
    BleClient.disconnect(this.device.id).catch(() => {});
  }
  async getPrimaryService(id) {
    // Service discovery can still be settling right after connect, so a missing
    // service is only logged here; a real problem surfaces on the first read/notify.
    const uuid = toUUID(id);
    try {
      const services = await BleClient.getServices(this.device.id);
      if (services.length && !services.some(s => s.uuid.toLowerCase() === uuid)) console.warn(`Service ${uuid} not listed on ${this.device.name || 'device'}.`);
    } catch (e) { /* discovery not ready yet */ }
    return new BTService(this.device, uuid);
  }
}

class BTDevice extends EventTarget {
  constructor(d) { super(); this.id = d.deviceId; this.name = d.name || d.localName || ''; this.gatt = new BTServer(this); }
}

let bleReady = null;
const bluetooth = {
  async getAvailability() { return true; },
  async requestDevice(opts = {}) {
    bleReady = bleReady || BleClient.initialize().catch(e => { bleReady = null; throw e; });
    await bleReady;
    const services = [];
    for (const f of opts.filters || []) for (const s of f.services || []) services.push(toUUID(s));
    const namePrefix = (opts.filters || []).map(f => f.namePrefix).find(Boolean);
    try {
      const d = await BleClient.requestDevice({ services, ...(namePrefix ? { namePrefix } : {}) });
      return new BTDevice(d);
    } catch (e) {
      const msg = (e && e.message) || String(e);
      if (/cancel|no device found/i.test(msg)) throw domError('NotFoundError', 'User cancelled the requestDevice() chooser.');
      throw domError('NetworkError', msg);
    }
  },
};

/* ---------- Share files, and <a download> via share ---------- */
function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
async function shareFiles({ files = [], title, text, url } = {}) {
  const uris = [];
  for (const f of files) {
    const name = (f.name || 'file').replace(/[^\w.\-]+/g, '_');
    const w = await Filesystem.writeFile({ path: name, data: await blobToBase64(f), directory: Directory.Cache });
    uris.push(w.uri);
  }
  try {
    await Share.share({ title, text, url, ...(uris.length ? { files: uris } : {}), dialogTitle: title || 'Share' });
  } catch (e) {
    if (/cancel/i.test((e && e.message) || '')) throw domError('AbortError', 'Share canceled.');
    throw e;
  }
}

/* ---------- Screen wake lock ---------- */
const wakeLock = {
  async request() {
    await KeepAwake.keepAwake();
    const sentinel = new EventTarget();
    sentinel.type = 'screen';
    sentinel.released = false;
    sentinel.release = async () => {
      if (sentinel.released) return;
      sentinel.released = true;
      await KeepAwake.allowSleep();
      sentinel.dispatchEvent(new Event('release'));
    };
    return sentinel;
  },
};

/* ---------- install ---------- */
export function install(win = window) {
  const nav = win.navigator;
  const def = (obj, key, value) => Object.defineProperty(obj, key, { value, configurable: true, writable: true });
  def(nav, 'bluetooth', bluetooth);
  def(nav, 'share', shareFiles);
  def(nav, 'canShare', data => !!data && (Array.isArray(data.files) || !!data.url || !!data.text));
  def(nav, 'wakeLock', wakeLock);

  const origClick = win.HTMLAnchorElement.prototype.click;
  win.HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) {
      const name = this.getAttribute('download') || 'download';
      fetch(this.href).then(r => r.blob())
        .then(b => shareFiles({ files: [new File([b], name, { type: b.type })], title: name }))
        .catch(e => { if (!e || e.name !== 'AbortError') console.warn('Save failed', e); });
      return;
    }
    return origClick.call(this);
  };
  win.gpxRideNative = true;
}

if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) install(window);
