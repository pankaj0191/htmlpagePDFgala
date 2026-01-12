/**
 * Carbon City Builder - Game Logic
 * Energy-Themed Sudoku Game
 */

// Game State
let gameState = {
    gridSize: 6,
    selectedTile: null,
    currentRound: 1,
    maxRounds: 10,
    score: 0,
    cceScores: {
        reduce: 0,
        reuse: 0,
        recycle: 0,
        remove: 0
    },
    grid: [],
    moveHistory: []
};

// Tile definitions with their properties
const TILES = {
    solar: { icon: '☀️', type: 'generator', energy: 20, emissions: 0, clean: true },
    wind: { icon: '💨', type: 'generator', energy: 15, emissions: 0, clean: true },
    hydro: { icon: '💧', type: 'generator', energy: 25, emissions: 0, clean: true },
    oil: { icon: '🛢️', type: 'generator', energy: 30, emissions: 15, clean: false },
    home: { icon: '🏠', type: 'consumer', energy: -5, emissions: 0, population: true },
    factory: { icon: '🏭', type: 'consumer', energy: -20, emissions: 5, population: false },
    office: { icon: '🏢', type: 'consumer', energy: -10, emissions: 2, population: true },
    powerline: { icon: '⚡', type: 'infrastructure', energy: 0, emissions: 0, connects: true },
    road: { icon: '🛤️', type: 'infrastructure', energy: 0, emissions: 0, connects: false },
    battery: { icon: '🔋', type: 'support', energy: 0, emissions: 0, stores: true },
    research: { icon: '🔬', type: 'innovation', energy: -5, emissions: -5, bonus: 50 },
    recycle: { icon: '♻️', type: 'innovation', energy: 0, emissions: -10, bonus: 30 }
};

/**
 * Show a specific screen and hide others
 */
function showScreen(screenId) {
    // Hide all screens
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });

    // Show target screen
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.add('active');
    }
}

/**
 * Select grid size in setup screen
 */
function selectGridSize(element, size) {
    // Remove active from all options
    document.querySelectorAll('.grid-option').forEach(opt => {
        opt.classList.remove('active');
    });

    // Add active to selected
    element.classList.add('active');
    gameState.gridSize = size;
}

/**
 * Start the game
 */
function startGame() {
    // Reset game state
    gameState.currentRound = 1;
    gameState.score = 2450; // Starting score
    gameState.moveHistory = [];

    // Initialize grid
    initializeGrid();

    // Show game board
    showScreen('game-board-screen');
}

/**
 * Initialize the game grid
 */
function initializeGrid() {
    gameState.grid = [];
    for (let row = 0; row < gameState.gridSize; row++) {
        gameState.grid[row] = [];
        for (let col = 0; col < gameState.gridSize; col++) {
            gameState.grid[row][col] = null;
        }
    }
}

/**
 * Select a tile from the deck
 */
function selectTile(element) {
    // Remove selection from all tiles
    document.querySelectorAll('.tile-option').forEach(tile => {
        tile.classList.remove('selected');
    });

    // Select this tile
    element.classList.add('selected');
    gameState.selectedTile = element.dataset.tile;

    // Update cursor for grid cells
    document.querySelectorAll('.grid-cell.empty').forEach(cell => {
        cell.style.cursor = 'copy';
    });
}

/**
 * Place selected tile on the grid
 */
function placeSelectedTile(cellElement) {
    if (!gameState.selectedTile) {
        showFeedback('Select a tile first', 'error');
        return;
    }

    const row = parseInt(cellElement.dataset.row);
    const col = parseInt(cellElement.dataset.col);
    const tile = TILES[gameState.selectedTile];

    // Validate placement
    const validation = validatePlacement(row, col, gameState.selectedTile);

    if (!validation.valid) {
        showFeedback(validation.reason, 'error');
        cellElement.classList.add('conflict');
        setTimeout(() => cellElement.classList.remove('conflict'), 500);
        return;
    }

    // Place the tile
    cellElement.classList.remove('empty');
    cellElement.classList.add('filled', gameState.selectedTile, 'placing');
    cellElement.onclick = null;

    // Add icon
    cellElement.innerHTML = `<span class="cell-icon">${tile.icon}</span>`;

    // Check for bonuses
    if (validation.bonus > 0) {
        cellElement.innerHTML += `<span class="cell-bonus">↑</span>`;
        showFeedback(`+${validation.bonus} bonus points!`, 'success');
        gameState.score += validation.bonus;
    }

    // Save to history for undo
    gameState.moveHistory.push({
        row,
        col,
        tile: gameState.selectedTile
    });

    // Update grid state
    gameState.grid[row][col] = gameState.selectedTile;

    // Update indicators
    updateIndicators();

    // Clear selection
    document.querySelectorAll('.tile-option').forEach(t => t.classList.remove('selected'));
    gameState.selectedTile = null;

    // Update remaining tiles count
    updateTilesRemaining();

    setTimeout(() => cellElement.classList.remove('placing'), 300);
}

