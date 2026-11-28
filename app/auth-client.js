'use client';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1';
const REQUEST_TIMEOUT_MS = 15000;
let accessToken = '';
let refreshPromise = null;
let logoutPromise = null;
let contextGeneration = 0;
let contextChannel = null;
let contextStorageListenerBound = false;
let lastContextEventAt = 0;
const contextListeners = new Set();
const CONTEXT_EVENT_KEY = 'clicks:school-context-change';

export class SessionExpiredError extends Error {
  constructor() {
    super('AUTH_SESSION_EXPIRED');
    this.name = 'SessionExpiredError';
  }
}

export function setAccessToken(token) {
  accessToken = typeof token === 'string' ? token : '';
}

export function getAccessToken() {
  return accessToken;
}

export function clearClientSession() {
  accessToken = '';
  contextGeneration += 1;
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem('clicks:onb003:handoff');
  }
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

export async function refreshBrowserSession() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const response = await apiRequest('/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrfToken() },
      body: JSON.stringify({ client: 'browser' }),
    });
    if (response.ok) {
      const payload = await response.clone().json().catch(() => ({}));
      setAccessToken(payload?.data?.access_token || '');
    }
    return response;
  })().finally(() => {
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
      clearClientSession();
    }
  })().finally(() => {
    logoutPromise = null;
  });
  return logoutPromise;
}

