# Chat Application — Enterprise Java Backend 🚀

Production-grade, high-performance Java backend built with **Spring Boot 3.3**, **Java 21**, **Spring Security 6 (Stateless JWT)**, **WebSocket (STOMP)**, **Spring Data JPA**, **PostgreSQL 16**, and **Redis 7**.

---

## 🏗️ Architecture & Package Layout

```
Chat-Backend/
├── .gitignore                          # Standard git ignore for Java/Maven/IntelliJ/VSCode
├── pom.xml                             # Maven build configuration with all dependencies
├── README.md                           # Comprehensive documentation and developer guide
├── src/
│   ├── main/
│   │   ├── java/com/chatapp/backend/
│   │   │   ├── ChatBackendApplication.java       # Spring Boot main bootstrap class
│   │   │   │
│   │   │   ├── common/                           # Cross-cutting constants and enums
│   │   │   │   ├── constants/
│   │   │   │   │   └── AppConstants.java         # Global constants, Redis keys, pagination defaults
│   │   │   │   └── enums/
│   │   │   │       ├── MessageStatus.java        # sending, sent, delivered, read, failed
│   │   │   │       └── MessageType.java          # TEXT, IMAGE, VIDEO, AUDIO, DOCUMENT
│   │   │   │
│   │   │   ├── config/                           # Application configuration beans
│   │   │   │   ├── CorsConfig.java               # Cross-Origin Resource Sharing policy
│   │   │   │   ├── OpenApiConfig.java            # Swagger / OpenAPI 3 specifications & JWT scheme
│   │   │   │   ├── RedisConfig.java              # Distributed caching & presence tracking
│   │   │   │   ├── SecurityConfig.java           # Spring Security 6 stateless filter chain
│   │   │   │   └── WebSocketConfig.java          # STOMP broker, message channels & SockJS endpoints
│   │   │   │
│   │   │   ├── controller/                       # REST API Web Layer
│   │   │   │   ├── AuthController.java           # Phone OTP registration, login, refresh, logout
│   │   │   │   ├── ConversationController.java   # Active conversations, inbox, last messages
│   │   │   │   ├── MessageController.java        # Message history, send message, mark as read
│   │   │   │   └── UserController.java           # Contacts directory, user profiles, current user
│   │   │   │
│   │   │   ├── dto/                              # Data Transfer Objects & Validation rules
│   │   │   │   ├── request/
│   │   │   │   │   ├── auth/                     # RegisterRequest, LoginRequest, VerifyOtpRequest, RefreshTokenRequest
│   │   │   │   │   ├── chat/                     # SendMessageRequest, UpdateMessageStatusRequest, TypingNotificationRequest
│   │   │   │   │   └── user/                     # UpdateProfileRequest
│   │   │   │   └── response/
│   │   │   │       ├── ApiResponse.java          # Generic standard response wrapper
│   │   │   │       ├── auth/                     # AuthResponse, SendOtpResponse
│   │   │   │       ├── chat/                     # MessageDto, ConversationDto, TypingEventDto, UserStatusEventDto
│   │   │   │       └── user/                     # UserDto
│   │   │   │
│   │   │   ├── entity/                           # JPA Database Entities
│   │   │   │   ├── BaseEntity.java               # MappedSuperclass with UUID, createdAt, updatedAt auditing
│   │   │   │   ├── ConversationEntity.java       # Conversations (Direct & Group)
│   │   │   │   ├── ConversationParticipantEntity.java # User membership, unread badges
│   │   │   │   ├── MessageEntity.java            # Chat messages, sender, receiver, status, payloads
│   │   │   │   ├── MessageReceiptEntity.java     # Per-user delivery and read receipts
│   │   │   │   ├── RefreshTokenEntity.java       # Revocable refresh tokens for secure JWT rotation
│   │   │   │   └── UserEntity.java               # Users table, profile info, online status
│   │   │   │
│   │   │   ├── exception/                        # Exception handling & RFC 7807 responses
│   │   │   │   ├── AppException.java             # Base business logic exception
│   │   │   │   ├── ErrorResponse.java            # Standardized error payload
│   │   │   │   ├── GlobalExceptionHandler.java   # Centralized @RestControllerAdvice
│   │   │   │   ├── InvalidOtpException.java      # 400 Bad Request OTP verification error
│   │   │   │   ├── ResourceNotFoundException.java# 404 Not Found error
│   │   │   │   └── UnauthorizedException.java    # 401 Unauthorized error
│   │   │   │
│   │   │   ├── mapper/                           # DTO <-> Entity mappers
│   │   │   │   ├── ConversationMapper.java
│   │   │   │   ├── MessageMapper.java
│   │   │   │   └── UserMapper.java
│   │   │   │
│   │   │   ├── repository/                       # Spring Data JPA Repositories
│   │   │   │   ├── ConversationParticipantRepository.java
│   │   │   │   ├── ConversationRepository.java
│   │   │   │   ├── MessageReceiptRepository.java
│   │   │   │   ├── MessageRepository.java
│   │   │   │   ├── RefreshTokenRepository.java
│   │   │   │   └── UserRepository.java
│   │   │   │
│   │   │   ├── security/                         # JWT & Authentication Filter Engine
│   │   │   │   ├── CustomUserDetailsService.java # Loads user principal from DB
│   │   │   │   ├── JwtAuthenticationEntryPoint.java # 401 unauthorized handler
│   │   │   │   ├── JwtAuthenticationFilter.java  # Bearer token validation per request
│   │   │   │   ├── JwtTokenProvider.java         # Token generation, claims parsing, validation
│   │   │   │   └── UserPrincipal.java            # Spring Security UserDetails adapter
│   │   │   │
│   │   │   ├── service/                          # Business Services & Implementations
│   │   │   │   ├── AuthService.java              # & impl/AuthServiceImpl.java
│   │   │   │   ├── ConversationService.java      # & impl/ConversationServiceImpl.java
│   │   │   │   ├── MessageService.java           # & impl/MessageServiceImpl.java
│   │   │   │   ├── OtpService.java               # & impl/OtpServiceImpl.java
│   │   │   │   ├── PresenceService.java          # & impl/PresenceServiceImpl.java
│   │   │   │   └── UserService.java              # & impl/UserServiceImpl.java
│   │   │   │
│   │   │   └── websocket/                        # STOMP WebSocket Messaging Layer
│   │   │       ├── WebSocketAuthInterceptor.java # JWT authentication in STOMP CONNECT header
│   │   │       ├── WebSocketChatController.java  # Destination routes: /app/chat.send, /app/chat.typing
│   │   │       └── WebSocketEventListener.java   # Presence event listeners (connect & disconnect)
│   │   │
│   │   └── resources/
│   │       ├── application.yml                   # Base configuration
│   │       ├── application-dev.yml               # Local development profile (Postgres + Redis)
│   │       ├── application-prod.yml              # Production profile with environment variables
│   │       ├── logback-spring.xml                # Structured rolling logging config
│   │       └── db/migration/
│   │           └── V1__init_schema.sql           # Flyway DDL migration script
│   │
│   └── test/
│       ├── java/com/chatapp/backend/
│       │   └── ChatBackendApplicationTests.java  # Context integration test
│       └── resources/
│           └── application-test.yml              # H2 in-memory test configuration
```

