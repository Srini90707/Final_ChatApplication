import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BottomSheet, BottomSheetOption } from '@/components/common';
import { formatFileSize, getAttachmentUrl } from '@/services/media/mediaService';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { formatMessageTime } from '@/utils/dateUtils';
import { haptics } from '@/utils/haptics';
import { ImageViewerModal } from '../ImageViewerModal/ImageViewerModal';
import { AudioMessagePlayer } from '../AudioMessagePlayer';
import { VideoMessagePlayer } from '../VideoMessagePlayer';
import { LocationCard, MAPS_LINK_REGEX } from '../LocationCard';
import { CallLogBubble } from '../CallLogBubble';
import { parseCallLog } from '@/utils/callLog';
import { DeleteMessageModal } from '../DeleteMessageModal/DeleteMessageModal';
import { useDecryptedMedia } from '@/hooks/useDecryptedMedia';
import { AUTO_DOWNLOAD_VIDEO_BYTES, getMessageMediaKind } from '@/utils/messageMedia';
import { canReplyTo, describeReply } from '@/utils/replyUtils';
import { SwipeToReply } from './SwipeToReply';
import { createStyles } from './MessageBubble.styles';

export interface MessageBubbleProps {
  message: Message;
  isCurrentUser: boolean;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  onRetry?: (message: Message) => void;
  onEdit?: (message: Message) => void;
  onDelete?: (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE') => void;
  onReply?: (message: Message) => void;
  /** Reacts with an emoji (the same emoji again removes it). Without it no reaction row is shown. */
  onReact?: (message: Message, emoji: string) => void;
  /** Current user's id, to highlight their own reaction. */
  currentUserId?: string;
  searchQuery?: string;
  isFocusedMatch?: boolean;
  /** Call entries: call the contact back (same call type). Omitted when calling is not possible. */
  onCallBack?: (isVideo: boolean) => void;
  /** Opens a photo or video in the chat's swipeable media gallery. Without it, it opens alone. */
  onOpenMedia?: (message: Message) => void;
  /** Name shown on quotes of the other person's messages. */
  partnerName?: string;
  /** Tapping a reply's quote: shows the quoted message. */
  onPressQuote?: (messageId: string) => void;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const last10 = (value?: string) => (value || '').replace(/\D/g, '').slice(-10);

const MessageBubbleComponent: React.FC<MessageBubbleProps> = ({
  message,
  isCurrentUser,
  isFirstInGroup = true,
  isLastInGroup = true,
  onRetry,
  onEdit,
  onDelete,
  onReact,
  currentUserId,
  searchQuery,
  isFocusedMatch = false,
  onCallBack,
  onOpenMedia,
  onReply,
  partnerName,
  onPressQuote,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [imageError, setImageError] = useState(false);
  // The sender's own photo renders from the device file; if that file is gone or unreadable, the
  // bubble switches to the uploaded (decrypted, cached) copy instead of showing an error.
  const [localFailed, setLocalFailed] = useState(false);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Reset only when the attachment itself changes. (Previously also on message.id, which flips
  // from the local id to the server id after sending and re-showed the loading state.)
  React.useEffect(() => {
    setImageError(false);
    setLocalFailed(false);
  }, [message.attachmentUrl]);

  const isDeleted = !!message.isDeleted || message.status === 'deleted';
  // Server-written call entry ("Missed voice call", "Video call · 4:32"): its text is call data,
  // not something to copy, edit, react to or search.
  const callLog = isDeleted ? null : parseCallLog(message);
  const isCallLog = !!callLog || (message.messageType || '').toLowerCase() === 'call';

  const mediaKind = getMessageMediaKind(message);
  const isVideo = mediaKind === 'video';
  const isAudio = mediaKind === 'audio';
  const isImage = mediaKind === 'image';
  const isDoc = mediaKind === 'doc';
  // Sent photos and videos open in the chat's gallery (swipe through all of them).
  const canOpenInGallery =
    !!onOpenMedia && message.status !== 'sending' && message.status !== 'failed';

  // End-to-end encrypted media is downloaded and decrypted once, then served from the disk cache.
  // Photos and voice notes load automatically; videos only up to AUTO_DOWNLOAD_VIDEO_BYTES.
  const autoLoadMedia =
    !isDeleted &&
    (isImage || isAudio || (isVideo && (message.attachmentSize ?? 0) <= AUTO_DOWNLOAD_VIDEO_BYTES));
  // Also covers a device file that failed while the photo was still uploading: once the upload is
  // done (key known), the uploaded copy is used instead of staying on the error state.
  const canUseUploadedCopy = !!message.localUri && !!message.mediaKey && !!message.attachmentUrl;
  const useUploadedCopy = localFailed && canUseUploadedCopy;
  const media = useDecryptedMedia(message, autoLoadMedia, useUploadedCopy);
  const showImageError = imageError || (localFailed && !canUseUploadedCopy);
  const handleImageError = React.useCallback(() => {
    if (message.localUri && !localFailed) setLocalFailed(true);
    else setImageError(true);
  }, [message.localUri, localFailed]);
  // The sender's own attachments render from the device file: no download after sending.
  const mediaSource = media.uri;
  const imageSource = React.useMemo(
    () => (mediaSource ? { uri: getAttachmentUrl(mediaSource) } : null),
    [mediaSource]
  );

  const renderEncryptedPlaceholder = (kind: 'image' | 'video' | 'audio') => {
    // While loading only the spinner shows; the label is for the tap-to-load and retry states.
    const label = media.failed
      ? 'Could not load. Tap to retry'
      : media.loading
        ? 'Loading'
        : kind === 'video'
          ? `Tap to download${message.attachmentSize ? ` · ${formatFileSize(message.attachmentSize)}` : ''}`
          : 'Tap to load';
    const icon = media.failed ? 'refresh' : kind === 'video' ? 'download-outline' : kind === 'audio' ? 'mic-outline' : 'image-outline';
    const mutedColor =
      isCurrentUser || kind === 'video' ? 'rgba(255, 255, 255, 0.85)' : theme.colors.textMuted;
    return (
      <TouchableOpacity
        style={
          kind === 'audio'
            ? [styles.docCard, { margin: 6 }]
            : kind === 'video'
              ? [styles.videoPlaceholder, styles.encryptedPlaceholder]
              : [styles.imageBox, styles.encryptedPlaceholder]
        }
        onPress={media.loading ? undefined : media.load}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {media.loading ? (
          <ActivityIndicator size="small" color={kind === 'audio' ? mutedColor : '#FFFFFF'} />
        ) : (
          <Ionicons
            name={icon}
            size={kind === 'audio' ? 22 : 34}
            color={kind === 'audio' || kind === 'video' ? mutedColor : theme.colors.textMuted}
          />
        )}
        {!media.loading && (
          <Text style={[styles.docMeta, { marginTop: kind === 'audio' ? 0 : 8, marginLeft: kind === 'audio' ? 10 : 0, color: mutedColor }]}>
            {label}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  const handleOpenMedia = () => {
    if (!message.attachmentUrl) return;
    const fullUrl = getAttachmentUrl(message.attachmentUrl);
    Linking.openURL(fullUrl).catch((err) => {
      console.warn('Could not open file URL:', fullUrl, err);
    });
  };

  const handleLongPress = () => {
    if (isDeleted || message.status === 'sending' || message.status === 'failed') return;
    haptics.medium();
    setIsActionSheetOpen(true);
  };

  const renderStatusIcon = () => {
    if (!isCurrentUser) return null;

    switch (message.status) {
      case 'sending':
        // A 10px spinner renders as a stray mark on Android; a clock reads clearly as "sending".
        return <Ionicons name="time-outline" size={12} color="rgba(255, 255, 255, 0.85)" />;
      case 'sent':
        return <Ionicons name="checkmark" size={13} color="rgba(255, 255, 255, 0.8)" />;
      case 'delivered':
        return <Ionicons name="checkmark-done" size={13} color="rgba(255, 255, 255, 0.8)" />;
      case 'read':
        return <Ionicons name="checkmark-done" size={13} color="#5CC8D8" />;
      case 'failed':
        return (
          <TouchableOpacity
            onPress={() => onRetry?.(message)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Retry sending"
            accessibilityRole="button"
          >
            <Ionicons name="alert-circle" size={14} color="#EF4444" />
          </TouchableOpacity>
        );
      default:
        return null;
    }
  };

  const actionOptions: BottomSheetOption[] = [];
  // Swipe right or the menu: reply to this message.
  const canReply = !!onReply && !isCallLog && canReplyTo(message);

  if (canReply) {
    actionOptions.push({
      label: 'Reply',
      icon: 'arrow-undo-outline',
      onPress: () => {
        setIsActionSheetOpen(false);
        onReply!(message);
      },
    });
  }

  if (!!message.text && !isDeleted && !isCallLog) {
    actionOptions.push({
      label: 'Copy text',
      icon: 'copy-outline',
      onPress: async () => {
        setIsActionSheetOpen(false);
        try {
          await Clipboard.setStringAsync(message.text || '');
        } catch (err) {
          console.warn('Failed to copy text:', err);
        }
      },
    });
  }

  if (isCurrentUser && !!message.text && message.messageType !== 'image' && !isDeleted && !isCallLog) {
    actionOptions.push({
      label: 'Edit message',
      icon: 'pencil-outline',
      onPress: () => {
        setIsActionSheetOpen(false);
        onEdit?.(message);
      },
    });
  }

  const handleDeletePress = () => {
    setIsActionSheetOpen(false);
    setTimeout(() => {
      setIsDeleteModalOpen(true);
    }, 120);
  };

  if (!isDeleted) {
    actionOptions.push({
      label: 'Delete message',
      icon: 'trash-outline',
      destructive: true,
      onPress: handleDeletePress,
    });
  }

  // Reactions: one per person. Grouped by emoji for the pill under the bubble (most used first).
  const myReaction = message.reactions?.[last10(currentUserId)];
  const reactionGroups = React.useMemo(() => {
    const counts = new Map<string, number>();
    Object.values(message.reactions || {}).forEach((emoji) => {
      if (emoji) counts.set(emoji, (counts.get(emoji) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [message.reactions]);
  const reactionTotal = reactionGroups.reduce((sum, [, count]) => sum + count, 0);
  const canReact =
    !!onReact && !isDeleted && !isCallLog && message.status !== 'sending' && message.status !== 'failed' &&
    !message.id.startsWith('local-') && !message.id.startsWith('temp-');

  const bubbleRadiusStyle = [
    isCurrentUser ? styles.gradientBubble : styles.incomingBubble,
    isLastInGroup && (isCurrentUser ? styles.tailOutgoing : styles.tailIncoming),
    isFocusedMatch && {
      borderWidth: 2,
      borderColor: '#F59E0B',
    },
  ];

  // Quote of the message this one replies to (tap it to see the original).
  const quote = message.replyTo && !isDeleted && !isCallLog ? message.replyTo : null;
  const renderQuote = () => {
    if (!quote) return null;
    const { icon, text } = describeReply(quote);
    const fromMe =
      quote.senderId === currentUserId ||
      (last10(quote.senderId).length >= 10 && last10(quote.senderId) === last10(currentUserId));
    const name = fromMe ? 'You' : partnerName || 'Them';
    const accent = isCurrentUser ? '#FFFFFF' : theme.colors.primary;
    const muted = isCurrentUser ? 'rgba(255, 255, 255, 0.85)' : theme.colors.textSecondary;
    return (
      <TouchableOpacity
        style={[styles.replyQuote, isCurrentUser ? styles.replyQuoteOutgoing : styles.replyQuoteIncoming]}
        onPress={onPressQuote ? () => onPressQuote(quote.id) : undefined}
        disabled={!onPressQuote}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`Reply to ${name}: ${text}. Tap to see the message`}
      >
        <View style={[styles.replyQuoteBar, { backgroundColor: accent }]} />
        <View style={styles.replyQuoteBody}>
          <Text style={[styles.replyQuoteName, { color: accent }]} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.replyQuoteRow}>
            {icon && <Ionicons name={icon as any} size={13} color={muted} />}
            <Text style={[styles.replyQuoteText, { color: muted }]} numberOfLines={2}>
              {text}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const content = (
    <View style={bubbleRadiusStyle}>
      {callLog ? (
        <CallLogBubble
          info={callLog}
          isOutgoing={isCurrentUser}
          time={formatMessageTime(message.timestamp)}
          onCallBack={onCallBack}
        />
      ) : isCallLog && !isDeleted ? (
        // Unreadable call data: never show the raw JSON.
        <View style={styles.bubbleContent}>
          <Text style={[styles.messageText, isCurrentUser ? styles.messageTextOutgoing : styles.messageTextIncoming]}>
            📞 Call
          </Text>
        </View>
      ) : isDeleted ? (
        <View style={styles.bubbleContent}>
          <View style={styles.deletedContainer}>
            <Ionicons
              name="ban-outline"
              size={15}
              color={isCurrentUser ? 'rgba(255, 255, 255, 0.75)' : theme.colors.textMuted}
            />
            <Text
              style={[
                styles.deletedText,
                { color: isCurrentUser ? 'rgba(255, 255, 255, 0.85)' : theme.colors.textMuted },
              ]}
            >
              This message was deleted
            </Text>
          </View>
        </View>
      ) : (
        <>
          {renderQuote()}
          {/* Edge-to-edge Image Attachment */}
          {isImage && !!message.attachmentUrl && media.pending && renderEncryptedPlaceholder('image')}
          {isImage && !!message.attachmentUrl && !media.pending && (
            <TouchableOpacity
              style={styles.imageBox}
              onPress={() =>
                canOpenInGallery ? onOpenMedia!(message) : setIsImageViewerOpen(true)
              }
              activeOpacity={0.9}
            >
              {showImageError ? (
                <View style={[styles.imageBox, { alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="image-outline" size={38} color={theme.colors.textMuted} />
                  <Text style={[styles.docMeta, { marginTop: 6, color: theme.colors.textMuted }]}>
                    Tap to view image
                  </Text>
                </View>
              ) : (
                <>
                  {/* expo-image: cached, and with a stable recyclingKey the local preview stays on
                      screen while the uploaded URL loads (no blank flash after sending). */}
                  <Image
                    source={imageSource}
                    style={styles.image}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={message.clientMessageId || message.id}
                    transition={120}
                    onError={handleImageError}
                  />

                  {/* Sending Spinner */}
                  {message.status === 'sending' && (
                    <View style={styles.imageLoadingOverlay}>
                      <View style={styles.imageSendingPill}>
                        <ActivityIndicator size="small" color="#FFFFFF" />
                        <Text style={styles.imageSendingText}>
                          {message.uploadProgress !== undefined && message.uploadProgress < 100
                            ? `${message.uploadProgress}%`
                            : 'Sending...'}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Overlay Time & Status pill if no caption text */}
                  {!message.text && (
                    <View style={styles.imageOverlayPill}>
                      <Text style={styles.imageOverlayTimestamp}>
                        {formatMessageTime(message.timestamp)}
                      </Text>
                      {isCurrentUser && <View style={styles.statusContainer}>{renderStatusIcon()}</View>}
                    </View>
                  )}
                </>
              )}
            </TouchableOpacity>
          )}

          {/* Video Attachment Card */}
          {isVideo && !!message.attachmentUrl && media.pending && (
            <View style={{ padding: 4 }}>{renderEncryptedPlaceholder('video')}</View>
          )}
          {isVideo && !!message.attachmentUrl && !media.pending && (
            <View style={{ padding: 4 }}>
              <VideoMessagePlayer
                sourceUrl={mediaSource!}
                uploadProgress={message.uploadProgress}
                attachmentName={message.attachmentName}
                attachmentSize={message.attachmentSize}
                status={message.status}
                onPress={canOpenInGallery ? () => onOpenMedia!(message) : undefined}
              />
              {!message.text && (
                <View style={styles.imageOverlayPill}>
                  <Text style={styles.imageOverlayTimestamp}>
                    {formatMessageTime(message.timestamp)}
                  </Text>
                  {isCurrentUser && <View style={styles.statusContainer}>{renderStatusIcon()}</View>}
                </View>
              )}
            </View>
          )}

          {/* Audio / Voice Note Card */}
          {isAudio && !!message.attachmentUrl && media.pending && renderEncryptedPlaceholder('audio')}
          {isAudio && !!message.attachmentUrl && !media.pending && (
            <AudioMessagePlayer
              sourceUrl={mediaSource!}
              isCurrentUser={isCurrentUser}
              attachmentName={message.attachmentName}
              attachmentSize={message.attachmentSize}
            />
          )}

          {/* Document / PDF Attachment Card */}
          {isDoc && (
            <View style={{ padding: 6 }}>
              <TouchableOpacity
                style={styles.docCard}
                onPress={handleOpenMedia}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.docIconBox,
                    {
                      backgroundColor:
                        message.messageType === 'pdf' || (message.attachmentName || '').toLowerCase().endsWith('.pdf')
                          ? '#EF4444'
                          : '#6B7AF5',
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      message.messageType === 'pdf' || (message.attachmentName || '').toLowerCase().endsWith('.pdf')
                        ? 'document-text'
                        : 'attach'
                    }
                    size={22}
                    color="#FFFFFF"
                  />
                </View>
                <View style={styles.docInfo}>
                  <Text
                    style={[
                      styles.docName,
                      { color: isCurrentUser ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="middle"
                  >
                    {message.attachmentName || 'Document'}
                  </Text>
                  <Text
                    style={[
                      styles.docMeta,
                      { color: isCurrentUser ? 'rgba(255, 255, 255, 0.75)' : theme.colors.textSecondary },
                    ]}
                  >
                    {(message.attachmentName || '').toLowerCase().endsWith('.pdf') || message.messageType === 'pdf'
                      ? 'PDF • '
                      : ''}
                    {formatFileSize(message.attachmentSize)}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}

          {/* Message Text / Caption */}
          {!!message.text && (
            <View style={[styles.bubbleContent, (isImage || isDoc || isVideo || isAudio) && styles.captionText]}>
              {(() => {
                const locMatch = message.text.match(MAPS_LINK_REGEX);
                if (locMatch) {
                  return <LocationCard url={locMatch[0]} isOutgoing={isCurrentUser} />;
                }
                return (
                  <Text
                    style={[
                      styles.messageText,
                      isCurrentUser ? styles.messageTextOutgoing : styles.messageTextIncoming,
                    ]}
                  >
                    {(() => {
                      if (!searchQuery || !searchQuery.trim() || !message.text) {
                        return message.text;
                      }
                      const clean = searchQuery.trim();
                      const regex = new RegExp(`(${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
                      const parts = message.text.split(regex);
                      if (parts.length <= 1) return message.text;
                      return parts.map((part, idx) => {
                        if (part.toLowerCase() === clean.toLowerCase()) {
                          return (
                            <Text
                              key={idx}
                              style={{
                                backgroundColor: theme.isDark ? 'rgba(251, 191, 36, 0.35)' : '#E2E6FC',
                                color: theme.isDark ? '#FFFFFF' : '#1E40AF',
                                borderRadius: 4,
                                fontWeight: '700',
                              }}
                            >
                              {part}
                            </Text>
                          );
                        }
                        return part;
                      });
                    })()}
                  </Text>
                );
              })()}

              {/* Timestamp & Status Footer */}
              <View style={styles.footer}>
                {message.isEdited && (
                  <Text
                    style={[
                      styles.timestampText,
                      isCurrentUser ? styles.timestampOutgoing : styles.timestampIncoming,
                      { fontStyle: 'italic', marginRight: 2 },
                    ]}
                  >
                    edited •
                  </Text>
                )}
                <Text
                  style={[
                    styles.timestampText,
                    isCurrentUser ? styles.timestampOutgoing : styles.timestampIncoming,
                  ]}
                >
                  {formatMessageTime(message.timestamp)}
                </Text>

                {isCurrentUser && <View style={styles.statusContainer}>{renderStatusIcon()}</View>}
              </View>
            </View>
          )}

          {/* Footer for standalone doc or audio without text */}
          {!message.text && (isDoc || isAudio) && (
            <View style={[styles.footer, { paddingHorizontal: 10, paddingBottom: 6 }]}>
              <Text
                style={[
                  styles.timestampText,
                  isCurrentUser ? styles.timestampOutgoing : styles.timestampIncoming,
                ]}
              >
                {formatMessageTime(message.timestamp)}
              </Text>
              {isCurrentUser && <View style={styles.statusContainer}>{renderStatusIcon()}</View>}
            </View>
          )}
        </>
      )}
    </View>
  );

  return (
    <>
      <SwipeToReply
        enabled={canReply}
        onReply={() => onReply?.(message)}
        iconColor={theme.colors.primary}
      >
      <TouchableOpacity
        activeOpacity={0.92}
        onLongPress={handleLongPress}
        delayLongPress={280}
        style={[
          styles.row,
          !isFirstInGroup && styles.rowGrouped,
          isCurrentUser ? styles.rowOutgoing : styles.rowIncoming,
        ]}
      >
        <View style={styles.bubbleWrapper}>
          {isCurrentUser ? (
            <LinearGradient
              colors={theme.colors.sentBubbleGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={bubbleRadiusStyle}
            >
              {content}
            </LinearGradient>
          ) : (
            content
          )}
          {reactionTotal > 0 && !isDeleted && (
            <TouchableOpacity
              style={[styles.reactionPill, isCurrentUser ? styles.reactionPillOutgoing : styles.reactionPillIncoming]}
              onPress={canReact ? handleLongPress : undefined}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Reactions: ${reactionGroups.map(([e, c]) => `${e} ${c}`).join(', ')}`}
            >
              {reactionGroups.slice(0, 3).map(([emoji]) => (
                <Text key={emoji} style={styles.reactionPillEmoji}>
                  {emoji}
                </Text>
              ))}
              {reactionTotal > 1 && <Text style={styles.reactionPillCount}>{reactionTotal}</Text>}
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
      </SwipeToReply>

      {/* Full-Screen Image Viewer Modal */}
      {isImage && !!message.attachmentUrl && !!mediaSource && (
        <ImageViewerModal
          visible={isImageViewerOpen}
          imageUrl={getAttachmentUrl(mediaSource)}
          title={message.attachmentName || 'Photo'}
          timestamp={formatMessageTime(message.timestamp)}
          onClose={() => setIsImageViewerOpen(false)}
        />
      )}

      {/* Message Options Bottom Sheet (BottomSheet renders nothing while hidden, so mount it only
          when open instead of allocating its animation state in every bubble) */}
      {isActionSheetOpen && (
      <BottomSheet
        visible={isActionSheetOpen}
        onClose={() => setIsActionSheetOpen(false)}
        options={actionOptions}
      >
        {/* Quick Emoji Reaction Row (your current reaction is highlighted; tap it again to remove) */}
        {canReact && (
          <View style={styles.reactionRow}>
            {QUICK_REACTIONS.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                style={[styles.reactionButton, myReaction === emoji && styles.reactionButtonSelected]}
                onPress={() => {
                  setIsActionSheetOpen(false);
                  haptics.light();
                  onReact?.(message, emoji);
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={myReaction === emoji ? `Remove ${emoji} reaction` : `React with ${emoji}`}
              >
                <Text style={styles.reactionEmoji}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </BottomSheet>
      )}

      {/* WhatsApp-style Aligned Delete Message Dialog */}
      <DeleteMessageModal
        visible={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        canDeleteForEveryone={isCurrentUser && !isCallLog}
        onDeleteForEveryone={() => onDelete?.(message, 'FOR_EVERYONE')}
        onDeleteForMe={() => onDelete?.(message, 'FOR_ME')}
      />
    </>
  );
};

/**
 * Memoized: a bubble re-renders only when its own props change (message object, grouping flags,
 * search state or handlers). The message list keeps unchanged message objects and handlers
 * referentially stable, so a new/updated message re-renders one bubble instead of every bubble.
 */
export const MessageBubble = React.memo(MessageBubbleComponent);
MessageBubble.displayName = 'MessageBubble';
