(function() {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const scoreSpan = document.getElementById('scoreValue');

    // ----- GAME CONFIGURATION -----
    const ROWS = 6;
    const COLS = 6;
    const TILE_SIZE = canvas.width / COLS; // 60px for 360 canvas
    const COLORS = [
      '#F94144', // red / strawberry
      '#F9C74F', // yellow / lemon
      '#43AA8B', // green / lime
      '#577590', // blue / blueberry
      '#F9844A', // orange
      '#9B5DE5'  // purple / grape
    ];
    const EMPTY = -1;

    // ----- GAME STATE -----
    let board = [];
    let score = 0;

    // Selection state
    let selectedRow = -1;
    let selectedCol = -1;

    // Animation / lock flag
    let processingMove = false;

    // ----- HELPER: create empty board -----
    function createEmptyBoard() {
      return Array(ROWS).fill().map(() => Array(COLS).fill(EMPTY));
    }

    // ----- Random candy type (0 to COLORS.length-1) -----
    function randomCandy() {
      return Math.floor(Math.random() * COLORS.length);
    }

    // ----- Fill board with random candies, avoiding initial matches -----
    function fillBoardNoMatches() {
      const newBoard = createEmptyBoard();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          let candy;
          do {
            candy = randomCandy();
          } while (
            (c >= 2 && newBoard[r][c-1] === candy && newBoard[r][c-2] === candy) ||
            (r >= 2 && newBoard[r-1][c] === candy && newBoard[r-2][c] === candy)
          );
          newBoard[r][c] = candy;
        }
      }
      return newBoard;
    }

    // ----- Reset whole game -----
    function resetGame() {
      board = fillBoardNoMatches();
      score = 0;
      updateScore();
      clearSelection();
      processingMove = false;
      // Ensure no matches exist (shouldn't, but safety)
      removeAllMatchesAndRefill();
      drawBoard();
    }

    // ----- Clear selected tile -----
    function clearSelection() {
      selectedRow = -1;
      selectedCol = -1;
    }

    // ----- Update score display -----
    function updateScore() {
      scoreSpan.textContent = score;
    }

    // ----- Swap two cells in the board (mutates) -----
    function swapCells(r1, c1, r2, c2) {
      const temp = board[r1][c1];
      board[r1][c1] = board[r2][c2];
      board[r2][c2] = temp;
    }

    // ----- Check if two positions are adjacent (not diagonal) -----
    function isAdjacent(r1, c1, r2, c2) {
      return (Math.abs(r1 - r2) + Math.abs(c1 - c2)) === 1;
    }

    // ----- Get all matched cells (returns Set of "row,col" strings) -----
    function getMatchSet(boardGrid) {
      const matches = new Set();

      // Horizontal matches (3 or more in a row)
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS - 2; c++) {
          const val = boardGrid[r][c];
          if (val === EMPTY) continue;
          let len = 1;
          while (c + len < COLS && boardGrid[r][c + len] === val) len++;
          if (len >= 3) {
            for (let i = 0; i < len; i++) {
              matches.add(`${r},${c + i}`);
            }
          }
          c += len - 1; // skip ahead
        }
      }

      // Vertical matches (3 or more in column)
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS - 2; r++) {
          const val = boardGrid[r][c];
          if (val === EMPTY) continue;
          let len = 1;
          while (r + len < ROWS && boardGrid[r + len][c] === val) len++;
          if (len >= 3) {
            for (let i = 0; i < len; i++) {
              matches.add(`${r + i},${c}`);
            }
          }
          r += len - 1;
        }
      }
      return matches;
    }

    // ----- Remove matches, apply gravity, refill empty top cells -----
    function removeAllMatchesAndRefill() {
      let anyMatches = false;
      while (true) {
        const matchSet = getMatchSet(board);
        if (matchSet.size === 0) break;

        anyMatches = true;
        // Add points: 10 points per matched candy
        score += matchSet.size * 10;
        updateScore();

        // Remove matched candies (set to EMPTY)
        matchSet.forEach(cellKey => {
          const [rr, cc] = cellKey.split(',').map(Number);
          board[rr][cc] = EMPTY;
        });

        // Gravity: for each column, move candies down
        for (let c = 0; c < COLS; c++) {
          const columnValues = [];
          // collect non-empty values from bottom to top? Better collect from top to bottom and filter
          for (let r = 0; r < ROWS; r++) {
            if (board[r][c] !== EMPTY) {
              columnValues.push(board[r][c]);
            }
          }
          // Fill from bottom up
          for (let r = ROWS - 1; r >= 0; r--) {
            if (columnValues.length > 0) {
              board[r][c] = columnValues.pop();
            } else {
              board[r][c] = EMPTY;
            }
          }
        }

        // Refill empty cells (top rows) with new random candies
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (board[r][c] === EMPTY) {
              board[r][c] = randomCandy();
            }
          }
        }
        // Continue loop to remove any new chain matches
      }
      return anyMatches;
    }

    // ----- Attempt to perform a swap and process matches -----
    function trySwapAndResolve(r1, c1, r2, c2) {
      // Swap temporarily
      swapCells(r1, c1, r2, c2);

      // Check if this swap creates at least one match
      const matchSet = getMatchSet(board);
      if (matchSet.size > 0) {
        // Valid swap: clear selection, then process matches + refill
        clearSelection();
        processingMove = true;
        // Remove matches and cascade
        removeAllMatchesAndRefill();
        processingMove = false;
        drawBoard();
        return true;
      } else {
        // No match: swap back (invalid move)
        swapCells(r1, c1, r2, c2);
        // Keep selection? Better to clear selection to avoid confusion, but we can also keep.
        // Usually keeping selection may be annoying, so clear.
        clearSelection();
        drawBoard();
        return false;
      }
    }

    // ----- Handle canvas click / touch -----
    function handleCanvasInteraction(e) {
      if (processingMove) {
        // If currently processing cascades, ignore input
        return;
      }

      // Get coordinates relative to canvas
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;   // canvas physical vs CSS
      const scaleY = canvas.height / rect.height;

      let clientX, clientY;

      if (e.touches) {
        // Touch event
        if (e.touches.length === 0) return;
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
        e.preventDefault(); // prevent scrolling
      } else {
        // Mouse event
        clientX = e.clientX;
        clientY = e.clientY;
      }

      // Calculate canvas pixel coordinates
      const canvasX = (clientX - rect.left) * scaleX;
      const canvasY = (clientY - rect.top) * scaleY;

      const col = Math.floor(canvasX / TILE_SIZE);
      const row = Math.floor(canvasY / TILE_SIZE);

      if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
        // Click outside grid: clear selection
        clearSelection();
        drawBoard();
        return;
      }

      // If no tile selected yet
      if (selectedRow === -1 || selectedCol === -1) {
        // Select this tile
        selectedRow = row;
        selectedCol = col;
        drawBoard();
        return;
      }

      // A tile is already selected
      const sRow = selectedRow, sCol = selectedCol;

      // If same tile clicked again -> deselect
      if (sRow === row && sCol === col) {
        clearSelection();
        drawBoard();
        return;
      }

      // Check adjacency
      if (!isAdjacent(sRow, sCol, row, col)) {
        // Not adjacent: change selection to new tile
        selectedRow = row;
        selectedCol = col;
        drawBoard();
        return;
      }

      // Adjacent: attempt swap
      const success = trySwapAndResolve(sRow, sCol, row, col);
      if (!success) {
        // Invalid swap (no match), selection already cleared inside function.
        // Optionally flash or just redraw.
        drawBoard();
      }
      // If success, board updated and drawn inside trySwapAndResolve.
    }

    // ----- Drawing functions -----
    function drawBoard() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw grid lines softly
      ctx.shadowColor = 'rgba(0,0,0,0.2)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = c * TILE_SIZE;
          const y = r * TILE_SIZE;
          const candyType = board[r][c];

          // Draw rounded square background
          ctx.shadowColor = 'rgba(0,0,0,0.25)';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetX = 1;
          ctx.shadowOffsetY = 2;

          // Tile base
          ctx.fillStyle = '#FEE3C0';
          ctx.beginPath();
          ctx.roundRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6, 12);
          ctx.fill();

          // Reset shadow for candy
          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = 8;
          ctx.shadowOffsetX = 1;
          ctx.shadowOffsetY = 2;

          if (candyType !== EMPTY) {
            // Draw candy circle
            const centerX = x + TILE_SIZE/2;
            const centerY = y + TILE_SIZE/2;
            const radius = TILE_SIZE * 0.35;

            // Main candy gradient
            const gradient = ctx.createRadialGradient(centerX - 4, centerY - 4, radius * 0.2, centerX, centerY, radius);
            gradient.addColorStop(0, '#FFF9E6');
            gradient.addColorStop(0.7, COLORS[candyType]);
            gradient.addColorStop(1, '#4A2C2A');

            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.fill();

            // Highlight
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
            ctx.beginPath();
            ctx.arc(centerX - 5, centerY - 6, radius * 0.25, 0, Math.PI*2);
            ctx.fillStyle = '#FFFFFFCC';
            ctx.fill();

            // Little shine
            ctx.beginPath();
            ctx.arc(centerX - 2, centerY - 8, radius * 0.12, 0, Math.PI*2);
            ctx.fillStyle = '#FFFFFFF0';
            ctx.fill();
          }

          // Selection highlight
          if (selectedRow === r && selectedCol === c) {
            ctx.shadowColor = 'rgba(255, 215, 0, 0.9)';
            ctx.shadowBlur = 14;
            ctx.strokeStyle = '#FFD700';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.roundRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6, 14);
            ctx.stroke();

            // extra glow
            ctx.shadowColor = '#FFB347';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = '#FFF7B0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6, 14);
            ctx.stroke();
          }
        }
      }

      // Reset shadow
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Draw subtle border around canvas
      ctx.strokeStyle = '#D49B6A';
      ctx.lineWidth = 3;
      ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 24);
      ctx.stroke();
    }

    // helper for rounded rect
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (w < 2 * r) r = w / 2;
      if (h < 2 * r) r = h / 2;
      this.moveTo(x + r, y);
      this.lineTo(x + w - r, y);
      this.quadraticCurveTo(x + w, y, x + w, y + r);
      this.lineTo(x + w, y + h - r);
      this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.lineTo(x + r, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - r);
      this.lineTo(x, y + r);
      this.quadraticCurveTo(x, y, x + r, y);
      this.closePath();
      return this;
    };

    // ----- Event Listeners -----
    function bindEvents() {
      // Mouse events
      canvas.addEventListener('click', handleCanvasInteraction);

      // Touch events for mobile
      canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        handleCanvasInteraction(e);
      }, { passive: false });

      // Reset button
      document.getElementById('resetButton').addEventListener('click', () => {
        resetGame();
        drawBoard();
      });
    }

    // ----- Initial start -----
    function initialGame() {
      board = fillBoardNoMatches();
      score = 0;
      updateScore();
      clearSelection();
      processingMove = false;
      // Safety removal (shouldn't have matches)
      removeAllMatchesAndRefill();
      drawBoard();
    }

    // Run everything
    bindEvents();
    initialGame();
  })();