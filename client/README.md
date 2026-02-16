## Client - React Film Manager

### Contents

| File/Folder | Description |
|-------------|-------------|
| `src/App.jsx` | Main app with routing and WebSocket initialization |
| `src/API.js` | REST API client functions |
| `src/components/` | React components including LastWillModal |
| `src/models/` | Data models (Film, Review, LastWill) |

### Running from Scratch

```bash
npm install
npm run dev
```

Opens at http://localhost:5173

### Last Will UI Components

#### LastWillModal (`src/components/LastWillModal.jsx`)
- Modal dialog to manage last will message
- Form to create/update message (1-1024 chars)
- Delete button to remove last will
- Auto-associates with WebSocket after saving
- Displays current last will message

#### WebSocket Integration (`src/App.jsx`)
- Establishes WebSocket connection to `ws://localhost:5000`
- **Outgoing messages**:
  - `user_ws_associate` — sends the 64-char hex code to associate the connection with the user's last will
  - `logout_intent` — signals a clean logout so the server suppresses the last will broadcast
- **Incoming messages**:
  - `user_ws_associate_result` — server confirms or rejects the association
  - `logout_intent_ack` — server acknowledges the logout intent; client can safely close
  - `login` / `logout` / `update` — user presence and film update notifications
  - `lastwill` — broadcast of another user's last will on unexpected disconnect
- Displays notifications via Toast component

### Design Choices

#### Last Will User Flow
1. User logs in → Receives User object with HATEOAS links → Last Will option available in navigation
2. User opens LastWillModal → enters message → clicks "Set Last Will"
3. Client uses `user.lastWill` link to call `PUT` and save message
4. Client uses `user.lastWillCode` link to call `POST` to get association code
5. Client sends `{ typeMessage: "user_ws_associate", code: "..." }` via WebSocket
6. Server validates code (64-char hex, valid for 10 seconds) and associates connection
7. If user closes browser unexpectedly → server broadcasts last will to all clients

#### WebSocket Association Code
The association code is a **64-character hexadecimal string** generated server-side:
- Generated via `POST /api/users/{userId}/lastwill/code`
- Valid for **10 seconds** only
- Sent via WebSocket message: `{ typeMessage: "user_ws_associate", code: "<64-char-hex>" }`
- Server validates and links the WebSocket connection to the user's last will

#### State Management
- React hooks (`useState`, `useEffect`)
- Last will state managed in App.jsx, passed to LastWillModal
- WebSocket reference stored in `useRef`

#### API Client (`src/API.js`)
**HATEOAS-compliant**: All Last Will operations use hypermedia links from the User object instead of constructing URLs.

```javascript
// User object structure (from login/getUsers)
const user = {
  userId: 1,
  userName: "John Doe",
  userEmail: "john@example.com",
  self: "/api/users/1",
  lastWill: "/api/users/1/lastwill",
  lastWillCode: "/api/users/1/lastwill/code"
};

// Last Will operations (HATEOAS)
API.getLastWill(user)         // Uses user.lastWill link
API.setLastWill(user, msg)    // Uses user.lastWill link
API.deleteLastWill(user)      // Uses user.lastWill link
API.getUserWsCode(user)       // Uses user.lastWillCode link
```
