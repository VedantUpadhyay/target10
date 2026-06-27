/* ==========================================================================
   Target 10 Game - Core JavaScript Application
   ========================================================================== */

// --- Levels Configuration ---
const LEVELS = [
  {
    name: "Level 1: Addition & Subtraction",
    desc: "Reach 10 using only addition (+) and subtraction (-). Try to find all possible equations!",
    ops: ['+', '-']
  },
  {
    name: "Level 2: Add, Subtract & Multiply",
    desc: "Reach 10 using addition (+), subtraction (-), and multiplication (×).",
    ops: ['+', '-', '*']
  },
  {
    name: "Level 3: Standard Arithmetic",
    desc: "Reach 10 using addition (+), subtraction (-), multiplication (×), and division (÷).",
    ops: ['+', '-', '*', '/']
  },
  {
    name: "Level 4: No Addition",
    desc: "Reach 10 without using addition. Subtract, multiply, and divide are active.",
    ops: ['-', '*', '/']
  },
  {
    name: "Level 5: No Subtraction",
    desc: "Reach 10 without using subtraction. Add, multiply, and divide are active.",
    ops: ['+', '*', '/']
  },
  {
    name: "Level 6: Multiplication & Division",
    desc: "Reach 10 using only multiplication (×) and division (÷). This is a tough one!",
    ops: ['*', '/']
  }
];

// --- State Management ---
const state = {
  digits: [],            // The 4 active puzzle digits, e.g. [3, 7, 5, 4]
  target: 10,            // The target value to reach
  allowedOps: [],        // Operators active for the current puzzle
  allSolutions: [],      // Precomputed unique solutions [{ canonicalStr, formattedStr }]
  foundSolutions: new Set(), // Set of canonicalStrings found by the user
  hintedSolutions: new Set(), // Set of canonicalStrings hinted to the user
  workspace: [],         // Tokens currently in the workspace: [{ type, value, poolIndex }]
  solvedPuzzlesCount: 0, // Persistent score
  activeLevelIndex: 2    // Default: Level 3 (Standard Arithmetic)
};

// --- Drag and Drop State ---
let dragSourceType = null;
let dragSourceIndex = null;
let dragSourceValue = null;

// --- Initialize DOM References ---
const workspaceTrackEl = document.getElementById('workspace-track');
const evalExprEl = document.getElementById('eval-expr');
const evalResultEl = document.getElementById('eval-result');
const evaluationBarEl = document.getElementById('evaluation-bar');
const operatorsGridEl = document.getElementById('operators-grid');
const levelListEl = document.getElementById('level-list');
const levelTitleEl = document.getElementById('current-level-title');
const levelDescEl = document.getElementById('current-level-desc');
const statSolvedCountEl = document.getElementById('stat-solved-count');

const btnClearEl = document.getElementById('btn-clear');
const btnNewEl = document.getElementById('btn-new');
const btnHintEl = document.getElementById('btn-hint');
const btnShowAllEl = document.getElementById('btn-show-all');

const helpModalEl = document.getElementById('help-modal');
const btnHelpEl = document.getElementById('btn-help');

const solutionsModalEl = document.getElementById('solutions-modal');
const allSolutionsListEl = document.getElementById('all-solutions-list');
const solModalDigitsEl = document.getElementById('sol-modal-digits');

const celebrationOverlayEl = document.getElementById('celebration-overlay');
const winDigitsEl = document.getElementById('win-digits');
const winCountEl = document.getElementById('win-count');
const btnNextPuzzleEl = document.getElementById('btn-next-puzzle');

const themeToggleEl = document.getElementById('theme-toggle');

// --- Operators Map for Display ---
const OP_DISPLAY = {
  '+': '+',
  '-': '-',
  '*': '×',
  '/': '÷'
};

// ==========================================================================
// Math Helper Functions
// ==========================================================================

function getPrecedence(op) {
  if (op === '+' || op === '-') return 1;
  if (op === '*' || op === '/') return 2;
  return 4; // Leaf numbers
}

const SYMBOLIC_INPUTS = [
  [2.7182818284, 3.1415926535, 1.4142135623, 1.7320508075],
  [4.6692016091, 1.6180339887, 2.3025850929, 0.5772156649],
  [5.0990195135, 7.3890560989, 0.3678794411, 1.2020569031]
];

function evaluateSymbolic(node, varValues) {
  if (node.type === 'num') {
    return varValues[node.index];
  }
  let leftVal = evaluateSymbolic(node.left, varValues);
  let rightVal = evaluateSymbolic(node.right, varValues);
  let op = node.op;
  
  if (op === '+') return leftVal + rightVal;
  if (op === '-') return leftVal - rightVal;
  if (op === '*') return leftVal * rightVal;
  if (op === '/') {
    if (Math.abs(rightVal) < 1e-12) return NaN;
    return leftVal / rightVal;
  }
  return NaN;
}

function getIdenticalDigitPermutations(digits) {
  let allPerms = [];
  function permute(arr, memo = []) {
    if (arr.length === 0) {
      allPerms.push(memo);
      return;
    }
    for (let i = 0; i < arr.length; i++) {
      let curr = arr.slice();
      let next = curr.splice(i, 1);
      permute(curr.slice(), memo.concat(next));
    }
  }
  permute([0, 1, 2, 3]);
  
  return allPerms.filter(p => {
    return p.every((idx, i) => digits[idx] === digits[i]);
  });
}

