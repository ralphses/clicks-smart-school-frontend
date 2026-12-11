'use client';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1';
const REQUEST_TIMEOUT_MS = 15000;
let accessToken = '';
let accessTokenExpiresAt = 0;
let refreshPromise = null;
let logoutPromise = null;
let authGeneration = 0;
let contextGeneration = 0;
let contextChannel = null;
let contextStorageListenerBound = false;
let lastContextEventAt = 0;
const contextListeners = new Set();
const CONTEXT_EVENT_KEY = 'clicks:school-context-change';
let authChannel = null;
let authStorageListenerBound = false;
const authListeners = new Set();
const seenAuthEvents = new Set();
const AUTH_EVENT_KEY = 'clicks:auth-session-event';
const AUTH_CHANNEL_NAME = 'clicks:auth-session';
const AUTH_REFRESH_LOCK_KEY = 'clicks:auth-refresh-lock';
const TAB_ID = typeof window !== 'undefined' ? `${Date.now()}-${Math.random().toString(36).slice(2)}` : 'server';

export class SessionExpiredError extends Error {
  constructor() {
    super('AUTH_SESSION_EXPIRED');
    this.name = 'SessionExpiredError';
  }
}

function decodeTokenExpiry(token) {
  if (typeof token !== 'string') return 0;
  const parts = token.split('.');
  if (parts.length !== 3) return 0;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(parts[1].length / 4) * 4, '=')));
    return Number.isFinite(payload?.exp) ? Number(payload.exp) * 1000 : 0;
  } catch {
    return 0;
  }
}

function expiryForToken(token, expiresIn) {
  const jwtExpiry = decodeTokenExpiry(token);
  if (jwtExpiry > 0) return jwtExpiry;
  const seconds = Number(expiresIn);
  return Number.isFinite(seconds) && seconds > 0 ? Date.now() + (seconds * 1000) : 0;
}

function notifyAuthListeners(payload) {
  authListeners.forEach((listener) => listener(payload));
}

function deliverAuthEvent(payload) {
  if (!payload?.id || seenAuthEvents.has(payload.id)) return;
  seenAuthEvents.add(payload.id);
  if (seenAuthEvents.size > 100) seenAuthEvents.delete(seenAuthEvents.values().next().value);
  if (payload.type === 'logout') {
    clearClientSession({ broadcast: false, reason: payload.reason || 'remote_logout' });
    return;
  }
  notifyAuthListeners(payload);
}

function ensureAuthChannel() {
  if (typeof window === 'undefined') return null;
  if (authChannel) return authChannel;
  if ('BroadcastChannel' in window) {
    authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    authChannel.addEventListener('message', (event) => deliverAuthEvent(event.data));
  }
  if (!authStorageListenerBound) {
    authStorageListenerBound = true;
    window.addEventListener('storage', (event) => {
      if (event.key !== AUTH_EVENT_KEY || !event.newValue) return;
      try { deliverAuthEvent(JSON.parse(event.newValue)); } catch { /* Ignore malformed notifications. */ }
    });
  }
  return authChannel;
}

function publishAuthEvent(type, data = {}) {
  if (typeof window === 'undefined') return;
  const payload = { ...data, id: `${TAB_ID}-${Date.now()}-${Math.random().toString(36).slice(2)}`, type, at: Date.now() };
  ensureAuthChannel()?.postMessage(payload);
  try { window.localStorage.setItem(AUTH_EVENT_KEY, JSON.stringify(payload)); } catch { /* BroadcastChannel may still be available. */ }
}

export function subscribeToAuthEvents(listener) {
  ensureAuthChannel();
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function getAccessTokenExpiry() {
  return accessTokenExpiresAt;
}

export function setAccessToken(token, expiresIn) {
  accessToken = typeof token === 'string' ? token : '';
  accessTokenExpiresAt = accessToken ? expiryForToken(accessToken, expiresIn) : 0;
  authGeneration += 1;
  notifyAuthListeners({ type: 'token-updated', expiresAt: accessTokenExpiresAt });
}

export function getAccessToken() {
  return accessToken;
}

export function clearClientSession({ broadcast = false, reason = 'logout' } = {}) {
  accessToken = '';
  accessTokenExpiresAt = 0;
  authGeneration += 1;
  contextGeneration += 1;
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem('clicks:onb003:handoff');
  }
  notifyAuthListeners({ type: 'logout', reason });
  if (broadcast) publishAuthEvent('logout', { reason });
}

