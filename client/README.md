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
- Handles `user_ws_associate` messages for last will association
- Receives broadcast messages when other users disconnect unexpectedly
- Displays notifications via Toast component

### Design Choices

#### Last Will User Flow
1. User logs in → Last Will option available in navigation
2. User opens LastWillModal → enters message → clicks "Set Last Will"
3. Client calls `PUT /api/users/{id}/lastwill` to save message
4. Client automatically calls `POST /api/users/{id}/lastwill/code` to get association code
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
```javascript
// Last Will operations
API.getLastWill(userId)      // GET
API.setLastWill(userId, msg) // PUT  
API.deleteLastWill(userId)   // DELETE
API.getLastWillCode(userId)  // POST - returns { code, expiresAt }
```
