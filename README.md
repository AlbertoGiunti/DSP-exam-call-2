[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/sZImHCR2)
# Exam Call 2 - Film Manager with Last Will Feature

## Project Overview

This project extends the Film Manager application (Lab04) with a **Last Will** feature inspired by MQTT protocol. When a user's WebSocket connection drops unexpectedly, a pre-configured message is broadcast to all connected clients, notifying them of the disconnection.

## Repository Structure

| Folder | Description |
|--------|-------------|
| `client/` | React client implementation with Last Will UI components |
| `server/` | Node.js/Express REST API and WebSocket server |
| `server/json_schemas/` | JSON Schemas for request validation |
| `REST APIs Design/` | OpenAPI documentation + Postman collection |

## Quick Start

### Prerequisites
- Node.js (v18+)
- npm

### Running the Application

1. **Start the Server** (REST API on port 3001, WebSocket on port 5000):
   ```bash
   cd server
   npm install
   npm start
   ```

2. **Start the Client** (Vite dev server on port 5173):
   ```bash
   cd client
   npm install
   npm run dev
   ```

3. Open http://localhost:5173 in your browser

## Main Design Choices

### HATEOAS Compliance

The API follows **HATEOAS (Hypermedia as the Engine of Application State)** principles:
- User objects include hypermedia links: `self`, `lastWill`, `lastWillCode`
- Client navigates to Last Will resources using these links instead of constructing URLs
- Consistent with existing Film/Review HATEOAS implementation

### Last Will Feature Implementation

The Last Will feature follows the MQTT pattern:

1. **REST API for Last Will CRUD** (`/api/users/{userId}/lastwill`)
   - `PUT` - Create/update last will message
   - `GET` - Retrieve current last will
   - `DELETE` - Remove last will

2. **WebSocket Association** (`/api/users/{userId}/lastwill/code`)
   - `POST` - Generate a temporary 64-char hex code (valid for 10 seconds)
   - Client sends this code via WebSocket to associate the connection with the user's last will

3. **Broadcast on Unexpected Disconnect**
   - When a WebSocket connection drops unexpectedly (without logout), the server broadcasts the last will message to all connected clients
   - Clean logout suppresses the broadcast

4. **WebSocket Message Types** (defined in `ws_message_schema.json`)
   - `login` / `logout` — User online/offline notifications
   - `update` — Film review update notification
   - `lastwill` — Broadcast of a user's last will message on unexpected disconnect
   - `user_ws_associate` — Client sends association code to link WebSocket to user's last will
   - `user_ws_associate_result` — Server response confirming or rejecting the association
   - `logout_intent` — Client signals a clean logout (suppresses last will broadcast)
   - `logout_intent_ack` — Server acknowledges the logout intent before closing

### Authentication
- Session-based authentication using Passport.js
- Cookie-based sessions (`cookieAuth`)
- Users can only access their own last will (403 for others)

### Validation
- JSON Schema validation using AJV for all request bodies
- Message constraints: 1-1024 characters