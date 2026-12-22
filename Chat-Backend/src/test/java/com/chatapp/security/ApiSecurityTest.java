package com.chatapp.security;

import com.chatapp.call.controller.CallingController;
import com.chatapp.call.service.CallService;
import com.chatapp.chat.controller.ChatMuteController;
import com.chatapp.chat.controller.GroupController;
import com.chatapp.chat.service.ChatMuteService;
import com.chatapp.chat.service.GroupService;
import com.chatapp.security.config.SecurityConfig;
import com.chatapp.security.jwt.controller.JwtController;
import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.user.controller.UserController;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Security regression tests for the HTTP API:
 * - a missing or expired token must answer 401 (clients refresh their token on 401; Spring's
 *   default 403 left the app failing until the user signed in again);
 * - call, mute and other user-scoped endpoints must not be callable anonymously;
 * - the signed-in user always wins over a client-supplied ?userId= (no acting as someone else).
 */
@WebMvcTest(controllers = {ChatMuteController.class, CallingController.class, GroupController.class,
        UserController.class, JwtController.class, com.chatapp.admin.controller.AdminController.class,
        com.chatapp.notification.controller.NotificationController.class})
@Import(SecurityConfig.class)
class ApiSecurityTest {

    private static final String VALID = "valid-token";
    private static final String EXPIRED = "expired-token";
    private static final String REFRESH = "refresh-token";
    private static final String ME = "9000000001";
    private static final String SOMEONE_ELSE = "9000000002";

    @Autowired
    private MockMvc mvc;

    @MockBean
    private JwtService jwtService;
    @MockBean
    private ChatMuteService chatMuteService;
    @MockBean
    private CallService callService;
    @MockBean
    private GroupService groupService;
    @MockBean
    private UserService userService;
    @MockBean
    private com.chatapp.user.repository.UserRepository userRepository;
    @MockBean
    private com.chatapp.chat.e2ee.GroupKeyService groupKeyService;
    @MockBean
    private com.chatapp.admin.service.AdminService adminService;
    @MockBean
    private com.chatapp.admin.security.AdminCredentialStore adminCredentialStore;
    @MockBean
    private com.chatapp.notification.service.PushNotificationService pushNotificationService;

    @BeforeEach
    void tokens() {
        when(jwtService.getNumberFromAccessToken(anyString())).thenReturn(Optional.empty());
        when(jwtService.getNumberFromAccessToken(VALID)).thenReturn(Optional.of(ME));
        when(chatMuteService.getActiveMutes(anyString())).thenReturn(List.of());
        when(groupService.getUserGroups(anyString())).thenReturn(List.of());
    }

    @Test
    void missingTokenIsUnauthorizedNotForbidden() throws Exception {
        mvc.perform(get("/groups")).andExpect(status().isUnauthorized());
    }

