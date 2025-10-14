import { Blockchain } from 'app/blockchain';
import { UserManager } from 'app/user';

class App {
    constructor() {
        this.room = new WebsimSocket();
        this.userManager = new UserManager(this.room);
        this.blockchain = new Blockchain(this.room);
        this.CREATION_REWARD = 100;
        this.creationSound = new Audio('creation-sound.mp3');
        this.unsubscribeBlockchain = null;
        this.unsubscribeUsers = null;

        this.init();
    }

    async init() {
        this.cacheDOM();
        this.bindEvents();
        
        // Load local state first
        this.userManager.loadLocalUser();
        this.render(); // Initial render with local data

        // Load and subscribe to remote data
        await this.blockchain.loadChain();
        await this.userManager.loadUsers();

        this.unsubscribeBlockchain = this.blockchain.subscribe(() => this.render());
        this.unsubscribeUsers = this.userManager.subscribe(() => this.render());

        this.render(); // Re-render with fresh data
    }

    cacheDOM() {
        // User Panel
        this.currentUserInfo = document.getElementById('current-user-info');
        this.userList = document.getElementById('user-list');
        this.newUserForm = document.getElementById('new-user-form');
        this.newUserNameInput = document.getElementById('new-user-name');

        // Creation Panel
        this.creationForm = document.getElementById('creation-form');
        this.creationContent = document.getElementById('creation-content');
        this.createBlockBtn = document.getElementById('create-block-btn');
        this.miningSpinner = document.getElementById('mining-spinner');

        // Blockchain Explorer
        this.blockchainContainer = document.getElementById('blockchain-container');
        
        // Network Stats
        this.totalBlocksEl = document.getElementById('total-blocks');
        this.totalUsersEl = document.getElementById('total-users');
    }

    bindEvents() {
        this.newUserForm.addEventListener('submit', (e) => this.handleNewUser(e));
        this.creationForm.addEventListener('submit', (e) => this.handleNewCreation(e));
        this.userList.addEventListener('click', (e) => this.handleUserSelection(e));
        
        window.addEventListener('beforeunload', () => {
            if (this.unsubscribeBlockchain) this.unsubscribeBlockchain();
            if (this.unsubscribeUsers) this.unsubscribeUsers();
        });
    }

    render() {
        this.renderUserPanel();
        this.renderBlockchain();
        this.renderStats();
        this.updateCreateButtonState();
    }

    renderUserPanel() {
        // Render current user info
        const currentUser = this.userManager.getCurrentUser();
        if (currentUser) {
            const name = currentUser.name || '(loading...)';
            const balance = Number(currentUser.balance || 0).toLocaleString();
            this.currentUserInfo.innerHTML = `
                <p><strong>User:</strong> ${name}</p>
                <p><strong>Credits (CC):</strong> ${balance}</p>
            `;
        } else {
            this.currentUserInfo.innerHTML = `<p>No user selected. Create or select one below.</p>`;
        }

        // Render user list
        this.userList.innerHTML = '';
        const users = this.userManager.getUsers();
        users.forEach(user => {
            const li = document.createElement('li');
            li.dataset.userId = user.id;
            li.innerHTML = `
                <span>${user.name}</span>
                <span>${user.balance ? user.balance.toLocaleString() : 0} CC</span>
            `;
            if (currentUser && user.id === currentUser.id) {
                li.classList.add('active');
            }
            this.userList.appendChild(li);
        });
    }

    renderBlockchain() {
        this.blockchainContainer.innerHTML = '';
        if (!this.blockchain.chain) return;
        
        this.blockchain.chain.slice().reverse().forEach(block => {
            const blockEl = document.createElement('div');
            blockEl.classList.add('block');
            
            const creator = this.userManager.getUserById(block.creatorId);
            const creatorName = creator ? creator.name : 'Genesis';
            const timestamp = new Date(block.timestamp).toLocaleString();

            blockEl.innerHTML = `
                <div class="block-header">
                    <span class="block-index">#${block.index}</span>
                    <span class="block-creator">By: ${creatorName}</span>
                    <span>${timestamp}</span>
                </div>
                <p class="block-content">${this.escapeHTML(block.data)}</p>
                <div class="block-hash" title="${block.hash}">Hash: ${block.hash.substring(0, 30)}...</div>
            `;
            this.blockchainContainer.appendChild(blockEl);
        });
    }

    renderStats() {
        if (!this.blockchain.chain || !this.userManager.getUsers()) return;
        this.totalBlocksEl.textContent = this.blockchain.chain.length;
        this.totalUsersEl.textContent = this.userManager.getUsers().length;
    }

    updateCreateButtonState() {
        this.createBlockBtn.disabled = !this.userManager.getCurrentUser();
    }

    async handleNewUser(e) {
        e.preventDefault();
        const name = this.newUserNameInput.value.trim();
        if (name) {
            await this.userManager.createUser(name);
            this.newUserNameInput.value = '';
            // No need to call render, subscription will do it.
        }
    }

    handleUserSelection(e) {
        if (e.target.closest('li')) {
            const userId = e.target.closest('li').dataset.userId;
            this.userManager.switchUser(userId);
            this.render();
        }
    }

    async handleNewCreation(e) {
        e.preventDefault();
        const content = this.creationContent.value.trim();
        const currentUser = this.userManager.getCurrentUser();

        if (content && currentUser) {
            this.toggleMining(true);
            
            const newBlock = await this.blockchain.createBlock(content, currentUser.id);
            await this.blockchain.addBlock(newBlock);

            await this.userManager.distributeCredits(this.CREATION_REWARD);
            this.creationSound.play();

            this.creationContent.value = '';
            this.toggleMining(false);
            // No need to call render, subscription will handle it
        }
    }

    toggleMining(isMining) {
        if (isMining) {
            this.createBlockBtn.disabled = true;
            this.createBlockBtn.textContent = 'Creating...';
            this.miningSpinner.style.display = 'block';
        } else {
            this.createBlockBtn.disabled = false;
            this.createBlockBtn.textContent = 'Create & Broadcast';
            this.miningSpinner.style.display = 'none';
        }
        this.updateCreateButtonState();
    }

    escapeHTML(str) {
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(str));
        return p.innerHTML;
    }
}

new App();