function getAlgebraicKey(node, digits) {
  let perms = getIdenticalDigitPermutations(digits);
  let keys = [];
  
  for (let p of perms) {
    let tuple = [];
    let isVal = true;
    for (let set of SYMBOLIC_INPUTS) {
      let varValues = [
        set[p[0]],
        set[p[1]],
        set[p[2]],
        set[p[3]]
      ];
      let val = evaluateSymbolic(node, varValues);
      if (isNaN(val) || !isFinite(val)) {
        isVal = false;
        break;
      }
      tuple.push(Math.round(val * 1e9) / 1e9);
    }
    if (isVal) {
      keys.push(tuple.join(','));
    }
  }
  
  if (keys.length === 0) {
    return null;
  }
  
  keys.sort();
  return keys[0];
}

// Exhaustive solver for 4 digits and allowed operations
function findSolutions(digits, allowedOps) {
  let solutions = new Map(); // canonicalStr -> formattedStr
  
  // Build initial expression trees for the 4 digits
  let initialItems = digits.map((d, idx) => ({
    val: d,
    expr: d.toString(),
    precedence: 4,
    canonical: { type: 'num', val: d, index: idx }
  }));
  
  function search(items) {
    if (items.length === 1) {
      let finalItem = items[0];
      // Target is dynamic, check within floating-point tolerance
      if (Math.abs(finalItem.val - state.target) < 1e-9) {
        let canonicalStr = getAlgebraicKey(finalItem.canonical, digits);
        if (canonicalStr && !solutions.has(canonicalStr)) {
          solutions.set(canonicalStr, finalItem.expr);
        }
      }
      return;
    }
    
    // Choose two distinct items to combine
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        
        let item1 = items[i];
        let item2 = items[j];
        
        // Form a new array excluding items[i] and items[j]
        let nextItems = [];
        for (let k = 0; k < items.length; k++) {
          if (k !== i && k !== j) {
            nextItems.push(items[k]);
          }
        }
        
        // Try all allowed operators to combine item1 and item2 (item1 op item2)
        for (let op of allowedOps) {
          // Div by zero prevention
          if (op === '/' && Math.abs(item2.val) < 1e-9) continue;
          
          let newVal;
          if (op === '+') newVal = item1.val + item2.val;
          else if (op === '-') newVal = item1.val - item2.val;
          else if (op === '*') newVal = item1.val * item2.val;
          else if (op === '/') newVal = item1.val / item2.val;
          
          let opPrecedence = getPrecedence(op);
          
          // Format left operand (wrap if lower precedence)
          let leftStr = item1.expr;
          if (item1.precedence < opPrecedence) {
            leftStr = `(${leftStr})`;
          }
          
          // Format right operand (wrap if lower precedence OR same precedence and non-associative)
          let rightStr = item2.expr;
          if (item2.precedence < opPrecedence || 
             (item2.precedence === opPrecedence && ['-', '/'].includes(op))) {
            rightStr = `(${rightStr})`;
          }
          
          let opSymbol = OP_DISPLAY[op];
          let newExpr = `${leftStr} ${opSymbol} ${rightStr}`;
          
          let combinedItem = {
            val: newVal,
            expr: newExpr,
            precedence: opPrecedence,
            canonical: {
              type: 'op',
              op: op,
              left: item1.canonical,
              right: item2.canonical
            }
          };
          
          nextItems.push(combinedItem);
          search(nextItems);
          nextItems.pop(); // backtrack
        }
      }
    }
  }
  
  search(initialItems);
  
  // Convert map to sorted array of solutions
  let results = Array.from(solutions.entries()).map(([canonicalStr, formattedStr]) => ({
    canonicalStr,
    formattedStr
  }));
  
  // Sort alphabetically by expression for clean indexing
  results.sort((a, b) => a.formattedStr.localeCompare(b.formattedStr));
  return results;
}

// ==========================================================================
// Infix Equation Parser & Evaluator (Shunting-Yard & Stack Evaluation)
// ==========================================================================

