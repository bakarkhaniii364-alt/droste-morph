import React, { useState, useEffect, useRef } from 'react';
import { 
  Sliders, 
  HelpCircle, 
  Sparkles, 
  Settings, 
  ChevronRight, 
  Info, 
  Upload, 
  Download, 
  Image as ImageIcon,
  SlidersHorizontal,
  RefreshCw,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Layers,
  Compass
} from 'lucide-react';

// ==========================================
// Robust Complex Number Math Library
// ==========================================
class Complex {
  constructor(re, im) {
    this.re = re || 0;
    this.im = im || 0;
  }
  abs() { return Math.sqrt(this.re * this.re + this.im * this.im); }
  arg() { return Math.atan2(this.im, this.re); }
}

// ==========================================
// Custom Complex Math Parser & Compiler
// ==========================================
class ComplexParser {
  constructor(input) {
    this.tokens = this.tokenize(input);
    this.pos = 0;
  }

  tokenize(str) {
    const regex = /\s*([0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?|[a-zA-Z]+|[-+*/^()])/g;
    const tokens = [];
    let match;
    while ((match = regex.exec(str)) !== null) {
      tokens.push(match[1]);
    }
    return tokens;
  }

  peek() { return this.tokens[this.pos] || null; }
  consume() { return this.tokens[this.pos++]; }

  parseAST() {
    this.pos = 0;
    try {
      const ast = this.expr();
      if (this.pos < this.tokens.length) throw new Error("Unexpected tokens at end");
      return ast;
    } catch (e) {
      return null;
    }
  }

  expr() {
    let node = this.term();
    while (this.peek() === '+' || this.peek() === '-') {
      const op = this.consume();
      const right = this.term();
      node = { type: 'op', op, left: node, right };
    }
    return node;
  }

  term() {
    let node = this.factor();
    while (this.peek() === '*' || this.peek() === '/') {
      const op = this.consume();
      const right = this.factor();
      node = { type: 'op', op, left: node, right };
    }
    // Implicit multiplication (e.g., 2z, (z+1)(z-1))
    while (this.peek() && !['+', '-', '*', '/', '^', ')'].includes(this.peek())) {
      const right = this.factor();
      node = { type: 'op', op: '*', left: node, right };
    }
    return node;
  }

  factor() {
    let node = this.primary();
    if (this.peek() === '^') {
      this.consume();
      const exponent = this.factor();
      node = { type: 'op', op: '^', left: node, right: exponent };
    }
    return node;
  }

  primary() {
    const token = this.peek();
    if (!token) throw new Error("Unexpected end of formula");

    if (token === '(') {
      this.consume();
      const node = this.expr();
      if (this.consume() !== ')') throw new Error("Unmatched parenthesis");
      return node;
    }

    if (token === '-') {
      this.consume();
      return { type: 'unary', op: '-', expr: this.primary() };
    }
    if (token === '+') {
      this.consume();
      return this.primary();
    }

    if (/^[0-9]/.test(token)) {
      this.consume();
      return { type: 'number', val: parseFloat(token) };
    }

    if (/^[a-zA-Z]/.test(token)) {
      this.consume();
      const lower = token.toLowerCase();
      if (['z', 'c', 'i', 'pi', 'e'].includes(lower)) {
        return { type: 'var', name: lower };
      }

      if (['sin', 'cos', 'tan', 'exp', 'log', 'ln', 'sqrt', 'sinh', 'cosh'].includes(lower)) {
        if (this.peek() !== '(') throw new Error(`Function ${lower} needs parentheses`);
        this.consume(); // Eat '('
        const arg = this.expr();
        if (this.consume() !== ')') throw new Error(`Missing closing parenthesis for ${lower}`);
        return { type: 'func', name: lower === 'ln' ? 'log' : lower, expr: arg };
      }
      throw new Error(`Unknown identifier: ${token}`);
    }

    throw new Error(`Unexpected symbol: ${token}`);
  }
}

// Ultra-fast AST to native JS Compiler for raw float operations (Avoids allocating objects)
function compileAST(node, state = { varCount: 0, code: [] }) {
  if (node.type === 'number') {
    const rName = `r_${state.varCount++}`;
    const iName = `i_${state.varCount++}`;
    state.code.push(`const ${rName} = ${node.val}; const ${iName} = 0;`);
    return [rName, iName];
  }
  
  if (node.type === 'var') {
    const rName = `r_${state.varCount++}`;
    const iName = `i_${state.varCount++}`;
    if (node.name === 'z') {
      state.code.push(`const ${rName} = z_re; const ${iName} = z_im;`);
    } else if (node.name === 'c') {
      state.code.push(`const ${rName} = c_re; const ${iName} = c_im;`);
    } else if (node.name === 'i') {
      state.code.push(`const ${rName} = 0; const ${iName} = 1;`);
    } else if (node.name === 'pi') {
      state.code.push(`const ${rName} = ${Math.PI}; const ${iName} = 0;`);
    } else if (node.name === 'e') {
      state.code.push(`const ${rName} = ${Math.E}; const ${iName} = 0;`);
    }
    return [rName, iName];
  }
  
  if (node.type === 'unary' && node.op === '-') {
    const [er, ei] = compileAST(node.expr, state);
    const rName = `r_${state.varCount++}`;
    const iName = `i_${state.varCount++}`;
    state.code.push(`const ${rName} = -${er}; const ${iName} = -${ei};`);
    return [rName, iName];
  }
  
  if (node.type === 'op') {
    const [lr, li] = compileAST(node.left, state);
    const [rr, ri] = compileAST(node.right, state);
    const rName = `r_${state.varCount++}`;
    const iName = `i_${state.varCount++}`;
    
    if (node.op === '+') {
      state.code.push(`const ${rName} = ${lr} + ${rr}; const ${iName} = ${li} + ${ri};`);
    } else if (node.op === '-') {
      state.code.push(`const ${rName} = ${lr} - ${rr}; const ${iName} = ${li} - ${ri};`);
    } else if (node.op === '*') {
      state.code.push(`const ${rName} = ${lr} * ${rr} - ${li} * ${ri}; const ${iName} = ${lr} * ${ri} + ${li} * ${rr};`);
    } else if (node.op === '/') {
      state.code.push(`
        const denom_${rName} = ${rr} * ${rr} + ${ri} * ${ri};
        const ${rName} = denom_${rName} === 0 ? 9999 : (${lr} * ${rr} + ${li} * ${ri}) / denom_${rName};
        const ${iName} = denom_${rName} === 0 ? 0 : (${li} * ${rr} - ${lr} * ${ri}) / denom_${rName};
      `);
    } else if (node.op === '^') {
      // Complex exponent power: a^b = exp(b * log(a))
      state.code.push(`
        const d_${rName} = Math.sqrt(${lr} * ${lr} + ${li} * ${li});
        const log_r_${rName} = d_${rName} === 0 ? -999 : Math.log(d_${rName});
        const log_i_${rName} = Math.atan2(${li}, ${lr});
        const m_r_${rName} = ${rr} * log_r_${rName} - ${ri} * log_i_${rName};
        const m_i_${rName} = ${rr} * log_i_${rName} + ${ri} * log_r_${rName};
        const exp_r_${rName} = Math.exp(m_r_${rName});
        const ${rName} = exp_r_${rName} * Math.cos(m_i_${rName});
        const ${iName} = exp_r_${rName} * Math.sin(m_i_${rName});
      `);
    }
    return [rName, iName];
  }
  
  if (node.type === 'func') {
    const [er, ei] = compileAST(node.expr, state);
    const rName = `r_${state.varCount++}`;
    const iName = `i_${state.varCount++}`;
    
    if (node.name === 'exp') {
      state.code.push(`
        const exp_r_${rName} = Math.exp(${er});
        const ${rName} = exp_r_${rName} * Math.cos(${ei});
        const ${iName} = exp_r_${rName} * Math.sin(${ei});
      `);
    } else if (node.name === 'log') {
      state.code.push(`
        const d_${rName} = Math.sqrt(${er} * ${er} + ${ei} * ${ei});
        const ${rName} = d_${rName} === 0 ? -999 : Math.log(d_${rName});
        const ${iName} = Math.atan2(${ei}, ${er});
      `);
    } else if (node.name === 'sin') {
      state.code.push(`
        const ${rName} = Math.sin(${er}) * Math.cosh(${ei});
        const ${iName} = Math.cos(${er}) * Math.sinh(${ei});
      `);
    } else if (node.name === 'cos') {
      state.code.push(`
        const ${rName} = Math.cos(${er}) * Math.cosh(${ei});
        const ${iName} = -Math.sin(${er}) * Math.sinh(${ei});
      `);
    } else if (node.name === 'tan') {
      state.code.push(`
        const sin_r_${rName} = Math.sin(${er}) * Math.cosh(${ei});
        const sin_i_${rName} = Math.cos(${er}) * Math.sinh(${ei});
        const cos_r_${rName} = Math.cos(${er}) * Math.cosh(${ei});
        const cos_i_${rName} = -Math.sin(${er}) * Math.sinh(${ei});
        const denom_${rName} = cos_r_${rName} * cos_r_${rName} + cos_i_${rName} * cos_i_${rName};
        const ${rName} = denom_${rName} === 0 ? 9999 : (sin_r_${rName} * cos_r_${rName} + sin_i_${rName} * cos_i_${rName}) / denom_${rName};
        const ${iName} = denom_${rName} === 0 ? 0 : (sin_i_${rName} * cos_r_${rName} - sin_r_${rName} * cos_i_${rName}) / denom_${rName};
      `);
    } else if (node.name === 'sqrt') {
      state.code.push(`
        const d_${rName} = Math.sqrt(${er} * ${er} + ${ei} * ${ei});
        const log_r_${rName} = d_${rName} === 0 ? -999 : Math.log(d_${rName});
        const log_i_${rName} = Math.atan2(${ei}, ${er});
        const m_r_${rName} = 0.5 * log_r_${rName};
        const m_i_${rName} = 0.5 * log_i_${rName};
        const exp_r_${rName} = Math.exp(m_r_${rName});
        const ${rName} = exp_r_${rName} * Math.cos(m_i_${rName});
        const ${iName} = exp_r_${rName} * Math.sin(m_i_${rName});
      `);
    } else if (node.name === 'sinh') {
      state.code.push(`
        const ${rName} = Math.sinh(${er}) * Math.cos(${ei});
        const ${iName} = Math.cosh(${er}) * Math.sin(${ei});
      `);
    } else if (node.name === 'cosh') {
      state.code.push(`
        const ${rName} = Math.cosh(${er}) * Math.cos(${ei});
        const ${iName} = Math.sinh(${er}) * Math.sin(${ei});
      `);
    }
    return [rName, iName];
  }
  
  throw new Error("Unknown node type: " + node.type);
}

function compileFormulaToJS(formulaStr) {
  const parser = new ComplexParser(formulaStr);
  const ast = parser.parseAST();
  if (!ast) return null;
  
  const state = { varCount: 0, code: [] };
  const [outR, outI] = compileAST(ast, state);
  
  const functionBody = `
    return function(z_re, z_im, c_re, c_im, out) {
      ${state.code.join('\n')}
      out[0] = ${outR};
      out[1] = ${outI};
    }
  `;
  try {
    return (new Function(functionBody))();
  } catch (e) {
    return null;
  }
}

// ==========================================
// Coordinate Helper Functions
// ==========================================
const toCanvasCoords = (complex, width, height, bounds) => {
  const px = ((complex.re - bounds.xMin) / (bounds.xMax - bounds.xMin)) * width;
  const py = height - ((complex.im - bounds.yMin) / (bounds.yMax - bounds.yMin)) * height;
  return { x: px, y: py };
};

const toComplexCoords = (px, py, width, height, bounds) => {
  const re = bounds.xMin + (px / width) * (bounds.xMax - bounds.xMin);
  const im = bounds.yMin + ((height - py) / height) * (bounds.yMax - bounds.yMin);
  return new Complex(re, im);
};

// ==========================================
// Border Feathering & Coordinate Wrapping Helpers
// ==========================================
const createFeatheredCanvas = (srcCanvas, featherRatio) => {
  if (featherRatio <= 0) return srcCanvas;
  const width = srcCanvas.width;
  const height = srcCanvas.height;
  const featherX = width * featherRatio;
  const featherY = height * featherRatio;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');

  const imgData = maskCtx.createImageData(width, height);
  const data = imgData.data;

  for (let y = 0; y < height; y++) {
    const distY = Math.min(y, height - 1 - y);
    const alphaY = distY < featherY ? distY / featherY : 1;
    const rowOffset = y * width * 4;

    for (let x = 0; x < width; x++) {
      const distX = Math.min(x, width - 1 - x);
      const alphaX = distX < featherX ? distX / featherX : 1;
      const alpha = Math.min(alphaX, alphaY);

      const idx = rowOffset + x * 4;
      data[idx] = 255;
      data[idx+1] = 255;
      data[idx+2] = 255;
      data[idx+3] = Math.round(alpha * 255);
    }
  }
  maskCtx.putImageData(imgData, 0, 0);

  const featheredCanvas = document.createElement('canvas');
  featheredCanvas.width = width;
  featheredCanvas.height = height;
  const fCtx = featheredCanvas.getContext('2d');

  fCtx.drawImage(srcCanvas, 0, 0);
  fCtx.globalCompositeOperation = 'destination-in';
  fCtx.drawImage(maskCanvas, 0, 0);

  return featheredCanvas;
};

const createHoleFeatheredCanvas = (srcCanvas, centerX, centerY, scale, rotationRad, featherRatio, shape = "rectangle") => {
  const width = srcCanvas.width;
  const height = srcCanvas.height;

  // 1. Create the outer feather mask (white in center, fades to transparent at edges)
  const outerMask = document.createElement('canvas');
  outerMask.width = width;
  outerMask.height = height;
  const oCtx = outerMask.getContext('2d');
  
  const imgData = oCtx.createImageData(width, height);
  const data = imgData.data;
  const featherX = width * featherRatio;
  const featherY = height * featherRatio;

  for (let y = 0; y < height; y++) {
    const distY = Math.min(y, height - 1 - y);
    const alphaY = distY < featherY ? distY / featherY : 1;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const distX = Math.min(x, width - 1 - x);
      const alphaX = distX < featherX ? distX / featherX : 1;
      const alpha = Math.min(alphaX, alphaY);
      const idx = rowOffset + x * 4;
      data[idx] = 255;
      data[idx+1] = 255;
      data[idx+2] = 255;
      data[idx+3] = Math.round(alpha * 255);
    }
  }
  oCtx.putImageData(imgData, 0, 0);

