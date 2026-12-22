'use strict';
// The only bridge between the pages and the app. Pages get these calls and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('c33', {
  getState: () => ipcRenderer.invoke('state'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  getProgress: (packId) => ipcRenderer.invoke('progress:get', packId),
  setProgress: (packId, patch) => ipcRenderer.invoke('progress:set', packId, patch),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  switchProfile: (id) => ipcRenderer.invoke('profiles:switch', id),
  addProfile: (name) => ipcRenderer.invoke('profiles:add', name),
  renameProfile: (id, name) => ipcRenderer.invoke('profiles:rename', id, name),
  profileSummaries: (packId) => ipcRenderer.invoke('profiles:summaries', packId),
  deleteProfile: (id) => ipcRenderer.invoke('profiles:delete', id),
  copyBuild: (id, packId, build) => ipcRenderer.invoke('profiles:copy-build', id, packId, build),
  packData: (packId, name) => ipcRenderer.invoke('pack:data', packId, name),
  packs: () => ipcRenderer.invoke('pack:list'),
  setup: (name, arg) => ipcRenderer.invoke('setup:' + name, arg),
  onEvent: (cb) => { const f = (_e, ev) => cb(ev); ipcRenderer.on('c33-event', f); return () => ipcRenderer.removeListener('c33-event', f); },
  onOverlayState: (cb) => ipcRenderer.on('overlay-state', (_e, s) => cb(s)),
  overlay: {
    toggle: () => ipcRenderer.send('overlay', 'toggle'),
    hide: () => ipcRenderer.send('overlay', 'hide'),
    lock: () => ipcRenderer.send('overlay', 'lock'),
    pin: () => ipcRenderer.send('overlay', 'pin'),
  },
  openMain: (tab, focus) => ipcRenderer.send('open-main', tab, focus),
  icons: (items) => ipcRenderer.invoke('icons:get', items),
  readPage: (url) => ipcRenderer.invoke('web:read-page', url),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  mapPicture: { get: () => ipcRenderer.invoke('mappic:get'), pick: () => ipcRenderer.invoke('mappic:pick'), align: (a) => ipcRenderer.invoke('mappic:align', a), remove: () => ipcRenderer.invoke('mappic:remove') },
  spots: { get: () => ipcRenderer.invoke('spots:get'), save: (s) => ipcRenderer.invoke('spots:save', s) },
  livePosition: { calibrateNorth: () => ipcRenderer.invoke('livepos:calibrate'), status: () => ipcRenderer.invoke('livepos:status') },
});
