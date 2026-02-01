'use strict';

const WebSocket = require('ws');
const lastWillService = require('../service/LastWillService.js');
const userWsService = require('../service/UserWsService.js');

// Existing login messages map
var loginMessagesMap = new Map();

// Last Will association tracking
const wsToUser = new Map();       // ws -> userId (for associated connections)
const userToWs = new Map();       // userId -> ws (reverse lookup)

// Socket-level suppression (instead of user-level) to avoid race conditions
const suppressLastWill = new WeakSet(); // Set<WebSocket> - sockets marked for clean logout

// Heartbeat configuration (ping-pong keep-alive)
const HEARTBEAT_INTERVAL = 30000;  // Send heartbeat every 30 seconds

var wss = new WebSocket.Server({ port: 5000 })

wss.on('connection', ws => {
    // Mark connection as alive for heartbeat
    ws.isAlive = true;

    // Handle pong response (client is alive)
    ws.on('pong', () => {
        ws.isAlive = true;
    });

    // Inform the newly connected client about all the users who are currently logged in the service
    loginMessagesMap.forEach(function each(message) {
        ws.send(JSON.stringify(message));
    });

    // Handle incoming messages from clients
    ws.on('message', async (data) => {
        try {
            const message = JSON.parse(data.toString());

            // Handle last will association request
            if (message.typeMessage === 'user_ws_associate') {
                await handleLastWillAssociation(ws, message.code);
            }
            // Handle logout intent - mark THIS socket for suppression
            else if (message.typeMessage === 'logout_intent') {
                suppressLastWill.add(ws);
                console.log('Socket marked for clean logout (logout_intent received)');
                // Send acknowledgment
                ws.send(JSON.stringify({
                    typeMessage: 'logout_intent_ack',
                    ok: true
                }));
            }
        } catch (error) {
            console.log('WebSocket message parse error:', error.message);
        }
    });

    // Handle connection close - check for last will broadcast
    ws.on('close', async () => {
        const userId = wsToUser.get(ws);

        if (userId) {
            console.log(`WebSocket closed for user ${userId}`);

            // CRITICAL FIX: Only broadcast if:
            // 1. This socket is NOT marked for clean logout (suppressLastWill)
            // 2. This socket IS the current associated socket for the user
            const isCurrentAssociatedWs = userToWs.get(userId) === ws;
            const isCleanLogout = suppressLastWill.has(ws);

            if (!isCleanLogout && isCurrentAssociatedWs) {
                // Unexpected disconnection from the current associated socket - broadcast last will
                try {
                    const lastWill = await lastWillService.getLastWill(userId);
                    if (lastWill) {
                        const userName = await lastWillService.getUserName(userId);
                        const lastWillMessage = {
                            typeMessage: 'lastwill',
                            userId: userId,
                            userName: userName || 'Unknown',
                            message: lastWill.message
                        };

                        console.log(`Broadcasting last will for user ${userId}: ${lastWill.message}`);

                        // Broadcast to all connected clients
                        wss.clients.forEach(function each(client) {
                            if (client.readyState === WebSocket.OPEN) {
                                client.send(JSON.stringify(lastWillMessage));
                            }
                        });
                    }
                } catch (error) {
                    console.log('Error broadcasting last will:', error.message);
                }
            } else {
                if (isCleanLogout) {
                    console.log(`Clean logout for user ${userId}, suppressing last will`);
                }
                if (!isCurrentAssociatedWs) {
                    console.log(`Non-current socket closed for user ${userId}, ignoring`);
                }
            }

            // Clean up association only if this is the current associated socket
            if (isCurrentAssociatedWs) {
                userToWs.delete(userId);
            }
            wsToUser.delete(ws);
        }
    });

    ws.on('error', (error) => {
        console.log('WebSocket error:', error.message);
    });
});

// Heartbeat: periodically check if clients are still alive
const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
            // Client didn't respond to previous heartbeat - connection is dead
            console.log('Terminating unresponsive WebSocket connection');
            return ws.terminate(); // This triggers 'close' event
        }

        // Mark as not alive, will be set back to true when response received
        ws.isAlive = false;

        // PRODUCTION: Use WebSocket ping frame (browser auto-responds with pong)
        ws.ping();

        // TESTING: Use custom 'pang' message (browser won't auto-respond)
        // This allows testing heartbeat timeout behavior
        // ws.send(JSON.stringify({ typeMessage: 'pang' }));
    });
}, HEARTBEAT_INTERVAL);

// Cleanup heartbeat on server shutdown
wss.on('close', () => {
    clearInterval(heartbeatInterval);
});

/**
 * Handle last will association request
 * @param {WebSocket} ws - The WebSocket connection
 * @param {string} code - The temporary code
 */
async function handleLastWillAssociation(ws, code) {
    const result = userWsService.validateCode(code);

    if (result.valid) {
        // CRITICAL: Remove from suppressLastWill if present (handles logout → login case)
        // Without this, the socket stays marked for "clean logout" and won't broadcast last will
        suppressLastWill.delete(ws);

        // Remove any previous association for this user (but don't delete old ws from wsToUser - it's still tracked)
        const existingWs = userToWs.get(result.userId);
        if (existingWs && existingWs !== ws) {
            // Old socket is no longer the "current" one, but keep it in wsToUser for cleanup
            console.log(`Replacing previous WS association for user ${result.userId}`);
        }

        // Create new association
        wsToUser.set(ws, result.userId);
        userToWs.set(result.userId, ws);

        console.log(`Last will associated for user ${result.userId}`);

        // Send success response
        ws.send(JSON.stringify({
            typeMessage: 'user_ws_associate_result',
            ok: true
        }));
    } else {
        console.log(`Last will association failed: ${result.reason}`);

        // Send failure response
        ws.send(JSON.stringify({
            typeMessage: 'user_ws_associate_result',
            ok: false,
            reason: result.reason
        }));
    }
}

/**
 * Mark a specific WebSocket for clean logout (suppress last will)
 * This is called when logout happens through REST API without WS logout_intent
 * @param {number} userId - The user ID
 */
module.exports.markLoggingOut = function markLoggingOut(userId) {
    const ws = userToWs.get(parseInt(userId));
    if (ws) {
        suppressLastWill.add(ws);
        console.log(`Marked socket for user ${userId} for clean logout via REST`);
    }
};

/**
 * Check if a user has an associated WebSocket connection
 * @param {number} userId - The user ID
 * @returns {boolean}
 */
module.exports.hasAssociation = function hasAssociation(userId) {
    return userToWs.has(parseInt(userId));
};

module.exports.sendAllClients = function sendAllClients(message) {
    wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(message));
        }
    });
};

module.exports.saveMessage = function saveMessage(userId, message) {
    loginMessagesMap.set(parseInt(userId), message);
};

module.exports.getMessage = function getMessage(userId) {
    return loginMessagesMap.get(parseInt(userId));
};

module.exports.deleteMessage = function deleteMessage(userId) {
    loginMessagesMap.delete(parseInt(userId));
};