  // 2. Create the hole mask
  const holeMask = document.createElement('canvas');
  holeMask.width = width;
  holeMask.height = height;
  const hCtx = holeMask.getContext('2d');

  // Fill with solid white
  hCtx.fillStyle = '#ffffff';
  hCtx.fillRect(0, 0, width, height);

  // Cut out the feathered hole
  hCtx.save();
  if (shape === "circle") {
    const R = (scale * Math.min(width, height)) / 2;
    const featherWidth = R * featherRatio;
    const rInner = Math.max(0, R - featherWidth);
    const rOuter = R;
    const stopRatio = rOuter > 0 ? rInner / rOuter : 0;

    const grad = hCtx.createRadialGradient(
      centerX * width, centerY * height, 0,
      centerX * width, centerY * height, rOuter
    );
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(stopRatio, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    hCtx.globalCompositeOperation = 'destination-out';
    hCtx.fillStyle = grad;
    hCtx.beginPath();
    hCtx.arc(centerX * width, centerY * height, rOuter, 0, Math.PI * 2);
    hCtx.fill();
  } else {
    hCtx.translate(centerX * width, centerY * height);
    hCtx.scale(scale, scale);
    hCtx.rotate(rotationRad);
    hCtx.translate(-centerX * width, -centerY * height);
    hCtx.globalCompositeOperation = 'destination-out';
    hCtx.drawImage(outerMask, 0, 0);
  }
  hCtx.restore();

  // 3. Apply the hole mask to the source image
  const resultCanvas = document.createElement('canvas');
  resultCanvas.width = width;
  resultCanvas.height = height;
  const rCtx = resultCanvas.getContext('2d');

  rCtx.drawImage(srcCanvas, 0, 0);
  rCtx.globalCompositeOperation = 'destination-in';
  rCtx.drawImage(holeMask, 0, 0);

  return resultCanvas;
};


const wrapCoordinate = (z_re, z_im, z_hole_re, z_hole_im, scale, rotationRad, shape = "rectangle") => {
  let z_ref_re = z_re - z_hole_re;
  let z_ref_im = z_im - z_hole_im;

  const cosRot = Math.cos(rotationRad);
  const sinRot = Math.sin(rotationRad);

  const factor_re = scale * cosRot;
  const factor_im = scale * sinRot;

  const inv_factor_re = cosRot / scale;
  const inv_factor_im = -sinRot / scale;

  let iter = 0;
  const maxIter = 40;

  while (iter < maxIter) {
    const current_z_re = z_ref_re + z_hole_re;
    const current_z_im = z_ref_im + z_hole_im;
    
    let insideBase;
    if (shape === "circle") {
      insideBase = current_z_re * current_z_re + current_z_im * current_z_im <= 4;
    } else {
      insideBase = current_z_re >= -2 && current_z_re <= 2 && current_z_im >= -2 && current_z_im <= 2;
    }

    const up_ref_re = z_ref_re * inv_factor_re - z_ref_im * inv_factor_im;
    const up_ref_im = z_ref_re * inv_factor_im + z_ref_im * inv_factor_re;
    const up_z_re = up_ref_re + z_hole_re;
    const up_z_im = up_ref_im + z_hole_im;
    
    let insideHole;
    if (shape === "circle") {
      insideHole = up_z_re * up_z_re + up_z_im * up_z_im <= 4;
    } else {
      insideHole = up_z_re >= -2 && up_z_re <= 2 && up_z_im >= -2 && up_z_im <= 2;
    }

    if (insideBase && !insideHole) {
      break;
    } else if (insideHole) {
      z_ref_re = up_ref_re;
      z_ref_im = up_ref_im;
    } else {
      const down_ref_re = z_ref_re * factor_re - z_ref_im * factor_im;
      const down_ref_im = z_ref_re * factor_im + z_ref_im * factor_re;
      z_ref_re = down_ref_re;
      z_ref_im = down_ref_im;
    }
    iter++;
  }

  return { re: z_ref_re + z_hole_re, im: z_ref_im + z_hole_im };
};

// ==========================================
// Curated Conformal Mapping Presets
// ==========================================
const PRESETS = {
  escher: {
    name: "Escher Spiral (z^c)",
    formula: "z^c",
    description: "f(z) = (z - z_hole)^c: Mathematically twists the flat Droste plane into a continuous spiral gallery. For Escher's original 'Print Gallery' spiral, set to Warp and use Re(c) = 1.0, Im(c) = -0.882. To UNTANGLE the finished spiral back to a flat grid, set c to Re(c) = 0.562, Im(c) = 0.496!",
  },
  square: {
    name: "Squaring (z²)",
    formula: "z^2",
    description: "f(z) = (z - z_hole)²: Squares complex lengths and doubles argument angles around the hole center. Now cleanly rendered using dynamic inverse solving.",
  },
  cube: {
    name: "Cubic Warp (z³)",
    formula: "z^3",
    description: "f(z) = (z - z_hole)³: Watch space compress and fold into beautiful three-fold rotational shapes around the alignment center.",
  },
  exp: {
    name: "Exponential (e^z)",
    formula: "exp(z)",
    description: "f(z) = e^(z - z_hole): Maps horizontal lines to outgoing rays and vertical lines to concentric circles.",
  },
  log: {
    name: "Principal Log (ln z)",
    formula: "log(z)",
    description: "f(z) = ln(z - z_hole): Warps the photo space inward, turning circles into straight vertical lines.",
  },
  invert: {
    name: "Circle Inversion (1/z)",
    formula: "1/z",
    description: "f(z) = 1/(z - z_hole): Turns your image inside-out around the alignment center.",
  }
};

export default function App() {
  const [selectedPreset, setSelectedPreset] = useState("escher");
  const [formulaInput, setFormulaInput] = useState("z^c");
  const [cReal, setCReal] = useState(1.0);
  const [cImag, setCImag] = useState(-0.882);

  // Viewing coordinates & viewport bounds
  const [zoom, setZoom] = useState(2.2);
  const [gridDensity, setGridDensity] = useState(10);
  const [vizMode, setVizMode] = useState("image"); // "coloring" | "image"
  const [showGrid, setShowGrid] = useState(false);
  const [showAxes, setShowAxes] = useState(true);
  const [wrapMode, setWrapMode] = useState("clamp"); // "clamp" | "repeat" | "mirror"
  
  // Interactive Droste Nesting parameters (Translating and Scaling your pre-cut hole image)
  const [drosteMode, setDrosteMode] = useState("flat"); // "flat" (only recursive stacking) | "warp" (apply complex mapping)
  const [drosteCenterX, setDrosteCenterX] = useState(0.48); // Normalized Center X (0 to 1)
  const [drosteCenterY, setDrosteCenterY] = useState(0.52); // Normalized Center Y (0 to 1)
  const [drosteScale, setDrosteScale] = useState(0.35); // Scale of the sub-image nested in the hole
  const [drosteRotation, setDrosteRotation] = useState(-15); // Rotation of the sub-image in degrees
  const [drosteDepth, setDrosteDepth] = useState(4); // Stacking depth of recursion
  const [drosteFeather, setDrosteFeather] = useState(0.10); // Boundary feathering ratio
  const [morphProgress, setMorphProgress] = useState(1.0); // Conformal Morph Progress (0 to 1)
  const [drosteHoleShape, setDrosteHoleShape] = useState("rectangle"); // "rectangle" | "circle"

  // Custom HD Resolution selections
  const [resolution, setResolution] = useState(512); // 256, 512, 768, 1024
  const [isRendering, setIsRendering] = useState(false);
  const [compileError, setCompileError] = useState(null);

  // Image states
  const [imageLoaded, setImageLoaded] = useState(false);
  const [uploadedImageSrc, setUploadedImageSrc] = useState(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Interactive Coordinate Point Trackers
  const [dragZ, setDragZ] = useState(new Complex(0.8, 0.6));
  const [activeW, setActiveW] = useState(new Complex(0.0, 0.0));
  const [isDrawing, setIsDrawing] = useState(false);

  // References
  const canvasZRef = useRef(null);
  const canvasWRef = useRef(null);
  const uploadedImageRef = useRef(null);

  // Center coordinate shift calculations of Droste hole relative to photo bounds [-2, 2]
  const z_hole_re = 4 * drosteCenterX - 2;
  const z_hole_im = 2 - 4 * drosteCenterY;

  useEffect(() => {
    if (selectedPreset !== "custom" && PRESETS[selectedPreset]) {
      setFormulaInput(PRESETS[selectedPreset].formula);
      if (selectedPreset === "escher") {
        setCReal(1.0);
        setCImag(-0.882);
        setDrosteCenterX(0.48);
        setDrosteCenterY(0.52);
        setDrosteScale(0.35);
        setDrosteRotation(-15);
        setDrosteDepth(4);
        setDrosteFeather(0.10);
        setMorphProgress(1.0);
      }
    }
  }, [selectedPreset]);

  // Re-trigger spatial processing on changes
  useEffect(() => {
    processAndRenderSpace();
  }, [
    formulaInput, 
    zoom, 
    gridDensity, 
    vizMode, 
    showGrid, 
    showAxes, 
    cReal, 
    cImag,
    resolution,
    imageLoaded,
    uploadedImageSrc,
    dragZ,
    wrapMode,
    drosteMode,
    drosteCenterX,
    drosteCenterY,
    drosteScale,
    drosteRotation,
    drosteDepth,
    drosteFeather,
    morphProgress,
    drosteHoleShape
  ]);

  // Handle uploaded image file
  const handleImageFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setUploadedImageSrc(event.target.result);
      const img = new Image();
      img.onload = () => {
        uploadedImageRef.current = img;
        setImageLoaded(true);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageFile(e.dataTransfer.files[0]);
    }
  };

  // Generate gorgeous procedural spatial test target
  const renderTestPatternToBuffer = (ctx, size) => {
    // Elegant deep slate outer base
    ctx.fillStyle = '#0b0f19';
    ctx.fillRect(0, 0, size, size);

    // High contrast radial target lines
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, size * 0.05, half, half, size * 0.7);
    grad.addColorStop(0, '#06b6d4'); // Cyan
    grad.addColorStop(0.3, '#3b82f6'); // Blue
    grad.addColorStop(0.6, '#8b5cf6'); // Violet
    grad.addColorStop(1, '#ec4899'); // Pink
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // High contrast radial alignment lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    for (let r = size * 0.1; r < size * 0.5; r += size * 0.08) {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // High-contrast coordinates quadrant boxes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(half, 0, half, half); // Quad I
    ctx.fillRect(0, half, half, half); // Quad III

    // Polar orientation lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      ctx.moveTo(half, half);
      ctx.lineTo(half + Math.cos(angle) * half, half + Math.sin(angle) * half);
    }
    ctx.stroke();

