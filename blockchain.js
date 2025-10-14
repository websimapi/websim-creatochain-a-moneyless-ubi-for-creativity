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
        this.userRows = this.room.collection('creatochain_userRows_v2');
    }

    async loadChain() {
        return new Promise(resolve => {
            this.userRows.subscribe((rows = []) => {
                const txs = rows.flatMap(r => Array.isArray(r.transactions) ? r.transactions : []);
                // sort by index if present, else timestamp
                txs.sort((a, b) => (a.index ?? a.timestamp) - (b.index ?? b.timestamp));
                this.chain = txs.map((t, i) => ({ ...t, index: t.index ?? i }));
                if (!this.isLoaded) { this.isLoaded = true; resolve(); }
            });
        });
    }

    subscribe(callback) {
        return this.userRows.subscribe((rows = []) => {
            const txs = rows.flatMap(r => Array.isArray(r.transactions) ? r.transactions : []);
            txs.sort((a, b) => (a.index ?? a.timestamp) - (b.index ?? b.timestamp));
            this.chain = txs.map((t, i) => ({ ...t, index: t.index ?? i }));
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
        const latestIndex = this.chain.length > 0 ? this.chain[this.chain.length - 1].index : 0;
        const previousHash = this.chain.length > 0 ? this.chain[this.chain.length - 1].hash : "0";
        const block = new Block(latestIndex + 1, Date.now(), data, previousHash, creatorId);
        block.hash = await block.calculateHash();
        return block;
    }

    async addBlock(newBlock) {
        const creatorRow = this.userRows.getList().find(r => r.id === newBlock.creatorId);
        if (!creatorRow) { console.error('Creator row not found'); return; }

        // permissions safeguard: only allow updates to own row
        const me = await window.websim.getCurrentUser();
        if (creatorRow.username !== me.username) { console.error('Cannot update another user row'); return; }

        const userTxs = Array.isArray(creatorRow.transactions) ? creatorRow.transactions.slice() : [];
        const latestHash = this.chain.length ? this.chain[this.chain.length - 1].hash : "0";
        if (newBlock.previousHash !== latestHash) { console.error('Invalid previousHash'); return; }

        userTxs.push({ ...newBlock });
        await this.userRows.update(creatorRow.id, {
            mostRecentTransaction: { ...newBlock },
            transactions: userTxs
        });

        // recompute global ledger and compress
        const rows = this.userRows.getList();
        const allTxs = rows.flatMap(r => Array.isArray(r.transactions) ? r.transactions : []);
        allTxs.sort((a, b) => (a.index ?? a.timestamp) - (b.index ?? b.timestamp));
        const ledgerString = JSON.stringify(allTxs);
        const compressed = window.LZString ? window.LZString.compressToUTF16(ledgerString) : ledgerString;

        // sync compressedLedger to all user rows
        await Promise.all(rows.map(r => this.userRows.update(r.id, { compressedLedger: compressed })));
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