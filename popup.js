// ========== BOTÓN DESCARGAR ==========
document.getElementById('download').addEventListener('click', async () => {
  const status = document.getElementById('status');
  status.textContent = 'Extrayendo...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab.url.includes('claude.ai')) {
      status.textContent = '❌ Abre un chat en claude.ai';
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractChat
    });

    const chatText = results[0].result;

    if (!chatText || chatText.trim() === '') {
      status.textContent = '❌ No se encontró contenido';
      return;
    }

    const blob = new Blob([chatText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');

    chrome.downloads.download({
      url: url,
      filename: `claude-chat-${timestamp}.txt`
    });

    status.textContent = '✅ Descargado!';
  } catch (error) {
    status.textContent = '❌ Error: ' + error.message;
    console.error(error);
  }
});

// ========== BOTÓN ANALIZAR DOM ==========
document.getElementById('analyze').addEventListener('click', async () => {
  const status = document.getElementById('status');
  const analysisDiv = document.getElementById('analysis');
  const analysisContent = document.getElementById('analysisContent');

  status.textContent = 'Analizando...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab.url.includes('claude.ai')) {
      status.textContent = '❌ Abre un chat en claude.ai';
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: analyzeDOM
    });

    const analysis = results[0].result;

    analysisDiv.style.display = 'block';
    analysisContent.textContent = analysis;
    status.textContent = '✅ Análisis completo';

  } catch (error) {
    status.textContent = '❌ Error: ' + error.message;
    console.error(error);
  }
});

// ========== FUNCIÓN DE ANÁLISIS DEL DOM (TODO EN UNA SOLA FUNCIÓN) ==========
function analyzeDOM() {
  const info = [];

  info.push('=== ANÁLISIS DEL DOM DE CLAUDE.AI ===\n');

  const main = document.querySelector('main');
  info.push(`main: ${main ? 'SÍ' : 'NO'}`);

  const userMessages = document.querySelectorAll('[data-testid="user-message"]');
  info.push(`\n[user-message]: ${userMessages.length}`);
  if (userMessages.length > 0) {
    const first = userMessages[0];
    info.push(`  - Primer texto: "${first.innerText.substring(0, 50)}..."`);
  }

  const claudeResponses = document.querySelectorAll('.font-claude-response');
  info.push(`\n.font-claude-response: ${claudeResponses.length}`);
  if (claudeResponses.length > 0) {
    const first = claudeResponses[0];
    info.push(`  - Primer texto: "${first.innerText.substring(0, 80)}..."`);
  }

  // ===== TEST DE EXTRACCIÓN (INCLUIDO AQUÍ) =====
  info.push('\n\n=== TEST DE EXTRACCIÓN ===');

  try {
    // Probar TreeWalker
    info.push('\nProbando TreeWalker...');

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: function (node) {
          if (node.getAttribute('data-testid') === 'user-message') {
            return NodeFilter.FILTER_ACCEPT;
          }
          if (node.classList.contains('font-claude-response')) {
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_SKIP;
        }
      }
    );

    let count = 0;
    let node;
    while ((node = walker.nextNode()) && count < 6) {
      const isUser = node.getAttribute('data-testid') === 'user-message';
      const type = isUser ? 'USER' : 'CLAUDE';
      const text = node.innerText.substring(0, 40).replace(/\n/g, ' ');
      info.push(`  ${count + 1}. [${type}] "${text}..."`);
      count++;
    }
    info.push(`\nTreeWalker encontró al menos ${count} elementos`);

    // Probar querySelectorAll simple
    info.push('\n\nProbando querySelectorAll simple...');
    const allUsers = document.querySelectorAll('[data-testid="user-message"]');
    const allClaude = document.querySelectorAll('.font-claude-response');
    info.push(`  Users: ${allUsers.length}, Claude: ${allClaude.length}`);

    // Probar innerText
    if (allUsers.length > 0) {
      const t = allUsers[0].innerText;
      info.push(`  Primer user innerText length: ${t.length}`);
      info.push(`  Primer user innerText: "${t.substring(0, 60)}..."`);
    }
    if (allClaude.length > 0) {
      const t = allClaude[0].innerText;
      info.push(`  Primer claude innerText length: ${t.length}`);
      info.push(`  Primer claude innerText: "${t.substring(0, 60)}..."`);
    }

  } catch (e) {
    info.push(`ERROR en test: ${e.message}\n${e.stack}`);
  }

  return info.join('\n');
}

// ========== FUNCIÓN DE EXTRACCIÓN ==========
function extractChat() {
  const messages = [];
  const processedTexts = new Set();

  // Usar TreeWalker para obtener elementos en orden del DOM
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode: function (node) {
        if (node.getAttribute('data-testid') === 'user-message') {
          return NodeFilter.FILTER_ACCEPT;
        }
        if (node.classList.contains('font-claude-response')) {
          return NodeFilter.FILTER_ACCEPT;
        }
        return NodeFilter.FILTER_SKIP;
      }
    }
  );

  let node;
  while ((node = walker.nextNode())) {
    const isUser = node.getAttribute('data-testid') === 'user-message';

    if (isUser) {
      let content = '';

      // Buscar adjuntos subiendo por el árbol
      let parent = node.parentElement;
      for (let i = 0; i < 6 && parent; i++) {
        const attachments = parent.querySelectorAll('[data-testid="file-thumbnail"]');
        if (attachments.length > 0) {
          const names = [];
          attachments.forEach(att => {
            const h3 = att.querySelector('h3');
            const p = att.querySelector('p');
            if (h3) {
              let name = h3.innerText.trim();
              if (p && p.innerText.includes('líneas')) {
                name += ` (${p.innerText.trim()})`;
              }
              names.push(name);
            }
          });
          if (names.length > 0) {
            content += '[Adjuntos: ' + names.join(', ') + ']\n';
            break;
          }
        }
        parent = parent.parentElement;
      }

      content += node.innerText.trim();

      if (content.trim()) {
        const fp = content.substring(0, 150);
        if (!processedTexts.has(fp)) {
          processedTexts.add(fp);
          messages.push(`ME: ${content.trim()}`);
        }
      }
    } else {
      // Es respuesta de Claude
      let content = '';

      // Buscar artefactos
      const artifacts = node.querySelectorAll('[class*="artifact"]');
      if (artifacts.length > 0) {
        const names = [];
        artifacts.forEach(art => {
          const nameEl = art.querySelector('.text-sm, h3, .font-medium');
          if (nameEl) {
            const name = nameEl.innerText.trim();
            if (name && name.length < 100 && !names.includes(name)) {
              names.push(name);
            }
          }
        });
        if (names.length > 0) {
          content += '[Artefactos: ' + names.join(', ') + ']\n';
        }
      }

      // Extraer markdown
      const markdownDivs = node.querySelectorAll('.standard-markdown, .progressive-markdown');
      if (markdownDivs.length > 0) {
        const seen = new Set();
        markdownDivs.forEach(md => {
          const text = md.innerText.trim();
          if (text && !seen.has(text)) {
            content += text + '\n\n';
            seen.add(text);
          }
        });
      } else {
        content += node.innerText.trim();
      }

      content = content.trim();
      if (content) {
        const fp = content.substring(0, 150);
        if (!processedTexts.has(fp)) {
          processedTexts.add(fp);
          messages.push(`AI: ${content}`);
        }
      }
    }
  }

  if (messages.length === 0) {
    return '[No se encontraron mensajes - ejecuta Analizar DOM para diagnóstico]';
  }

  return messages.join('\n\n---\n\n');
}
