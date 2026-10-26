# Backend REST API Contract & Spring Boot Integration Guide

This document defines the REST API contract expected by the **ChatApp Admin Panel** frontend. All endpoints are prefixed with `/api/admin`.

---

## 1. Authentication & Security Specifications for Spring Boot

### A. Role-Based Access Control (Spring Security)
- Introduce a distinct `ROLE_ADMIN` and `ROLE_SUPER_ADMIN` in Spring Security (or `ADMIN` authority).
- Secure all `/api/admin/**` endpoints with:
  ```java
  .requestMatchers("/api/admin/auth/**").permitAll()
  .requestMatchers("/api/admin/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
  ```

### B. Admin User Table (`admin_users`)
Create a dedicated table for back-office administrators (distinct from standard chat clients for isolation):
```sql
CREATE TABLE admin_users (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'ADMIN', -- 'SUPER_ADMIN', 'ADMIN', 'MODERATOR'
    avatar_url VARCHAR(500),
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### C. CORS Configuration
Add a WebMvcConfigurer or CorsConfigurationSource in Spring Boot allowing:
- **Allowed Origins**: `http://localhost:5173` (Vite dev) and your production admin panel URL.
- **Allowed Methods**: `GET, POST, PUT, PATCH, DELETE, OPTIONS`
- **Allowed Headers**: `Authorization, Content-Type, Accept, X-Requested-With`
- **Allow Credentials**: `true` (if utilizing httpOnly cookies for refresh token)

---

## 2. Standard Response & Pagination Schema

All successful responses are wrapped in a standard JSON envelope:
```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": { ... },
  "timestamp": "2026-10-17T11:00:00Z"
}
```

Paginated lists (`users`, `reports`, `audit-logs`) return:
```json
{
  "items": [ ... ],
  "totalItems": 14820,
  "totalPages": 1482,
  "currentPage": 1,
  "limit": 10
}
```

Error responses return:
```json
{
  "status": 401,
  "message": "Invalid email or password",
  "errors": {
    "email": ["Invalid email format"]
  },
  "timestamp": "2026-10-17T11:00:00Z"
}
```

---

## 3. Endpoints Contract

### 3.1 Authentication
#### `POST /api/admin/auth/login`
- **Request Body**:
  ```json
  {
    "email": "admin@chatapp.io",
    "password": "SecurePassword123!",
    "rememberMe": true
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOi...",
      "refreshToken": "eyJhbGciOi...",
      "admin": {
        "id": "adm_1",
        "name": "Naru Srinivasa",
        "email": "admin@chatapp.io",
        "role": "SUPER_ADMIN",
        "avatarUrl": "https://...",
        "createdAt": "2025-01-01T00:00:00Z"
      }
    }
  }
  ```

#### `POST /api/admin/auth/refresh`
- **Request Body**:
  ```json
  {
    "refreshToken": "eyJhbGciOi..."
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOi..."
    }
  }
  ```

#### `POST /api/admin/auth/forgot-password`
- **Request Body**:
  ```json
  {
    "email": "admin@chatapp.io"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "message": "Reset instructions sent."
  }
  ```

#### `POST /api/admin/auth/change-password`
- **Headers**: `Authorization: Bearer <accessToken>`
- **Request Body**:
  ```json
  {
    "currentPassword": "OldPassword123!",
    "newPassword": "NewPassword456!",
    "confirmPassword": "NewPassword456!"
  }
  ```

---

