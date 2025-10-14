class User {
    constructor(id, name) {
        this.id = id;
        this.name = name;
        this.balance = 0;
    }
}

class UserManager {
    constructor() {
        this.users = [];
        this.currentUser = null;
        this.USERS_STORAGE_KEY = 'creatoChain_users';
        this.CURRENT_USER_ID_KEY = 'creatoChain_currentUserId';
    }

    loadUsers() {
        const storedUsers = localStorage.getItem(this.USERS_STORAGE_KEY);
        if (storedUsers) {
            this.users = JSON.parse(storedUsers);
        }
        const currentUserId = localStorage.getItem(this.CURRENT_USER_ID_KEY);
        if (currentUserId) {
            this.currentUser = this.getUserById(currentUserId);
        }
    }

    saveUsers() {
        localStorage.setItem(this.USERS_STORAGE_KEY, JSON.stringify(this.users));
        if (this.currentUser) {
            localStorage.setItem(this.CURRENT_USER_ID_KEY, this.currentUser.id);
        } else {
            localStorage.removeItem(this.CURRENT_USER_ID_KEY);
        }
    }

    createUser(name) {
        const id = `user_${new Date().getTime()}_${Math.random()}`;
        const newUser = new User(id, name);
        this.users.push(newUser);
        if (!this.currentUser) {
            this.switchUser(id);
        }
        this.saveUsers();
        return newUser;
    }

    switchUser(userId) {
        const user = this.getUserById(userId);
        if (user) {
            this.currentUser = user;
            this.saveUsers();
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

    distributeCredits(totalAmount) {
        if (this.users.length === 0) return;

        const amountPerUser = totalAmount / this.users.length;
        this.users.forEach(user => {
            user.balance += amountPerUser;
        });
        this.saveUsers();
    }
}

export { UserManager };

