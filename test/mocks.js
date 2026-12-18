// Stand-ins for the Capacitor plugins so the bridge can be tested in desktop Chrome.
export const numberToUUID = n => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
export const Capacitor = { isNativePlatform: () => true };
const log = (window.__mock = { calls: [], notify: {}, onDisconnect: {} });
const rec = (m, a) => log.calls.push([m, ...a]);
export const BleClient = {
  initialize: async (...a) => rec('initialize', a),
  requestDevice: async o => {
    rec('requestDevice', [o]);
    if (window.__mockCancel) throw new Error('requestDevice cancelled.');
    const hr = o.services.includes(numberToUUID(0x180d));
    return { deviceId: hr ? 'HR-1' : 'X2MAX-1', name: hr ? 'HRM' : 'ThinkRider X2MAX' };
  },
  connect: async (id, cb) => { rec('connect', [id]); log.onDisconnect[id] = cb; },
  disconnect: async id => rec('disconnect', [id]),
  getServices: async id => [{ uuid: numberToUUID(0x1826) }],
  startNotifications: async (id, s, c, cb) => { rec('startNotifications', [id, s, c]); log.notify[c] = cb; },
  stopNotifications: async (...a) => rec('stopNotifications', a),
  write: async (id, s, c, dv) => rec('write', [id, s, c, Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength))]),
  writeWithoutResponse: async (...a) => rec('writeWithoutResponse', a),
  read: async () => new DataView(new ArrayBuffer(1)),
};
export const Directory = { Cache: 'CACHE' };
export const Filesystem = { writeFile: async o => { rec('writeFile', [o.path, o.data.length, o.directory]); return { uri: 'file:///cache/' + o.path }; } };
export const Share = { share: async o => rec('share', [o]) };
export const KeepAwake = { keepAwake: async () => rec('keepAwake', []), allowSleep: async () => rec('allowSleep', []) };