/**
 * Validate tile placement
 */
function validatePlacement(row, col, tileType) {
    const tile = TILES[tileType];
    let valid = true;
    let reason = '';
    let bonus = 0;

    // Rule 1: No duplicate generators in same row or column
    if (tile.type === 'generator') {
        // Check row
        for (let c = 0; c < gameState.gridSize; c++) {
            if (gameState.grid[row] && gameState.grid[row][c] === tileType) {
                valid = false;
                reason = `Duplicate ${tileType} in this row`;
                break;
            }
        }

        // Check column
        if (valid) {
            for (let r = 0; r < gameState.gridSize; r++) {
                if (gameState.grid[r] && gameState.grid[r][col] === tileType) {
                    valid = false;
                    reason = `Duplicate ${tileType} in this column`;
                    break;
                }
            }
        }
    }

    // Rule 3: Adjacency effects
    if (valid && tile.clean) {
        const adjacentClean = checkAdjacentClean(row, col);
        if (adjacentClean > 0) {
            bonus = adjacentClean * 30;
        }
    }

    // Check for pollution penalty (oil near population)
    if (valid && !tile.clean && tile.type === 'generator') {
        const nearPopulation = checkNearPopulation(row, col);
        if (nearPopulation) {
            bonus = -20; // Penalty
        }
    }

    return { valid, reason, bonus };
}

/**
 * Check adjacent cells for clean energy sources
 */
function checkAdjacentClean(row, col) {
    let count = 0;
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    directions.forEach(([dr, dc]) => {
        const newRow = row + dr;
        const newCol = col + dc;

        if (newRow >= 0 && newRow < gameState.gridSize &&
            newCol >= 0 && newCol < gameState.gridSize &&
            gameState.grid[newRow] && gameState.grid[newRow][newCol]) {

            const adjacentTile = TILES[gameState.grid[newRow][newCol]];
            if (adjacentTile && adjacentTile.clean) {
                count++;
            }
        }
    });

    return count;
}

/**
 * Check if near population centers
 */
function checkNearPopulation(row, col) {
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];

    for (const [dr, dc] of directions) {
        const newRow = row + dr;
        const newCol = col + dc;

        if (newRow >= 0 && newRow < gameState.gridSize &&
            newCol >= 0 && newCol < gameState.gridSize &&
            gameState.grid[newRow] && gameState.grid[newRow][newCol]) {

            const adjacentTile = TILES[gameState.grid[newRow][newCol]];
            if (adjacentTile && adjacentTile.population) {
                return true;
            }
        }
    }

    return false;
}

/**
 * Show feedback toast
 */