function parseAndEvaluate(tokens) {
  if (tokens.length === 0) {
    return { success: false, error: "Empty expression" };
  }
  
  // Match brackets
  let openBrackets = 0;
  for (let t of tokens) {
    if (t.value === '(') openBrackets++;
    if (t.value === ')') {
      openBrackets--;
      if (openBrackets < 0) {
        return { success: false, error: "Unbalanced parentheses: extra ')'" };
      }
    }
  }
  if (openBrackets > 0) {
    return { success: false, error: "Unbalanced parentheses: missing ')'" };
  }
  
  let outputQueue = [];
  let operatorStack = [];
  let prevToken = null;
  
  // Infix to Postfix (RPN) Conversion
  for (let i = 0; i < tokens.length; i++) {
    let token = tokens[i];
    
    if (token.type === 'digit') {
      // Check syntax: number adjacent to number or number adjacent to ')'
      if (prevToken && (prevToken.type === 'digit' || prevToken.value === ')')) {
        return { success: false, error: `Missing operator between ${prevToken.value} and ${token.value}` };
      }
      outputQueue.push({ type: 'num', val: token.value, index: token.poolIndex });
    } else if (token.type === 'bracket' && token.value === '(') {
      if (prevToken && (prevToken.type === 'digit' || prevToken.value === ')')) {
        return { success: false, error: `Missing operator before '('` };
      }
      operatorStack.push(token);
    } else if (token.type === 'bracket' && token.value === ')') {
      if (prevToken && (prevToken.type === 'op' || prevToken.value === '(')) {
        return { success: false, error: `Empty parentheses or operator before ')'` };
      }
      while (operatorStack.length > 0 && operatorStack[operatorStack.length - 1].value !== '(') {
        outputQueue.push(operatorStack.pop());
      }
      if (operatorStack.length === 0) {
        return { success: false, error: "Unbalanced parentheses" };
      }
      operatorStack.pop(); // discard '('
    } else if (token.type === 'op') {
      // Check syntax: operator at start, or consecutive operators, or operator immediately after '('
      if (!prevToken || prevToken.type === 'op' || prevToken.value === '(') {
        return { success: false, error: `Operator '${OP_DISPLAY[token.value]}' is missing a left operand` };
      }
      
      let op = token.value;
      let p_op = getPrecedence(op);
      
      while (operatorStack.length > 0) {
        let top = operatorStack[operatorStack.length - 1];
        if (top.type === 'op') {
          let p_top = getPrecedence(top.value);
          if (p_top >= p_op) {
            outputQueue.push(operatorStack.pop());
          } else {
            break;
          }
        } else {
          break;
        }
      }
      operatorStack.push(token);
    }
    
    prevToken = token;
  }
  
  if (prevToken && prevToken.type === 'op') {
    return { success: false, error: `Operator '${OP_DISPLAY[prevToken.value]}' is missing a right operand` };
  }
  
  while (operatorStack.length > 0) {
    let top = operatorStack.pop();
    if (top.value === '(' || top.value === ')') {
      return { success: false, error: "Unbalanced parentheses" };
    }
    outputQueue.push(top);
  }
  
  // Postfix Stack Evaluation
  let evalStack = [];
  
  for (let item of outputQueue) {
    if (item.type === 'num') {
      evalStack.push({
        val: item.val,
        canonical: { type: 'num', val: item.val, index: item.index }
      });
    } else if (item.type === 'op') {
      if (evalStack.length < 2) {
        return { success: false, error: "Invalid expression structure" };
      }
      let right = evalStack.pop();
      let left = evalStack.pop();
      let op = item.value;
      
      let newVal;
      if (op === '+') newVal = left.val + right.val;
      else if (op === '-') newVal = left.val - right.val;
      else if (op === '*') newVal = left.val * right.val;
      else if (op === '/') {
        if (Math.abs(right.val) < 1e-9) {
          return { success: false, error: "Division by zero" };
        }
        newVal = left.val / right.val;
      }
      
      evalStack.push({
        val: newVal,
        canonical: {
          type: 'op',
          op: op,
          left: left.canonical,
          right: right.canonical
        }
      });
    }
  }
  
  if (evalStack.length !== 1) {
    return { success: false, error: "Invalid expression" };
  }
  
  let finalResult = evalStack[0];
  let canonicalStr = getAlgebraicKey(finalResult.canonical, state.digits);
  
  if (!canonicalStr) {
    return { success: false, error: "Evaluation error" };
  }
  
  return {
    success: true,
    value: finalResult.val,
    canonicalStr: canonicalStr
  };
}

// Replaces all numbers in the equation with '?' to make a structural pattern hint
function makeHintString(expr) {
  return expr.replace(/\d+/g, '?');
}

// ==========================================================================
// Game Mechanics & Solver Loops
// ==========================================================================

// Pulls allowed operators based on sidebar checkbox selections
function loadAllowedOperatorsFromCheckboxes() {
  const ops = [];
  if (document.getElementById('toggle-add').checked) ops.push('+');
  if (document.getElementById('toggle-sub').checked) ops.push('-');
  if (document.getElementById('toggle-mul').checked) ops.push('*');
  if (document.getElementById('toggle-div').checked) ops.push('/');
  state.allowedOps = ops;
}

// Updates sidebar toggles when selecting a preset level
function syncSidebarTogglesWithLevel(level) {
  document.getElementById('toggle-add').checked = level.ops.includes('+');
  document.getElementById('toggle-sub').checked = level.ops.includes('-');
  document.getElementById('toggle-mul').checked = level.ops.includes('*');
  document.getElementById('toggle-div').checked = level.ops.includes('/');
  state.allowedOps = [...level.ops];
}

// Generates a random set of 4 digits that is guaranteed solvable
function generateSolvablePuzzle() {
  let attempts = 0;
  
  // If no operators are checked, warn the user and return empty
  if (state.allowedOps.length === 0) {
    return { digits: [], solutions: [] };
  }
  
  while (attempts < 1000) {
    let digits = [];
    for (let i = 0; i < 4; i++) {
      digits.push(Math.floor(Math.random() * 9) + 1); // 1-9
    }
    
    let solutions = findSolutions(digits, state.allowedOps);
    if (solutions.length > 0) {
      return { digits, solutions };
    }
    attempts++;
  }
  
  // Safe fallback if loop exhausts
  return { digits: [1, 2, 3, 4], solutions: findSolutions([1, 2, 3, 4], state.allowedOps) };
}

// Starts a new puzzle game
function initNewPuzzle() {
  const puzzle = generateSolvablePuzzle();
  
  if (puzzle.digits.length === 0) {
    state.digits = [];
    state.allSolutions = [];
    state.foundSolutions.clear();
    state.hintedSolutions.clear();
    state.workspace = [];
    updateUI();
    return;
  }
  
  state.digits = puzzle.digits;
  state.allSolutions = puzzle.solutions;
  state.foundSolutions.clear();
  state.hintedSolutions.clear();
  
  // Workspace starts populated with the 4 digits
  state.workspace = puzzle.digits.map((d, idx) => ({ type: 'digit', value: d, poolIndex: idx }));
  
  saveWorkspaceState();
  updateUI();
}

// Recalculates all solutions for the current digits and the new target number
function recalculateSolutionsForCurrentDigits() {
  if (state.digits.length === 0) return;
  
  state.allSolutions = findSolutions(state.digits, state.allowedOps);
  state.foundSolutions.clear();
  state.hintedSolutions.clear();
  
  // Reset workspace back to the 4 digits
  state.workspace = state.digits.map((d, idx) => ({ type: 'digit', value: d, poolIndex: idx }));
  
  saveWorkspaceState();
  updateUI();
}

