/**
 * Constructor function for UserWsCode objects
 * @param {string} code - 64-character hex code for WebSocket association
 * @param {number} expiresAt - Unix timestamp (milliseconds) when the code expires
 */
function UserWsCode({ code, expiresAt } = {}) {

    this.code = code;
    this.expiresAt = expiresAt;

}

export { UserWsCode }
