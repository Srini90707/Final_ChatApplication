import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
  ListRenderItem,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { EmptyState } from '@/components/common';
import { useTheme, useThemedStyles } from '@/theme';
import { Message, User } from '@/types/chat';
import { buildTimelineItems } from '@/utils/messageUtils';
import { DateSeparator } from '../DateSeparator/DateSeparator';
import { MessageBubble } from '../MessageBubble/MessageBubble';
import { TypingIndicator } from '../TypingIndicator/TypingIndicator';
import { createStyles } from './MessageList.styles';

interface MessageListProps {
  messages: Message[];
  currentUserId: string;
  chatPartner?: User | null;
  isTyping?: boolean;
  onQuickMessage?: (text: string) => void;
  onRetryMessage?: (message: Message) => void;
  onEditMessage?: (message: Message) => void;
  onDeleteMessage?: (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE') => void;
  onReactMessage?: (message: Message, emoji: string) => void;
  /** Tapping a call entry calls the contact back with the same call type. */
  onCallBack?: (isVideo: boolean) => void;
  searchQuery?: string;
  activeHighlightId?: string;
}

type Row =
  | { kind: 'date'; id: string; date: string }
  | {
      kind: 'message';
      id: string;
      message: Message;
      isCurrentUser: boolean;
      isFirstInGroup: boolean;
      isLastInGroup: boolean;
    };

/** Distance from the bottom (in px) after which the "scroll to latest" button appears. */
const SCROLL_BUTTON_THRESHOLD = 120;

const last10 = (value?: string) => (value || '').replace(/\D/g, '').slice(-10);

/**
 * Chat message list.
 *
 * Uses an inverted FlatList (newest message at index 0, rendered at the bottom). This is the
 * standard chat layout: the latest messages are drawn first with no "scroll to end" jump when the
 * chat opens or content changes, and older rows are rendered lazily as the user scrolls up.
 */
export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUserId,
  chatPartner,
  isTyping = false,
  onQuickMessage,
  onRetryMessage,
  onEditMessage,
  onDeleteMessage,
  onReactMessage,
  onCallBack,
  searchQuery,
  activeHighlightId,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const flatListRef = useRef<FlatList<Row>>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const showScrollBottomRef = useRef(false);

  // Rows in display order for the inverted list (newest first), with bubble grouping precomputed
  // once per data change instead of in every renderItem call.
  const rows = useMemo<Row[]>(() => {
    const items = buildTimelineItems(messages);
    const normCurrent = last10(currentUserId);
    const senderKeys = items.map((item) => (item.type === 'message' ? last10(item.message.senderId) : null));

    const chronological: Row[] = items.map((item, index) => {
      if (item.type === 'date') {
        return { kind: 'date', id: item.id, date: item.date };
      }
      const normSender = senderKeys[index] as string;
      const isCurrentUser =
        item.message.senderId === currentUserId ||
        (normSender.length >= 10 && normCurrent.length >= 10 && normSender === normCurrent);
      const isPrevSameSender = index > 0 && senderKeys[index - 1] !== null && senderKeys[index - 1] === normSender;
      const isNextSameSender =
        index < items.length - 1 && senderKeys[index + 1] !== null && senderKeys[index + 1] === normSender;

      return {
        kind: 'message',
        id: item.id,
        message: item.message,
        isCurrentUser,
        isFirstInGroup: !isPrevSameSender,
        isLastInGroup: !isNextSameSender,
      };
    });

    return chronological.reverse();
  }, [messages, currentUserId]);

  const scrollToLatest = useCallback((animated: boolean) => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated });
  }, []);

  // New message added (sent or received): jump to the latest, as before. Skipped while searching.
  const previousCountRef = useRef(messages.length);
  useEffect(() => {
    const previousCount = previousCountRef.current;
    previousCountRef.current = messages.length;
    if (searchQuery) return;
    if (messages.length > previousCount && previousCount > 0) {
      scrollToLatest(true);
    }
  }, [messages.length, searchQuery, scrollToLatest]);

  useEffect(() => {
    if (isTyping && !searchQuery && !showScrollBottomRef.current) {
      scrollToLatest(true);
    }
  }, [isTyping, searchQuery, scrollToLatest]);

  useEffect(() => {
    if (!activeHighlightId) return;
    const targetIdx = rows.findIndex(
      (row) => row.kind === 'message' && row.message.id === activeHighlightId
    );
    if (targetIdx !== -1) {
      const timer = setTimeout(() => {
        try {
          flatListRef.current?.scrollToIndex({
            index: targetIdx,
            animated: true,
            viewPosition: 0.5,
          });
        } catch {}
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [activeHighlightId, rows]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const showSub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => scrollToLatest(true), 50);
    });
    return () => showSub.remove();
  }, [scrollToLatest]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Inverted list: offset 0 is the bottom (latest message).
    const next = event.nativeEvent.contentOffset.y > SCROLL_BUTTON_THRESHOLD;
    if (next !== showScrollBottomRef.current) {
      showScrollBottomRef.current = next;
      setShowScrollBottom(next);
    }
  }, []);

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      setTimeout(() => {
        flatListRef.current?.scrollToOffset({
          offset: info.averageItemLength * info.index,
          animated: true,
        });
      }, 100);
    },
    []
  );

  const renderItem = useCallback<ListRenderItem<Row>>(
    ({ item }) => {
      if (item.kind === 'date') {
        return <DateSeparator date={item.date} />;
      }
      return (
        <MessageBubble
          message={item.message}
          isCurrentUser={item.isCurrentUser}
          isFirstInGroup={item.isFirstInGroup}
          isLastInGroup={item.isLastInGroup}
          onRetry={onRetryMessage}
          onEdit={onEditMessage}
          onDelete={onDeleteMessage}
          onReact={onReactMessage}
          onCallBack={onCallBack}
          currentUserId={currentUserId}
          searchQuery={searchQuery}
          isFocusedMatch={item.message.id === activeHighlightId}
        />
      );
    },
    [onRetryMessage, onEditMessage, onDeleteMessage, onReactMessage, onCallBack, currentUserId, searchQuery, activeHighlightId]
  );

  const keyExtractor = useCallback((item: Row) => item.id, []);

  const typingIndicator = useMemo(
    () => (isTyping ? <TypingIndicator userName={chatPartner?.name} /> : undefined),
    [isTyping, chatPartner?.name]
  );

  if (messages.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <EmptyState
          iconName="chatbubbles-outline"
          title={chatPartner ? `Chat with ${chatPartner.name}` : 'No messages yet'}
          description="Send a message or tap below to start the conversation."
          actionLabel="Say Hello"
          onAction={() => onQuickMessage?.('Hi there!')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        inverted
        data={rows}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={styles.contentContainer}
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        windowSize={11}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        // Inverted: the header renders at the bottom, directly under the latest message.
        ListHeaderComponent={typingIndicator}
        onScrollToIndexFailed={handleScrollToIndexFailed}
      />

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <TouchableOpacity
          style={styles.scrollToBottomButton}
          onPress={() => scrollToLatest(true)}
          activeOpacity={0.8}
          accessibilityLabel="Scroll to bottom"
          accessibilityRole="button"
        >
          <Ionicons name="chevron-down" size={22} color={theme.colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
};
