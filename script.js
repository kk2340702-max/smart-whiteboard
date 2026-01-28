const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const imageOutput = document.getElementById("imageOutput");
const textOutput = document.getElementById("textOutput");
const aiToggle = document.getElementById("aiToggle");

canvas.width = canvas.offsetWidth;
canvas.height = canvas.offsetHeight;

let mode = "text";
let drawing = false;

// Preview strokes
let strokes = [];
let currentStroke = null;

// Stored drawings
let drawings = [];

// Live OCR timer
let ocrTimer = null;

/* ================= MODE SWITCH ================= */
function setMode(newMode) {
  mode = newMode;
  clearBoard(); // clear preview only
}

/* ================= POINTER EVENTS ================= */
canvas.addEventListener("pointerdown", e => {
  drawing = true;
  currentStroke = [{ x: e.offsetX, y: e.offsetY }];

  // Stop pending OCR while writing
  if (ocrTimer) clearTimeout(ocrTimer);
});

canvas.addEventListener("pointermove", e => {
  if (!drawing || !currentStroke) return;

  currentStroke.push({ x: e.offsetX, y: e.offsetY });
  redraw(); // live drawing
});

canvas.addEventListener("pointerup", () => {
  drawing = false;

  if (currentStroke && currentStroke.length > 0) {
    strokes.push(currentStroke);
  }

  currentStroke = null;
  redraw(); // ensure short strokes appear

  // 🔥 LIVE OCR WITH DELAY
  if (mode === "text") {
    if (ocrTimer) clearTimeout(ocrTimer);

    ocrTimer = setTimeout(() => {
      recognizeText();
    }, 100); // decode after pause
  }
});

/* ================= REDRAW CANVAS ================= */
function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "black";
  ctx.lineWidth = mode === "text" ? 4 : 2; // thicker for OCR
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Finished strokes
  strokes.forEach(stroke => {
    drawSmoothStroke(stroke);
  });

  // Live stroke
  if (currentStroke) {
    drawSmoothStroke(currentStroke);
  }
}

/* ================= SMOOTH STROKES ================= */
function drawSmoothStroke(points) {
  if (points.length < 2) return;

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;

    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }

  ctx.lineTo(
    points[points.length - 1].x,
    points[points.length - 1].y
  );

  ctx.stroke();
}

/* ================= UNDO PREVIEW ================= */
function undoLast() {
  if (strokes.length === 0) return;
  strokes.pop();
  redraw();
}

/* ================= OCR (LIVE + MANUAL) ================= */
async function recognizeText() {
  textOutput.innerHTML = `<span class="loading">Decoding text...</span>`;

  // Clean white snapshot for OCR
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = canvas.width;
  tempCanvas.height = canvas.height;
  const tctx = tempCanvas.getContext("2d");

  tctx.fillStyle = "white";
  tctx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
  tctx.drawImage(canvas, 0, 0);

  const { data: { text } } = await Tesseract.recognize(
    tempCanvas.toDataURL("image/png"),
    "eng"
  );

  const rawText = text.trim();
  if (!rawText) {
    textOutput.innerText = "No text detected";
    return;
  }

  if (aiToggle.checked) {
    const improved = await aiDecodeText(rawText);
    textOutput.innerText = improved;
  } else {
    textOutput.innerText = rawText;
  }
}

/* ================= HYBRID AI (SAFE) ================= */
async function aiDecodeText(rawText) {
  try {
    return simulateAI(rawText);
  } catch {
    return rawText;
  }
}

/* ================= OFFLINE AI SIMULATION ================= */
function simulateAI(text) {
  let corrected = text;

  const fixes = {
    "smrt": "smart",
    "whlte": "white",
    "bord": "board",
    "deno": "demo"
  };

  Object.keys(fixes).forEach(k => {
    const r = new RegExp(k, "gi");
    corrected = corrected.replace(r, fixes[k]);
  });

  corrected = corrected.replace(/\s+/g, " ").trim();
  corrected =
    corrected.charAt(0).toUpperCase() + corrected.slice(1);

  return corrected;
}

/* ================= STORE DRAWING ONLY ================= */
function storeDrawing() {
  if (mode !== "draw") {
    alert("Switch to Drawing Mode to store drawings");
    return;
  }

  if (strokes.length === 0) {
    alert("Nothing to store");
    return;
  }

  const dataUrl = canvas.toDataURL("image/png");
  drawings.push(dataUrl);

  const wrapper = document.createElement("div");
  wrapper.className = "image-item";

  const img = new Image();
  img.src = dataUrl;

  const delBtn = document.createElement("button");
  delBtn.innerText = "×";
  delBtn.title = "Delete drawing";
  delBtn.onclick = () => {
    imageOutput.removeChild(wrapper);
    drawings = drawings.filter(d => d !== dataUrl);
  };

  wrapper.appendChild(img);
  wrapper.appendChild(delBtn);
  imageOutput.prepend(wrapper);

  clearBoard();
}

/* ================= CLEAR PREVIEW ONLY ================= */
function clearBoard() {
  strokes = [];
  currentStroke = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

/* ================= CLEAR TEXT ONLY ================= */
function clearText() {
  textOutput.innerText = "Handwritten text will appear here...";
}

/* ================= CLEAR STORED IMAGES ONLY ================= */
function clearStoredImages() {
  drawings = [];
  imageOutput.innerHTML = "";
}

function exportPDF() {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  let y = 20;

  // Title
  pdf.setFontSize(18);
  pdf.text("Smart Whiteboard Notes", 20, y);
  y += 12;

  // Text section
  pdf.setFontSize(12);
  const text = textOutput.innerText.trim();

  if (text && !text.includes("appear here")) {
    const lines = pdf.splitTextToSize(text, 170);
    pdf.text(lines, 20, y);
    y += lines.length * 8 + 10;
  } else {
    pdf.text("No decoded text available.", 20, y);
    y += 15;
  }

  // Images section (same page if possible)
  if (drawings.length > 0) {
    pdf.setFontSize(14);
    pdf.text("Stored Drawings", 20, y);
    y += 10;

    drawings.forEach(imgData => {
      // If not enough space, go to next page
      if (y + 80 > 280) {
        pdf.addPage();
        y = 20;
      }

      pdf.addImage(imgData, "PNG", 20, y, 170, 80);
      y += 90;
    });
  }

  pdf.save("smart-whiteboard-notes.pdf");
}
