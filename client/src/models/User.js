/**
 * Constructor function for new User objects
 * @param {number} id unique ID of the user
 * @param {string} name the name of the user
 * @param {string} email the email of the user
 * @param {string} self HATEOAS link to user resource
 * @param {string} lastWill HATEOAS link to user's last will
 * @param {string} lastWillCode HATEOAS link to generate WebSocket association code
*/
function User({ id, name, email, self, lastWill, lastWillCode } = {}) {

    this.userId = id;
    this.userName = name;
    this.userEmail = email;
    this.self = self;
    this.lastWill = lastWill;
    this.lastWillCode = lastWillCode;

}

export { User }