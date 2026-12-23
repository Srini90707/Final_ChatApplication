package com.chatapp.media.storage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AvatarStorageServiceTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F'};

    private StorageService storage;
    private AvatarStorageService avatars;

    @BeforeEach
    void setUp() {
        storage = mock(StorageService.class);
        avatars = new AvatarStorageService(storage);
    }

    @Test
    void base64PhotoIsStoredAndOnlyItsUrlReturned() throws Exception {
        String url = avatars.applyChange(Base64.getEncoder().encodeToString(JPEG), null);

        assertTrue(url.matches("/avatars/[0-9a-f-]{36}\\.jpg"), url);
        verify(storage).put(eq("avatars/" + url.substring("/avatars/".length())), eq(JPEG), eq("image/jpeg"));
    }

    @Test
    void dataUriIsAccepted() throws Exception {
        String url = avatars.applyChange("data:image/jpeg;base64," + Base64.getEncoder().encodeToString(JPEG), null);
        assertTrue(url.startsWith("/avatars/"));
    }

    @Test
    void replacingAPhotoDeletesTheOldFile() throws Exception {
        String url = avatars.applyChange(Base64.getEncoder().encodeToString(JPEG), "/avatars/old.jpg");

        assertNotEquals("/avatars/old.jpg", url);
        verify(storage).delete("avatars/old.jpg");
    }

    @Test
    void emptyStringRemovesThePhoto() {
        assertNull(avatars.applyChange("", "/avatars/old.jpg"));
        verify(storage).delete("avatars/old.jpg");
    }

    @Test
    void nullOrEchoedUrlLeavesThePhotoUnchanged() throws Exception {
        assertEquals("/avatars/a.jpg", avatars.applyChange(null, "/avatars/a.jpg"));
        assertEquals("/avatars/a.jpg", avatars.applyChange("/avatars/a.jpg", "/avatars/a.jpg"));
        verify(storage, never()).put(anyString(), any(byte[].class), anyString());
        verify(storage, never()).delete(anyString());
    }

    @Test
    void nonImageDataIsRejected() {
        String text = Base64.getEncoder().encodeToString("<html>not an image</html>".getBytes());
        assertThrows(ResponseStatusException.class, () -> avatars.applyChange(text, null));
    }

    @Test
    void unsafeFileNamesAreRejected() {
        assertFalse(MediaPaths.isSafeFileName("../secret"));
        assertFalse(MediaPaths.isSafeFileName("a/b.jpg"));
        assertTrue(MediaPaths.isSafeFileName("3f2a-11.jpg"));
        assertNull(MediaPaths.avatarKeyFromUrl("/avatars/../x"));
    }
}
