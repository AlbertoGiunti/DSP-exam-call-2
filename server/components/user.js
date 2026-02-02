class User{    
    constructor(id, name, email, hash) {
        if(id)
            this.id = id;

        this.name = name;
        this.email = email;
        
        if(hash)
            this.hash = hash;

        var selfLink = "/api/users/" + this.id;
        this.self =  selfLink;
        this.lastWill = "/api/users/" + this.id + "/lastwill";
        this.lastWillCode = "/api/users/" + this.id + "/lastwill/code";
    }
}

module.exports = User;
