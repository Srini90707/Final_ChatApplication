export const API_BASE = 'http://192.168.1.32:8085';
export const WS_URL = 'ws://192.168.1.32:8085/ws';

// Production Cloud URL (commented out)
// export const API_BASE = "https://srinichat.duckdns.org";
// export const WS_URL   = "wss://srinichat.duckdns.org/ws";

export const API_CONFIG = {
  BASE_URL: API_BASE,
  TIMEOUT_MS: 15000,
  MOCK_AUTH: false,
  MOCK_OTP_CODE: '123456',
  OTP_RESEND_COOLDOWN_SECONDS: 45,
  MAX_OTP_ATTEMPTS: 5,
};

export const AUTH_ENDPOINTS = {
  OTP_GENERATE: '/otp/generate',
  OTP_VERIFY: '/otp/verify',
  USER_REGISTER: '/user/register',
  USER_LOGIN: '/user/login',
  USER_RETRIVE: '/user/retrive',
  JWT_REFRESH: '/jwt/refresh',
};

export const USER_ENDPOINTS = {
  SEARCH_BY_MOBILE: '/user/search',
  GET_USER_BY_ID: '/user/retrive',
  GET_USER_BY_NUMBER: '/user/retrive',
  UPDATE_USER: '/user/update',
  GET_ALL_USERS: '/user/all',
  UPDATE_FCM_TOKEN: '/user/fcm-token',
  PUBLIC_KEY: '/user/public-key',
  GET_PUBLIC_KEY: (number: string) => `/user/public-key/${encodeURIComponent(number)}`,
};

export const CHAT_ENDPOINTS = {
  CHATS: '/chats',
  MESSAGES: '/messages',
};

export const MEDIA_ENDPOINTS = {
  UPLOAD: '/media/upload',
};

export const CONNECTION_ENDPOINTS = {
  REQUEST: '/connection/request',
  ACCEPT: (id: string) => `/connection/accept/${encodeURIComponent(id)}`,
  REJECT: (id: string) => `/connection/reject/${encodeURIComponent(id)}`,
  REMOVE: (targetNumber: string) => `/connection/${encodeURIComponent(targetNumber)}`,
  FRIENDS: '/connection/friends',
  INCOMING_REQUESTS: '/connection/requests/incoming',
  OUTGOING_REQUESTS: '/connection/requests/outgoing',
  REQUESTS_COUNT: '/connection/requests/count',
  DISCOVER: '/connection/discover',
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
};

export const QR_ENDPOINTS = {
  MY_TOKEN: '/connection/qr/my-token',
  REGENERATE: '/connection/qr/regenerate',
  SETTINGS: '/connection/qr/settings',
  CLAIM: '/connection/qr/claim',
};

export const MEETSAFE_ENDPOINTS = {
  BASE: '/api/v1/meetsafe',
  START: '/api/v1/meetsafe/start',
  LOCATION: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/location`,
  SAFE: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/safe`,
  EXTEND: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/extend`,
  EMERGENCY: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}/emergency`,
  ACTIVE: '/api/v1/meetsafe/active',
  BY_ID: (sessionId: string) => `/api/v1/meetsafe/${encodeURIComponent(sessionId)}`,
  HISTORY: '/api/v1/meetsafe/history',
};

