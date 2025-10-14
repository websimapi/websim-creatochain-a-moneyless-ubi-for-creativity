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

        // AI Tools
        this.aiToolsContainer = document.getElementById('ai-tools');
        this.aiToolPanel = document.getElementById('ai-tool-panel');
        this.activeAiTool = null;

        // Blockchain Explorer
        this.blockchainContainer = document.getElementById('blockchain-container');
    }

    bindEvents() {
        this.creationForm.addEventListener('submit', (e) => this.handleNewCreation(e));
        
        // AI Tools event delegation
        this.aiToolsContainer.addEventListener('click', e => {
            if (e.target.matches('.ai-tool-btn')) {
                this.toggleAiTool(e.target.dataset.tool);
            }
        });

        this.aiToolPanel.addEventListener('click', e => {
            if (e.target.id === 'ai-generate-btn') {
                this.handleAiGeneration();
            }
            if (e.target.id === 'ai-broadcast-btn') {
                this.handleNewAiCreation(e.target.dataset.type, e.target.dataset.content, e.target.dataset.prompt);
            }
        });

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

            let contentHTML = '';
            // For backwards compatibility with old string data
            if (typeof block.data === 'string') {
                contentHTML = `<p class="block-content">${this.escapeHTML(block.data)}</p>`;
            } else if (typeof block.data === 'object' && block.data !== null) {
                switch (block.data.type) {
                    case 'image':
                        contentHTML = `
                            <p class="block-content">
                                <em>${this.escapeHTML(block.data.prompt || '')}</em>
                                <img src="${block.data.url}" alt="${this.escapeHTML(block.data.prompt || 'AI Generated Image')}">
                            </p>`;
                        break;
                    case 'tts':
                        contentHTML = `
                            <p class="block-content">
                                <em>${this.escapeHTML(block.data.prompt || '')}</em>
                                <audio controls src="${block.data.url}"></audio>
                            </p>`;
                        break;
                    case 'ai_text':
                    case 'text':
                    default:
                         contentHTML = `<p class="block-content">${this.escapeHTML(block.data.content)}</p>`;
                        break;
                }
            }

            blockEl.innerHTML = `
                <div class="block-header">
                    <span class="block-index">#${block.index}</span>
                    <span class="block-creator">${creatorName}</span>
                    <span>${timestamp}</span>
                </div>
                ${contentHTML}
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
        if (!content) return;
        
        const data = { type: 'text', content };

        this.toggleMining(true);
        await this.addCreationToBlockchain(data);
        this.creationContent.value = '';
        this.toggleMining(false);
    }

    async handleNewAiCreation(type, content, prompt) {
        const data = { type, prompt };
        if (type === 'image' || type === 'tts') {
            data.url = content;
        } else {
            data.content = content;
        }

        this.toggleAiTool(null); // Close panel
        this.toggleMining(true);
        await this.addCreationToBlockchain(data);
        this.toggleMining(false);
    }

    async addCreationToBlockchain(data) {
        const currentUser = this.userManager.getCurrentUser();
        if (!currentUser) {
            console.error("No current user found");
            this.toggleMining(false); // Make sure to unlock UI
            return;
        }

        const newBlock = await this.blockchain.createBlock(data, currentUser.id);
        await this.blockchain.addBlock(newBlock);
        await this.userManager.distributeCredits(this.CREATION_REWARD);
        this.creationSound.play();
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

    // AI Tool Methods
    toggleAiTool(tool) {
        document.querySelectorAll('.ai-tool-btn').forEach(btn => btn.classList.remove('active'));

        if (this.activeAiTool === tool || tool === null) {
            this.activeAiTool = null;
            this.aiToolPanel.style.display = 'none';
            this.aiToolPanel.innerHTML = '';
        } else {
            this.activeAiTool = tool;
            document.querySelector(`.ai-tool-btn[data-tool="${tool}"]`).classList.add('active');
            this.aiToolPanel.style.display = 'block';
            this.renderAiToolPanel(tool);
        }
    }

    renderAiToolPanel(tool) {
        let panelContent = '';
        switch (tool) {
            case 'text':
                panelContent = `
                    <h3>AI Text Generation</h3>
                    <div class="form-group">
                        <label for="ai-text-prompt">Prompt</label>
                        <textarea id="ai-prompt" placeholder="e.g., A short poem about the moon..."></textarea>
                    </div>
                `;
                break;
            case 'image':
                panelContent = `
                    <h3>AI Image Generation</h3>
                    <div class="form-group">
                        <label for="ai-image-prompt">Prompt</label>
                        <textarea id="ai-prompt" placeholder="e.g., A futuristic city skyline at sunset, digital art..."></textarea>
                    </div>
                `;
                break;
            case 'tts':
                panelContent = `
                    <h3>AI Voice Generation (TTS)</h3>
                    <div class="form-group">
                        <label for="ai-tts-text">Text to Speak</label>
                        <textarea id="ai-prompt" placeholder="e.g., Hello, CreatoChain!"></textarea>
                    </div>
                    <div class="form-group">
                        <label for="ai-tts-voice">Voice</label>
                        <select id="ai-voice">
                            <option value="en-male">English (Male)</option>
                            <option value="en-female">English (Female)</option>
                            <option value="es-male">Spanish (Male)</option>
                            <option value="es-female">Spanish (Female)</option>
                            <option value="fr-male">French (Male)</option>
                            <option value="fr-female">French (Female)</option>
                        </select>
                    </div>
                `;
                break;
        }

        this.aiToolPanel.innerHTML = `
            ${panelContent}
            <div class="ai-actions">
                <button id="ai-generate-btn" ${!this.userManager.getCurrentUser() ? 'disabled' : ''}>Generate</button>
                <div class="spinner" id="ai-spinner" style="display: none;"></div>
            </div>
            <div id="ai-result-preview" style="display: none;"></div>
        `;
    }

    async handleAiGeneration() {
        const promptEl = this.aiToolPanel.querySelector('#ai-prompt');
        const prompt = promptEl.value.trim();
        if (!prompt) return;

        const generateBtn = this.aiToolPanel.querySelector('#ai-generate-btn');
        const spinner = this.aiToolPanel.querySelector('#ai-spinner');
        const resultPreview = this.aiToolPanel.querySelector('#ai-result-preview');

        generateBtn.disabled = true;
        spinner.style.display = 'block';
        resultPreview.style.display = 'none';
        resultPreview.innerHTML = '';

        try {
            switch (this.activeAiTool) {
                case 'text':
                    const completion = await websim.chat.completions.create({
                        messages: [{ role: 'user', content: prompt }],
                    });
                    this.renderAiResult('ai_text', completion.content, prompt);
                    break;
                case 'image':
                    const imageResult = await websim.imageGen({ prompt });
                    this.renderAiResult('image', imageResult.url, prompt);
                    break;
                case 'tts':
                    const voice = this.aiToolPanel.querySelector('#ai-voice').value;
                    const ttsResult = await websim.textToSpeech({ text: prompt, voice });
                    this.renderAiResult('tts', ttsResult.url, prompt);
                    break;
            }
        } catch (error) {
            console.error('AI generation failed:', error);
            resultPreview.style.display = 'block';
            resultPreview.innerHTML = `<p>Sorry, there was an error generating the content.</p>`;
        } finally {
            generateBtn.disabled = false;
            spinner.style.display = 'none';
        }
    }

    renderAiResult(type, content, prompt) {
        const resultPreview = this.aiToolPanel.querySelector('#ai-result-preview');
        let previewHTML = '';
        let contentData = this.escapeHTML(content);

        switch (type) {
            case 'ai_text':
                previewHTML = `<p>${this.escapeHTML(content)}</p>`;
                break;
            case 'image':
                previewHTML = `<img src="${content}" alt="AI Generated Image">`;
                contentData = content;
                break;
            case 'tts':
                previewHTML = `<audio controls src="${content}"></audio>`;
                contentData = content;
                break;
        }
        
        resultPreview.innerHTML = `
            <h4>Preview</h4>
            ${previewHTML}
            <hr>
            <button id="ai-broadcast-btn" data-type="${type}" data-content="${contentData}" data-prompt="${this.escapeHTML(prompt)}">Add to Canvas</button>
        `;
        resultPreview.style.display = 'block';
    }

    escapeHTML(str) {
        if (!str) return '';
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(str));
        return p.innerHTML;
    }
}

new App();