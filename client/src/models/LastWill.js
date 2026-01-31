/**
 * Constructor function for LastWill objects
 * @param {string} message - The last will message to be broadcast on connection drop
 */
function LastWill({ message } = {}) {
    this.message = message;
}

export { LastWill }
