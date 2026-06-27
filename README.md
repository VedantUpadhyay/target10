# Target 10 - The Ultimate Arithmetic Challenge

Target 10 is a premium, single-page web game designed to test your mental math and arithmetic skills. Players are given four random digits and must combine them using standard arithmetic operators and parentheses to make exactly 10 (or a custom target of their choice!).

## Live Demo & Interface Features

- **Glassmorphic UI**: A dark theme built with vibrant neon gradients, smooth hover effects, and modern typography.
- **Zen / Minimal Mode**: Toggle a distraction-free sandbox view that hides sidebars and statistics, scaling the game workspace to let you focus 100% on the math.
- **Dynamic Variable Targets**: Click and edit the Target card to set any target number between 1 and 999. The game automatically recomputes possible solutions and validates your formulas in real-time as you type.
- **Flexible Sandboxed Drag-and-Drop**: 
  - Drag digits to rearrange their order.
  - Drag operators (`+`, `-`, `×`, `÷`) and brackets (`(`, `)`) to place them directly in the closest logical gap.
  - Dragging an operator or bracket directly on top of another **replaces** it.
- **Algebraic Limits**: To prevent mathematical clutter, the workspace enforces a strict limit of at most 3 active binary operators (the mathematical maximum for 4 digits).
- **Symbolic Algebraic Deduplication**: Using randomized equivalence testing, the solver filters out duplicate solutions that are algebraically equivalent (e.g. bracket variations or commutative swaps), presenting only unique, meaningful solutions.
- **Incremental Hints**: Stuck? Reveal a structural pattern hint (e.g. `(? + ?) × (? - ?)`) that guides you without spoiling the numbers.
- **Persistent State**: Solved scores, game level, custom operator configurations, target settings, and minimal mode preferences are automatically saved in `localStorage` and restored on page refresh.

## Game Levels

Choose from six levels with varying operator constraints on the sidebar:
1. **Level 1: Addition & Subtraction** (`+`, `-`)
2. **Level 2: Add, Subtract & Multiply** (`+`, `-`, `×`)
3. **Level 3: Standard Arithmetic** (`+`, `-`, `×`, `÷`)
4. **Level 4: No Addition** (`-`, `×`, `÷`)
5. **Level 5: No Subtraction** (`+`, `×`, `÷`)
6. **Level 6: Multiplication & Division** (`×`, `÷`)

## How to Play

1. Open `index.html` in any modern web browser.
2. Drag digits to reorder them inside the workspace.
3. Drag operators and brackets from the drawer into the gaps between digits.
4. Click on any operator or bracket in the workspace to remove it.
5. The workspace evaluates your formula in real-time. Once you construct a valid expression using all 4 digits that equals the target, a solution slot is revealed!
6. Try to find up to 5 unique algebraic solutions to fully solve the puzzle.
