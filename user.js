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
        this.identity = null; // { id, username }
        this.initIdentity();
    }

    async initIdentity() {
        try {
            const me = await window.websim.getCurrentUser();
            this.identity = { id: me.id, username: me.username };
        } catch (e) {
            console.warn('Could not load identity', e);
        }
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
            // auto-select my row when available
            if (this.identity) {
                const myRow = this.users.find(u => u.username === this.identity.username);
                if (myRow) {
                    this.currentUser = myRow;
                    this.saveLocalUser();
                }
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

    async createUser() {
        if (!this.identity) await this.initIdentity();
        const myUsername = this.identity?.username;
        if (!myUsername) return;

        const existing = (this.collection.getList() || []).find(u => u.username === myUsername);
        if (existing) {
            this.currentUser = existing;
            this.saveLocalUser();
            return existing;
        }

        const newRow = {
            mostRecentTransaction: null,
            transactions: [],
            compressedLedger: ''
        };
        const created = await this.collection.create(newRow);
        this.currentUser = created;
        this.saveLocalUser();
        return created;
    }

    switchUser(userId) {
        // restrict to own authored row only
        const user = this.getUserById(userId);
        if (user && this.identity && user.username === this.identity.username) {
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
        const timestamp = Date.now();

        const updatePromises = this.users.map(user => {
            const txs = Array.isArray(user.transactions) ? user.transactions.slice() : [];
            txs.push({
                type: 'credit',
                timestamp,
                amount: amountPerUser,
                data: `Credit distribution: +${amountPerUser} CC`,
            });
            return this.collection.update(user.id, {
                mostRecentTransaction: txs[txs.length - 1],
                transactions: txs
            });
        });

        await Promise.all(updatePromises);
    }

    computeBalance(user) {
        const txs = Array.isArray(user.transactions) ? user.transactions : [];
        return txs.reduce((sum, t) => sum + (t.type === 'credit' ? (t.amount || 0) : 0), 0);
    }
}

export { UserManager };