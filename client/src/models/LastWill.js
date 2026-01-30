/**
 * Constructor function for LastWill objects
 * @param {string} message - The last will message to be broadcast on connection drop
 * @param {string} updatedAt - Timestamp of when the last will was last updated (ISO 8601)
 */
function LastWill({ message, updatedAt } = {}) {

    this.message = message;
    this.updatedAt = updatedAt;

}

export { LastWill }
