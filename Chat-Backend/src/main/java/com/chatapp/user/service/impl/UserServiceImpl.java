package com.chatapp.user.service.impl;

import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.user.dto.AuthResponseDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.exception.UserAlreadyExistsException;
import com.chatapp.user.exception.UserNotFoundException;
import com.chatapp.user.mapper.UserMapper;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final JwtService jwtService;
    private final com.chatapp.chat.e2ee.GroupKeyService groupKeyService;
    private final com.chatapp.security.otp.service.OtpService otpService;
    private final com.chatapp.media.storage.AvatarStorageService avatarStorage;
    private final com.chatapp.user.service.UserNameCache userNameCache;

    @Override
    public AuthResponseDto registerUser(UserDto userDto) {
        if (userDto.getNumber() == null || userDto.getNumber().trim().isEmpty()) {
            throw new IllegalArgumentException("User phone number cannot be null or empty");
        }

        // Tokens only for a number proven by SMS code. Consumed inside this transaction, so a
        // registration that fails below gives the verification back.
        String normalizedNumber = otpService.canonicalNumber(userDto.getNumber());
        otpService.consumeVerification(normalizedNumber, userDto.getVerificationToken());
        if (userRepository.findByPhoneNormalized(normalizedNumber).isPresent()) {
            throw new UserAlreadyExistsException("User already exists with number: " + normalizedNumber);
        }

        User user = userMapper.toEntity(userDto);
        user.setNumber(normalizedNumber);
        if (userDto.getFcmToken() != null && !userDto.getFcmToken().isBlank()) {
            user.setFcmToken(userDto.getFcmToken().trim());
        }
        if (userDto.getPublicKey() != null && !userDto.getPublicKey().isBlank()) {
            user.setPublicKey(userDto.getPublicKey().trim());
        }
        if (user.getFcmToken() != null) {
            userRepository.detachFcmTokenFromOtherUsers(user.getFcmToken(), normalizedNumber);
        }
        User savedUser = userRepository.save(user);

        UserDto userResponse = userMapper.toDto(savedUser);
        JwtResponseDto tokens = jwtService.createTokens(normalizedNumber);

        return AuthResponseDto.builder()
                .user(userResponse)
                .accessToken(tokens.getAccessToken())
                .refreshToken(tokens.getRefreshToken())
                .tokenType(tokens.getTokenType())
                .build();
    }

    @Override
    public AuthResponseDto loginUser(UserDto userDto) {
        if (userDto.getNumber() == null || userDto.getNumber().trim().isEmpty()) {
            throw new IllegalArgumentException("User phone number cannot be null or empty");
        }

        String normalizedNumber = otpService.canonicalNumber(userDto.getNumber());
        otpService.consumeVerification(normalizedNumber, userDto.getVerificationToken());
        // Format tolerant, so accounts stored before numbers were canonicalised still sign in.
        User user = userRepository.findByPhoneNormalized(normalizedNumber)
                .orElseThrow(() -> new UserNotFoundException("User not found with number: " + normalizedNumber));

        boolean updated = false;
        if (userDto.getFcmToken() != null && !userDto.getFcmToken().isBlank()) {
            user.setFcmToken(userDto.getFcmToken().trim());
            userRepository.detachFcmTokenFromOtherUsers(user.getFcmToken(), user.getNumber());
            updated = true;
        }
        if (userDto.getPublicKey() != null && !userDto.getPublicKey().isBlank()) {
            if (!userDto.getPublicKey().trim().equals(user.getPublicKey())) {
                groupKeyService.onMemberKeyChanged(user.getNumber());
            }
            user.setPublicKey(userDto.getPublicKey().trim());
            updated = true;
        }
        if (updated) {
            userRepository.save(user);
        }

        UserDto userResponse = userMapper.toDto(user);
        // The stored id, so the token subject (and WebSocket principal) names this exact account.
        JwtResponseDto tokens = jwtService.createTokens(user.getNumber());

        return AuthResponseDto.builder()
                .user(userResponse)
                .accessToken(tokens.getAccessToken())
                .refreshToken(tokens.getRefreshToken())
                .tokenType(tokens.getTokenType())
                .build();
    }

    @Override
    public UserDto updateUser(String number, UserDto userDto) {
        if (number == null || number.trim().isEmpty()) {
            throw new IllegalArgumentException("User phone number cannot be null or empty");
        }

        String normalizedNumber = number.trim();
        User existingUser = userRepository.findByNumber(normalizedNumber)
                .or(() -> userRepository.findByNumber("+" + normalizedNumber))
                .or(() -> userRepository.findByPhoneNormalized(normalizedNumber))
                .orElseThrow(() -> new UserNotFoundException("User not found with number: " + normalizedNumber));

        if (userDto.getName() != null && !userDto.getName().trim().isEmpty()) {
            existingUser.setName(userDto.getName().trim());
        }

        // The photo goes to storage (S3); only its URL is saved. "" removes it.
        if (userDto.getProfileImage() != null) {
            existingUser.setProfileImageUrl(
                    avatarStorage.applyChange(userDto.getProfileImage(), existingUser.getProfileImageUrl()));
        }

        if (userDto.getPublicKey() != null && !userDto.getPublicKey().trim().isEmpty()) {
            existingUser.setPublicKey(userDto.getPublicKey().trim());
        }

        User updatedUser = userRepository.save(existingUser);
        // Push titles show the cached name: drop it so the next push uses the new one.
        userNameCache.evict(updatedUser.getNumber());
        return userMapper.toDto(updatedUser);
    }

    @Override
    @Transactional(readOnly = true)
    public UserDto getUserByNumber(String number) {
        if (number == null || number.trim().isEmpty()) {
            throw new IllegalArgumentException("User phone number cannot be null or empty");
        }

        String normalizedNumber = number.trim();
        User user = userRepository.findByNumber(normalizedNumber)
                .or(() -> userRepository.findByNumber("+" + normalizedNumber))
                .or(() -> userRepository.findByPhoneNormalized(normalizedNumber))
                .orElseThrow(() -> new UserNotFoundException("User not found with number: " + normalizedNumber));
        return userMapper.toDto(user);
    }

    @Override
    public void updateFcmToken(String number, String token) {
        if (number == null || number.trim().isEmpty() || token == null || token.trim().isEmpty()) {
            return;
        }
        String cleanNumber = number.trim();
        java.util.Optional<User> userOpt = userRepository.findByPhoneNormalized(cleanNumber);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findByNumber(cleanNumber);
        }
        if (userOpt.isEmpty()) {
            String digits = cleanNumber.replaceAll("[^0-9]", "");
            if (digits.length() >= 10) {
                userOpt = userRepository.findByPhoneNormalized(digits.substring(digits.length() - 10));
            }
        }
        userOpt.ifPresent(user -> {
            String cleanToken = token.trim();
            userRepository.detachFcmTokenFromOtherUsers(cleanToken, user.getNumber());
            user.setFcmToken(cleanToken);
            userRepository.save(user);
        });
    }

    @Override
    public void updatePublicKey(String number, String publicKey) {
        if (number == null || number.trim().isEmpty() || publicKey == null || publicKey.trim().isEmpty()) {
            return;
        }
        String cleanNumber = number.trim();
        List<User> users = userRepository.findAllByPhoneNormalized(cleanNumber);
        if (users.isEmpty()) {
            userRepository.findByNumber(cleanNumber).ifPresent(users::add);
        }
        if (users.isEmpty()) {
            String digits = cleanNumber.replaceAll("[^0-9]", "");
            if (digits.length() >= 10) {
                users = userRepository.findAllByPhoneNormalized(digits.substring(digits.length() - 10));
            }
        }
        boolean changed = false;
        for (User user : users) {
            if (!publicKey.trim().equals(user.getPublicKey())) {
                changed = true;
            }
            user.setPublicKey(publicKey.trim());
            userRepository.save(user);
        }
        if (changed) {
            // New device key: each of the user's groups needs a key sealed to it.
            groupKeyService.onMemberKeyChanged(cleanNumber);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public String getPublicKey(String number) {
        if (number == null || number.trim().isEmpty()) {
            return null;
        }
        String cleanNumber = number.trim();
        List<User> users = userRepository.findAllByPhoneNormalized(cleanNumber);
        if (users.isEmpty()) {
            userRepository.findByNumber(cleanNumber).ifPresent(users::add);
        }
        if (users.isEmpty()) {
            String digits = cleanNumber.replaceAll("[^0-9]", "");
            if (digits.length() >= 10) {
                users = userRepository.findAllByPhoneNormalized(digits.substring(digits.length() - 10));
            }
        }
        for (User user : users) {
            if (user.getPublicKey() != null && !user.getPublicKey().isBlank()) {
                return user.getPublicKey().trim();
            }
        }
        return null;
    }
}
