'use strict';

const db = require('../components/db');

/**
 * Get user's last will
 * @param {number} userId - ID of the user
 * @returns {Promise<{message: string}|null>}
 */
exports.getLastWill = function (userId) {
    return new Promise((resolve, reject) => {
        const sql = "SELECT message FROM last_wills WHERE userId = ?";
        db.get(sql, [userId], (err, row) => {
            if (err) {
                reject(err);
            } else if (!row) {
                resolve(null);
            } else {
                resolve({ message: row.message });
            }
        });
    });
};

/**
 * Set or update user's last will (upsert)
 * @param {number} userId - ID of the user
 * @param {string} message - Last will message
 * @returns {Promise<void>}
 */
exports.upsertLastWill = function (userId, message) {
    return new Promise((resolve, reject) => {
        // Single-statement atomic UPSERT using SQLite's ON CONFLICT
        // PUT is idempotent - we don't need to distinguish create vs update
        const sql = `
            INSERT INTO last_wills (userId, message) 
            VALUES (?, ?)
            ON CONFLICT(userId) DO UPDATE SET 
                message = excluded.message
        `;

        db.run(sql, [userId, message], function (err) {
            if (err) {
                reject(err);
            } else {
                resolve();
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
