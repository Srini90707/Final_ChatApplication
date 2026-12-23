package com.chatapp.user.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.regex.Pattern;

/**
 * Public landing page for shared invite links: https://&lt;server&gt;/invite?t=&lt;token&gt;.
 *
 * Messaging apps only make http(s) links tappable, not chatapp://. This page opens the app
 * on the add-contact screen (chatapp://add?t=...), with a button as a fallback when the
 * browser does not switch to the app by itself. It reveals nothing: the token is only claimed
 * inside the app by a signed-in user.
 */
@RestController
public class InvitePageController {

    /** Invite tokens are URL-safe; anything else is refused so nothing can be injected into the page. */
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{8,128}");
    private static final String ANDROID_PACKAGE = "chat.com";

    @GetMapping(value = "/invite", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> invite(@RequestParam(name = "t", required = false) String token) {
        boolean valid = token != null && TOKEN.matcher(token).matches();
        String appLink = valid ? "chatapp://add?t=" + token : "chatapp://";
        // Chrome on Android opens apps reliably through intent: links.
        String androidLink = valid
                ? "intent://add?t=" + token + "#Intent;scheme=chatapp;package=" + ANDROID_PACKAGE + ";end"
                : appLink;

        String html = PAGE
                .replace("{{APP_LINK}}", appLink)
                .replace("{{ANDROID_LINK}}", androidLink)
                .replace("{{MESSAGE}}", valid
                        ? "You've been invited to connect on ChatApp."
                        : "This invite link is incomplete. Ask your contact to share it again.");

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex")
                .header("Referrer-Policy", "no-referrer")
                .contentType(MediaType.TEXT_HTML)
                .body(html);
    }

    private static final String PAGE = """
            <!DOCTYPE html>
            <html lang="en">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="robots" content="noindex">
            <title>Connect on ChatApp</title>
            <style>
              body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
                font-family:system-ui,-apple-system,Roboto,sans-serif;background:#0F1220;color:#F5F6FC}
              .card{width:min(88vw,360px);background:#171B2E;border:1px solid rgba(255,255,255,.08);
                border-radius:24px;padding:32px 24px;text-align:center}
              .logo{width:64px;height:64px;border-radius:20px;margin:0 auto 16px;font-size:30px;
                display:flex;align-items:center;justify-content:center;
                background:linear-gradient(135deg,#5465F0,#8B6CF0)}
              h1{font-size:21px;margin:0 0 8px}
              p{color:#9AA1C0;font-size:14.5px;line-height:1.45;margin:0 0 24px}
              a.btn{display:block;padding:14px;border-radius:26px;color:#fff;font-weight:700;
                text-decoration:none;background:linear-gradient(90deg,#5465F0,#8B6CF0)}
              small{display:block;margin-top:16px;color:#5F6688;font-size:12.5px}
            </style>
            </head>
            <body>
              <div class="card">
                <div class="logo">&#128172;</div>
                <h1>Connect on ChatApp</h1>
                <p>{{MESSAGE}}</p>
                <a class="btn" id="open" href="{{APP_LINK}}">Open ChatApp</a>
                <small>You need the ChatApp app installed on this phone.</small>
              </div>
              <script>
                (function () {
                  var link = /android/i.test(navigator.userAgent) ? "{{ANDROID_LINK}}" : "{{APP_LINK}}";
                  document.getElementById("open").href = link;
                  window.location.href = link;
                })();
              </script>
            </body>
            </html>
            """;
}