export function getContextGeneration() {
  return contextGeneration;
}

export function beginContextRequest() {
  const generation = contextGeneration;
  return {
    generation,
    isCurrent: () => generation === contextGeneration,
  };
}

function ensureContextChannel() {
  if (typeof window === 'undefined') return null;
  if (contextChannel) return contextChannel;
  if ('BroadcastChannel' in window) {
    contextChannel = new BroadcastChannel('clicks:school-context');
    contextChannel.addEventListener('message', (event) => {
      if (event.data?.type === 'school-context-changed') notifyContextListeners(event.data);
    });
  }
  if (!contextStorageListenerBound) {
    contextStorageListenerBound = true;
    window.addEventListener('storage', (event) => {
      if (event.key !== CONTEXT_EVENT_KEY || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (payload?.type === 'school-context-changed') notifyContextListeners(payload);
      } catch {
        // Ignore malformed cross-tab notifications.
      }
    });
  }
  return contextChannel;
}

function notifyContextListeners(payload) {
  if (payload?.at && payload.at <= lastContextEventAt) return;
  if (payload?.at) lastContextEventAt = payload.at;
  contextGeneration += 1;
  contextListeners.forEach((listener) => listener(payload, contextGeneration));
}

export function subscribeToContextChanges(listener) {
  ensureContextChannel();
  contextListeners.add(listener);
  return () => contextListeners.delete(listener);
}

export function publishContextChange(schoolId) {
  if (typeof window === 'undefined' || !schoolId) return;
  const payload = { type: 'school-context-changed', school_id: schoolId, at: Date.now() };
  lastContextEventAt = payload.at;
  contextGeneration += 1;
  ensureContextChannel()?.postMessage(payload);
  try {
    window.localStorage.setItem(CONTEXT_EVENT_KEY, JSON.stringify(payload));
  } catch {
    // BroadcastChannel remains available when storage is restricted.
  }
  contextListeners.forEach((listener) => listener(payload, contextGeneration));
}

function xsrfToken() {
  if (typeof document === 'undefined') return '';
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='));
  return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}

export async function apiRequest(path, options = {}) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function loginRequest(login, password) {
  return apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password, client: 'browser' }),
  });
}

export async function authenticatedRequest(path, accessToken, options = {}) {
  const send = (token) => apiRequest(path, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  });
  let response = await send(accessToken || getAccessToken());
  if (response.status !== 401) return response;

  const refreshed = await refreshBrowserSession();
  if (!refreshed.ok || !getAccessToken()) {
    await logoutBrowserSession(accessToken || getAccessToken());
    throw new SessionExpiredError();
  }

  response = await send(getAccessToken());
  if (response.status === 401) {
    await logoutBrowserSession(getAccessToken());
    throw new SessionExpiredError();
  }
  return response;
}

const delay = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

async function withRefreshLease(operation) {
  if (typeof window === 'undefined') return operation();
  if (navigator.locks?.request) {
    return navigator.locks.request('clicks-auth-refresh', () => operation());
  }

  let leaseOwner = false;
  const leaseUntil = () => Date.now() + 8000;
  for (let attempt = 0; attempt < 160; attempt += 1) {
    try {
      const current = JSON.parse(window.localStorage.getItem(AUTH_REFRESH_LOCK_KEY) || 'null');
      if (!current || Number(current.until) <= Date.now() || current.owner === TAB_ID) {
        const lease = { owner: TAB_ID, until: leaseUntil() };
        window.localStorage.setItem(AUTH_REFRESH_LOCK_KEY, JSON.stringify(lease));
        leaseOwner = JSON.parse(window.localStorage.getItem(AUTH_REFRESH_LOCK_KEY) || '{}').owner === TAB_ID;
      }
    } catch {
      return operation();
    }
    if (leaseOwner) break;
    await delay(100);
  }
  if (!leaseOwner) return new Response(null, { status: 409, statusText: 'Refresh coordination unavailable' });
  try {
    return await operation();
  } finally {
    try {
      const current = JSON.parse(window.localStorage.getItem(AUTH_REFRESH_LOCK_KEY) || 'null');
      if (current?.owner === TAB_ID) window.localStorage.removeItem(AUTH_REFRESH_LOCK_KEY);
    } catch { /* Storage may be unavailable or revoked. */ }
  }
}

