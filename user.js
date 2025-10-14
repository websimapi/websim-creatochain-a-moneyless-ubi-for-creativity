class User {
    constructor(id, name) {
        this.id = id;
        this.name = name;
        this.balance = 0;
    }
}

class UserManager {
    constructor(room) {
        this.room = room;
        this.users = [];
        this.currentUser = null;
        this.CURRENT_USER_ID_KEY = 'creatoChain_currentUserId';
        this.collection = this.room.collection('creatochain_userRows_v2');
    }

    async loadUsers() {
        return new Promise(resolve => {
            this.collection.subscribe(users => {
                this.users = users || [];
                // Re-select current user from the new list if they still exist
                if (this.currentUser) {
                    this.currentUser = this.getUserById(this.currentUser.id) || null;
                    if (!this.currentUser) {
                        this.clearLocalUser();
                    }
                }
                resolve();
            });
        });
    }
    
    subscribe(callback) {
        return this.collection.subscribe(users => {
            this.users = users || [];
            if (this.currentUser) {
                this.currentUser = this.getUserById(this.currentUser.id);
            }
            callback(this.users);
        });
    }

    loadLocalUser() {
        const currentUserId = localStorage.getItem(this.CURRENT_USER_ID_KEY);
        if (currentUserId) {
            // Initially, we might not have the full user object, just the ID.
            // The full object will be hydrated when loadUsers is called.
            this.currentUser = { id: currentUserId };
        }
    }

    saveLocalUser() {
        if (this.currentUser) {
            localStorage.setItem(this.CURRENT_USER_ID_KEY, this.currentUser.id);
        } else {
            localStorage.removeItem(this.CURRENT_USER_ID_KEY);
        }
    }
    
    clearLocalUser() {
        this.currentUser = null;
        localStorage.removeItem(this.CURRENT_USER_ID_KEY);
    }

    async createUser(name) {
        const newUser = {
            name,
            balance: 0,
            mostRecentTransaction: null,            // column 1: latest tx (json)
            transactions: [],                       // column 2: all txs for this user (json array)
            compressedLedger: ''                    // column 3: compressed global ledger string
        };
        const createdUser = await this.collection.create(newUser);
        if (!this.currentUser) this.switchUser(createdUser.id);
        return createdUser;
    }

    switchUser(userId) {
        const user = this.getUserById(userId);
        if (user) {
            this.currentUser = user;
            this.saveLocalUser();
        }
    }
    
    getUsers() {
        return this.users;
    }
    
    getUserById(userId) {
        return this.users.find(user => user.id === userId);
    }
    
    getCurrentUser() {
        return this.currentUser;
    }

    async distributeCredits(totalAmount) {
        if (this.users.length === 0) return;

        const amountPerUser = totalAmount / this.users.length;
        
        const updatePromises = this.users.map(user => {
            const newBalance = (user.balance || 0) + amountPerUser;
            return this.collection.update(user.id, { balance: newBalance });
        });

        await Promise.all(updatePromises);
    }
}

export { UserManager };