package com.chatapp.user.service.impl;

import com.chatapp.chat.e2ee.GroupKeyService;
import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.security.otp.exception.OtpException;
import com.chatapp.security.otp.service.OtpService;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.mapper.UserMapper;
import com.chatapp.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Login and register hand out tokens only after the number was verified by SMS code. */
class SignInRequiresOtpTest {

    private static final String PHONE = "+919876543210";

    private UserRepository users;
    private JwtService jwt;
    private OtpService otp;
    private UserServiceImpl service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        jwt = mock(JwtService.class);
        otp = mock(OtpService.class);
        UserMapper mapper = mock(UserMapper.class);
        when(otp.canonicalNumber(anyString())).thenReturn(PHONE);
        when(mapper.toDto(any())).thenReturn(new UserDto());
        when(mapper.toEntity(any())).thenReturn(new User());
        when(users.save(any())).thenAnswer(i -> i.getArgument(0));
        when(jwt.createTokens(anyString())).thenReturn(new JwtResponseDto());
        service = new UserServiceImpl(users, mapper, jwt, mock(GroupKeyService.class), otp,
                mock(com.chatapp.media.storage.AvatarStorageService.class),
                mock(com.chatapp.user.service.UserNameCache.class));
    }

    private static UserDto request(String token) {
        return UserDto.builder().number("9876543210").name("Asha").verificationToken(token).build();
    }

    @Test
    void loginWithoutVerificationIsRefused() {
        doThrow(new OtpException(OtpException.Code.VERIFICATION_REQUIRED, "verify"))
                .when(otp).consumeVerification(PHONE, null);

        assertThrows(OtpException.class, () -> service.loginUser(request(null)));
        verify(jwt, never()).createTokens(anyString());
    }

    @Test
    void registerWithoutVerificationIsRefused() {
        doThrow(new OtpException(OtpException.Code.VERIFICATION_REQUIRED, "verify"))
                .when(otp).consumeVerification(PHONE, "stolen");

        assertThrows(OtpException.class, () -> service.registerUser(request("stolen")));
        verify(users, never()).save(any());
        verify(jwt, never()).createTokens(anyString());
    }

    @Test
    void verifiedLoginIssuesTokensForTheStoredAccount() {
        User stored = new User();
        stored.setNumber("9876543210"); // an account saved before numbers were canonicalised
        when(users.findByPhoneNormalized(PHONE)).thenReturn(Optional.of(stored));

        service.loginUser(request("good"));
        verify(otp).consumeVerification(PHONE, "good");
        verify(jwt).createTokens("9876543210");
    }

    @Test
    void verifiedRegisterStoresTheCanonicalNumber() {
        when(users.findByPhoneNormalized(PHONE)).thenReturn(Optional.empty());

        service.registerUser(request("good"));
        verify(otp).consumeVerification(PHONE, "good");
        verify(users).save(org.mockito.ArgumentMatchers.argThat(u -> PHONE.equals(u.getNumber())));
        verify(jwt).createTokens(PHONE);
        assertEquals(PHONE, otp.canonicalNumber("x"));
    }
}