    // Draw an off-center "hole" representation on the default texture to demonstrate nesting
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size * 0.48, size * 0.52, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
    ctx.font = `bold ${Math.floor(size * 0.04)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText("HOLE HERE", size * 0.48, size * 0.52);

    // Prominent letter symbols to instantly recognize rotational flips
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.floor(size * 0.08)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("R", half * 1.5, half * 0.5);
    ctx.fillText("I", half * 0.5, half * 0.5);
    
    // Smooth high contrast circle
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(half, half, size * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Coarse scan of W-plane to automatically calculate transformed uncropped bounding coordinates
  const computeWarpedBoundsForward = (warpFunc, boundsZ) => {
    let minRe = Infinity;
    let maxRe = -Infinity;
    let minIm = Infinity;
    let maxIm = -Infinity;
    
    const steps = 120;
    const JIT_out = new Float64Array(2);
    
    for (let i = 0; i <= steps; i++) {
      const z_re = -2.0 + (i / steps) * 4.0;
      for (let j = 0; j <= steps; j++) {
        const z_im = -2.0 + (j / steps) * 4.0;
        
        warpFunc(z_re - z_hole_re, z_im - z_hole_im, cReal, cImag, JIT_out);
        const w_re = JIT_out[0];
        const w_im = JIT_out[1];
        
        if (!isNaN(w_re) && !isNaN(w_im) && Math.abs(w_re) < 50 && Math.abs(w_im) < 50) {
          if (w_re < minRe) minRe = w_re;
          if (w_re > maxRe) maxRe = w_re;
          if (w_im < minIm) minIm = w_im;
          if (w_im > maxIm) maxIm = w_im;
        }
      }
    }
    
    // Fallback if no mapping lands in bounds
    if (minRe === Infinity || maxRe === -Infinity) {
      return { xMin: -zoom, xMax: zoom, yMin: -zoom, yMax: zoom };
    }
    
    // Apply 10% padding so edges aren't tightly clipped
    const paddingRe = (maxRe - minRe) * 0.1 || 0.5;
    const paddingIm = (maxIm - minIm) * 0.1 || 0.5;
    
    let finalXMin = minRe - paddingRe;
    let finalXMax = maxRe + paddingRe;
    let finalYMin = minIm - paddingIm;
    let finalYMax = maxIm + paddingIm;
    
    // CRITICAL: Cap warp infinite limits (for singularities like exp or 1/z)
    const capLimit = 7.0;
    if (finalXMin < -capLimit) finalXMin = -capLimit;
    if (finalXMax > capLimit) finalXMax = capLimit;
    if (finalYMin < -capLimit) finalYMin = -capLimit;
    if (finalYMax > capLimit) finalYMax = capLimit;
    
    // Standardize aspect ratio to perfect square box
    const spanX = finalXMax - finalXMin;
    const spanY = finalYMax - finalYMin;
    const maxSpan = Math.max(spanX, spanY);
    const midX = (finalXMin + finalXMax) / 2;
    const midY = (finalYMin + finalYMax) / 2;
    
    return {
      xMin: midX - maxSpan / 2,
      xMax: midX + maxSpan / 2,
      yMin: midY - maxSpan / 2,
      yMax: midY + maxSpan / 2
    };
  };

  const getWrappedTexCoords = (u, v, mode) => {
    if (mode === "repeat") {
      return {
        tu: u - Math.floor(u),
        tv: v - Math.floor(v),
        inside: true
      };
    } else if (mode === "mirror") {
      const mu = Math.abs(u) % 2;
      const mv = Math.abs(v) % 2;
      return {
        tu: mu > 1 ? 2 - mu : mu,
        tv: mv > 1 ? 2 - mv : mv,
        inside: true
      };
    } else { // "clamp" / Void behavior
      return {
        tu: u,
        tv: v,
        inside: u >= 0 && u <= 1 && v >= 0 && v <= 1
      };
    }
  };

  // Main Spatial Warping Engine (Inverse Mapping lookup with unified Pre-Image Tracker)
  const processAndRenderSpace = () => {
    const canvasZ = canvasZRef.current;
    const canvasW = canvasWRef.current;
    if (!canvasZ || !canvasW) return;

    const ctxZ = canvasZ.getContext('2d');
    const ctxW = canvasW.getContext('2d');
    
    // Match requested HD pixel size
    canvasZ.width = resolution;
    canvasZ.height = resolution;
    canvasW.width = resolution;
    canvasW.height = resolution;

    setCompileError(null);
    setIsRendering(true);

    // Compile formula to raw JavaScript float evaluation
    const warpFunc = compileFormulaToJS(formulaInput);
    if (!warpFunc) {
      setCompileError("Math compilation failed. Please verify syntax.");
      setIsRendering(false);
      return;
    }

    // 1. Prepare flat Droste texture offscreen (Z-Plane) recursively stacking copies with feathering
    const flatCanvas = document.createElement('canvas');
    flatCanvas.width = resolution;
    flatCanvas.height = resolution;
    const flatCtx = flatCanvas.getContext('2d');

    flatCtx.fillStyle = '#090d16'; // Dark background
    flatCtx.fillRect(0, 0, resolution, resolution);

    // Determine the base image layer
    const texImg = document.createElement('canvas');
    texImg.width = resolution;
    texImg.height = resolution;
    const texCtx = texImg.getContext('2d');
    if (imageLoaded && uploadedImageRef.current) {
      texCtx.drawImage(uploadedImageRef.current, 0, 0, resolution, resolution);
    } else {
      renderTestPatternToBuffer(texCtx, resolution);
    }

    const cx = drosteCenterX * resolution;
    const cy = drosteCenterY * resolution;
    const rotRad = (drosteRotation * Math.PI) / 180;

    // Apply hole feathering to the texture (smaller instances will draw behind larger ones)
    const holeFeatheredTexImg = createHoleFeatheredCanvas(texImg, drosteCenterX, drosteCenterY, drosteScale, 0, drosteFeather, drosteHoleShape);

    flatCtx.save();

    // Draw from smallest (drosteDepth) to largest (d = -1). Smallest is drawn first (at the bottom).
    for (let d = drosteDepth; d >= -1; d--) {
      flatCtx.save();
      flatCtx.translate(cx, cy);
      const currentScale = Math.pow(drosteScale, d);
      flatCtx.scale(currentScale, currentScale);
      flatCtx.rotate(rotRad * d);
      flatCtx.translate(-cx, -cy);
      
      // The smallest layer has no smaller layer underneath it, so we draw it solid.
      // All other layers use the hole-feathered image so the layers underneath show through.
      if (d === drosteDepth) {
        flatCtx.drawImage(texImg, 0, 0, resolution, resolution);
      } else {
        flatCtx.drawImage(holeFeatheredTexImg, 0, 0, resolution, resolution);
      }
      
      flatCtx.restore();
    }
    
    flatCtx.restore();

    // Capture the processed flat Droste pixel buffer
    const srcData = flatCtx.getImageData(0, 0, resolution, resolution).data;

    // Clear and draw flat Droste composition onto input canvas centered at [-2, 2] x [-2, 2]
    ctxZ.fillStyle = '#090d16';
    ctxZ.fillRect(0, 0, resolution, resolution);

    const bounds = { xMin: -zoom, xMax: zoom, yMin: -zoom, yMax: zoom };
    const rangeX = bounds.xMax - bounds.xMin;
    const rangeY = bounds.yMax - bounds.yMin;

    const scaleCoordsMin = toCanvasCoords(new Complex(-2, -2), resolution, resolution, bounds);
    const scaleCoordsMax = toCanvasCoords(new Complex(2, 2), resolution, resolution, bounds);
    const scaleW = scaleCoordsMax.x - scaleCoordsMin.x;
    const scaleH = scaleCoordsMin.y - scaleCoordsMax.y;

    // Draw the compiled flat Droste onto Z-Plane (centered inside mathematical -2 to 2 domain)
    ctxZ.drawImage(flatCanvas, scaleCoordsMin.x, scaleCoordsMax.y, scaleW, scaleH);

    // 2. Prepare Destination pixel buffer (W)
    const imgDataW = ctxW.createImageData(resolution, resolution);
    const dataW = imgDataW.data;

    const JIT_out = new Float64Array(2);

    // Pre-calculate inverse constants for fast power evaluation (z^c)
    const isSimplePower = formulaInput.trim().toLowerCase() === "z^c";
    let invC_re = 0, invC_im = 0;
    if (isSimplePower) {
      const denom = cReal * cReal + cImag * cImag;
      if (denom > 0) {
        invC_re = cReal / denom;
        invC_im = -cImag / denom;
      }
    }

    // INVERSE MAPPING (Spatial Backward Lookup Loop)
    for (let py = 0; py < resolution; py++) {
      const w_im = bounds.yMax - (py / resolution) * rangeY;
      const rowOffset = py * resolution * 4;
      
      for (let px = 0; px < resolution; px++) {
        const w_re = bounds.xMin + (px / resolution) * rangeX;

        let z_re = w_re;
        let z_im = w_im;

        // Only apply numerical warp solver if Droste mode is set to "warp"
        if (drosteMode === "warp") {
          let z_warp_re = w_re;
          let z_warp_im = w_im;

          if (isSimplePower) {
            // Analytic inverse for fast and clean spiral unwrapping centered at z_hole: z = w^(1/c) + z_hole
            const d = Math.sqrt(w_re * w_re + w_im * w_im);
            const lnR = d === 0 ? -999 : Math.log(d);
            const theta_w = Math.atan2(w_im, w_re);
            const m_re = invC_re * lnR - invC_im * theta_w;
            const m_im = invC_re * theta_w + invC_im * lnR;
            const expR = Math.exp(m_re);
            z_warp_re = expR * Math.cos(m_im) + z_hole_re;
            z_warp_im = expR * Math.sin(m_im) + z_hole_im;
          } else {
            // Numerically solve f(z - z_hole) = w using the Secant Solver
            let z0_re = w_re;
            let z0_im = w_im;
            let z1_re = w_re * 1.01 + 0.001;
            let z1_im = w_im * 1.01 + 0.001;

            warpFunc(z0_re, z0_im, cReal, cImag, JIT_out);
            let fv0_re = JIT_out[0] - w_re;
            let fv0_im = JIT_out[1] - w_im;

            warpFunc(z1_re, z1_im, cReal, cImag, JIT_out);
            let fv1_re = JIT_out[0] - w_re;
            let fv1_im = JIT_out[1] - w_im;

            for (let iter = 0; iter < 7; iter++) {
              let d_re = fv1_re - fv0_re;
              let d_im = fv1_im - fv0_im;
              let denom = d_re * d_re + d_im * d_im;
              if (denom < 1e-11) break;

              let num_re = z1_re - z0_re;
              let num_im = z1_im - z0_im;

              let q_re = (num_re * d_re + num_im * d_im) / denom;
              let q_im = (num_im * d_re - num_re * d_im) / denom;

              let prod_re = fv1_re * q_re - fv1_im * q_im;
              let prod_im = fv1_re * q_im + fv1_im * q_re;

              let next_re = z1_re - prod_re;
              let next_im = z1_im - prod_im;

              if (isNaN(next_re) || isNaN(next_im) || Math.abs(next_re) > 25 || Math.abs(next_im) > 25) {
                break;
              }

              z0_re = z1_re;
              z0_im = z1_im;
              fv0_re = fv1_re;
              fv0_im = fv1_im;

              z1_re = next_re;
              z1_im = next_im;

              warpFunc(z1_re, z1_im, cReal, cImag, JIT_out);
              fv1_re = JIT_out[0] - w_re;
              fv1_im = JIT_out[1] - w_im;

              if (fv1_re * fv1_re + fv1_im * fv1_im < 1e-6) {
                break; 
              }
            }
            z_warp_re = z1_re + z_hole_re;
            z_warp_im = z1_im + z_hole_im;
          }

          // Interpolate with flat coordinate based on morphProgress
          const z_flat_re = w_re + z_hole_re;
          const z_flat_im = w_im + z_hole_im;

          z_re = (1 - morphProgress) * z_flat_re + morphProgress * z_warp_re;
          z_im = (1 - morphProgress) * z_flat_im + morphProgress * z_warp_im;

          // Apply mathematical Droste wrapping
          const wrappedZ = wrapCoordinate(z_re, z_im, z_hole_re, z_hole_im, drosteScale, rotRad, drosteHoleShape);
          z_re = wrappedZ.re;
          z_im = wrappedZ.im;
        }

        // Map coordinate z back to permanent photo coordinate system [-2, 2]
        const u = (z_re + 2) / 4;
        const v = (2 - z_im) / 4;

        const wrapped = getWrappedTexCoords(u, v, wrapMode);

        let r = 9, g = 13, b = 22, a = 255; // Space void default background

        if (wrapped.inside) {
          // Precise bilinear interpolation from compiled Droste texture
          const texX = wrapped.tu * (resolution - 1);
          const texY = wrapped.tv * (resolution - 1);
          const x0 = Math.floor(texX);
          const x1 = Math.min(x0 + 1, resolution - 1);
          const y0 = Math.floor(texY);
          const y1 = Math.min(y0 + 1, resolution - 1);

          const dx = texX - x0;
          const dy = texY - y0;

          const idx00 = (y0 * resolution + x0) * 4;
          const idx10 = (y0 * resolution + x1) * 4;
          const idx01 = (y1 * resolution + x0) * 4;
          const idx11 = (y1 * resolution + x1) * 4;

          const r0 = srcData[idx00] * (1 - dx) + srcData[idx10] * dx;
          const r1 = srcData[idx01] * (1 - dx) + srcData[idx11] * dx;
          r = Math.round(r0 * (1 - dy) + r1 * dy);

          const g0 = srcData[idx00+1] * (1 - dx) + srcData[idx10+1] * dx;
          const g1 = srcData[idx01+1] * (1 - dx) + srcData[idx11+1] * dx;
          g = Math.round(g0 * (1 - dy) + g1 * dy);

          const b0 = srcData[idx00+2] * (1 - dx) + srcData[idx10+2] * dx;
          const b1 = srcData[idx01+2] * (1 - dx) + srcData[idx11+2] * dx;
          b = Math.round(b0 * (1 - dy) + b1 * dy);

          const a0 = srcData[idx00+3] * (1 - dx) + srcData[idx10+3] * dx;
          const a1 = srcData[idx01+3] * (1 - dx) + srcData[idx11+3] * dx;
          a = Math.round(a0 * (1 - dy) + a1 * dy);
        }

        const idx = rowOffset + px * 4;
        dataW[idx] = r;
        dataW[idx+1] = g;
        dataW[idx+2] = b;
        dataW[idx+3] = a;
      }
    }

    // Output mapped space to Codomain canvas
    ctxW.putImageData(imgDataW, 0, 0);

    // Apply overlays optionally (GRID REMOVED FOR PHOTOS automatically)
    if (showGrid) {
      drawGridOverlay(ctxZ, bounds, false);
      if (vizMode !== "image" || drosteMode === "warp") {
        drawGridOverlay(ctxW, bounds, true, warpFunc);
      }
    }

    if (showAxes) {
      drawAxesOverlay(ctxZ, bounds);
      drawAxesOverlay(ctxW, bounds);
    }

    // DRAW NESTING TARGET HOLE ALIGNMENT AID ON DOMAIN (Z-PLANE)
    ctxZ.save();
    ctxZ.strokeStyle = 'rgba(6, 182, 212, 0.85)';
    ctxZ.lineWidth = 1.5;
    ctxZ.setLineDash([4, 4]);
    // Map normalized nesting center coordinates back to canvas pixel coordinate space
    const targetZ = new Complex(z_hole_re, z_hole_im);
    const hCoords = toCanvasCoords(targetZ, resolution, resolution, bounds);

    // Draw centering crosshair target
    ctxZ.beginPath();
    ctxZ.moveTo(hCoords.x - 15, hCoords.y);
    ctxZ.lineTo(hCoords.x + 15, hCoords.y);
    ctxZ.moveTo(hCoords.x, hCoords.y - 15);
    ctxZ.lineTo(hCoords.x, hCoords.y + 15);
    ctxZ.stroke();

    ctxZ.beginPath();
    ctxZ.arc(hCoords.x, hCoords.y, 8, 0, Math.PI * 2);
    ctxZ.stroke();
    ctxZ.restore();

    // Draw active interactive coordinate tracer nodes
    const coordsZ = toCanvasCoords(dragZ, resolution, resolution, bounds);
    ctxZ.save();
    ctxZ.fillStyle = '#10B981'; // Emerald
    ctxZ.shadowColor = '#10B981';
    ctxZ.shadowBlur = 10;
    ctxZ.beginPath();
    ctxZ.arc(coordsZ.x, coordsZ.y, 6 * (resolution / 512), 0, Math.PI * 2);
    ctxZ.fill();
    ctxZ.strokeStyle = '#FFFFFF';
    ctxZ.lineWidth = 1.5 * (resolution / 512);
    ctxZ.stroke();
    ctxZ.restore();

    // Purple dot is drawn exactly where f(z - z_hole) lands!
    const coordsW = toCanvasCoords(activeW, resolution, resolution, bounds);
    ctxW.save();
    ctxW.fillStyle = '#8B5CF6'; // Violet
    ctxW.shadowColor = '#8B5CF6';
    ctxW.shadowBlur = 10;
    ctxW.beginPath();
    ctxW.arc(coordsW.x, coordsW.y, 6 * (resolution / 512), 0, Math.PI * 2);
    ctxW.fill();
    ctxW.strokeStyle = '#FFFFFF';
    ctxW.lineWidth = 1.5 * (resolution / 512);
    ctxW.stroke();
    ctxW.restore();

    setIsRendering(false);
  };

  // Helper overlays
  const drawGridOverlay = (ctx, bounds, isWPlane, warpFunc = null) => {
    ctx.save();
    ctx.lineWidth = 1.0;
    const step = (bounds.xMax - bounds.xMin) / gridDensity;
    const linesCount = gridDensity * 2;
    const samples = 180;
    const JIT_out = new Float64Array(2);

    for (let i = -linesCount; i <= linesCount; i++) {
      const xConst = i * (step / 2);
      ctx.beginPath();
      ctx.strokeStyle = isWPlane ? 'rgba(6, 182, 212, 0.4)' : 'rgba(239, 68, 68, 0.3)';

      for (let j = 0; j <= samples; j++) {
        const yVal = bounds.yMin + (j / samples) * (bounds.yMax - bounds.yMin);
        let rx = xConst;
        let ry = yVal;

        if (isWPlane && warpFunc && drosteMode === "warp") {
          warpFunc(xConst - z_hole_re, yVal - z_hole_im, cReal, cImag, JIT_out);
          rx = JIT_out[0];
          ry = JIT_out[1];
        }

        const px = ((rx - bounds.xMin) / (bounds.xMax - bounds.xMin)) * resolution;
        const py = resolution - ((ry - bounds.yMin) / (bounds.yMax - bounds.yMin)) * resolution;

        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    for (let i = -linesCount; i <= linesCount; i++) {
      const yConst = i * (step / 2);
      ctx.beginPath();
      ctx.strokeStyle = isWPlane ? 'rgba(139, 92, 246, 0.4)' : 'rgba(59, 130, 246, 0.3)';

      for (let j = 0; j <= samples; j++) {
        const xVal = bounds.xMin + (j / samples) * (bounds.xMax - bounds.xMin);
        let rx = xVal;
        let ry = yConst;

        if (isWPlane && warpFunc && drosteMode === "warp") {
          warpFunc(xVal - z_hole_re, yConst - z_hole_im, cReal, cImag, JIT_out);
          rx = JIT_out[0];
          ry = JIT_out[1];
        }

        const px = ((rx - bounds.xMin) / (bounds.xMax - bounds.xMin)) * resolution;
        const py = resolution - ((ry - bounds.yMin) / (bounds.yMax - bounds.yMin)) * resolution;

        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.restore();
  };

  const drawAxesOverlay = (ctx, bounds) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;

    const zeroX = ((0 - bounds.xMin) / (bounds.xMax - bounds.xMin)) * resolution;
    const zeroY = resolution - ((0 - bounds.yMin) / (bounds.yMax - bounds.yMin)) * resolution;

    ctx.beginPath();
    ctx.moveTo(0, zeroY);
    ctx.lineTo(resolution, zeroY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(zeroX, 0);
    ctx.lineTo(zeroX, resolution);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '10px monospace';
    
    const tickInterval = Math.max(0.5, Math.floor(zoom / 3 * 2) / 2);
    for (let x = Math.ceil(bounds.xMin); x < bounds.xMax; x += tickInterval) {
      if (Math.abs(x) < 0.01) continue;
      const tx = ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * resolution;
      ctx.fillRect(tx - 1, zeroY - 3, 2, 6);
      ctx.fillText(x.toFixed(1), tx - 6, zeroY + 12);
    }

    ctx.restore();
  };

  // Interactive mouse/touch de-normalization coordinate handlers
  const handleZCanvasInteraction = (e, isTouch = false) => {
    const canvas = canvasZRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = isTouch ? e.touches[0].clientX : e.clientX;
    const clientY = isTouch ? e.touches[0].clientY : e.clientY;
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;

    // Convert click coordinates [0, 1] relative to original photo bounds [-2, 2]
    const bounds = { xMin: -zoom, xMax: zoom, yMin: -zoom, yMax: zoom };
    const complexPoint = toComplexCoords(px, py, canvas.width, canvas.height, bounds);

    if (e.shiftKey) {
      // Direct drag alignment helper
      const u = (complexPoint.re + 2) / 4;
      const v = (2 - complexPoint.im) / 4;
      setDrosteCenterX(Math.max(0.01, Math.min(0.99, u)));
      setDrosteCenterY(Math.max(0.01, Math.min(0.99, v)));
    } else {
      setDragZ(complexPoint);
      
      // Solve for activeW immediately (subtracting droste z_hole offset)
      const warpFunc = compileFormulaToJS(formulaInput);
      if (warpFunc) {
        const out = new Float64Array(2);
        const shifted_re = complexPoint.re - z_hole_re;
        const shifted_im = complexPoint.im - z_hole_im;
        warpFunc(shifted_re, shifted_im, cReal, cImag, out);
        setActiveW(new Complex(out[0], out[1]));
      }
    }
  };

  const handleMouseDown = (e) => {
    setIsDrawing(true);
    handleZCanvasInteraction(e);
  };

  const handleMouseMove = (e) => {
    if (!isDrawing) return;
    handleZCanvasInteraction(e);
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const handleTouchStart = (e) => {
    setIsDrawing(true);
    handleZCanvasInteraction(e, true);
  };

  const handleTouchMove = (e) => {
    e.preventDefault();
    handleZCanvasInteraction(e, true);
  };

  // Trigger high resolution PNG download with Auto-Bounding calculation
  const triggerDownload = (canvasRef, filenameSuffix) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cleanFormula = formulaInput.replace(/[^a-zA-Z0-9]/g, '_');

    // If downloading morphed output image, generate uncropped view automatically
    if (filenameSuffix === 'warped' && vizMode === 'image') {
      const warpFunc = compileFormulaToJS(formulaInput);
      if (!warpFunc) return;

      const dlSize = 1024; // Master HD render size
      const dlCanvas = document.createElement('canvas');
      dlCanvas.width = dlSize;
      dlCanvas.height = dlSize;
      const dlCtx = dlCanvas.getContext('2d');

      // 1. Calculate uncropped bounding coordinates, with safety caps to avoid infinite loops
      const uncroppedBounds = computeWarpedBoundsForward(warpFunc, { xMin: -2, xMax: 2, yMin: -2, yMax: 2 });
      const rangeX = uncroppedBounds.xMax - uncroppedBounds.xMin;
      const rangeY = uncroppedBounds.yMax - uncroppedBounds.yMin;

      // 2. Load original texture onto offscreen high-res buffer
      const texCanvas = document.createElement('canvas');
      texCanvas.width = dlSize;
      texCanvas.height = dlSize;
      const texCtx = texCanvas.getContext('2d');
      if (imageLoaded && uploadedImageRef.current) {
        texCtx.drawImage(uploadedImageRef.current, 0, 0, dlSize, dlSize);
      } else {
        renderTestPatternToBuffer(texCtx, dlSize);
      }

      // Compile flat Droste image recursively with feathering
      const flatCanvas = document.createElement('canvas');
      flatCanvas.width = dlSize;
      flatCanvas.height = dlSize;
      const flatCtx = flatCanvas.getContext('2d');
      flatCtx.fillStyle = '#090d16';
      flatCtx.fillRect(0, 0, dlSize, dlSize);
      flatCtx.save();

      const cx = drosteCenterX * dlSize;
      const cy = drosteCenterY * dlSize;
      const rotRad = (drosteRotation * Math.PI) / 180;

      // Apply hole feathering to the high-res texture
      const holeFeatheredTexCanvas = createHoleFeatheredCanvas(texCanvas, drosteCenterX, drosteCenterY, drosteScale, 0, drosteFeather, drosteHoleShape);

      // Draw from smallest (drosteDepth) to largest (d = -1). Smallest is drawn first (at the bottom).
      for (let d = drosteDepth; d >= -1; d--) {
        flatCtx.save();
        flatCtx.translate(cx, cy);
        const currentScale = Math.pow(drosteScale, d);
        flatCtx.scale(currentScale, currentScale);
        flatCtx.rotate(rotRad * d);
        flatCtx.translate(-cx, -cy);
        
        // The smallest layer has no smaller layer underneath it, so we draw it solid.
        // All other layers use the hole-feathered image so the layers underneath show through.
        if (d === drosteDepth) {
          flatCtx.drawImage(texCanvas, 0, 0, dlSize, dlSize);
        } else {
          flatCtx.drawImage(holeFeatheredTexCanvas, 0, 0, dlSize, dlSize);
        }
        
        flatCtx.restore();
      }
      flatCtx.restore();

      const flatData = flatCtx.getImageData(0, 0, dlSize, dlSize).data;

      // 3. Process high quality interpolation
      const imgData = dlCtx.createImageData(dlSize, dlSize);
      const data = imgData.data;
      const JIT_out = new Float64Array(2);

      // Pre-calculate inverse constants for fast power evaluation (z^c)
      const isSimplePower = formulaInput.trim().toLowerCase() === "z^c";
      let invC_re = 0, invC_im = 0;
      if (isSimplePower) {
        const denom = cReal * cReal + cImag * cImag;
        if (denom > 0) {
          invC_re = cReal / denom;
          invC_im = -cImag / denom;
        }
      }

      for (let py = 0; py < dlSize; py++) {
        const w_im = uncroppedBounds.yMax - (py / dlSize) * rangeY;
        const rowOffset = py * dlSize * 4;
        
        for (let px = 0; px < dlSize; px++) {
          const w_re = uncroppedBounds.xMin + (px / dlSize) * rangeX;

          let z_re = w_re;
          let z_im = w_im;

          if (drosteMode === "warp") {
            let z_warp_re = w_re;
            let z_warp_im = w_im;

            if (isSimplePower) {
              const d = Math.sqrt(w_re * w_re + w_im * w_im);
              const lnR = d === 0 ? -999 : Math.log(d);
              const theta_w = Math.atan2(w_im, w_re);
              const m_re = invC_re * lnR - invC_im * theta_w;
              const m_im = invC_re * theta_w + invC_im * lnR;
              const expR = Math.exp(m_re);
              z_warp_re = expR * Math.cos(m_im) + z_hole_re;
              z_warp_im = expR * Math.sin(m_im) + z_hole_im;
            } else {
              // Solve pullback inverse
              let z0_re = w_re;
              let z0_im = w_im;
              let z1_re = w_re * 1.01 + 0.001;
              let z1_im = w_im * 1.01 + 0.001;

              warpFunc(z0_re, z0_im, cReal, cImag, JIT_out);
              let fv0_re = JIT_out[0] - w_re;
              let fv0_im = JIT_out[1] - w_im;

              warpFunc(z1_re, z1_im, cReal, cImag, JIT_out);
              let fv1_re = JIT_out[0] - w_re;
              let fv1_im = JIT_out[1] - w_im;

              for (let iter = 0; iter < 12; iter++) {
                let d_re = fv1_re - fv0_re;
                let d_im = fv1_im - fv0_im;
                let denom = d_re * d_re + d_im * d_im;
                if (denom < 1e-12) break;

                let num_re = z1_re - z0_re;
                let num_im = z1_im - z0_im;

                let q_re = (num_re * d_re + num_im * d_im) / denom;
                let q_im = (num_im * d_re - num_re * d_im) / denom;

                let prod_re = fv1_re * q_re - fv1_im * q_im;
                let prod_im = fv1_re * q_im + fv1_im * q_re;

                let next_re = z1_re - prod_re;
                let next_im = z1_im - prod_im;

                if (isNaN(next_re) || isNaN(next_im) || Math.abs(next_re) > 25 || Math.abs(next_im) > 25) {
                  break;
                }

                z0_re = z1_re;
                z0_im = z1_im;
                fv0_re = fv1_re;
                fv0_im = fv1_im;

                z1_re = next_re;
                z1_im = next_im;

                warpFunc(z1_re, z1_im, cReal, cImag, JIT_out);
                fv1_re = JIT_out[0] - w_re;
                fv1_im = JIT_out[1] - w_im;

                if (fv1_re * fv1_re + fv1_im * fv1_im < 1e-7) {
                  break; 
                }
              }
              z_warp_re = z1_re + z_hole_re;
              z_warp_im = z1_im + z_hole_im;
            }

            // Interpolate based on morphProgress
            const z_flat_re = w_re + z_hole_re;
            const z_flat_im = w_im + z_hole_im;

            z_re = (1 - morphProgress) * z_flat_re + morphProgress * z_warp_re;
            z_im = (1 - morphProgress) * z_flat_im + morphProgress * z_warp_im;

            // Apply mathematical Droste wrapping
            const wrappedZ = wrapCoordinate(z_re, z_im, z_hole_re, z_hole_im, drosteScale, rotRad, drosteHoleShape);
            z_re = wrappedZ.re;
            z_im = wrappedZ.im;
          }

          const u = (z_re + 2) / 4;
          const v = (2 - z_im) / 4;

          const wrapped = getWrappedTexCoords(u, v, wrapMode);

          let r = 9, g = 13, b = 22, a = 255;

          if (wrapped.inside) {
            const texX = wrapped.tu * (dlSize - 1);
            const texY = wrapped.tv * (dlSize - 1);
            const x0 = Math.floor(texX);
            const x1 = Math.min(x0 + 1, dlSize - 1);
            const y0 = Math.floor(texY);
            const y1 = Math.min(y0 + 1, dlSize - 1);

            const dx = texX - x0;
            const dy = texY - y0;

            const idx00 = (y0 * dlSize + x0) * 4;
            const idx10 = (y0 * dlSize + x1) * 4;
            const idx01 = (y1 * dlSize + x0) * 4; // FIXED BUG (was y0 instead of y1)
            const idx11 = (y1 * dlSize + x1) * 4;

            r = Math.round((flatData[idx00] * (1 - dx) + flatData[idx10] * dx) * (1 - dy) + (flatData[idx01] * (1 - dx) + flatData[idx11] * dx) * dy);
            g = Math.round((flatData[idx00+1] * (1 - dx) + flatData[idx10+1] * dx) * (1 - dy) + (flatData[idx01+1] * (1 - dx) + flatData[idx11+1] * dx) * dy);
            b = Math.round((flatData[idx00+2] * (1 - dx) + flatData[idx10+2] * dx) * (1 - dy) + (flatData[idx01+2] * (1 - dx) + flatData[idx11+2] * dx) * dy);
            a = Math.round((flatData[idx00+3] * (1 - dx) + flatData[idx10+3] * dx) * (1 - dy) + (flatData[idx01+3] * (1 - dx) + flatData[idx11+3] * dx) * dy);
          }

          const idx = rowOffset + px * 4;
          data[idx] = r;
          data[idx+1] = g;
          data[idx+2] = b;
          data[idx+3] = a;
        }
      }

      dlCtx.putImageData(imgData, 0, 0);

      // Trigger high-res PNG download (guaranteed uncropped, no grid, completely clean)
      const link = document.createElement('a');
      link.download = `spatial_full_uncropped_${cleanFormula}.png`;
      link.href = dlCanvas.toDataURL('image/png');
      link.click();
    } else {
      // Falling back to viewport snapshot for standard modes or Z-Plane
      const link = document.createElement('a');
      link.download = `spatial_viewport_${filenameSuffix}_${cleanFormula}_${resolution}x${resolution}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      
      {/* Header Panel */}
      <header className="border-b border-slate-900 bg-slate-900/40 backdrop-blur-md px-6 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/10">
            <Maximize2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg tracking-tight text-white flex items-center gap-2">
              HD Spatial Mapping Studio
              <span className="text-[10px] bg-cyan-500/20 text-cyan-400 font-mono px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">conformal warp</span>
            </h1>
            <p className="text-xs text-slate-400">Pure analytical coordinate-space pullback warping engine</p>
          </div>
        </div>