// Checks if the user's workspace contains a valid math formula making 10
function checkRealTimeFormula() {
  // 1. Must use all 4 digits exactly once
  let digitTokens = state.workspace.filter(t => t.type === 'digit');
  if (digitTokens.length !== 4) return;
  
  // Verify distinct indices (0, 1, 2, 3) to ensure no card is reuse-duplicated
  let poolIndices = digitTokens.map(t => t.poolIndex);
  let uniqueIndices = new Set(poolIndices);
  if (uniqueIndices.size !== 4) return;
  
  // 2. Parse and evaluate
  let parseResult = parseAndEvaluate(state.workspace);
  if (parseResult.success && Math.abs(parseResult.value - state.target) < 1e-9) {
    let canonical = parseResult.canonicalStr;
    
    // Find index of matches in precalculated solutions
    let solIndex = state.allSolutions.findIndex(s => s.canonicalStr === canonical);
    if (solIndex !== -1) {
      // Match found!
      if (!state.foundSolutions.has(canonical)) {
        state.foundSolutions.add(canonical);
        state.hintedSolutions.delete(canonical); // Clear from hints since they found it
        
        // Add win animation effects to slots
        triggerSlotFoundAnimation(solIndex);
        
        // Clear workspace with a brief timeout so they can see the success representation
        setTimeout(() => {
          state.workspace = state.digits.map((d, idx) => ({ type: 'digit', value: d, poolIndex: idx }));
          saveWorkspaceState();
          
          // Check if fully solved (all target slots filled)
          let targetSolCount = Math.min(5, state.allSolutions.length);
          if (state.foundSolutions.size >= targetSolCount) {
            triggerFullPuzzleSolve();
          } else {
            updateUI();
          }
        }, 1000);
      }
    }
  }
}

// ==========================================================================
// DOM Render Functions & Animation Triggers
// ==========================================================================

function updateUI() {
  // 1. Render Level headers and update target controls
  document.getElementById('target-val-input').value = state.target;
  document.getElementById('modal-target-val').textContent = state.target;

  if (state.activeLevelIndex !== -1) {
    let activeLvl = LEVELS[state.activeLevelIndex];
    levelTitleEl.textContent = activeLvl.name;
    levelDescEl.textContent = activeLvl.desc.replace(/\b10\b/g, state.target);
  } else {
    levelTitleEl.textContent = "Custom Challenge";
    levelDescEl.textContent = `Reach ${state.target} using your custom selected operator settings.`;
  }
  
  statSolvedCountEl.textContent = state.solvedPuzzlesCount;
  
  statSolvedCountEl.textContent = state.solvedPuzzlesCount;

  // 2. Update active operator buttons based on allowedOps
  const opButtons = operatorsGridEl.querySelectorAll('.op-btn');
  opButtons.forEach(btn => {
    let op = btn.dataset.op;
    if (state.allowedOps.includes(op)) {
      btn.classList.remove('disabled');
      btn.removeAttribute('disabled');
    } else {
      btn.classList.add('disabled');
      btn.setAttribute('disabled', 'true');
    }
  });
  
  // 4. Render Workspace track
  workspaceTrackEl.innerHTML = '';
  state.workspace.forEach((token, index) => {
    let tokenEl = document.createElement('div');
    tokenEl.className = 'eq-token';
    tokenEl.dataset.index = index;
    tokenEl.setAttribute('draggable', 'true');
    
    // Assign color classes
    if (token.type === 'digit') {
      tokenEl.classList.add('token-digit');
      tokenEl.textContent = token.value;
    } else if (token.type === 'op') {
      tokenEl.classList.add('token-op');
      tokenEl.textContent = OP_DISPLAY[token.value];
    } else if (token.type === 'bracket') {
      tokenEl.classList.add('token-bracket');
      tokenEl.textContent = token.value;
    }
    
    // Events
    tokenEl.addEventListener('click', () => handleRemoveToken(index));
    tokenEl.addEventListener('dragstart', handleTokenDragStart);
    tokenEl.addEventListener('dragend', handleTokenDragEnd);
    
    workspaceTrackEl.appendChild(tokenEl);
  });
  
  // 5. Evaluate Expression Real-time Display
  let evalResult = parseAndEvaluate(state.workspace);
  evaluationBarEl.className = 'evaluation-bar';
  
  if (state.workspace.length === 0) {
    evalExprEl.textContent = "...";
    evalResultEl.textContent = "?";
    evalResultEl.className = 'eval-result';
  } else if (!evalResult.success) {
    // Syntax error
    evalExprEl.textContent = buildEquationText(state.workspace);
    evalResultEl.textContent = evalResult.error;
    evalResultEl.className = 'eval-error';
  } else {
    // Valid math
    let formattedExpr = buildEquationText(state.workspace);
    evalExprEl.textContent = formattedExpr;
    
    // Display standard rounding or integer
    let val = evalResult.value;
    let dispVal = Number.isInteger(val) ? val : parseFloat(val.toFixed(3));
    evalResultEl.textContent = dispVal;
    evalResultEl.className = 'eval-result';
    
    if (Math.abs(val - state.target) < 1e-9 && state.workspace.filter(t => t.type === 'digit').length === 4) {
      evaluationBarEl.classList.add('eval-success');
      evalResultEl.textContent = `${state.target}! 🎉`;
      checkRealTimeFormula();
    }
  }
  
  // 6. Render Solutions Grid
  const solutionsGridEl = document.getElementById('solutions-grid');
  solutionsGridEl.innerHTML = '';
  
  let targetCount = Math.min(5, state.allSolutions.length);
  document.getElementById('solutions-count').textContent = `${state.foundSolutions.size} / ${targetCount} (${state.allSolutions.length} total)`;
  
  let percent = targetCount > 0 ? (state.foundSolutions.size / targetCount) * 100 : 0;
  document.getElementById('solutions-progress-fill').style.width = `${percent}%`;
  
  if (state.allSolutions.length === 0) {
    // No solutions state
    let slot = document.createElement('div');
    slot.className = 'solution-slot';
    slot.textContent = state.allowedOps.length === 0 ? "Enable operators to play!" : "No solutions possible";
    solutionsGridEl.appendChild(slot);
    btnHintEl.setAttribute('disabled', 'true');
  } else {
    for (let i = 0; i < targetCount; i++) {
      let sol = state.allSolutions[i];
      let slot = document.createElement('div');
      slot.className = 'solution-slot';
      slot.id = `sol-slot-${i}`;
      
      if (state.foundSolutions.has(sol.canonicalStr)) {
        slot.classList.add('revealed');
        slot.textContent = sol.formattedStr;
      } else if (state.hintedSolutions.has(sol.canonicalStr)) {
        slot.classList.add('hinted');
        slot.textContent = makeHintString(sol.formattedStr);
        slot.setAttribute('title', 'Solve this pattern using the given digits!');
      } else {
        slot.textContent = 'Slot ' + (i + 1);
      }
      solutionsGridEl.appendChild(slot);
    }
    
    // Enable Hint button if there are unsolved solutions left
    let unsolvedCount = targetCount - state.foundSolutions.size;
    if (unsolvedCount > 0) {
      btnHintEl.removeAttribute('disabled');
    } else {
      btnHintEl.setAttribute('disabled', 'true');
    }
  }
  adjustWorkspaceScale();
}