---

## ⚡ Quick Start

### Run Locally via Maven
Ensure you have Java 21 and Maven installed:
```bash
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

The backend server starts on `http://localhost:8085`.

---

## 🗂️ Media Storage (S3)

Chat photos, videos, voice notes, documents and profile/group photos are **never stored in the database**: the database keeps only a short URL (`/uploads/<uuid>.<ext>` for chat attachments, `/avatars/<uuid>.jpg` for photos). The server redirects those URLs to the file in storage, so downloads go straight to S3/CDN.

| Variable | Default | Purpose |
|---|---|---|
| `STORAGE_TYPE` | `local` (dev), `s3` (prod profile) | `local` = server disk (development only), `s3` = bucket |
| `S3_BUCKET` | – | Bucket name (required for `s3`) |
| `S3_REGION` | `ap-south-1` | AWS region (`auto` for Cloudflare R2) |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | – | Leave blank to use an IAM role / `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` |
| `S3_ENDPOINT` | – | For S3-compatible stores (R2, MinIO, Spaces, B2) |
| `S3_PATH_STYLE` | `false` | `true` for MinIO |
| `S3_PUBLIC_BASE_URL` | – | Optional CDN (e.g. CloudFront) URL. Blank = private bucket + signed links |
| `S3_PRESIGN_TTL` | `PT6H` | Lifetime of signed download links |
| `STORAGE_LOCAL_MIGRATE_DB_PHOTOS` | `false` | Local storage only (dev): also move photos stored in the database to the local disk. With `s3` they are always moved |

**Bucket setup (AWS):** create a private bucket (keep *Block all public access* on), and give the server an IAM user/role with `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on `arn:aws:s3:::<bucket>/*` and `s3:ListBucket` on `arn:aws:s3:::<bucket>`.

**Switching an existing server:** set the variables and deploy. On start-up the server adds the `profile_image_url` / `group_image_url` columns, then in the background moves every photo still stored in the database, and every file left in `./uploads`, into the bucket. Existing message links keep working. See [`docs/s3-media-migration.sql`](docs/s3-media-migration.sql) to check progress and drop the old columns afterwards.

## 🔌 API & WebSocket Documentation

- **Swagger UI**: [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
- **OpenAPI 3 JSON**: [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)

### STOMP WebSocket Protocol:
- **Endpoint**: `ws://localhost:8080/ws` (Native WebSocket) or `http://localhost:8080/ws` (SockJS)
- **CONNECT Header**: `Authorization: Bearer <jwt_token>`
- **User Message Queue**: `/user/queue/messages`
- **User Typing Queue**: `/user/queue/typing`
- **User Status Queue**: `/user/queue/message-status`
- **Global Presence Topic**: `/topic/status`
- **Send Message Destination**: `/app/chat.send`
- **Send Typing Status Destination**: `/app/chat.typing`
