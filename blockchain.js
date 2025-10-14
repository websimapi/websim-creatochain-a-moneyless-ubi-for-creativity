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
    constructor(room) {
        this.room = room;
        this.chain = [];
        this.isLoaded = false;
        this.collection = this.room.collection('creatochain_blocks_v1');
    }

    async loadChain() {
        return new Promise(resolve => {
            this.collection.subscribe(async (blocks) => {
                if (blocks && blocks.length > 0) {
                    // Sort by index ascending to build the chain correctly
                    this.chain = blocks.sort((a, b) => a.index - b.index);
                } else if (!this.isLoaded && blocks.length === 0) {
                     // Only create genesis if it's the first load and chain is empty
                    await this.createGenesisBlock();
                }
                
                if (!this.isLoaded) {
                    this.isLoaded = true;
                    resolve();
                }
            });
        });
    }

    subscribe(callback) {
        return this.collection.subscribe((blocks) => {
             // always provide sorted chain
            const sortedChain = blocks.sort((a, b) => a.index - b.index);
            this.chain = sortedChain;
            callback(this.chain);
        });
    }

    async createGenesisBlock() {
        const genesisBlock = new Block(0, Date.now(), "Genesis Block: The Universal Canvas is born.", "0");
        genesisBlock.hash = await genesisBlock.calculateHash();
        await this.collection.create({ ...genesisBlock });
    }

    getLatestBlock() {
        if (this.chain.length === 0) return null;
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
        if (latestBlock && newBlock.previousHash !== latestBlock.hash) {
            console.error('New block has invalid previousHash');
            return;
        }

        const newBlockHash = await newBlock.calculateHash();
        if (newBlock.hash !== newBlockHash) {
            console.error('New block has invalid hash');
            return;
        }

        await this.collection.create({ ...newBlock });
    }

    async isChainValid() {
        if (this.chain.length < 2) return true;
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