// Automatically scale the size of equation elements to fit on a single line
function adjustWorkspaceScale() {
  workspaceTrackEl.style.setProperty('--scale-factor', '1');
  
  let tokens = Array.from(workspaceTrackEl.querySelectorAll('.eq-token'));
  if (tokens.length === 0) return;
  
  let gap = 12;
  let totalNaturalWidth = 0;
  
  tokens.forEach(tok => {
    totalNaturalWidth += tok.offsetWidth;
  });
  totalNaturalWidth += gap * (tokens.length - 1);
  
  let padding = 40; // 20px padding left + 20px padding right
  let containerWidth = workspaceTrackEl.clientWidth - padding;
  
  if (containerWidth > 0 && totalNaturalWidth > containerWidth) {
    let scaleFactor = containerWidth / totalNaturalWidth;
    scaleFactor = Math.max(0.4, scaleFactor); // Keep readable minimum size
    workspaceTrackEl.style.setProperty('--scale-factor', scaleFactor.toFixed(3));
  } else {
    workspaceTrackEl.style.setProperty('--scale-factor', '1');
  }
}

// Builds readable equation text from workspace tokens
function buildEquationText(tokens) {
  return tokens.map(t => {
    if (t.type === 'digit') return t.value;
    if (t.type === 'op') return OP_DISPLAY[t.value];
    return t.value;
  }).join(' ');
}

// Visual feedback popup on successfully revealing a solution slot
function triggerSlotFoundAnimation(slotIndex) {
  updateUI();
  let slot = document.getElementById(`sol-slot-${slotIndex}`);
  if (slot) {
    slot.style.animation = 'none';
    // Trigger reflow
    void slot.offsetWidth;
    slot.style.animation = 'reveal-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
  }
}

// Celebration overlay trigger when level is solved
function triggerFullPuzzleSolve() {
  state.solvedPuzzlesCount++;
  localStorage.setItem('solvedPuzzlesCount', state.solvedPuzzlesCount);
  
  winDigitsEl.textContent = state.digits.join(', ');
  let targetCount = Math.min(5, state.allSolutions.length);
  winCountEl.textContent = `${state.foundSolutions.size} / ${targetCount}`;
  
  celebrationOverlayEl.classList.add('active');
}

// ==========================================================================
// Interaction Event Handlers
// ==========================================================================

function handleOperatorClick(op) {
  let opCount = state.workspace.filter(t => t.type === 'op').length;
  if (opCount >= 3) return;
  state.workspace.push({ type: 'op', value: op });
  saveWorkspaceState();
  updateUI();
}

function handleBracketClick(bracket) {
  state.workspace.push({ type: 'bracket', value: bracket });
  saveWorkspaceState();
  updateUI();
}

function handleRemoveToken(index) {
  let token = state.workspace[index];
  if (token && token.type === 'digit') return; // Digits cannot be deleted!
  state.workspace.splice(index, 1);
  saveWorkspaceState();
  updateUI();
}

// Level selections
function handleLevelSelect(index) {
  state.activeLevelIndex = index;
  syncSidebarTogglesWithLevel(LEVELS[index]);
  
  // Highlight active level
  const listItems = levelListEl.querySelectorAll('.level-item');
  listItems.forEach((li, idx) => {
    if (idx === index) li.classList.add('active');
    else li.classList.remove('active');
  });
  
  initNewPuzzle();
}

// Custom operator toggle changes
function handleOpToggleChange() {
  state.activeLevelIndex = -1;
  loadAllowedOperatorsFromCheckboxes();
  
  // De-select all presets in Level sidebar
  const listItems = levelListEl.querySelectorAll('.level-item');
  listItems.forEach(li => li.classList.remove('active'));
  
  initNewPuzzle();
}

