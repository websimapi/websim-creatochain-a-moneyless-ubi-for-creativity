import { Blockchain } from 'app/blockchain';
import { UserManager } from 'app/user';

class App {
    constructor() {
        this.userManager = new UserManager();
        this.blockchain = new Blockchain();
        this.CREATION_REWARD = 100;
        this.creationSound = new Audio('creation-sound.mp3');

        this.init();
    }

    async init() {
        await this.blockchain.loadChain();
        this.userManager.loadUsers();

        this.cacheDOM();
        this.bindEvents();
        this.render();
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
            this.currentUserInfo.innerHTML = `
                <p><strong>User:</strong> ${currentUser.name}</p>
                <p><strong>Credits (CC):</strong> ${currentUser.balance.toLocaleString()}</p>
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
                <span>${user.balance.toLocaleString()} CC</span>
            `;
            if (currentUser && user.id === currentUser.id) {
                li.classList.add('active');
            }
            this.userList.appendChild(li);
        });
    }

    renderBlockchain() {
        this.blockchainContainer.innerHTML = '';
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
        this.totalBlocksEl.textContent = this.blockchain.chain.length;
        this.totalUsersEl.textContent = this.userManager.getUsers().length;
    }

    updateCreateButtonState() {
        this.createBlockBtn.disabled = !this.userManager.getCurrentUser();
    }

    handleNewUser(e) {
        e.preventDefault();
        const name = this.newUserNameInput.value.trim();
        if (name) {
            this.userManager.createUser(name);
            this.newUserNameInput.value = '';
            this.render();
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

            this.userManager.distributeCredits(this.CREATION_REWARD);
            this.creationSound.play();

            this.creationContent.value = '';
            this.toggleMining(false);
            this.render();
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