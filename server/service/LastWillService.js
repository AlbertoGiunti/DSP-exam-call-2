'use strict';

const db = require('../components/db');
const crypto = require('crypto');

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
 * Get user's last will
 * @param {number} userId - ID of the user
 * @returns {Promise<{message: string, updatedAt: string}|null>}
 */
exports.getLastWill = function (userId) {
    return new Promise((resolve, reject) => {
        const sql = "SELECT message, updatedAt FROM last_wills WHERE userId = ?";
        db.get(sql, [userId], (err, row) => {
            if (err) {
                reject(err);
            } else if (!row) {
                resolve(null);
            } else {
                resolve({ message: row.message, updatedAt: row.updatedAt });
            }
        });
    });
};

/**
 * Set or update user's last will (upsert)
 * @param {number} userId - ID of the user
 * @param {string} message - Last will message
 * @returns {Promise<{created: boolean}>}
 */
exports.upsertLastWill = function (userId, message) {
    return new Promise((resolve, reject) => {
        const updatedAt = new Date().toISOString();

        // Check if exists first
        const checkSql = "SELECT userId FROM last_wills WHERE userId = ?";
        db.get(checkSql, [userId], (err, row) => {
            if (err) {
                reject(err);
                return;
            }

            if (row) {
                // Update existing
                const updateSql = "UPDATE last_wills SET message = ?, updatedAt = ? WHERE userId = ?";
                db.run(updateSql, [message, updatedAt, userId], function (err) {
                    if (err) reject(err);
                    else resolve({ created: false });
                });
            } else {
                // Insert new
                const insertSql = "INSERT INTO last_wills (userId, message, updatedAt) VALUES (?, ?, ?)";
                db.run(insertSql, [userId, message, updatedAt], function (err) {
                    if (err) reject(err);
                    else resolve({ created: true });
                });
            }
        });
    });
};

/**
 * Delete user's last will
 * @param {number} userId - ID of the user
 * @returns {Promise<boolean>} - true if deleted, false if not found
 */
exports.deleteLastWill = function (userId) {
    return new Promise((resolve, reject) => {
        const sql = "DELETE FROM last_wills WHERE userId = ?";
        db.run(sql, [userId], function (err) {
            if (err) reject(err);
            else resolve(this.changes > 0);
        });
    });
};

/**
 * Generate a temporary code for WebSocket association
 * @param {number} userId - ID of the user
 * @returns {Promise<{code: string, expiresAt: number}>}
 */
exports.generateCode = function (userId) {
    return new Promise((resolve, reject) => {
        // Check if user has a last will first
        this.getLastWill(userId)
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

/**
 * Get user name by ID (helper for broadcast)
 * @param {number} userId - ID of the user
 * @returns {Promise<string|null>}
 */
exports.getUserName = function (userId) {
    return new Promise((resolve, reject) => {
        const sql = "SELECT name FROM users WHERE id = ?";
        db.get(sql, [userId], (err, row) => {
            if (err) reject(err);
            else resolve(row ? row.name : null);
        });
    });
};