// Reveal structure hint for an unsolved solution
function handleRevealHint() {
  let targetCount = Math.min(5, state.allSolutions.length);
  
  // Find solutions that are not solved and not hinted yet
  let candidates = [];
  for (let i = 0; i < targetCount; i++) {
    let sol = state.allSolutions[i];
    if (!state.foundSolutions.has(sol.canonicalStr) && !state.hintedSolutions.has(sol.canonicalStr)) {
      candidates.push(sol.canonicalStr);
    }
  }
  
  if (candidates.length > 0) {
    // Pick random candidate
    let rand = candidates[Math.floor(Math.random() * candidates.length)];
    state.hintedSolutions.add(rand);
    updateUI();
  }
}

// Show all solutions modal
function handleShowAllSolutions() {
  document.getElementById('sol-modal-target').textContent = state.target;
  solModalDigitsEl.textContent = state.digits.join(', ');
  allSolutionsListEl.innerHTML = '';
  
  if (state.allSolutions.length === 0) {
    allSolutionsListEl.innerHTML = '<li>No solutions possible under current settings</li>';
  } else {
    state.allSolutions.forEach(sol => {
      let li = document.createElement('li');
      li.textContent = sol.formattedStr;
      allSolutionsListEl.appendChild(li);
    });
  }
  
  solutionsModalEl.classList.add('active');
}

// ==========================================================================
// Drag and Drop Implementations
// ==========================================================================

function handleTokenDragStart(e) {
  let token = e.target;
  dragSourceType = 'workspace';
  dragSourceIndex = parseInt(token.dataset.index);
  e.dataTransfer.effectAllowed = 'move';
  token.classList.add('dragging');
  
  e.dataTransfer.setData('text/plain', JSON.stringify({ source: 'workspace', index: dragSourceIndex }));
}

function handleTokenDragEnd(e) {
  let token = e.target;
  token.classList.remove('dragging');
  dragSourceType = null;
}

// Setup Dragover listener on track background
workspaceTrackEl.addEventListener('dragover', (e) => {
  e.preventDefault();
  workspaceTrackEl.classList.add('drag-over');
});

workspaceTrackEl.addEventListener('dragleave', () => {
  workspaceTrackEl.classList.remove('drag-over');
});

// Helper to find the closest drop target (insert or replace) in the workspace track
function getDropAction(clientX, clientY, droppedType, droppedValue) {
  let tokens = Array.from(workspaceTrackEl.querySelectorAll('.eq-token'));
  if (tokens.length === 0) {
    return { action: 'insert', index: 0 };
  }

  // Find if we are directly over any token bounding box
  let hoverTokenEl = null;
  let hoverIndex = -1;
  for (let i = 0; i < tokens.length; i++) {
    let rect = tokens[i].getBoundingClientRect();
    if (clientX >= rect.left && clientX <= rect.right &&
        clientY >= rect.top && clientY <= rect.bottom) {
      hoverTokenEl = tokens[i];
      hoverIndex = parseInt(hoverTokenEl.dataset.index);
      break;
    }
  }

  if (hoverTokenEl !== null && hoverIndex !== -1) {
    let existing = state.workspace[hoverIndex];
    if (droppedType === 'op' && existing.type === 'op') {
      return { action: 'replace', index: hoverIndex };
    }
    if (droppedType === 'bracket' && existing.type === 'bracket') {
      return { action: 'replace', index: hoverIndex };
    }
    let rect = hoverTokenEl.getBoundingClientRect();
    let midX = rect.left + rect.width / 2;
    if (clientX < midX) {
      let targetIdx = hoverIndex;
      if (droppedType === 'op') {
        targetIdx = Math.max(1, Math.min(tokens.length - 1, targetIdx));
      }
      return { action: 'insert', index: targetIdx };
    } else {
      let targetIdx = hoverIndex + 1;
      if (droppedType === 'op') {
        targetIdx = Math.max(1, Math.min(tokens.length - 1, targetIdx));
      }
      return { action: 'insert', index: targetIdx };
    }
  }

  // Find the closest token by Euclidean distance
  let closestDist = Infinity;
  let closestIndex = -1;
  let insertIndex = tokens.length;

  for (let i = 0; i < tokens.length; i++) {
    let rect = tokens[i].getBoundingClientRect();
    let midX = rect.left + rect.width / 2;
    let midY = rect.top + rect.height / 2;
    let dist = Math.hypot(clientX - midX, clientY - midY);

    if (dist < closestDist) {
      closestDist = dist;
      closestIndex = i;
    }
  }

  // Find insertion point based on horizontal midpoints
  for (let i = 0; i < tokens.length; i++) {
    let rect = tokens[i].getBoundingClientRect();
    let midX = rect.left + rect.width / 2;
    if (clientX < midX) {
      insertIndex = i;
      break;
    }
  }

  // If the closest token is within 50px of the cursor, and is of matching replacement type
  if (closestIndex !== -1 && closestDist < 50) {
    let existing = state.workspace[closestIndex];
    if (droppedType === 'op' && existing.type === 'op') {
      return { action: 'replace', index: closestIndex };
    }
    if (droppedType === 'bracket' && existing.type === 'bracket') {
      return { action: 'replace', index: closestIndex };
    }
  }

  // If dropping an operator, clamp insertion index to [1, tokens.length - 1] so it never goes to the very start or end
  if (droppedType === 'op') {
    insertIndex = Math.max(1, Math.min(tokens.length - 1, insertIndex));
  }

  return { action: 'insert', index: insertIndex };
}

