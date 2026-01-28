'use strict';

var utils = require('../utils/writer.js');
const lastWillService = require('../service/LastWillService.js');

/**
 * GET /api/users/:userId/lastwill
 * Get user's last will message
 */
module.exports.getLastWill = function getLastWill(req, res, next) {
    const userId = parseInt(req.params.userId);

    // Check authorization: user can only access their own last will
    if (req.user.id !== userId) {
        utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'You can only access your own last will' }] }, 403);
        return;
    }

    lastWillService.getLastWill(userId)
        .then(function (lastWill) {
            if (!lastWill) {
                utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'No last will found' }] }, 404);
            } else {
                utils.writeJson(res, lastWill, 200);
            }
        })
        .catch(function (err) {
            utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': err.message || err }] }, 500);
        });
};

/**
 * PUT /api/users/:userId/lastwill
 * Set or update user's last will message (upsert)
 */
module.exports.upsertLastWill = function upsertLastWill(req, res, next) {
    const userId = parseInt(req.params.userId);
    const message = req.body.message;

    // Check authorization
    if (req.user.id !== userId) {
        utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'You can only modify your own last will' }] }, 403);
        return;
    }

    // Validate message
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
        utils.writeJson(res, { errors: [{ 'param': 'message', 'msg': 'Message is required and cannot be empty' }] }, 400);
        return;
    }

    if (message.length > 1024) {
        utils.writeJson(res, { errors: [{ 'param': 'message', 'msg': 'Message cannot exceed 1024 characters' }] }, 400);
        return;
    }

    lastWillService.upsertLastWill(userId, message.trim())
        .then(function (result) {
            if (result.created) {
                utils.writeJson(res, { message: message.trim() }, 201);
            } else {
                utils.writeJson(res, { message: message.trim() }, 200);
            }
        })
        .catch(function (err) {
            utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': err.message || err }] }, 500);
        });
};

/**
 * DELETE /api/users/:userId/lastwill
 * Delete user's last will message
 */
module.exports.deleteLastWill = function deleteLastWill(req, res, next) {
    const userId = parseInt(req.params.userId);

    // Check authorization
    if (req.user.id !== userId) {
        utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'You can only delete your own last will' }] }, 403);
        return;
    }

    lastWillService.deleteLastWill(userId)
        .then(function (deleted) {
            if (!deleted) {
                utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'No last will found' }] }, 404);
            } else {
                utils.writeJson(res, null, 204);
            }
        })
        .catch(function (err) {
            utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': err.message || err }] }, 500);
        });
};

/**
 * POST /api/users/:userId/lastwill/code
 * Generate a temporary code for WebSocket association
 */
module.exports.getLastWillCode = function getLastWillCode(req, res, next) {
    const userId = parseInt(req.params.userId);

    // Check authorization
    if (req.user.id !== userId) {
        utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'You can only get a code for your own last will' }] }, 403);
        return;
    }

    lastWillService.generateCode(userId)
        .then(function (result) {
            utils.writeJson(res, { code: result.code, expiresAt: result.expiresAt }, 200);
        })
        .catch(function (err) {
            if (err === 'NO_LAST_WILL') {
                utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': 'You must set a last will before getting a code' }] }, 404);
            } else {
                utils.writeJson(res, { errors: [{ 'param': 'Server', 'msg': err.message || err }] }, 500);
            }
        });
};
