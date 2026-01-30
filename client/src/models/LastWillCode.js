/**
 * Constructor function for LastWillCode objects
 * @param {string} code - 64-character hex code for WebSocket association
 * @param {number} expiresAt - Unix timestamp (milliseconds) when the code expires
 */
function LastWillCode({ code, expiresAt } = {}) {

    this.code = code;
    this.expiresAt = expiresAt;

}

export { LastWillCode }