workspaceTrackEl.addEventListener('drop', (e) => {
  e.preventDefault();
  workspaceTrackEl.classList.remove('drag-over');
  
  let data;
  try {
    data = JSON.parse(e.dataTransfer.getData('text/plain'));
  } catch (err) {
    return;
  }
  
  let clientX = e.clientX;
  let clientY = e.clientY;
  
  if (data.source === 'operator-drawer') {
    let dropAction = getDropAction(clientX, clientY, 'op', data.value);
    let opCount = state.workspace.filter(t => t.type === 'op').length;
    
    if (dropAction.action === 'replace') {
      state.workspace[dropAction.index] = { type: 'op', value: data.value };
      saveWorkspaceState();
      updateUI();
    } else if (dropAction.action === 'insert') {
      if (opCount < 3) {
        state.workspace.splice(dropAction.index, 0, { type: 'op', value: data.value });
        saveWorkspaceState();
        updateUI();
      }
    }
  } else if (data.source === 'bracket-drawer') {
    let dropAction = getDropAction(clientX, clientY, 'bracket', data.value);
    
    if (dropAction.action === 'replace') {
      state.workspace[dropAction.index] = { type: 'bracket', value: data.value };
      saveWorkspaceState();
      updateUI();
    } else if (dropAction.action === 'insert') {
      state.workspace.splice(dropAction.index, 0, { type: 'bracket', value: data.value });
      saveWorkspaceState();
      updateUI();
    }
  } else if (data.source === 'workspace') {
    let fromIndex = data.index;
    
    // For local workspace token reordering:
    let tokens = Array.from(workspaceTrackEl.querySelectorAll('.eq-token'));
    let toIndex = tokens.length;
    for (let i = 0; i < tokens.length; i++) {
      let rect = tokens[i].getBoundingClientRect();
      let midX = rect.left + rect.width / 2;
      if (clientX < midX) {
        toIndex = i;
        break;
      }
    }
    
    // If the token being dragged is an operator, clamp toIndex to [1, tokens.length - 1]
    let token = state.workspace[fromIndex];
    if (token && token.type === 'op' && tokens.length > 0) {
      toIndex = Math.max(1, Math.min(tokens.length - 1, toIndex));
    }
    
    if (fromIndex === toIndex) return;
    
    state.workspace.splice(fromIndex, 1);
    if (fromIndex < toIndex) {
      toIndex--;
    }
    state.workspace.splice(toIndex, 0, token);
    saveWorkspaceState();
    updateUI();
  }
});

// Workspace recovery setup to persist work in progress across page refreshes
function saveWorkspaceState() {
  localStorage.setItem('target10_workspace', JSON.stringify(state.workspace));
  localStorage.setItem('target10_digits', JSON.stringify(state.digits));
  localStorage.setItem('target10_target', state.target.toString());
  localStorage.setItem('target10_found', JSON.stringify(Array.from(state.foundSolutions)));
  localStorage.setItem('target10_hinted', JSON.stringify(Array.from(state.hintedSolutions)));
  localStorage.setItem('target10_level', state.activeLevelIndex.toString());
  localStorage.setItem('target10_custom_ops', JSON.stringify(state.allowedOps));
}

function restoreWorkspaceState() {
  try {
    let savedDigits = localStorage.getItem('target10_digits');
    let savedWorkspace = localStorage.getItem('target10_workspace');
    let savedTarget = localStorage.getItem('target10_target');
    let savedFound = localStorage.getItem('target10_found');
    let savedHinted = localStorage.getItem('target10_hinted');
    let savedLevel = localStorage.getItem('target10_level');
    let savedCustomOps = localStorage.getItem('target10_custom_ops');
    
    if (savedDigits && savedWorkspace) {
      state.digits = JSON.parse(savedDigits);
      state.workspace = JSON.parse(savedWorkspace);
      if (savedTarget) {
        state.target = parseInt(savedTarget) || 10;
      }
      
      if (savedLevel !== null) {
        state.activeLevelIndex = parseInt(savedLevel);
      }
      
      // Sync level selection and allowed operators
      if (state.activeLevelIndex !== -1) {
        syncSidebarTogglesWithLevel(LEVELS[state.activeLevelIndex]);
      } else if (savedCustomOps) {
        let ops = JSON.parse(savedCustomOps);
        document.getElementById('toggle-add').checked = ops.includes('+');
        document.getElementById('toggle-sub').checked = ops.includes('-');
        document.getElementById('toggle-mul').checked = ops.includes('*');
        document.getElementById('toggle-div').checked = ops.includes('/');
        state.allowedOps = ops;
      } else {
        loadAllowedOperatorsFromCheckboxes();
      }
      
      // Re-run solver to guarantee solutions match current target & operators
      state.allSolutions = findSolutions(state.digits, state.allowedOps);
      
      if (savedFound) {
        state.foundSolutions = new Set(JSON.parse(savedFound));
      }
      if (savedHinted) {
        state.hintedSolutions = new Set(JSON.parse(savedHinted));
      }
      
      // Highlight the active level item in list
      const listItems = levelListEl.querySelectorAll('.level-item');
      listItems.forEach((li, idx) => {
        if (idx === state.activeLevelIndex) li.classList.add('active');
        else li.classList.remove('active');
      });
      
      return true;
    }
  } catch (e) {
    console.error("Failed to restore session workspace: ", e);
  }
  return false;
}

// ==========================================================================
// Initialization & Click Bindings
// ==========================================================================

// Populates structural Level list in the sidebar
function renderLevelList() {
  levelListEl.innerHTML = '';
  LEVELS.forEach((level, index) => {
    let li = document.createElement('li');
    li.className = 'level-item';
    if (index === state.activeLevelIndex) li.classList.add('active');
    
    let nameSpan = document.createElement('span');
    nameSpan.className = 'level-name';
    nameSpan.textContent = level.name;
    
    let descSpan = document.createElement('span');
    descSpan.className = 'level-desc';
    descSpan.textContent = level.desc.substring(0, 42) + '...';
    
    li.appendChild(nameSpan);
    li.appendChild(descSpan);
    
    li.addEventListener('click', () => handleLevelSelect(index));
    levelListEl.appendChild(li);
  });
}