        {/* Global Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Zoom controls */}
          <div className="flex items-center bg-slate-900 border border-slate-800 p-1 rounded-lg">
            <button 
              onClick={() => setZoom(prev => Math.max(0.5, prev - 0.3))}
              className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="text-xs font-mono px-2.5 text-slate-400 font-semibold text-center w-16">Zoom: {zoom.toFixed(1)}</span>
            <button 
              onClick={() => setZoom(prev => Math.min(6.0, prev + 0.3))}
              className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>

          {/* Quality selector */}
          <div className="flex items-center bg-slate-900 border border-slate-800 p-1 rounded-lg gap-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 px-2 font-mono">Resolution</span>
            {[256, 512, 768, 1024].map((res) => (
              <button
                key={res}
                onClick={() => setResolution(res)}
                className={`px-3 py-1 rounded text-xs font-mono font-bold transition ${
                  resolution === res 
                    ? "bg-cyan-500 text-slate-950 shadow-md" 
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                }`}
              >
                {res === 1024 ? "1024 (HD)" : `${res}px`}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Grid Content */}
      <main className="flex-1 grid grid-cols-1 xl:grid-cols-4 gap-6 p-6">
        
        {/* Left Settings Sidebar */}
        <section className="xl:col-span-1 flex flex-col gap-5">
          
          {/* STEP 1: Load Image & Choose Mode */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
              1. Studio Workflow
            </h2>

            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-850">
              <button
                onClick={() => setDrosteMode("flat")}
                className={`py-2.5 rounded-lg text-xs font-bold transition flex flex-col items-center gap-1 ${
                  drosteMode === "flat" 
                    ? "bg-slate-800 text-cyan-400 shadow-md" 
                    : "hover:bg-slate-900 text-slate-500"
                }`}
                title="Prepare flat recursive Droste photo alignment"
              >
                <Layers className="h-4.5 w-4.5" />
                Align Flat Droste
              </button>
              <button
                onClick={() => setDrosteMode("warp")}
                className={`py-2.5 rounded-lg text-xs font-bold transition flex flex-col items-center gap-1 ${
                  drosteMode === "warp" 
                    ? "bg-gradient-to-r from-violet-500 to-indigo-600 text-white shadow-md" 
                    : "hover:bg-slate-900 text-slate-500"
                }`}
                title="Apply Conformal complex mathematical twist"
              >
                <Compass className="h-4.5 w-4.5" />
                Apply Complex Warp
              </button>
            </div>

            {vizMode === "image" && (
              <div className="flex flex-col gap-3 pt-1">
                <div 
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition ${
                    isDraggingOver 
                      ? "border-cyan-500 bg-cyan-950/20" 
                      : "border-slate-800 hover:border-slate-700 bg-slate-950"
                  }`}
                >
                  <Upload className="h-7 w-7 text-slate-500 mb-2" />
                  <span className="text-xs font-bold text-slate-300">Drag & Drop Escher Image</span>
                  <span className="text-[10px] text-slate-500 mt-1">PNG, JPG, WebP</span>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={(e) => handleImageFile(e.target.files[0])} 
                    className="hidden" 
                    id="spatial-uploader"
                  />
                  <label htmlFor="spatial-uploader" className="mt-3 px-3 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-lg text-[10px] font-bold text-cyan-400 cursor-pointer">
                    Browse File
                  </label>
                </div>

                {imageLoaded && uploadedImageSrc ? (
                  <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-lg border border-slate-850">
                    <div className="flex items-center gap-2 truncate">
                      <img 
                        src={uploadedImageSrc} 
                        alt="Thumbnail" 
                        className="w-7 h-7 rounded object-cover border border-slate-800"
                      />
                      <span className="text-emerald-400 font-mono text-[11px] font-bold truncate">Custom Image Active</span>
                    </div>
                    <button 
                      onClick={() => {
                        setImageLoaded(false);
                        setUploadedImageSrc(null);
                      }}
                      className="text-red-400 hover:underline font-mono text-[10px] px-1"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-850 text-[10px] text-slate-500 font-mono text-center">
                    Using alignment grid calibration pattern
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 2: Recursive Droste Nesting Panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-400" />
              2. Droste Hole Nesting
            </h2>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-850 text-xs text-slate-400 leading-relaxed">
              <span className="font-bold text-slate-300">💡 Interactive Alignment Hint:</span>
              <p className="mt-1">
                Shift-Click anywhere on the left Z-Plane canvas to instantly move the nesting center directly over the blank spot in your image!
              </p>
            </div>

            <div className="flex flex-col gap-4 text-xs">
              
              {/* Center X */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Translation Center X (0.0 - 1.0):</span>
                <input
                  type="number"
                  step="0.005"
                  min="0"
                  max="1"
                  value={drosteCenterX}
                  onChange={(e) => setDrosteCenterX(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {/* Center Y */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Translation Center Y (0.0 - 1.0):</span>
                <input
                  type="number"
                  step="0.005"
                  min="0"
                  max="1"
                  value={drosteCenterY}
                  onChange={(e) => setDrosteCenterY(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {/* Scale of sub-image */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Nesting Scale Ratio:</span>
                <input
                  type="number"
                  step="0.005"
                  min="0.01"
                  max="0.99"
                  value={drosteScale}
                  onChange={(e) => setDrosteScale(parseFloat(e.target.value) || 0.1)}
                  className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {/* Sub-image Rotation in Degrees */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Nesting Rotation (Degrees):</span>
                <input
                  type="number"
                  step="0.5"
                  min="-360"
                  max="360"
                  value={drosteRotation}
                  onChange={(e) => setDrosteRotation(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {/* Recursion depth */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Recursion Layers (Depth):</span>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="12"
                  value={drosteDepth}
                  onChange={(e) => setDrosteDepth(parseInt(e.target.value) || 1)}
                  className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {/* Nesting Hole Shape */}
              <div className="flex flex-col gap-1.5">
                <span className="text-slate-400">Nesting Hole Shape:</span>
                <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-850">
                  <button
                    type="button"
                    onClick={() => setDrosteHoleShape("rectangle")}
                    className={`py-1.5 rounded-lg text-xs font-bold transition ${
                      drosteHoleShape === "rectangle"
                        ? "bg-slate-800 text-cyan-400 shadow-md"
                        : "hover:bg-slate-900 text-slate-500"
                    }`}
                  >
                    Rectangle
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrosteHoleShape("circle")}
                    className={`py-1.5 rounded-lg text-xs font-bold transition ${
                      drosteHoleShape === "circle"
                        ? "bg-slate-800 text-cyan-400 shadow-md"
                        : "hover:bg-slate-900 text-slate-500"
                    }`}
                  >
                    Circle
                  </button>
                </div>
              </div>

              {/* Border Feathering Ratio */}
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400">Border Feathering Ratio:</span>
                  <span className="font-mono font-bold text-cyan-400">{(drosteFeather * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="0.30"
                  step="0.01"
                  value={drosteFeather}
                  onChange={(e) => setDrosteFeather(parseFloat(e.target.value))}
                  className="w-full accent-cyan-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer border border-slate-800"
                />
              </div>

            </div>
          </div>

          {/* STEP 3: Conformal Morphing Parameters */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-400" />
              3. Conformal Mapping
            </h2>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-slate-400 font-medium">Coordinate presets:</label>
              <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-850">
                {Object.keys(PRESETS).map((key) => (
                  <button
                    key={key}
                    onClick={() => setSelectedPreset(key)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition truncate ${
                      selectedPreset === key 
                        ? "bg-slate-800 text-cyan-400 border-l-2 border-cyan-400" 
                        : "hover:bg-slate-900 text-slate-400"
                    }`}
                  >
                    {PRESETS[key].name}
                  </button>
                ))}
                <button
                  onClick={() => setSelectedPreset("custom")}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition ${
                    selectedPreset === "custom" 
                      ? "bg-slate-800 text-cyan-400 border-l-2 border-cyan-400" 
                      : "hover:bg-slate-900 text-slate-400"
                  }`}
                >
                  Custom sandbox
                </button>
              </div>
            </div>

            {/* Custom Formula input */}
            <div className="flex flex-col gap-2 mt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400 font-medium">Math Expression f(z)</label>
                <div className="flex items-center gap-1.5">
                  {compileError && (
                    <span className="text-[10px] text-red-400 flex items-center gap-1 font-bold animate-pulse">
                      <AlertTriangle className="h-3 w-3" /> Error
                    </span>
                  )}
                  {!compileError && (
                    <span className="text-[10px] text-emerald-400 font-mono font-bold">Compiled OK</span>
                  )}
                </div>
              </div>

              <input
                type="text"
                value={formulaInput}
                disabled={selectedPreset !== "custom"}
                onChange={(e) => setFormulaInput(e.target.value)}
                placeholder="e.g. z^2 - c"
                className={`w-full bg-slate-950 text-slate-100 font-mono text-sm border px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-cyan-500 transition ${
                  selectedPreset !== "custom" ? "opacity-50 cursor-not-allowed border-slate-855" : "border-slate-800 hover:border-slate-700"
                }`}
              />
            </div>

            {/* Constant parameter C numeric inputs */}
            <div className="flex flex-col gap-3 mt-1 border-t border-slate-850 pt-4">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-medium">Constant parameter c:</span>
                <span className="font-mono text-amber-400 font-bold">
                  {cReal >= 0 ? "+" : ""}{cReal.toFixed(4)} {cImag >= 0 ? "+" : ""}{cImag.toFixed(4)}i
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex flex-col gap-1">
                  <span className="text-slate-500 font-mono text-[10px]">Real Part Re(c)</span>
                  <input
                    type="number"
                    step="0.001"
                    value={cReal}
                    onChange={(e) => setCReal(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-slate-500 font-mono text-[10px]">Imaginary Part Im(c)</span>
                  <input
                    type="number"
                    step="0.001"
                    value={cImag}
                    onChange={(e) => setCImag(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 text-slate-100 font-mono text-xs border border-slate-800 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>
              </div>
            </div>

            {/* Morph Progress slider */}
            {drosteMode === "warp" && (
              <div className="flex flex-col gap-2 mt-2 border-t border-slate-850 pt-4">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-medium">Conformal Morph Progress:</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    {(morphProgress * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.01"
                  value={morphProgress}
                  onChange={(e) => setMorphProgress(parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer border border-slate-800"
                />
              </div>
            )}
          </div>

          {/* Preferences & Grid density */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <Settings className="h-4 w-4 text-purple-400" />
              Grid Overlays
            </h2>

            <div className="flex flex-col gap-2.5">
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGrid}
                  onChange={(e) => setShowGrid(e.target.checked)}
                  className="rounded border-slate-800 bg-slate-950 text-cyan-500 h-4 w-4 accent-cyan-500 cursor-pointer"
                />
                Conformal Grid overlay
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAxes}
                  onChange={(e) => setShowAxes(e.target.checked)}
                  className="rounded border-slate-800 bg-slate-950 text-cyan-500 h-4 w-4 accent-cyan-500 cursor-pointer"
                />
                Cartesian coordinates labels
              </label>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-slate-850 pt-3">
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span>Density:</span>
                <span className="font-mono font-bold text-slate-300">{gridDensity} x {gridDensity}</span>
              </div>
              <input
                type="range"
                min="4"
                max="20"
                step="2"
                value={gridDensity}
                onChange={(e) => setGridDensity(parseInt(e.target.value))}
                className="w-full accent-cyan-500 bg-slate-950 h-1 rounded-lg appearance-none cursor-pointer"
              />
            </div>
          </div>
        </section>

        {/* Space Mapping Canvas Panels */}
        <section className="xl:col-span-3 flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            
            {/* Domain canvas viewport */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden flex flex-col shadow-xl">
              <div className="bg-slate-850 px-5 py-3 border-b border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-slate-500" />
                  <span className="text-xs font-extrabold font-mono tracking-widest text-slate-300">Z-PLANE (FLAT DROSTE SPACE)</span>
                </div>
                <button
                  onClick={() => triggerDownload(canvasZRef, 'domain')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 hover:text-white border border-slate-800 rounded-lg text-xs font-bold transition shadow"
                  title="Export original mapped texture"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save View
                </button>
              </div>

              <div className="flex-1 bg-slate-955 relative flex items-center justify-center p-4 min-h-[400px] lg:min-h-[460px]">
                <canvas
                  ref={canvasZRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleMouseUp}
                  className="max-w-full max-h-full aspect-square border border-slate-850 rounded-2xl shadow-inner bg-[#090d16] cursor-crosshair"
                />
                
                {isRendering && (
                  <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center rounded-2xl">
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-900/90 border border-slate-800 rounded-xl text-xs text-slate-300 font-mono">
                      <RefreshCw className="h-4.5 w-4.5 animate-spin text-cyan-400" />
                      Deforming Space...
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Warped Codomain viewport */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden flex flex-col shadow-xl">
              <div className="bg-slate-850 px-5 py-3 border-b border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
                  <span className="text-xs font-extrabold font-mono tracking-widest text-cyan-400">W-PLANE (PULLBACK SPACE)</span>
                </div>
                <button
                  onClick={() => triggerDownload(canvasWRef, 'warped')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold transition shadow"
                  title="Export uncropped HD warped result to local file"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Warped Photo
                </button>
              </div>

              <div className="flex-1 bg-slate-950 relative flex items-center justify-center p-4 min-h-[400px] lg:min-h-[460px]">
                <canvas
                  ref={canvasWRef}
                  className="max-w-full max-h-full aspect-square border border-slate-850 rounded-2xl shadow-inner bg-[#090d16]"
                />
                
                {isRendering && (
                  <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center rounded-2xl">
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-900/90 border border-slate-800 rounded-xl text-xs text-slate-300 font-mono">
                      <RefreshCw className="h-4.5 w-4.5 animate-spin text-cyan-400" />
                      Deforming Space...
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Coordinates readouts and wrap mode controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs font-mono">
              <div>
                <span className="text-slate-500 block mb-0.5">Interactive Probe Coordinate z:</span>
                <p className="text-emerald-400 font-extrabold text-sm truncate">
                  z = {dragZ.re >= 0 ? ' ' : ''}{dragZ.re.toFixed(4)} {dragZ.im >= 0 ? '+' : ''}{dragZ.im.toFixed(4)}i
                </p>
                <p className="text-slate-400 text-[11px] truncate">
                  Radius |z| = {dragZ.abs().toFixed(4)} ({(dragZ.arg() * 180 / Math.PI).toFixed(1)}°)
                </p>
              </div>

              {/* Edge Wrap Option Panel */}
              <div className="border-t border-slate-850 pt-2.5">
                <span className="text-slate-500 block mb-1.5 uppercase font-bold text-[10px] tracking-wide">Image Wrapping Mode:</span>
                <div className="grid grid-cols-3 gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-850">
                  {['clamp', 'repeat', 'mirror'].map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setWrapMode(mode)}
                      className={`py-1 rounded text-[10px] font-bold uppercase transition ${
                        wrapMode === mode 
                          ? "bg-cyan-500 text-slate-950" 
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-center gap-1 text-xs font-mono">
              <span className="text-slate-500 block mb-0.5">Warped Vector Output w = f(z):</span>
              <p className="text-purple-400 font-extrabold text-sm truncate">
                w = {activeW.re >= 0 ? ' ' : ''}{activeW.re.toFixed(4)} {activeW.im >= 0 ? '+' : ''}{activeW.im.toFixed(4)}i
              </p>
              <p className="text-slate-400 text-[11px] truncate">
                Radius |w| = {activeW.abs().toFixed(4)} ({(activeW.arg() * 180 / Math.PI).toFixed(1)}°)
              </p>
            </div>
          </div>

          {/* Theoretical Breakdown Context */}
          {selectedPreset !== "custom" && PRESETS[selectedPreset] ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex gap-4 items-start shadow">
              <div className="p-3 bg-cyan-950 text-cyan-400 rounded-xl border border-cyan-800/30 shrink-0">
                <Info className="h-5 w-5" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-white">
                    {PRESETS[selectedPreset].name}
                  </h3>
                  <span className="bg-slate-850 text-slate-400 text-[10px] font-mono px-2 py-0.5 rounded border border-slate-800">
                    {formulaInput}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {PRESETS[selectedPreset].description}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[10px] text-slate-500 border-t border-slate-850 pt-3">
                  <span className="flex items-center gap-1.5">
                    <ChevronRight className="h-3 w-3 text-cyan-500" />
                    <span>
                      <strong>Inverse Mapping (Pullback):</strong> Every pixel coordinates in the target plane are mapped backwards to prevent holes and pixel-gaps.
                    </span>
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          {/* Sandbox Help */}
          {selectedPreset === "custom" && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex gap-4 items-start shadow">
              <div className="p-3 bg-cyan-950 text-cyan-400 rounded-xl border border-cyan-800/30 shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5">
                <h3 className="font-bold text-sm text-white">Custom Formula Sandbox Mode</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enter expressions like <code>exp(z) / z</code> or <code>sin(z) * c</code>. By pulling the coordinates of the destination back through your formula, the space bends smoothly, stretching pixels to fill any curvature without causing grid gaps!
                </p>
              </div>
            </div>
          )}

        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/40 text-center py-4 text-[10px] text-slate-600 font-mono">
        HD pull-back coordinate space-deformation studio • Powered by on-the-fly math expression JIT compiling.
      </footer>
    </div>
  );
}