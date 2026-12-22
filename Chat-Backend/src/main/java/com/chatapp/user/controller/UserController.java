package com.chatapp.user.controller;

import com.chatapp.user.dto.AuthResponseDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;

@RestController
@RequestMapping("/user")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @PostMapping("/register")
    public ResponseEntity<AuthResponseDto> registerUser(@Valid @RequestBody UserDto userDto) {
        AuthResponseDto response = userService.registerUser(userDto);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponseDto> login(@RequestBody UserDto userDto) {
        AuthResponseDto response = userService.loginUser(userDto);
        return ResponseEntity.ok(response);
    }

    /** The signed-in user's number; 401 when the request carries no valid access token. */
    private static String requireUser(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return principal.getName().trim();
    }

    private static String digits(String value) {
        return value == null ? "" : value.replaceAll("\\D", "");
    }

    /** True when both numbers name the same phone, ignoring formatting and a country-code prefix. */
    private static boolean sameNumber(String a, String b) {
        String da = digits(a);
        String db = digits(b);
        if (da.isEmpty() || db.isEmpty()) {
            return false;
        }
        String ta = da.length() > 10 ? da.substring(da.length() - 10) : da;
        String tb = db.length() > 10 ? db.substring(db.length() - 10) : db;
        return ta.equals(tb);
    }

    @PutMapping("/update/{number}")
    public ResponseEntity<UserDto> updateUser(@PathVariable("number") String number, @RequestBody UserDto userDto,
                                              Principal principal) {
        // A user may only edit their own profile.
        String me = requireUser(principal);
        if (!sameNumber(me, number)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only update your own profile");
        }
        UserDto updatedUser = userService.updateUser(me, userDto);
        return ResponseEntity.ok(updatedUser);
    }

    @PutMapping("/update")
    public ResponseEntity<UserDto> updateCurrentUser(@RequestBody UserDto userDto, Principal principal) {
        UserDto updatedUser = userService.updateUser(requireUser(principal), userDto);
        return ResponseEntity.ok(updatedUser);
    }

    @GetMapping("retrive/{number}")
    public ResponseEntity<UserDto> getUserByNumber(@PathVariable("number") String number) {
        UserDto user = userService.getUserByNumber(number);
        return ResponseEntity.ok(user);
    }

    @PostMapping("/fcm-token")
    public ResponseEntity<java.util.Map<String, String>> updateFcmToken(
            @RequestBody java.util.Map<String, String> payload,
            java.security.Principal principal
    ) {
        // The token's owner is the signed-in user only. Taking "number" from the body let anyone
        // point another user's pushes (messages, calls) at their own device.
        String number = requireUser(principal);
        String token = payload.get("fcmToken");
        if (token != null && !token.isBlank()) {
            userService.updateFcmToken(number, token);
            return ResponseEntity.ok(java.util.Map.of("status", "success", "message", "FCM token updated"));
        }
        return ResponseEntity.badRequest().body(java.util.Map.of("status", "error", "message", "fcmToken required"));
    }

    /**
     * Register or update user's E2EE public key
     * POST /user/public-key or POST /user/keys
     */
    @PostMapping("/public-key")
    public ResponseEntity<java.util.Map<String, Object>> updatePublicKey(
            @RequestBody java.util.Map<String, String> payload,
            java.security.Principal principal
    ) {
        // Only the signed-in user may publish their own E2EE key. Accepting any "number" let anyone
        // swap in their own key and read that user's new messages (man-in-the-middle).
        String number = requireUser(principal);
        String publicKey = payload.get("publicKey");
        if (publicKey != null && !publicKey.isBlank()) {
            userService.updatePublicKey(number, publicKey);
            return ResponseEntity.ok(java.util.Map.of(
                    "success", true,
                    "message", "Public key registered successfully",
                    "number", number
            ));
        }
        return ResponseEntity.badRequest().body(java.util.Map.of(
                "success", false,
                "message", "publicKey is required"
        ));
    }

    /**
     * Retrieve recipient's E2EE public key for encrypting messages
     * GET /user/public-key/{number} or GET /user/keys/{number}
     */
    @GetMapping("/public-key/{number}")
    public ResponseEntity<java.util.Map<String, Object>> getPublicKey(@PathVariable("number") String number) {
        String publicKey = userService.getPublicKey(number);
        if (publicKey == null || publicKey.isBlank()) {
            return ResponseEntity.ok(java.util.Map.of(
                    "success", false,
                    "number", number,
                    "publicKey", "",
                    "message", "Public key not registered for user"
            ));
        }
        return ResponseEntity.ok(java.util.Map.of(
                "success", true,
                "number", number,
                "publicKey", publicKey
        ));
    }
}