export async function refreshBrowserSession({ broadcast = true } = {}) {
  if (refreshPromise) return refreshPromise;
  const requestGeneration = authGeneration;
  refreshPromise = withRefreshLease(async () => {
    const response = await apiRequest('/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrfToken() },
      body: JSON.stringify({ client: 'browser' }),
    });
    if (!response.ok) return response;
    const payload = await response.clone().json().catch(() => ({}));
    const nextToken = payload?.data?.access_token;
    if (authGeneration !== requestGeneration || typeof nextToken !== 'string' || !nextToken) return response;
    const nextExpiry = expiryForToken(nextToken, payload?.data?.expires_in);
    if (!nextExpiry || nextExpiry <= Date.now()) return response;
    setAccessToken(nextToken, payload?.data?.expires_in);
    if (broadcast) publishAuthEvent('refresh-committed', { expiresAt: nextExpiry });
    return response;
  }).finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export async function requireAccessToken() {
  if (getAccessToken()) return getAccessToken();
  const response = await refreshBrowserSession();
  if (response.ok && getAccessToken()) return getAccessToken();
  await logoutBrowserSession();
  throw new SessionExpiredError();
}

export async function getAuthContext(token = getAccessToken()) {
  const contextResponse = await authenticatedRequest('/auth/context', token);
  if (!contextResponse.ok) return { kind: 'error', response: contextResponse };
  const data = (await contextResponse.json())?.data || {};
  return { kind: data.school_id ? 'selected' : 'none', data };
}

export async function resolveMemberships(token = getAccessToken()) {
  const response = await authenticatedRequest('/me/memberships', token);
  if (!response.ok) return { kind: 'error', response };
  return { kind: 'ready', memberships: (await response.json())?.data?.memberships || [] };
}

export async function resolveSelectedSchoolContext(token = getAccessToken()) {
  return getAuthContext(token);
}

export async function resolveSchoolContext(token, { allowSoleMembershipAutoSelect = true } = {}) {
  const contextResponse = await authenticatedRequest('/auth/context', token);
  if (!contextResponse.ok) return { kind: 'error', response: contextResponse };
  const contextData = (await contextResponse.json())?.data || {};
  if (contextData.school_id) return { kind: 'selected', data: contextData };

  const membershipsResponse = await authenticatedRequest('/me/memberships', token);
  if (!membershipsResponse.ok) return { kind: 'error', response: membershipsResponse };
  const memberships = (await membershipsResponse.json())?.data?.memberships || [];
  if (memberships.length !== 1) return { kind: memberships.length === 0 ? 'none' : 'multiple', memberships };

  if (!allowSoleMembershipAutoSelect) return { kind: 'none', memberships };

  const schoolId = memberships[0]?.school?.public_id;
  if (!schoolId) return { kind: 'none', memberships };
  const switchResponse = await authenticatedRequest('/auth/context/switch', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ school_id: schoolId }),
  });
  if (!switchResponse.ok) return { kind: 'error', response: switchResponse };
  const selectedResponse = await authenticatedRequest('/auth/context', token);
  if (!selectedResponse.ok) return { kind: 'error', response: selectedResponse };
  const selected = (await selectedResponse.json())?.data || {};
  return selected.school_id ? { kind: 'selected', data: selected } : { kind: 'none', memberships };
}

export async function logoutBrowserSession(token = getAccessToken()) {
  if (logoutPromise) return logoutPromise;
  logoutPromise = (async () => {
    try {
      if (token) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {
      // Session cleanup remains local even when the server session is already invalid.
    } finally {
      clearClientSession({ broadcast: true, reason: 'logout' });
    }
  })().finally(() => {
    logoutPromise = null;
  });
  return logoutPromise;
}

