let editor;
let fixedCode = "";
let currentReviewData = null;

function runDemo() {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;z-index:10000;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:2rem;';
  modal.innerHTML = `
<div style='background:#0f0f1a;border:2px solid #00ff88;border-radius:1rem;max-width:600px;width:90%;padding:3rem;text-align:center;box-shadow:0 25px 50px rgba(0,255,136,0.4);'>
  <h2 style='color:#00ff88;font-size:2rem;margin-bottom:2rem;font-family:monospace;'>AI Code Reviewer</h2>
  <div style='text-align:left;font-size:1.1rem;line-height:1.6;color:#e0e0e0;'>
    <div style='margin-bottom:1.5rem;padding:1rem;background:#1a1a2e;border-left:4px solid #00ff88;border-radius:8px;'>
      <strong>1. Input</strong><br>Paste code • Upload files • GitHub fetch
    </div>
    <div style='margin-bottom:1.5rem;padding:1rem;background:#1a1a2e;border-left:4px solid #7c3aed;border-radius:8px;'>
      <strong>2. Analyze</strong><br>AI finds bugs • security • complexity
    </div>
    <div style='margin-bottom:2rem;padding:1rem;background:#1a1a2e;border-left:4px solid #00ccff;border-radius:8px;'>
      <strong>3. Fix</strong><br>Score + report + fixed code
    </div>
  </div>
  <button onclick='this.parentElement.parentElement.remove();scrollToEditor();' style='padding:1rem 2.5rem;background:linear-gradient(135deg,#00ff88,#00ccff);color:#000;border:none;border-radius:10px;font-weight:bold;font-size:1.1rem;cursor:pointer;box-shadow:0 10px 30px rgba(0,255,136,0.3);'>Start Now</button>
</div>`;
  document.body.appendChild(modal);
}

function scrollToEditor() {
  document.getElementById('editor-section').scrollIntoView({ behavior: 'smooth' });
}

let editorReady = false;
if (typeof require === 'function') {
  require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' } });
  require(['vs/editor/editor.main'], () => {
    editorReady = true;
    initEditor();
  });
} else {
  setTimeout(() => {
    editorReady = true;
    initEditor();
  }, 1000);
}

function initEditor() {
  editor = monaco.editor.create(document.getElementById('monaco-container'), {
    value: '// Paste your code here or use Demo\nfunction example(a) {\n  var result = a * 2;\n  return result\n}',
    language: 'javascript',
    theme: 'vs-dark',
    fontSize: 14,
    minimap: { enabled: false },
    lineNumbers: 'on',
    wordWrap: 'on'
  });
  editor.onDidChangeModelContent(updateStats);
  updateStats();
}

function updateStats() {
  const value = editor.getValue();
  const lines = value.split('\\n').length;
  document.getElementById('editor-stats').textContent = `Lines: ${lines} | Chars: ${value.length}`;
}

async function startReview() {
  if (!editorReady) return console.log('Editor not ready');
  const code = editor.getValue();
  if (!code.trim()) return alert('Please add code');
  
  const loading = document.getElementById('loading-overlay');
  const results = document.getElementById('results-container');
  loading.classList.remove('hidden');
  results.classList.add('hidden');
  
  const language = document.getElementById('language-select').value;
  
  try {
    const response = await fetch('/api/review', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ code, language })
    });
    const data = await response.json();
    
    currentReviewData = data;
    fixedCode = data.fixed_code;
    
    loading.classList.add('hidden');
    results.classList.remove('hidden');
    displayResults(data);
  } catch (error) {
    console.error(error);
    loading.classList.add('hidden');
    alert('Error - check console');
  }
}

function displayResults(data) {
  document.getElementById('res-language').textContent = data.language;
  document.getElementById('res-score').textContent = data.quality_score;
  const circle = document.getElementById('score-circle');
  circle.style.strokeDasharray = `${data.quality_score * 10}, 100`;
  document.getElementById('res-summary').textContent = data.summary;
  
  // Bugs
  const bugsList = document.getElementById('res-bugs');
  bugsList.innerHTML = data.bugs.map(bug => `<li>• ${bug}</li>`).join('');
  
  // Security
  const securityList = document.getElementById('res-security');
  securityList.innerHTML = data.security.map(issue => `<li>• ${issue}</li>`).join('');
  
  // Complexity
  document.getElementById('res-time').textContent = data.complexity.time;
  document.getElementById('res-space').textContent = data.complexity.space;
  
  // Suggestions
  const suggestionsList = document.getElementById('res-suggestions');
  suggestionsList.innerHTML = data.suggestions.map(sug => `<li>• ${sug}</li>`).join('');
}

function toggleCompare() {
  const compare = document.getElementById('compare-section');
  compare.classList.toggle('hidden');
  if (!compare.classList.contains('hidden')) {
    renderCompare();
  }
}

function renderCompare() {
  if (!currentReviewData) return;
  const original = editor.getValue();
  document.getElementById('original-diff-container').innerHTML = original.split('\n').map(line => `<div style="background:#ff4444aa;padding:2px 0;">${line}</div>`).join('');
  document.getElementById('fixed-diff-container').innerHTML = fixedCode.split('\n').map(line => `<div style="background:#00ff88aa;padding:2px 0;">${line}</div>`).join('');
}

function copyFixedCode() {
  navigator.clipboard.writeText(fixedCode).then(() => {
    const feedback = document.getElementById('copy-feedback');
    feedback.classList.remove('hidden');
    setTimeout(() => feedback.classList.add('hidden'), 2000);
  });
}

function exportPDF() {
  if (!currentReviewData) return alert('Analyze first');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(20);
  doc.text('AI Code Review Report', 20, 20);
  doc.setFontSize(12);
  doc.text(`Language: ${currentReviewData.language}`, 20, 40);
  doc.text(`Score: ${currentReviewData.quality_score}/10`, 20, 50);
  doc.text('Summary:', 20, 70);
  doc.text(currentReviewData.summary, 20, 80);
  doc.text('Bugs:', 20, 110);
  currentReviewData.bugs.forEach((bug, i) => doc.text(`• ${bug}`, 25, 120 + i*10));
  doc.save('code-review.pdf');
}

window.scrollToEditor = scrollToEditor;
window.runDemo = runDemo;
window.startReview = startReview;
window.toggleCompare = toggleCompare;
window.copyFixedCode = copyFixedCode;
window.exportPDF = exportPDF;
