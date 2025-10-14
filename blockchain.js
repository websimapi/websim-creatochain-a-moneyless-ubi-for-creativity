class Block {
    constructor(index, timestamp, data, previousHash = '', creatorId = null) {
        this.index = index;
        this.timestamp = timestamp;
        this.data = data;
        this.previousHash = previousHash;
        this.creatorId = creatorId;
        this.hash = '';
    }

    async calculateHash() {
        const input = this.index + this.previousHash + this.timestamp + JSON.stringify(this.data) + this.creatorId;
        const encoder = new TextEncoder();
        const data = encoder.encode(input);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
}

class Blockchain {
    constructor() {
        this.chain = [];
        this.STORAGE_KEY = 'creatoChain_blockchain';
    }

    async loadChain() {
        const storedChain = localStorage.getItem(this.STORAGE_KEY);
        if (storedChain) {
            this.chain = JSON.parse(storedChain);
        } else {
            await this.createGenesisBlock();
            this.saveChain();
        }
    }

    saveChain() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.chain));
    }

    async createGenesisBlock() {
        const genesisBlock = new Block(0, Date.now(), "Genesis Block: The Universal Canvas is born.", "0");
        genesisBlock.hash = await genesisBlock.calculateHash();
        this.chain.push(genesisBlock);
    }

    getLatestBlock() {
        return this.chain[this.chain.length - 1];
    }

    async createBlock(data, creatorId) {
        const latestBlock = this.getLatestBlock();
        const newBlock = new Block(
            latestBlock.index + 1,
            Date.now(),
            data,
            latestBlock.hash,
            creatorId
        );
        newBlock.hash = await newBlock.calculateHash();
        return newBlock;
    }

    async addBlock(newBlock) {
        const latestBlock = this.getLatestBlock();
        if (newBlock.previousHash !== latestBlock.hash) {
            console.error('New block has invalid previousHash');
            return;
        }

        const newBlockHash = await newBlock.calculateHash();
        if (newBlock.hash !== newBlockHash) {
            console.error('New block has invalid hash');
            return;
        }

        this.chain.push(newBlock);
        this.saveChain();
    }

    async isChainValid() {
        for (let i = 1; i < this.chain.length; i++) {
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];

            const currentBlockHash = await currentBlock.calculateHash();
            if (currentBlock.hash !== currentBlockHash) {
                return false;
            }

            if (currentBlock.previousHash !== previousBlock.hash) {
                return false;
            }
        }
        return true;
    }
}

export { Block, Blockchain };