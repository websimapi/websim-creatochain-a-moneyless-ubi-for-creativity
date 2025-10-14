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
        // Status Panel
        this.userWallet = document.getElementById('user-wallet');
        this.networkStats = document.getElementById('network-stats');
        // The form to initialize is dynamically created, so we'll need an event listener on userWallet.
        
        // Creation Panel
        this.creationForm = document.getElementById('creation-form');
        this.creationContent = document.getElementById('creation-content');
        this.createBlockBtn = document.getElementById('create-block-btn');
        this.miningSpinner = document.getElementById('mining-spinner');

        // Blockchain Explorer
        this.blockchainContainer = document.getElementById('blockchain-container');
    }

    bindEvents() {
        this.creationForm.addEventListener('submit', (e) => this.handleNewCreation(e));
        // Use event delegation for the dynamically added init button
        this.userWallet.addEventListener('click', (e) => {
            if (e.target && e.target.id === 'init-wallet-btn') {
                e.preventDefault();
                this.handleNewUser();
            }
        });
        
        window.addEventListener('beforeunload', () => {
            if (this.unsubscribeBlockchain) this.unsubscribeBlockchain();
            if (this.unsubscribeUsers) this.unsubscribeUsers();
        });
    }

    render() {
        this.renderStatusPanel();
        this.renderBlockchain();
        this.updateCreateButtonState();
    }

    renderStatusPanel() {
        const currentUser = this.userManager.getCurrentUser();
        if (currentUser && currentUser.username) {
            const name = currentUser.username;
            const balance = Number(this.userManager.computeBalance(currentUser) || 0).toLocaleString();
            this.userWallet.innerHTML = `
                <div class="user-info">
                    <img src="https://images.websim.com/avatar/${name}" class="avatar" alt="${name}'s avatar" onerror="this.style.display='none'">
                    <div>
                        <p><strong>${name}</strong></p>
                        <p><strong>CC:</strong> ${balance}</p>
                    </div>
                </div>
            `;
        } else if (currentUser) {
            // User exists but username not loaded yet.
            this.userWallet.innerHTML = `<div class="user-info">Loading...</div>`;
        } else {
            this.userWallet.innerHTML = `
                <div>
                    <p>Join the canvas to start creating.</p>
                    <button id="init-wallet-btn">Initialize Wallet</button>
                </div>
            `;
        }

        const totalBlocks = this.blockchain.chain?.length || 0;
        const totalUsers = this.userManager.getUsers()?.length || 0;
        this.networkStats.innerHTML = `
            <div class="stat-item">
                <span>${totalBlocks}</span>
                <label>Blocks</label>
            </div>
            <div class="stat-item">
                <span>${totalUsers}</span>
                <label>Creators</label>
            </div>
        `;
    }

    renderBlockchain() {
        this.blockchainContainer.innerHTML = '';
        if (!this.blockchain.chain) return;
        
        this.blockchain.chain.slice().reverse().forEach(block => {
            const blockEl = document.createElement('div');
            blockEl.classList.add('block');
            
            const creator = this.userManager.getUserById(block.creatorId);
            const creatorName = creator ? creator.username : 'Genesis';
            const timestamp = new Date(block.timestamp).toLocaleString();

            blockEl.innerHTML = `
                <div class="block-header">
                    <span class="block-index">#${block.index}</span>
                    <span class="block-creator">${creatorName}</span>
                    <span>${timestamp}</span>
                </div>
                <p class="block-content">${this.escapeHTML(block.data)}</p>
                <div class="block-hash" title="${block.hash}">Hash: ${block.hash.substring(0, 30)}...</div>
            `;
            this.blockchainContainer.appendChild(blockEl);
        });
    }

    updateCreateButtonState() {
        this.createBlockBtn.disabled = !this.userManager.getCurrentUser();
    }

    async handleNewUser() {
        const initBtn = document.getElementById('init-wallet-btn');
        if (initBtn) {
            initBtn.disabled = true;
            initBtn.textContent = 'Initializing...';
        }
        await this.userManager.createUser(); // ensure my row exists using authenticated username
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