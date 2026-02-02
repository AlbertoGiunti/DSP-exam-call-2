## Server - Film Manager REST API

### Contents

| File/Folder | Description |
|-------------|-------------|
| `index.js` | Entry point - Express app, routes, middleware |
| `api/openapi.yaml` | OpenAPI 3.0 specification |
| `service/` | Business logic layer |
| `controllers/` | Request handlers |
| `components/` | WebSocket server, database |
| `json_schemas/` | JSON validation schemas |

### Running from Scratch

```bash
npm install
npm start
```

The server starts:
- **REST API**: http://localhost:3001
- **WebSocket**: ws://localhost:5000
- **Swagger UI**: http://localhost:3001/docs

### Last Will API Endpoints

**HATEOAS Implementation**: User objects include hypermedia links to Last Will resources.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/users/{userId}/lastwill` | Get user's last will message |
| `PUT` | `/api/users/{userId}/lastwill` | Create/update last will message |
| `DELETE` | `/api/users/{userId}/lastwill` | Delete last will message |
| `POST` | `/api/users/{userId}/lastwill/code` | Generate WebSocket association code |

**User Object Example** (includes HATEOAS links):
```json
{
  "id": 1,
  "name": "John Doe",
  "email": "john@example.com",
  "self": "/api/users/1",
  "lastWill": "/api/users/1/lastwill",
  "lastWillCode": "/api/users/1/lastwill/code"
}
```

### Design Choices

#### Layered Architecture
- **Controllers**: Handle HTTP request/response, validation
- **Services**: Business logic, database operations
- **Components**: WebSocket handling, DB connection

#### WebSocket Association Flow
1. User sets last will via REST API (`PUT /api/users/{userId}/lastwill`)
2. User requests association code via REST API (`POST /api/users/{userId}/lastwill/code`)
3. Server generates **64-character hex code** using `crypto.randomBytes(32)`
4. Code stored in `UserWsService` with 10-second expiry
5. Client sends `{ typeMessage: "user_ws_associate", code: "..." }` via WebSocket
6. Server validates code: checks format, expiry, and user match
7. On successful validation → associates WebSocket connection with user ID
8. On unexpected disconnect → broadcasts last will to all connected clients

#### Association Code Details (`service/UserWsService.js`)
- **Format**: 64-character hexadecimal string (256 bits)
- **Expiry**: 10 seconds from generation
- **Storage**: In-memory Map (`pendingCodes`)
- **One-time use**: Code deleted after successful association
- **Overwrites**: New code invalidates previous one for same user

#### Last Will Broadcast Logic
```
WebSocket closes → Check if user had associated last will
                 → Check if logout was performed (suppressLastWill flag)
                 → If not suppressed → Retrieve message from DB
                 → Broadcast to all connected clients
```

#### Database
- SQLite with `last_wills` table
- Schema: `userId (PK), message`

#### WebSocket Keepalive (Heartbeat)
Inspired by **MQTT's keep-alive mechanism**, the server implements a ping/pong heartbeat to detect dead connections:

| Parameter | Value |
|-----------|-------|
| Interval | 30 seconds |
| Protocol | WebSocket ping frame (RFC 6455) |
| Detection | 2 missed pongs = connection terminated |

**How it works:**
1. Server sends `ping` frame every 30 seconds to all clients
2. Browser automatically responds with `pong` frame
3. Server marks connection as `isAlive = false` before each ping
4. When `pong` received → `isAlive = true`
5. If `isAlive` still `false` at next interval → connection terminated via `ws.terminate()`

**Why it matters for Last Will:**
- Dead connections trigger the `close` event
- If connection was associated with a Last Will → message is broadcast
- Ensures timely detection of crashed/frozen clients (within 60 seconds)