    @Test
    void expiredTokenIsUnauthorizedSoTheClientRefreshes() throws Exception {
        mvc.perform(get("/groups").header("Authorization", "Bearer " + EXPIRED))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void muteEndpointsRequireAuthentication() throws Exception {
        mvc.perform(get("/api/chats/mutes").param("userId", SOMEONE_ELSE))
                .andExpect(status().isUnauthorized());
        verify(chatMuteService, never()).getActiveMutes(anyString());
    }

    @Test
    void muteEndpointsUseTheSignedInUser() throws Exception {
        mvc.perform(get("/api/chats/mutes").header("Authorization", "Bearer " + VALID))
                .andExpect(status().isOk());
        verify(chatMuteService).getActiveMutes(ME);
    }

    @Test
    void callActionsCannotBeTriggeredAnonymouslyWithAUserIdParameter() throws Exception {
        mvc.perform(post("/api/calls/some-call/accept").param("userId", SOMEONE_ELSE))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/calls/some-call/end").param("userId", SOMEONE_ELSE))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/calls/some-call")).andExpect(status().isUnauthorized());
        verify(callService, never()).acceptCall(anyString(), anyString());
        verify(callService, never()).endCall(anyString(), anyString());
    }

    @Test
    void userIdParameterCannotImpersonateAnotherUser() throws Exception {
        mvc.perform(get("/groups")
                        .param("userId", SOMEONE_ELSE)
                        .header("Authorization", "Bearer " + VALID))
                .andExpect(status().isOk());
        verify(groupService).getUserGroups(ME);
        verify(groupService, never()).getUserGroups(SOMEONE_ELSE);
    }

    @Test
    void publicEndpointsStayPublic() throws Exception {
        // OTP login must keep working without a token (any non-401 answer proves it passed security).
        mvc.perform(post("/otp/send").contentType("application/json").content("{}"))
                .andExpect(result -> {
                    if (result.getResponse().getStatus() == 401) {
                        throw new AssertionError("/otp/** must not require authentication");
                    }
                });
        verify(jwtService, never()).getNumberFromAccessToken(any());
    }

    @Test
    void refreshTokenIsNotAcceptedAsAnAccessToken() throws Exception {
        mvc.perform(get("/groups").header("Authorization", "Bearer " + REFRESH))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void fcmTokenCannotBeSetForAnotherUser() throws Exception {
        String body = "{\"number\":\"" + SOMEONE_ELSE + "\",\"fcmToken\":\"device-token\"}";
        mvc.perform(post("/user/fcm-token").contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/user/fcm-token").contentType("application/json").content(body)
                        .header("Authorization", "Bearer " + VALID))
                .andExpect(status().isOk());
        verify(userService).updateFcmToken(ME, "device-token");
        verify(userService, never()).updateFcmToken(eq(SOMEONE_ELSE), anyString());
    }

    @Test
    void publicKeyCannotBeReplacedForAnotherUser() throws Exception {
        String body = "{\"number\":\"" + SOMEONE_ELSE + "\",\"publicKey\":\"attacker-key\"}";
        mvc.perform(post("/user/public-key").contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/user/public-key/" + SOMEONE_ELSE)).andExpect(status().isUnauthorized());
        mvc.perform(post("/user/public-key").contentType("application/json").content(body)
                        .header("Authorization", "Bearer " + VALID))
                .andExpect(status().isOk());
        verify(userService).updatePublicKey(ME, "attacker-key");
        verify(userService, never()).updatePublicKey(eq(SOMEONE_ELSE), anyString());
    }

    @Test
    void profileOfAnotherUserCannotBeUpdated() throws Exception {
        mvc.perform(put("/user/update/" + SOMEONE_ELSE).contentType("application/json").content("{\"name\":\"x\"}")
                        .header("Authorization", "Bearer " + VALID))
                .andExpect(status().isForbidden());
        verify(userService, never()).updateUser(anyString(), any(UserDto.class));
    }

    @Test
    void refreshReturnsANewPairAndRejectsAnInvalidToken() throws Exception {
        when(jwtService.rotateRefreshToken(REFRESH)).thenReturn(Optional.of(JwtResponseDto.builder()
                .accessToken("new-access").refreshToken("new-refresh").tokenType("Bearer").number(ME).build()));
        when(jwtService.rotateRefreshToken("used-or-bad")).thenReturn(Optional.empty());

        mvc.perform(post("/jwt/refresh").contentType("application/json").content("{\"refreshToken\":\"" + REFRESH + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("new-access"))
                .andExpect(jsonPath("$.refreshToken").value("new-refresh"));
        mvc.perform(post("/jwt/refresh").contentType("application/json").content("{\"refreshToken\":\"used-or-bad\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesTheRefreshToken() throws Exception {
        mvc.perform(post("/jwt/logout").contentType("application/json").content("{\"refreshToken\":\"" + REFRESH + "\"}"))
                .andExpect(status().isNoContent());
        verify(jwtService).revokeRefreshToken(REFRESH);
    }

    @Test
    void profileLookupNeedsAToken() throws Exception {
        // Public, it let anyone check which numbers are registered and read their names and photos.
        mvc.perform(get("/user/retrive/" + SOMEONE_ELSE)).andExpect(status().isUnauthorized());
        verify(userService, never()).getUserByNumber(anyString());
    }

    private void adminToken(String token, String email, java.time.Instant issuedAt, boolean current) {
        when(jwtService.getNumberFromAccessToken(token)).thenReturn(Optional.of(email));
        when(jwtService.getAdminTokenIssuedAt(token)).thenReturn(Optional.of(issuedAt));
        when(adminCredentialStore.isSessionCurrent(email, issuedAt)).thenReturn(current);
    }

    @Test
    void appUserTokenCannotUseAdminEndpoints() throws Exception {
        // A normal signed-in user used to be able to push a broadcast to every user.
        mvc.perform(post("/api/admin/notifications").contentType("application/json")
                        .header("Authorization", "Bearer " + VALID)
                        .content("{\"title\":\"Free money\",\"body\":\"tap here\"}"))
                .andExpect(status().isForbidden());
        verify(pushNotificationService, never()).sendBroadcastNotification(any());
    }

    @Test
    void adminTokenCanUseAdminEndpoints() throws Exception {
        adminToken("admin-token", "me@example.com", java.time.Instant.now(), true);
        mvc.perform(get("/api/admin/notifications").header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk());
    }

    @Test
    void adminTokenFromBeforeAPasswordChangeIsRefused() throws Exception {
        adminToken("old-admin-token", "me@example.com", java.time.Instant.now().minusSeconds(3600), false);
        mvc.perform(get("/api/admin/notifications").header("Authorization", "Bearer old-admin-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void changePasswordNeedsAnAdminSession() throws Exception {
        mvc.perform(post("/api/admin/auth/change-password").contentType("application/json")
                        .content("{\"currentPassword\":\"x\",\"newPassword\":\"takeover123\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/admin/auth/change-password").contentType("application/json")
                        .header("Authorization", "Bearer " + VALID)
                        .content("{\"currentPassword\":\"x\",\"newPassword\":\"takeover123\"}"))
                .andExpect(status().isForbidden());
        verify(adminService, never()).changePassword(any(), any(), any());

        adminToken("admin-token", "me@example.com", java.time.Instant.now(), true);
        mvc.perform(post("/api/admin/auth/change-password").contentType("application/json")
                        .header("Authorization", "Bearer admin-token")
                        .content("{\"currentPassword\":\"old-pass-1\",\"newPassword\":\"new-pass-12\",\"confirmPassword\":\"new-pass-12\"}"))
                .andExpect(status().isOk());
        verify(adminService).changePassword("me@example.com", "old-pass-1", "new-pass-12");
    }

    @Test
    void passwordResetIsPublicButNeedsTheEmailedCode() throws Exception {
        when(adminService.resetPasswordWithCode(eq("admin@example.com"), eq("123456"), eq("new-pass-12"), anyString()))
                .thenReturn("ok");
        mvc.perform(post("/api/admin/auth/reset-password").contentType("application/json")
                        .content("{\"email\":\"admin@example.com\",\"code\":\"123456\",\"newPassword\":\"new-pass-12\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/admin/auth/forgot-password").contentType("application/json")
                        .content("{\"email\":\"admin@example.com\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void removedUserDumpEndpointsAreGone() throws Exception {
        mvc.perform(get("/user/all").header("Authorization", "Bearer " + VALID))
                .andExpect(result -> {
                    if (result.getResponse().getStatus() == 200) {
                        throw new AssertionError("/user/all must no longer list users");
                    }
                });
    }
}
