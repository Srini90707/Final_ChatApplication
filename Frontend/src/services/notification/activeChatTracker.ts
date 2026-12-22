import { clearChatNotification } from './chatNotifications';

let currentActiveChatId: string | null = null;

export const setActiveChatId = (chatId: string | null) => {
  currentActiveChatId = chatId;
  if (chatId) {
    // Opening a chat means its notification has been seen.
    clearChatNotification(chatId).catch(() => {});
  }
};

export const getActiveChatId = (): string | null => {
  return currentActiveChatId;
};

export const isChatActive = (chatId: string): boolean => {
  if (!currentActiveChatId || !chatId) return false;
  const cleanCurrent = currentActiveChatId.replace(/\D/g, '').slice(-10);
  const cleanTarget = chatId.replace(/\D/g, '').slice(-10);
  if (cleanCurrent && cleanTarget && cleanCurrent.length >= 10 && cleanCurrent === cleanTarget) {
    return true;
  }
  return currentActiveChatId === chatId;
};
