/**
 * In-memory chrome.storage mock for Vitest.
 * Sets global.chrome before tests run.
 * Each test file should call chrome.storage.local.clear() in beforeEach.
 */

import { beforeEach } from 'vitest';

const store = {};

global.chrome = {
  storage: {
    local: {
      get(keysArg) {
        if (keysArg === null || keysArg === undefined) {
          return Promise.resolve({ ...store });
        }
        const keys = Array.isArray(keysArg) ? keysArg : [keysArg];
        const result = {};
        for (const key of keys) {
          if (key in store) result[key] = store[key];
        }
        return Promise.resolve(result);
      },
      set(items) {
        Object.assign(store, items);
        return Promise.resolve();
      },
      remove(keysArg) {
        const keys = Array.isArray(keysArg) ? keysArg : [keysArg];
        for (const key of keys) delete store[key];
        return Promise.resolve();
      },
      clear() {
        for (const key of Object.keys(store)) delete store[key];
        return Promise.resolve();
      },
    },
  },
  runtime: {
    onInstalled: {
      _listeners: [],
      addListener(fn) {
        this._listeners.push(fn);
      },
      dispatch(detail) {
        for (const fn of this._listeners) fn(detail);
      },
    },
    getURL(path) {
      return `chrome-extension://fake-extension-id/${path}`;
    },
  },
  tabs: {
    query: () => Promise.resolve([]),
    sendMessage: () => Promise.resolve(),
    create: () => Promise.resolve(),
  },
  contextMenus: {
    create: () => {},
    onClicked: {
      _listeners: [],
      addListener(fn) { this._listeners.push(fn); },
    },
  },
};

// Clear storage before each test to prevent state bleed
beforeEach(async () => {
  await chrome.storage.local.clear();
});
