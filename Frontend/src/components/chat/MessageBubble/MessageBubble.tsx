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
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet, BottomSheetOption } from '@/components/common';
import { formatFileSize, getAttachmentUrl } from '@/services/media/mediaService';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { formatMessageTime } from '@/utils/dateUtils';
import { haptics } from '@/utils/haptics';
import { ImageViewerModal } from '../ImageViewerModal/ImageViewerModal';
import { AudioMessagePlayer } from '../AudioMessagePlayer';
import { VideoMessagePlayer } from '../VideoMessagePlayer';
import { DeleteMessageModal } from '../DeleteMessageModal/DeleteMessageModal';
import { useDecryptedMedia } from '@/hooks/useDecryptedMedia';
import { createStyles } from './MessageBubble.styles';

/** Encrypted videos up to this size download automatically; larger ones on tap. */
const AUTO_DOWNLOAD_VIDEO_BYTES = 16 * 1024 * 1024;

export interface MessageBubbleProps {
  message: Message;
  isCurrentUser: boolean;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  onRetry?: (message: Message) => void;
  onEdit?: (message: Message) => void;
  onDelete?: (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE') => void;
  onReply?: (message: Message) => void;
  searchQuery?: string;
  isFocusedMatch?: boolean;
}

const MessageBubbleComponent: React.FC<MessageBubbleProps> = ({
  message,
  isCurrentUser,
  isFirstInGroup = true,
  isLastInGroup = true,
  onRetry,
  onEdit,
  onDelete,
  searchQuery,
  isFocusedMatch = false,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [imageError, setImageError] = useState(false);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Reset only when the attachment itself changes. (Previously also on message.id, which flips
  // from the local id to the server id after sending and re-showed the loading state.)
  React.useEffect(() => {
    setImageError(false);
  }, [message.attachmentUrl]);

  const isDeleted = !!message.isDeleted || message.status === 'deleted';

  const isVideo =
    message.messageType === 'video' ||
    (!!message.attachmentUrl && /\.(mp4|mov|mkv|webm|3gp|m4v|avi)$/i.test(message.attachmentUrl)) ||
    (!!message.attachmentName && /\.(mp4|mov|mkv|webm|3gp|m4v|avi)$/i.test(message.attachmentName));

  const isAudio =
    !isVideo &&
    (message.messageType === 'audio' ||
      (!!message.attachmentUrl && /\.(mp3|m4a|wav|aac|ogg|opus|flac)$/i.test(message.attachmentUrl)) ||
      (!!message.attachmentName && /\.(mp3|m4a|wav|aac|ogg|opus|flac)$/i.test(message.attachmentName)));

  const isImage =
    !isVideo &&
    !isAudio &&
    (message.messageType === 'image' ||
      (!!message.attachmentUrl && /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i.test(message.attachmentUrl)) ||
      (!!message.attachmentName && /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i.test(message.attachmentName)));

  const isDoc =
    !isVideo &&
    !isAudio &&
    !isImage &&
    (message.messageType === 'pdf' ||
      message.messageType === 'document' ||
      !!message.attachmentUrl);

  // End-to-end encrypted media is downloaded and decrypted once, then served from the disk cache.
  // Photos and voice notes load automatically; videos only up to AUTO_DOWNLOAD_VIDEO_BYTES.
  const autoLoadMedia =
    !isDeleted &&
    (isImage || isAudio || (isVideo && (message.attachmentSize ?? 0) <= AUTO_DOWNLOAD_VIDEO_BYTES));
  const media = useDecryptedMedia(message, autoLoadMedia);
  // The sender's own attachments render from the device file: no download after sending.
  const mediaSource = media.uri;
  const imageSource = React.useMemo(
    () => (mediaSource ? { uri: getAttachmentUrl(mediaSource) } : null),
    [mediaSource]
  );

  const renderEncryptedPlaceholder = (kind: 'image' | 'video' | 'audio') => {
    const label = media.failed
      ? 'Could not load. Tap to retry'
      : media.loading
        ? 'Decrypting…'
        : kind === 'video'
          ? `Tap to download${message.attachmentSize ? ` · ${formatFileSize(message.attachmentSize)}` : ''}`
          : 'Tap to load';
    const icon = media.failed ? 'refresh' : kind === 'video' ? 'download-outline' : kind === 'audio' ? 'mic-outline' : 'image-outline';
    const mutedColor = isCurrentUser ? 'rgba(255, 255, 255, 0.85)' : theme.colors.textMuted;
    return (
      <TouchableOpacity
        style={kind === 'audio' ? [styles.docCard, { margin: 6 }] : [styles.imageBox, styles.encryptedPlaceholder]}
        onPress={media.loading ? undefined : media.load}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {media.loading ? (
          <ActivityIndicator size="small" color={kind === 'audio' ? mutedColor : '#FFFFFF'} />
        ) : (
          <Ionicons name={icon} size={kind === 'audio' ? 22 : 34} color={kind === 'audio' ? mutedColor : theme.colors.textMuted} />
        )}
        <Text style={[styles.docMeta, { marginTop: kind === 'audio' ? 0 : 8, marginLeft: kind === 'audio' ? 10 : 0, color: mutedColor }]}>
          {label}
        </Text>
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
        return <ActivityIndicator size={10} color="rgba(255, 255, 255, 0.85)" />;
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

  if (!!message.text && !isDeleted) {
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

  if (isCurrentUser && !!message.text && message.messageType !== 'image' && !isDeleted) {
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

  const bubbleRadiusStyle = [
    isCurrentUser ? styles.gradientBubble : styles.incomingBubble,
    isLastInGroup && (isCurrentUser ? styles.tailOutgoing : styles.tailIncoming),
    isFocusedMatch && {
      borderWidth: 2,
      borderColor: '#F59E0B',
    },
  ];

  const content = (
    <View style={bubbleRadiusStyle}>
      {isDeleted ? (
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
          {/* Edge-to-edge Image Attachment */}
          {isImage && !!message.attachmentUrl && media.pending && renderEncryptedPlaceholder('image')}
          {isImage && !!message.attachmentUrl && !media.pending && (
            <TouchableOpacity
              style={styles.imageBox}
              onPress={() => setIsImageViewerOpen(true)}
              activeOpacity={0.9}
            >
              {imageError ? (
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
                    onError={() => setImageError(true)}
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
                const locMatch = message.text.match(/https:\/\/(?:maps\.google\.com\/\?q=[^\s]+|www\.google\.com\/maps[^\s]*)/i);
                if (locMatch) {
                  const mapUrl = locMatch[0];
                  return (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(mapUrl).catch(() => {})}
                      activeOpacity={0.8}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
                    >
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: isCurrentUser ? 'rgba(255,255,255,0.2)' : '#EAF1FF',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons
                          name="location"
                          size={19}
                          color={isCurrentUser ? '#FFFFFF' : '#4F5FE6'}
                        />
                      </View>
                      <View style={{ flexShrink: 1 }}>
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: '600',
                            color: isCurrentUser ? '#FFFFFF' : '#1F2440',
                          }}
                        >
                          Shared Location
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            color: isCurrentUser ? 'rgba(255,255,255,0.85)' : '#646B8C',
                            marginTop: 2,
                          }}
                        >
                          Tap to open in Maps
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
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
        </View>
      </TouchableOpacity>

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
        {/* Quick Emoji Reaction Row */}
        <View style={styles.reactionRow}>
          {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
            <TouchableOpacity
              key={emoji}
              style={styles.reactionButton}
              onPress={() => {
                setIsActionSheetOpen(false);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.reactionEmoji}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </BottomSheet>
      )}

      {/* WhatsApp-style Aligned Delete Message Dialog */}
      <DeleteMessageModal
        visible={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        canDeleteForEveryone={isCurrentUser}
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
