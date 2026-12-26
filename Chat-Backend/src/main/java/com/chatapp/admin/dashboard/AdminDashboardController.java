package com.chatapp.admin.dashboard;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import lombok.RequiredArgsConstructor;

/** Admin dashboard figures. Under /api/admin/**, so SecurityConfig requires an ADMIN token. */
@RestController
@RequiredArgsConstructor
public class AdminDashboardController {

    private final AdminDashboardService dashboardService;

    /** @param days reporting period, 1 to 90 days (values outside are clamped) */
    @GetMapping("/api/admin/dashboard/stats")
    public ResponseEntity<Map<String, Object>> stats(@RequestParam(defaultValue = "7") int days) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("success", true);
        body.put("data", dashboardService.getStats(days));
        body.put("timestamp", LocalDateTime.now().toString());
        // Live operational data for one admin: never stored by browsers or proxies.
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
