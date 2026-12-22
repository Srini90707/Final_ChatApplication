import { BASE_URL, WS_URL as ENV_WS_URL } from './env';

export const API_BASE = BASE_URL;
export const WS_URL = ENV_WS_URL;

export const API_CONFIG = {
  BASE_URL: API_BASE,
  TIMEOUT_MS: 15000,
  MOCK_AUTH: false,
  /** Countdown shown before the server says otherwise (the server's cooldown wins). */
  OTP_RESEND_COOLDOWN_SECONDS: 45,
};

export const AUTH_ENDPOINTS = {
  OTP_SEND: '/otp/send',
  OTP_VERIFY: '/otp/verify',
  USER_REGISTER: '/user/register',
  USER_LOGIN: '/user/login',
  JWT_REFRESH: '/jwt/refresh',
  JWT_LOGOUT: '/jwt/logout',
};

export const USER_ENDPOINTS = {
  GET_USER_BY_ID: '/user/retrive',
  GET_USER_BY_NUMBER: '/user/retrive',
  UPDATE_USER: '/user/update',
  UPDATE_FCM_TOKEN: '/user/fcm-token',
  PUBLIC_KEY: '/user/public-key',
  GET_PUBLIC_KEY: (number: string) => `/user/public-key/${encodeURIComponent(number)}`,
};

export const CHAT_ENDPOINTS = {
  MESSAGES: '/messages',
  CONVERSATION_PREVIEWS: '/messages/conversations/latest',
  /** DELETE: "Clear chat" for the current user only. */
  CLEAR_CONVERSATION: (contactNumber: string) => `/messages/conversations/${encodeURIComponent(contactNumber)}`,
};

export const MEDIA_ENDPOINTS = {
  UPLOAD: '/media/upload',
};

export const CONNECTION_ENDPOINTS = {
  REQUEST: '/connection/request',
  ACCEPT: (id: string) => `/connection/accept/${encodeURIComponent(id)}`,
  REJECT: (id: string) => `/connection/reject/${encodeURIComponent(id)}`,
  FRIENDS: '/connection/friends',
  INCOMING_REQUESTS: '/connection/requests/incoming',
  OUTGOING_REQUESTS: '/connection/requests/outgoing',
  REQUESTS_COUNT: '/connection/requests/count',
  /** Paged + server-searched Discover: ?page=&size=&q= -> { content, page, size, hasMore } */
  DISCOVER_PAGE: '/connection/discover/page',
  BLOCK: (targetNumber: string) => `/connection/block/${encodeURIComponent(targetNumber)}`,
  UNBLOCK: (targetNumber: string) => `/connection/unblock/${encodeURIComponent(targetNumber)}`,
  BLOCKED: '/connection/blocked',
  BLOCK_STATUS: (targetNumber: string) => `/connection/block-status/${encodeURIComponent(targetNumber)}`,
};

export const GROUP_ENDPOINTS = {
  BASE: '/groups',
  GROUP_BY_ID: (groupId: string) => `/groups/${encodeURIComponent(groupId)}`,
  MEMBERS: (groupId: string) => `/groups/${encodeURIComponent(groupId)}/members`,
  REMOVE_MEMBER: (groupId: string, targetUserId: string) =>
    `/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}`,
  CANDIDATES: (groupId: string) => `/groups/${encodeURIComponent(groupId)}/candidates`,
  MESSAGES: (groupId: string) => `/groups/${encodeURIComponent(groupId)}/messages`,
  /** Sealed group keys (end-to-end encryption): GET this member's keys, POST a new key epoch. */
  KEYS: (groupId: string) => `/groups/${encodeURIComponent(groupId)}/keys`,
};

export const QR_ENDPOINTS = {
  MY_TOKEN: '/connection/qr/my-token',
  REGENERATE: '/connection/qr/regenerate',
  SETTINGS: '/connection/qr/settings',
  CLAIM: '/connection/qr/claim',
};

export const MEETSAFE_ENDPOINTS = {
  START: '/api/v1/meetsafe/start',
  LOCATION: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/location`,
  SAFE: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/safe`,
  EXTEND: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/extend`,
  EMERGENCY: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/emergency`,
  ACTIVE: '/api/v1/meetsafe/active',
  BY_ID: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}`,
};