### 3.2 Dashboard & Metrics
#### `GET /api/admin/dashboard/stats?days=7`
- **Query Params**: `days` (optional, default 7, supports 30 or 90)
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "data": {
      "totalUsers": { "value": 14820, "trend": 12.5 },
      "activeToday": { "value": 3410, "trend": 8.2 },
      "newSignups7d": { "value": 580, "trend": 15.3 },
      "totalMessages": { "value": 489200, "trend": 22.4 },
      "reportedItems": { "value": 2, "trend": -4.5 },
      "onlineNow": { "value": 412, "trend": 5.1 },
      "signupsTrend": [
        { "date": "Oct 10", "signups": 42 },
        { "date": "Oct 11", "signups": 55 }
      ],
      "messagesTrend": [
        { "date": "Oct 10", "count": 1420 },
        { "date": "Oct 11", "count": 1850 }
      ],
      "recentSignups": [ ... ],
      "recentReports": [ ... ],
      "systemHealth": {
        "apiStatus": "HEALTHY",
        "dbStatus": "HEALTHY",
        "lastBackup": "Today at 03:00 AM UTC",
        "apiLatencyMs": 38,
        "cpuUsage": 24,
        "memoryUsage": 48
      }
    }
  }
  ```

---

### 3.3 Users Management
#### `GET /api/admin/users`
- **Query Params**:
  - `page` (number, default 1)
  - `limit` (number, default 10)
  - `search` (string, optional: matches name, phone, or email)
  - `status` (string, optional: `ACTIVE`, `SUSPENDED`, `BANNED`, `DELETED`)
  - `sortBy` (string, optional: `name`, `joinedDate`, `lastSeen`)
  - `sortOrder` (`asc` | `desc`)
- **Response `200 OK`**: Paginated user items.

#### `GET /api/admin/users/{id}`
- **Response `200 OK`**: Full user profile including connected devices, activity stats, and moderation report history.

#### `PATCH /api/admin/users/{id}/status`
- **Request Body**:
  ```json
  {
    "status": "SUSPENDED", // 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED'
    "reason": "Automated spamming in community channel"
  }
  ```
- **Response `200 OK`**: Updated user object.

#### `POST /api/admin/users/{id}/force-logout`
- Revokes user's active refresh tokens and WebSocket sessions.
- **Response `200 OK`**: `{ "success": true, "message": "User sessions revoked." }`

---

### 3.4 Reports & Moderation
#### `GET /api/admin/reports`
- **Query Params**: `page`, `limit`, `search`, `status` (`Pending`, `Reviewed`, `Action taken`, `Dismissed`)
- **Response `200 OK`**: Paginated reports with target snippets.

#### `PATCH /api/admin/reports/{id}/resolve`
- **Request Body**:
  ```json
  {
    "status": "Action taken", // 'Reviewed' | 'Action taken' | 'Dismissed'
    "notes": "User was suspended for 7 days."
  }
  ```
- **Response `200 OK`**: Updated report object.

---

### 3.5 Messages & Throughput Analytics
#### `GET /api/admin/messages/stats`
- **Privacy Notice**: Does **not** return message contents. Returns only aggregate counts and media percentages.
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "data": {
      "summary": {
        "totalSentToday": 48920,
        "averageResponseTimeSeconds": 14.2,
        "peakHour": "08:00 PM - 09:00 PM",
        "mediaRatio": 28,
        "encryptedRatio": 100
      },
      "distribution": [
        { "type": "Text", "percentage": 72, "count": 352224 },
        { "type": "Images", "percentage": 18, "count": 88056 },
        { "type": "Voice Notes", "percentage": 6, "count": 29352 },
        { "type": "Documents/PDFs", "percentage": 3, "count": 14676 },
        { "type": "Videos", "percentage": 1, "count": 4892 }
      ],
      "hourlyActivity": [
        { "hour": "00:00", "messages": 820 },
        { "hour": "03:00", "messages": 310 }
      ]
    }
  }
  ```

---

### 3.6 Broadcast Announcements
#### `GET /api/admin/notifications`
- **Response `200 OK`**: Array of historical broadcast announcements.

#### `POST /api/admin/notifications`
- **Request Body**:
  ```json
  {
    "title": "ChatApp v2.4.1 is now live!",
    "body": "Update now for faster calls and enhanced status receipts.",
    "target": "ALL" // 'ALL' | 'ACTIVE_USERS' | 'INACTIVE_30_DAYS'
  }
  ```
- **Response `201 Created`**: The created broadcast record.

---

### 3.7 App Configuration & Feature Flags
#### `GET /api/admin/config`
- **Response `200 OK`**: Current configuration flags.

#### `PATCH /api/admin/config`
- **Request Body**:
  ```json
  {
    "maintenanceMode": false,
    "maintenanceMessage": "System undergoing brief upgrade.",
    "minSupportedAppVersion": "2.3.0",
    "forceUpdate": false,
    "features": {
      "voiceCalls": true,
      "videoCalls": true,
      "groupChats": true,
      "stories": true,
      "mediaUploadLimitMb": 50,
      "maxGroupMembers": 500
    }
  }
  ```

---

### 3.8 Audit Logs
#### `GET /api/admin/audit-logs`
- **Query Params**: `page`, `limit`, `search`
- **Response `200 OK`**: Paginated administrative audit log entries.