// Bind modals
function setupModalListeners() {
  // Help Modal
  btnHelpEl.addEventListener('click', () => helpModalEl.classList.add('active'));
  
  // Common Close Buttons
  const closeButtons = document.querySelectorAll('[data-close]');
  closeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      let targetId = btn.dataset.close;
      document.getElementById(targetId).classList.remove('active');
    });
  });
  
  // Close on backdrop overlay click
  const modals = document.querySelectorAll('.modal-overlay');
  modals.forEach(m => {
    m.addEventListener('click', (e) => {
      if (e.target === m) m.classList.remove('active');
    });
  });
}

// Bind core buttons
function setupControlListeners() {
  btnClearEl.addEventListener('click', () => {
    // Reset workspace to original 4 digits
    state.workspace = state.digits.map((d, idx) => ({ type: 'digit', value: d, poolIndex: idx }));
    saveWorkspaceState();
    updateUI();
  });
  
  btnNewEl.addEventListener('click', initNewPuzzle);
  btnHintEl.addEventListener('click', handleRevealHint);
  btnShowAllEl.addEventListener('click', handleShowAllSolutions);
  
  btnNextPuzzleEl.addEventListener('click', () => {
    celebrationOverlayEl.classList.remove('active');
    initNewPuzzle();
  });
  
  // Setup Operator and Bracket Buttons clicks & dragstart
  const opButtons = operatorsGridEl.querySelectorAll('.op-btn');
  opButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      let op = btn.dataset.op;
      if (state.allowedOps.includes(op)) {
        handleOperatorClick(op);
      }
    });
    
    btn.setAttribute('draggable', 'true');
    btn.addEventListener('dragstart', (e) => {
      let op = btn.dataset.op;
      if (!state.allowedOps.includes(op)) {
        e.preventDefault();
        return;
      }
      dragSourceType = 'operator-drawer';
      dragSourceValue = op;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', JSON.stringify({ source: 'operator-drawer', value: op }));
    });
  });
  
  const bracketBtns = document.querySelectorAll('.bracket-btn');
  bracketBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      handleBracketClick(btn.dataset.bracket);
    });
    
    btn.setAttribute('draggable', 'true');
    btn.addEventListener('dragstart', (e) => {
      let bracket = btn.dataset.bracket;
      dragSourceType = 'bracket-drawer';
      dragSourceValue = bracket;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', JSON.stringify({ source: 'bracket-drawer', value: bracket }));
    });
  });
  
  // Setup sidebar checkbox events
  document.getElementById('toggle-add').addEventListener('change', handleOpToggleChange);
  document.getElementById('toggle-sub').addEventListener('change', handleOpToggleChange);
  document.getElementById('toggle-mul').addEventListener('change', handleOpToggleChange);
  document.getElementById('toggle-div').addEventListener('change', handleOpToggleChange);
  
  // Shared Theme Toggle Logic
  function toggleTheme() {
    if (document.body.classList.contains('dark-theme')) {
      document.body.classList.remove('dark-theme');
      document.body.classList.add('light-theme');
      localStorage.setItem('target10_theme', 'light');
    } else {
      document.body.classList.remove('light-theme');
      document.body.classList.add('dark-theme');
      localStorage.setItem('target10_theme', 'dark');
    }
  }
  
  themeToggleEl.addEventListener('click', toggleTheme);
  document.getElementById('theme-toggle-main').addEventListener('click', toggleTheme);
  
  // Setup Minimal/Zen View Toggle
  document.getElementById('btn-minimal').addEventListener('click', () => {
    document.body.classList.toggle('minimal-view');
    let isMinimal = document.body.classList.contains('minimal-view');
    localStorage.setItem('target10_minimal', isMinimal ? 'true' : 'false');
  });

  // Setup Target Value Input Change, Input & Enter listener
  const targetValInput = document.getElementById('target-val-input');
  targetValInput.addEventListener('input', () => {
    let val = parseInt(targetValInput.value);
    if (!isNaN(val) && val >= 1 && val <= 999) {
      if (state.target !== val) {
        state.target = val;
        recalculateSolutionsForCurrentDigits();
      }
    }
  });

  targetValInput.addEventListener('change', () => {
    let val = parseInt(targetValInput.value);
    if (isNaN(val) || val < 1) {
      val = 10;
    }
    if (val > 999) {
      val = 999;
    }
    targetValInput.value = val;
    if (state.target !== val) {
      state.target = val;
      recalculateSolutionsForCurrentDigits();
    }
  });

  targetValInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      targetValInput.blur();
    }
  });
}

// Main launch sequence
function init() {
  // Load Theme
  let savedTheme = localStorage.getItem('target10_theme') || 'dark';
  document.body.className = savedTheme + '-theme';
  
  // Load Minimal View
  let savedMinimal = localStorage.getItem('target10_minimal') === 'true';
  if (savedMinimal) {
    document.body.classList.add('minimal-view');
  }
  
  // Load persist solved score
  let savedScore = localStorage.getItem('solvedPuzzlesCount');
  if (savedScore) {
    state.solvedPuzzlesCount = parseInt(savedScore);
  }
  
  renderLevelList();
  setupModalListeners();
  setupControlListeners();
  
  // Load initial operator set
  syncSidebarTogglesWithLevel(LEVELS[state.activeLevelIndex]);
  
  // Attempt workspace session restore, otherwise generate new puzzle
  if (!restoreWorkspaceState()) {
    initNewPuzzle();
  } else {
    // If restored from storage, load operators matching active checkboxes
    loadAllowedOperatorsFromCheckboxes();
    updateUI();
  }
}

// Run app
window.addEventListener('DOMContentLoaded', init);
window.addEventListener('resize', adjustWorkspaceScale);
