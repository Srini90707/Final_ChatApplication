import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/common';
import { useTheme, useThemedStyles } from '@/theme';
import { Message, User } from '@/types/chat';
import { TimelineItem, buildTimelineItems } from '@/utils/messageUtils';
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
  searchQuery?: string;
  activeHighlightId?: string;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUserId,
  chatPartner,
  isTyping = false,
  onQuickMessage,
  onRetryMessage,
  onEditMessage,
  onDeleteMessage,
  searchQuery,
  activeHighlightId,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const flatListRef = useRef<FlatList<TimelineItem>>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const timelineItems = useMemo(() => {
    return buildTimelineItems(messages);
  }, [messages]);

  useEffect(() => {
    if (searchQuery) return; // Do not auto-scroll to end while searching
    if (timelineItems.length > 0 || isTyping) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [timelineItems.length, isTyping, searchQuery]);

  useEffect(() => {
    if (!activeHighlightId) return;
    const targetIdx = timelineItems.findIndex(
      (item) => item.type === 'message' && item.message.id === activeHighlightId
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
  }, [activeHighlightId, timelineItems]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const showSub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 50);
    });
    return () => showSub.remove();
  }, []);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 120;
    const isCloseToBottom =
      layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom;
    setShowScrollBottom(!isCloseToBottom && contentOffset.y > 100);
  };

  const scrollToBottom = () => {
    flatListRef.current?.scrollToEnd({ animated: true });
  };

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

  const renderItem = ({ item, index }: { item: TimelineItem; index: number }) => {
    if (item.type === 'date') {
      return <DateSeparator date={item.date} />;
    }

    const normSender = (item.message.senderId || '').replace(/\D/g, '').slice(-10);
    const normCurrent = (currentUserId || '').replace(/\D/g, '').slice(-10);
    const isCurrentUser =
      item.message.senderId === currentUserId ||
      (normSender.length >= 10 && normCurrent.length >= 10 && normSender === normCurrent);

    // Grouping calculations:
    const prev = timelineItems[index - 1];
    const next = timelineItems[index + 1];

    const isPrevSameSender =
      prev &&
      prev.type === 'message' &&
      (prev.message.senderId || '').replace(/\D/g, '').slice(-10) === normSender;

    const isNextSameSender =
      next &&
      next.type === 'message' &&
      (next.message.senderId || '').replace(/\D/g, '').slice(-10) === normSender;

    const isFirstInGroup = !isPrevSameSender;
    const isLastInGroup = !isNextSameSender;

    return (
      <MessageBubble
        message={item.message}
        isCurrentUser={isCurrentUser}
        isFirstInGroup={isFirstInGroup}
        isLastInGroup={isLastInGroup}
        onRetry={onRetryMessage}
        onEdit={onEditMessage}
        onDelete={onDeleteMessage}
        searchQuery={searchQuery}
        isFocusedMatch={item.message.id === activeHighlightId}
      />
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={timelineItems}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.contentContainer}
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={true}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        ListFooterComponent={isTyping ? <TypingIndicator userName={chatPartner?.name} /> : undefined}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            flatListRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: true,
            });
          }, 100);
        }}
        onContentSizeChange={() => {
          if (!searchQuery && !showScrollBottom) {
            flatListRef.current?.scrollToEnd({ animated: false });
          }
        }}
        onLayout={() => {
          if (!searchQuery) {
            flatListRef.current?.scrollToEnd({ animated: false });
          }
        }}
      />

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <TouchableOpacity
          style={styles.scrollToBottomButton}
          onPress={scrollToBottom}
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
