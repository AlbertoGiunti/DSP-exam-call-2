'use strict';

const crypto = require('crypto');
const lastWillService = require('./LastWillService.js');

// In-memory storage for temporary codes
const pendingCodes = new Map();    // code -> { userId, expiresAt }
const userToCodes = new Map();     // userId -> code (one active code per user)

// Cleanup expired codes every 5 seconds
setInterval(() => {
    const now = Date.now();
    for (const [code, data] of pendingCodes) {
        if (data.expiresAt < now) {
            pendingCodes.delete(code);
            userToCodes.delete(data.userId);
        }
    }
}, 5000);

/**
 * Generate a temporary code for WebSocket association
 * @param {number} userId - ID of the user
 * @returns {Promise<{code: string, expiresAt: number}>}
 */
exports.generateCode = function (userId) {
    return new Promise((resolve, reject) => {
        // Check if user has a last will first
        lastWillService.getLastWill(userId)
            .then((lastWill) => {
                if (!lastWill) {
                    reject('NO_LAST_WILL');
                    return;
                }

                // Remove any existing code for this user
                const existingCode = userToCodes.get(userId);
                if (existingCode) {
                    pendingCodes.delete(existingCode);
                }

                // Generate new 64-character code
                const code = crypto.randomBytes(32).toString('hex');
                const expiresAt = Date.now() + 10000; // 10 seconds

                // Store the code
                pendingCodes.set(code, { userId, expiresAt });
                userToCodes.set(userId, code);

                resolve({ code, expiresAt });
            })
            .catch(reject);
    });
};

/**
 * Validate a temporary code
 * @param {string} code - The code to validate
 * @returns {{valid: boolean, userId?: number, reason?: string}}
 */
exports.validateCode = function (code) {
    // Check code length
    if (!code || code.length !== 64) {
        return { valid: false, reason: 'INVALID_CODE_FORMAT' };
    }

    const data = pendingCodes.get(code);

    if (!data) {
        return { valid: false, reason: 'CODE_NOT_FOUND' };
    }

    if (data.expiresAt < Date.now()) {
        // Code expired, clean up
        pendingCodes.delete(code);
        userToCodes.delete(data.userId);
        return { valid: false, reason: 'EXPIRED_CODE' };
    }

    // Valid! Remove code (one-time use)
    pendingCodes.delete(code);
    userToCodes.delete(data.userId);

    return { valid: true, userId: data.userId };
};
