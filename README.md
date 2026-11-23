# ChatApp — Enterprise Real-Time Messaging & Calling Platform 💬⚡

[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo%20SDK-58-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Agora](https://img.shields.io/badge/Agora-Voice%20%26%20Video-099DFD?logo=agora&logoColor=white)](https://www.agora.io/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A production-grade, end-to-end encrypted communication ecosystem featuring a cross-platform **React Native (Expo)** mobile application, an enterprise **Spring Boot** microservice backend, and a high-performance **Vite + React** administrative control console.

---

## 📑 Table of Contents

- [Architectural Overview](#-architectural-overview)
- [Monorepo Structure](#-monorepo-structure)
- [Core Features](#-core-features)
- [Technology Stack](#-technology-stack)
- [Prerequisites](#-prerequisites)
- [Quick Start & Installation](#-quick-start--installation)
  - [1. Infrastructure Setup (PostgreSQL & Redis)](#1-infrastructure-setup)
  - [2. Backend Setup (Spring Boot)](#2-backend-setup)
  - [3. Mobile Application Setup (React Native / Expo)](#3-mobile-application-setup)
  - [4. Admin Panel Setup (React & Vite)](#4-admin-panel-setup)
- [Configuration & Environment Variables](#-configuration--environment-variables)
- [WebSocket & Messaging Protocol](#-websocket--messaging-protocol)
- [Security & End-to-End Encryption](#-security--end-to-end-encryption)
- [License](#-license)

---

## 🏛️ Architectural Overview

```
                      ┌─────────────────────────────────────────┐
                      │          ChatApp Mobile Client          │
                      │   (React Native 0.88 / Expo SDK 58)     │
                      └──────────────┬───────────────────┬──────┘
                                     │                   │
                        REST APIs &  │                   │ WebRTC Audio/Video
                        STOMP WS     │                   │ Channels
                                     ▼                   ▼
                      ┌────────────────────────┐  ┌─────────────┐
                      │   Spring Boot 3.3      │  │  Agora RTC  │
                      │     REST & STOMP       │  │   SD-RTN    │
                      └───────┬────────┬───────┘  └─────────────┘
                              │        │
               JPA Hibernate  │        │ Jedis / Lettuce
                              ▼        ▼
                      ┌───────────┐  ┌───────────┐
                      │PostgreSQL │  │  Redis 7  │
                      │    16     │  │ Presence  │
                      └───────────┘  └───────────┘
                                ▲
                                │ REST Telemetry
                      ┌─────────┴──────────────┐
                      │   Admin Control Panel  │
                      │  (React 19 / Vite / TS)│
                      └────────────────────────┘
```

The system is decoupled into three primary layers:
1. **Frontend Client (`/Frontend`)**: Native iOS & Android client providing WhatsApp/Telegram-style direct messaging, group rooms, presence tracking, Agora voice/video calls, and MeetSafe personal safety sessions.
2. **Backend Engine (`/Chat-Backend`)**: High-throughput Java 21 & Spring Boot 3 microservice handling phone-based OTP authentication, JWT security filter chains, real-time STOMP WebSocket routing, PostgreSQL data persistence, and Redis distributed caching.
3. **Admin Control Console (`/admin-panel`)**: Web interface built with React 19, Tailwind CSS, TanStack Table, and Recharts for system monitoring, user administration, message moderation, and call telemetry.

---

## 📂 Monorepo Structure

```
Final_ChatApplication/
├── Frontend/                 # React Native / Expo Mobile Application
│   ├── assets/               # Branding, splash images, fonts, icons
│   ├── plugins/              # Native Android call screen configuration
│   └── src/
│       ├── app/              # Expo Router file-based navigation
│       │   ├── (auth)/       # Onboarding, Login, Register, Verify OTP
│       │   └── (main)/       # Chats, Groups, Calls, Profile, MeetSafe
│       ├── components/       # UI Atoms, Molecules & Complex Sheets
│       │   ├── chat/         # MessageBubble, ChatBar, ActionSheets
│       │   └── common/       # BottomSheet, FilterChip, SplashScreen
│       ├── context/          # AuthContext, CallContext, MeetSafeContext
│       ├── hooks/            # useChat, useAuth, useWebSocket, useTheme
│       ├── screens/          # UsersScreen, PeopleScreen, GroupScreens
│       ├── services/         # WebSocket, Agora RTC, Storage, Encryption
│       └── theme/            # Dynamic Light/Dark Watercolor Palette
│
├── Chat-Backend/             # Enterprise Spring Boot Backend Service
│   ├── src/main/java/com/chatapp/backend/
│   │   ├── config/           # Security, WebSocket STOMP, Redis, OpenAPI
│   │   ├── controller/       # Auth, Messages, Conversations, Users, Calls
│   │   ├── dto/              # Request / Response Transfer Objects
│   │   ├── entity/           # JPA Entities (Users, Messages, Receipts)
│   │   ├── repository/       # Spring Data JPA Interfaces
│   │   ├── security/         # Stateless JWT Authentication Filters
│   │   ├── service/          # Business Logic (OTP, Presence, Messages)
│   │   └── websocket/        # STOMP Event Handlers & Subscriptions
│   └── pom.xml               # Maven Build Configuration
│
└── admin-panel/              # Administrative Management Web Portal
    ├── src/
    │   ├── components/       # Metric cards, data tables, navigation
    │   ├── pages/            # Dashboard, User List, Chat Moderation, Health
    │   ├── services/         # Axios API Client & Mock Handlers
    │   └── store/            # Zustand global state management
    ├── vite.config.ts        # Vite build tool configuration
    └── package.json
```

---

## ✨ Core Features

### 💬 Real-Time Messaging & Chat
- **Instant Delivery**: Sub-10ms delivery over bi-directional STOMP WebSockets.
- **Message Lifecycle States**: `Sending` ➔ `Sent` (single tick) ➔ `Delivered` (double tick) ➔ `Read` (blue double tick).
- **Rich Media**: Voice notes, audio waveforms, image sharing, and file attachments.
- **Message Interactions**: WhatsApp-style long-press reaction sheet, emoji reactions, edit messages inline, and single-step "Delete for Everyone" or "Delete for Me".
- **Dynamic Filter Chips**: Simple, Telegram/WhatsApp-inspired chips (`All`, `Unread`, `Online`) with dedicated empty states and zero visual clutter.

### 📞 Voice & Video Calling
- **Agora SD-RTN Integration**: Crystal clear, low-latency audio and 1080p HD video.
- **Native Android Full-Screen Call Screen**: Background incoming call notification wakeups using Notifee and full-screen intents.
- **In-Call Controls**: Camera flip, audio mute/unmute, speaker toggling, and floating call timer.

### 🛡️ MeetSafe Safety System
- **Active Safety Sessions**: Dedicated timer-based tracking for physical meetings and commutes.
- **Automated Check-Ins**: Periodic prompts requiring user confirmation.
- **Emergency Escalation**: Automatic alert dispatch to designated emergency contacts if verification check-ins are missed.

### 👥 People Network & QR Connectivity
- **Connection Lifecycle**: Send, accept, reject, and cancel friend requests with distinct indicators for "Requested" and "Pending".
- **Instant Connect via QR**: Built-in QR Code generator and live camera scanner for frictionless in-person contact exchange.
- **Online Presence**: Distributed status tracking powered by Redis with heartbeat pings and last-seen timestamps.

### 🚀 Cinematic Animated Splash Screen
- **3D Glass Hologram Emblem**: Luminous floating chat badge with 3D specular light reflections and neon bloom.
- **Concentric Sonar Rings**: Outward wave ripples with spring entrance physics and haptic feedback.
- **Laser Progress Beam**: Live three-phase initialization tracker with glowing neon accents.

---

## 🛠️ Technology Stack

| Domain | Technology | Purpose |
| :--- | :--- | :--- |
| **Mobile Client** | React Native 0.88, Expo SDK 58 | Cross-platform iOS & Android mobile frontend |
| **Navigation** | Expo Router v58 | Type-safe file-based route management |
| **Animations** | React Native Reanimated 4.7 | 60/120 FPS native thread animations and gestures |
| **Styling & Icons** | React Native SVG, Expo Vector Icons | Scalable graphics, Ionicons, custom vectors |
| **Calling Engine** | Agora RTC Engine (`react-native-agora`) | Real-time global voice & video network |
| **Push Notifications** | Notifee, Firebase Cloud Messaging (FCM) | Background incoming calls and message notifications |
| **Cryptography** | TweetNaCl | Client-side End-to-End Encryption (E2EE) |
| **Backend Runtime** | Java 21 LTS | High-performance, concurrent backend execution |
| **Framework** | Spring Boot 3.3.x | Enterprise application framework |
| **Security** | Spring Security 6, Stateless JWT | Role-based authorization & token rotation |
| **Real-Time Gateway** | Spring WebSocket + STOMP | Real-time message broadcasting and presence events |
| **Database** | PostgreSQL 16 | Relational data persistence with Spring Data JPA |
| **Cache & Presence** | Redis 7 (Jedis) | In-memory online status and distributed session store |
| **Admin Portal** | React 19, Vite, Tailwind CSS | Fast responsive web console |
| **Admin Telemetry** | TanStack Table, Recharts, Zustand | Data tables, visual graphs, and global state |

---

## 📋 Prerequisites

Before setting up the project, ensure you have the following installed on your machine:

- **Node.js**: `v18.0.0` or higher (Node 20+ LTS recommended)
- **Package Managers**: `npm` (v9+) or `pnpm`
- **Java Development Kit (JDK)**: `JDK 21` (Eclipse Temurin, OpenJDK, or Oracle)
- **Build Tool**: Apache Maven `3.9+`
- **Databases**:
  - PostgreSQL `16+` (running on port `5432`)
  - Redis Server `7+` (running on port `6379`)
- **Mobile Development**:
  - Expo Go app or an Android/iOS emulator (Android Studio / Xcode)

---

## 🚀 Quick Start & Installation

### 1. Infrastructure Setup

Ensure your local PostgreSQL database and Redis server are running:

```bash
# PostgreSQL
psql -U postgres -c "CREATE DATABASE chat_application;"

# Verify Redis
redis-cli ping
# Expected response: PONG
```

---

### 2. Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd Chat-Backend
   ```

2. Copy the sample environment configuration and configure your secrets:
   ```bash
   cp .env.example .env
   ```

3. Configure database credentials and Agora tokens in `.env` (or `src/main/resources/application.yml`):
   ```properties
   DB_URL=jdbc:postgresql://localhost:5432/chat_application
   DB_USERNAME=postgres
   DB_PASSWORD=your_postgres_password
   PORT=8085
   AGORA_APP_ID=your_agora_app_id
   AGORA_APP_CERTIFICATE=your_agora_app_certificate
   JWT_SECRET=your_base64_or_hex_encoded_256_bit_secret_key
   ```

4. Build and start the Spring Boot application:
   ```bash
   mvn clean spring-boot:run
   ```

   The backend will start on **`http://localhost:8085`**.  
   Swagger / OpenAPI documentation is accessible at: **`http://localhost:8085/swagger-ui.html`**.

---

### 3. Mobile Application Setup

1. Navigate to the mobile client directory:
   ```bash
   cd Frontend
   ```

2. Install client dependencies:
   ```bash
   npm install
   ```

3. Configure your local IP address in `Frontend/.env`:
   ```properties
   EXPO_PUBLIC_API_URL=http://YOUR_LOCAL_IP:8085
   EXPO_PUBLIC_WS_URL=ws://YOUR_LOCAL_IP:8085/ws
   ```
   *(Note: Replace `YOUR_LOCAL_IP` with your machine's LAN IP address, e.g. `192.168.1.50`, so physical devices or emulators can reach the server).*

4. Start the Expo development server:
   ```bash
   npx expo start
   ```

5. Open the app:
   - Press **`a`** for Android Emulator
   - Press **`i`** for iOS Simulator
   - Scan the QR code using the **Expo Go** app on your physical device.

---

### 4. Admin Panel Setup

1. Navigate to the admin portal directory:
   ```bash
   cd admin-panel
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create your `.env` configuration:
   ```bash
   cp .env.example .env
   ```
   Ensure `VITE_API_BASE_URL` points to your backend:
   ```properties
   VITE_API_BASE_URL=http://localhost:8085
   VITE_USE_MOCK=false
   VITE_APP_TITLE=ChatApp Admin Portal
   ```

4. Launch the Vite development server:
   ```bash
   npm run dev
   ```

   The admin panel will be live at: **`http://localhost:5173`**.

---

## ⚙️ Configuration & Environment Variables

### Backend (`Chat-Backend/.env`)

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | HTTP port for the Spring Boot application | `8085` |
| `DB_URL` | PostgreSQL JDBC Connection String | `jdbc:postgresql://localhost:5432/chat_application` |
| `DB_USERNAME` | PostgreSQL database username | `postgres` |
| `DB_PASSWORD` | PostgreSQL database user password | — |
| `JWT_SECRET` | HMAC-SHA256 signing secret for JWT tokens | — |
| `JWT_ACCESS_TOKEN_EXPIRATION_MS` | Access token lifespan in milliseconds | `86400000` (24h) |
| `JWT_REFRESH_TOKEN_EXPIRATION_MS` | Refresh token lifespan in milliseconds | `604800000` (7d) |
| `AGORA_APP_ID` | Agora developer console Application ID | — |
| `AGORA_APP_CERTIFICATE` | Agora developer console Primary Certificate | — |

### Mobile Client (`Frontend/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | Base REST API URL | `http://192.168.1.20:8085` |
| `EXPO_PUBLIC_WS_URL` | Base WebSocket STOMP endpoint URL | `ws://192.168.1.20:8085/ws` |

---

## 📡 WebSocket & Messaging Protocol

The real-time messaging layer utilizes **STOMP over WebSocket**:

- **WebSocket Endpoint**: `ws://<HOST>:8085/ws`
- **STOMP Connect Header**:
  ```http
  Authorization: Bearer <JWT_ACCESS_TOKEN>
  ```

### Principal Channels & Destinations

| Type | Destination | Description |
| :--- | :--- | :--- |
| **Send Message** | `/app/chat.send` | Client dispatches an encrypted chat payload |
| **Typing Indicator** | `/app/chat.typing` | Client emits a start/stop typing notification |
| **User Topic** | `/user/queue/messages` | Inbound direct messages received by the user |
| **User Receipts** | `/user/queue/receipts` | Inbound delivery and read status updates |
| **Presence Topic** | `/topic/presence` | Real-time broadcast of online/offline transitions |
| **Group Topics** | `/topic/group.{groupId}` | Real-time broadcast to all group room participants |

---

## 🔒 Security & End-to-End Encryption

1. **Authentication Filter Pipeline**: Every REST and WebSocket connection is intercepted by `JwtAuthenticationFilter`, verifying token signature, expiration, and blacklisting status against Redis.
2. **Client-Side E2EE with TweetNaCl**:
   - Each mobile client generates an asymmetric Curve25519 keypair upon account setup.
   - Public keys are exchanged over secure TLS; private keys remain exclusively in device secure storage (`expo-secure-store`).
   - Chat payloads are encrypted locally with authenticated public-key cryptography (`crypto_box`) before being routed through the backend.
3. **Receipt Verification**: Tamper-proof message receipts ensure integrity across multi-device synchronizations.

---

## 📄 License

This project is licensed under the terms of the **MIT License**. See the [LICENSE](LICENSE) file for complete details.