function showFeedback(message, type = 'info') {
    const toast = document.getElementById('feedback-toast');
    if (!toast) return;

    toast.className = 'feedback-toast ' + type;
    toast.querySelector('.feedback-message').textContent = message;
    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

/**
 * Update game indicators
 */
function updateIndicators() {
    // Calculate energy balance
    let totalEnergy = 0;
    let totalEmissions = 0;

    for (let row = 0; row < gameState.gridSize; row++) {
        for (let col = 0; col < gameState.gridSize; col++) {
            if (gameState.grid[row] && gameState.grid[row][col]) {
                const tile = TILES[gameState.grid[row][col]];
                if (tile) {
                    totalEnergy += tile.energy;
                    totalEmissions += tile.emissions;
                }
            }
        }
    }

    // Update score display
    const scoreValue = document.querySelector('.score-value');
    if (scoreValue) {
        scoreValue.textContent = gameState.score.toLocaleString();
    }
}

/**
 * Update remaining tiles count
 */
function updateTilesRemaining() {
    const emptyCount = document.querySelectorAll('.grid-cell.empty').length;
    const turnInfo = document.querySelector('.turn-info strong');
    if (turnInfo) {
        turnInfo.textContent = emptyCount;
    }
}

/**
 * Undo last move
 */
function undoMove() {
    if (gameState.moveHistory.length === 0) {
        showFeedback('No moves to undo', 'error');
        return;
    }

    const lastMove = gameState.moveHistory.pop();
    const cell = document.querySelector(`[data-row="${lastMove.row}"][data-col="${lastMove.col}"]`);

    if (cell) {
        cell.className = 'grid-cell empty';
        cell.innerHTML = '';
        cell.onclick = function() { placeSelectedTile(this); };
        gameState.grid[lastMove.row][lastMove.col] = null;
        updateTilesRemaining();
        showFeedback('Move undone', 'success');
    }
}

/**
 * Show hint
 */
function showHint() {
    const emptyCells = document.querySelectorAll('.grid-cell.empty');
    if (emptyCells.length === 0) {
        showFeedback('No empty cells', 'error');
        return;
    }

    // Highlight a random empty cell
    const randomCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    randomCell.style.animation = 'validPulse 1s ease 3';

    setTimeout(() => {
        randomCell.style.animation = '';
    }, 3000);

    // Suggest a tile based on row needs
    const row = parseInt(randomCell.dataset.row);
    const suggestions = ['solar', 'wind', 'hydro', 'battery', 'research'];
    const suggestion = suggestions[Math.floor(Math.random() * suggestions.length)];

    showFeedback(`Try placing a ${suggestion} tile`, 'success');
}

/**
 * End the current turn
 */
function endTurn() {
    gameState.currentRound++;

    if (gameState.currentRound > gameState.maxRounds) {
        // Game over - check win condition
        if (gameState.score >= 3500) {
            showScreen('game-end-success-screen');
        } else {
            showScreen('game-end-improve-screen');
        }
    } else {
        // Show round summary
        showScreen('round-summary-screen');
    }
}

/**
 * Proceed to next round
 */
function nextRound() {
    // Update round display
    const roundNumber = document.querySelector('.round-number');
    if (roundNumber) {
        roundNumber.textContent = gameState.currentRound;
    }

    showScreen('game-board-screen');
}

/**
 * Initialize drag and drop for tiles
 */
function initDragAndDrop() {
    const tileOptions = document.querySelectorAll('.tile-option');

    tileOptions.forEach(tile => {
        tile.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', tile.dataset.tile);
            tile.classList.add('dragging');
        });

        tile.addEventListener('dragend', () => {
            tile.classList.remove('dragging');
        });
    });

    const gridCells = document.querySelectorAll('.grid-cell.empty');

    gridCells.forEach(cell => {
        cell.addEventListener('dragover', (e) => {
            e.preventDefault();
            cell.classList.add('drag-over');
        });

        cell.addEventListener('dragleave', () => {
            cell.classList.remove('drag-over');
        });

        cell.addEventListener('drop', (e) => {
            e.preventDefault();
            cell.classList.remove('drag-over');
            const tileType = e.dataTransfer.getData('text/plain');

            if (tileType) {
                gameState.selectedTile = tileType;
                placeSelectedTile(cell);
            }
        });
    });
}

/**
 * Initialize the game on page load
 */
document.addEventListener('DOMContentLoaded', () => {
    // Initialize drag and drop
    initDragAndDrop();

    // Add keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            // Deselect tile
            document.querySelectorAll('.tile-option').forEach(t => t.classList.remove('selected'));
            gameState.selectedTile = null;
        }

        if (e.ctrlKey && e.key === 'z') {
            undoMove();
        }
    });

    // Touch feedback for mobile/tablet
    document.querySelectorAll('.btn, .tile-option, .grid-cell').forEach(el => {
        el.addEventListener('touchstart', function() {
            this.classList.add('touched');
        });

        el.addEventListener('touchend', function() {
            this.classList.remove('touched');
        });
    });

    console.log('Carbon City Builder initialized');
});
