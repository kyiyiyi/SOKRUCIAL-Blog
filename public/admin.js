(() => {
  document.querySelectorAll('.copy-media').forEach(button => button.addEventListener('click', async () => { try { await navigator.clipboard.writeText(button.dataset.url); button.textContent='Copied'; } catch { button.textContent='Select URL above'; } }));
  document.querySelectorAll('.media-card[data-image=true]').forEach(card => { card.draggable=true; card.addEventListener('dragstart', e=>e.dataTransfer.setData('text/plain', card.querySelector('code')?.textContent||'')); });
    // PAGE EDITOR INITIALIZATION
  const pageForm = document.querySelector('#page-editor-form');

  if (pageForm) {
    const visual = pageForm.querySelector('#page-visual-editor');
    const markdown = pageForm.querySelector('#page-markdown-editor');
    const modeButton = pageForm.querySelector('#page-editor-mode');
    const status = pageForm.querySelector('#page-save-status');
    const previewButton = pageForm.querySelector('#preview-page');
    const nameField = pageForm.querySelector('[name="name"]');

    let sourceMode = false;
    let timer = null;
    let saving = false;
    let changed = false;
    let lastSaved = '';

    const escapeHtml = (value) =>
      String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);

    const htmlToMarkdown = (html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');

      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          return node.nodeValue;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) {
          return '';
        }

        const tag = node.tagName.toLowerCase();
        const inner = [...node.childNodes].map(walk).join('');

        if (tag === 'strong' || tag === 'b') {
          return `**${inner}**`;
        }

        if (tag === 'em' || tag === 'i') {
          return `*${inner}*`;
        }

        if (tag === 'h2') {
          return `## ${inner}\n\n`;
        }

        if (tag === 'blockquote') {
          return `> ${inner}\n\n`;
        }

        if (tag === 'li') {
          return `- ${inner}\n`;
        }

        if (tag === 'ul' || tag === 'ol') {
          return `${inner}\n`;
        }

        if (tag === 'a') {
          return `[${inner}](${node.getAttribute('href') || 'https://'})`;
        }

        if (tag === 'img') {
          return `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
        }

        if (tag === 'figure') {
          return `${inner}\n\n`;
        }

        if (tag === 'br') {
          return '\n';
        }

        if (tag === 'p' || tag === 'div') {
          return `${inner}\n\n`;
        }

        return inner;
      };

      return [...doc.body.childNodes]
        .map(walk)
        .join('')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    };

    const markdownToHtml = (text) => {
      return String(text)
        .split(/\n\s*\n/)
        .map(block => {
          const safe = escapeHtml(block);

          const inline = safe
            .replace(
              /!\[([^\]]*)\]\((\/files\/[^\s)]+)\)/g,
              '<img alt="$1" src="$2">'
            )
            .replace(
              /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,
              '<a href="$2" rel="noopener noreferrer">$1</a>'
            )
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

          if (safe.startsWith('## ')) {
            return `<h2>${inline.slice(3)}</h2>`;
          }

          if (safe.startsWith('> ')) {
            return `<blockquote>${inline.slice(2)}</blockquote>`;
          }

          const lines = safe.split('\n');

          if (lines.every(line => /^[-*] /.test(line))) {
            return `<ul>${lines.map(line =>
              `<li>${line.slice(2)}</li>`
            ).join('')}</ul>`;
          }

          if (lines.every(line => /^\d+\. /.test(line))) {
            return `<ol>${lines.map(line =>
              `<li>${line.replace(/^\d+\. /, '')}</li>`
            ).join('')}</ol>`;
          }

          return `<p>${inline.replace(/\n/g, '<br>')}</p>`;
        })
        .join('');
    };

    const getBody = () => {
      return sourceMode
        ? markdown.value
        : htmlToMarkdown(visual.innerHTML);
    };

    const setStatus = (message, state = '') => {
      status.textContent = message;
      status.dataset.state = state;
    };

    const snapshot = () => JSON.stringify({
      name: nameField.value,
      body: getBody()
    });

    const save = async (force = false) => {
      if (saving) {
        await new Promise(resolve => {
          const wait = () => saving
            ? setTimeout(wait, 80)
            : resolve();
          wait();
        });
      }

      const snap = snapshot();

      if (!force && snap === lastSaved) {
        return true;
      }

      saving = true;
      setStatus('Saving private working copy…', 'saving');

      try {
        const response = await fetch('/admin/page-autosave', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name: nameField.value,
            body: getBody()
          })
        });

        const result = await response.json();

        if (!response.ok || !result.ok) {
          throw new Error(result.error || 'Page autosave failed.');
        }

        lastSaved = snap;
        changed = snapshot() !== snap;

        setStatus(
          changed
            ? 'New changes waiting to save'
            : `Private draft saved · ${new Date(result.savedAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit'
              })}`,
          changed ? 'pending' : 'saved'
        );

        return true;
      } catch (error) {
        setStatus(`${error.message} Please try again.`, 'error');
        return false;
      } finally {
        saving = false;
      }
    };

    const schedule = () => {
      changed = true;
      setStatus('Unsaved changes', 'pending');

      clearTimeout(timer);
      timer = setTimeout(() => save(), 1800);
    };

    const insertImage = (url, alt = '') => {
      if (!url.startsWith('/files/')) {
        return;
      }

      const figure = document.createElement('figure');
      const image = document.createElement('img');

      image.src = url;
      image.alt = alt;

      figure.appendChild(image);
      visual.appendChild(figure);

      schedule();
    };

    // Visual and Markdown editing.
    visual.addEventListener('input', schedule);
    markdown.addEventListener('input', schedule);

    modeButton.addEventListener('click', () => {
      if (!sourceMode) {
        markdown.value = getBody();
        visual.hidden = true;
        markdown.hidden = false;

        modeButton.textContent = 'Visual mode';
        modeButton.setAttribute('aria-pressed', 'true');
      } else {
        visual.innerHTML = markdownToHtml(markdown.value);
        markdown.hidden = true;
        visual.hidden = false;

        modeButton.textContent = 'Markdown mode';
        modeButton.setAttribute('aria-pressed', 'false');
      }

      sourceMode = !sourceMode;
      schedule();
    });

    // Formatting toolbar.
    pageForm.querySelectorAll('[data-page-command]')
      .forEach(button => {
        button.addEventListener('click', () => {
          if (sourceMode) {
            setStatus('Switch to Visual mode to use the formatting toolbar.');
            return;
          }

          visual.focus();

          const command = button.dataset.pageCommand;

          if (command === 'createLink') {
            const url = prompt('Paste a secure HTTPS link:');

            if (url && /^https:\/\//i.test(url)) {
              document.execCommand('createLink', false, url);
            }
          } else {
            document.execCommand(
              command,
              false,
              button.dataset.value || null
            );
          }

          schedule();
        });
      });

    // Insert reusable content blocks.
    pageForm.querySelectorAll('[data-page-insert]')
      .forEach(button => {
        button.addEventListener('click', () => {
          if (sourceMode) {
            setStatus('Switch to Visual mode to insert content blocks.');
            return;
          }

          const kind = button.dataset.pageInsert;

          const snippets = {
            h2: '<h2>New heading</h2>',
            blockquote: '<blockquote>Quote goes here.</blockquote>',
            ul: '<ul><li>List item</li><li>Another item</li></ul>'
          };

          visual.focus();

          if (kind === 'figure') {
            const url = prompt(
              'Paste the image URL copied from your Media Library:'
            );

            if (!url || !url.startsWith('/files/')) {
              return;
            }

            const alt = prompt(
              'Enter descriptive alternative text for this image:'
            );

            insertImage(url, alt || '');
          } else if (snippets[kind]) {
            document.execCommand('insertHTML', false, snippets[kind]);
            schedule();
          }
        });
      });

    // Drag images from the Media Library.
    visual.addEventListener('dragover', event => {
      if (event.dataTransfer.types.includes('text/plain')) {
        event.preventDefault();
        visual.classList.add('media-drop-active');
      }
    });

    visual.addEventListener('dragleave', event => {
      if (!visual.contains(event.relatedTarget)) {
        visual.classList.remove('media-drop-active');
      }
    });

    visual.addEventListener('drop', event => {
      const url = event.dataTransfer.getData('text/plain');

      if (!url.startsWith('/files/')) {
        return;
      }

      event.preventDefault();
      visual.classList.remove('media-drop-active');

      const alt = prompt(
        'Enter descriptive alternative text for this image:'
      );

      insertImage(url, alt || '');
    });

    // Preview the private working copy.
    previewButton?.addEventListener('click', async () => {
      clearTimeout(timer);

      const saved = await save(true);

      if (saved) {
        window.location.href =
          `/admin/page-preview/${encodeURIComponent(nameField.value)}`;
      }
    });

    // Convert Markdown to the form's body field before manual saving.
    pageForm.addEventListener('submit', () => {
      clearTimeout(timer);

      markdown.value = getBody();
      setStatus('Saving page…', 'saving');
      changed = false;
    });

    // Warn before leaving with changes that have not autosaved.
    window.addEventListener('beforeunload', event => {
      if (changed) {
        event.preventDefault();
        event.returnValue = '';
      }
    });

    // The page editor may already have a private draft from an earlier visit.
    lastSaved = snapshot();
    changed = false;
    setStatus('Ready', '');

}
const form = document.querySelector('#post-editor-form');
  if (!form) return;
  const visual = document.querySelector('#visual-editor');
  const markdown = document.querySelector('#markdown-editor');
  const status = document.querySelector('#save-status');
  const idField = form.querySelector('[name="id"]');
  const title = form.querySelector('[name="title"]');
  const section = form.querySelector('[name="section"]');
  const draft = form.querySelector('[name="draft"]');
  const linkField = form.querySelector('[name="link"]');
  const tagsField = form.querySelector('[name="tags"]');
  const publishField = form.querySelector('[name="publishAt"]');
  const categoryField = form.querySelector('[name="category"]');
  const toIso = () => publishField?.value ? new Date(publishField.value).toISOString() : ''; 
  const modeButton = document.querySelector('#editor-mode');
  let sourceMode = false;
  let timer = null;
  let saving = false;
  let changed = false;
  let lastSaved = '';
  const htmlToMarkdown = (html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const tag = node.tagName.toLowerCase();
      const inner = [...node.childNodes].map(walk).join('');
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 'h2') return `## ${inner}\n\n`;
      if (tag === 'blockquote') return `> ${inner}\n\n`;
      if (tag === 'li') return `- ${inner}\n`;
      if (tag === 'ul' || tag === 'ol') return `${inner}\n`;
      if (tag === 'a') return `[${inner}](${node.getAttribute('href') || 'https://'})`;
      if (tag === 'img') return `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
      if (tag === 'figure') return `${inner}\n\n`;
      if (tag === 'br') return '\n';
      if (['p','div'].includes(tag)) return `${inner}\n\n`;
      return inner;
    };
    return [...doc.body.childNodes].map(walk).join('').replace(/\n{3,}/g, '\n\n').trim();
  };
  const markdownToHtml = (text) => text.split(/\n\s*\n/).map((block) => {
    const safe = block.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = safe.replace(/!\[([^\]]*)\]\((\/files\/[^\s)]+)\)/g, '<img alt="$1" src="$2">').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    if (safe.startsWith('## ')) return `<h2>${inline.slice(3)}</h2>`;
    if (safe.startsWith('> ')) return `<blockquote>${inline.slice(2)}</blockquote>`;
    if (safe.split('\n').every(line => /^[-*] /.test(line))) return `<ul>${safe.split('\n').map(line => `<li>${line.slice(2).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')}</li>`).join('')}</ul>`;
    return `<p>${inline.replace(/\n/g, '<br>')}</p>`;
  }).join('');
  const getBody = () => sourceMode ? markdown.value : htmlToMarkdown(visual.innerHTML);
  const setStatus = (message, state = '') => { status.textContent = message; status.dataset.state = state; };
  const snapshot = () => JSON.stringify({ title: title.value.trim(), section: section.value, body: getBody(), link: linkField.value, tags: tagsField?.value || '', category: categoryField?.value || '', publishAt: toIso() });
  const save = async (force = false) => {
    if (saving) await new Promise(resolve => { const wait = () => saving ? setTimeout(wait, 80) : resolve(); wait(); });
    if (!title.value.trim()) return null;
    const body = getBody();
    const snap = snapshot();
    if (!force && snap === lastSaved) return;
    saving = true;
    setStatus('Saving private draft…', 'saving');
    try {
      const response = await fetch('/admin/autosave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: idField.value, title: title.value.trim(), section: section.value, body, link: linkField.value, tags: (tagsField?.value||'').split(',').map(x=>x.trim()).filter(Boolean), category: categoryField?.value||'', publishAt: toIso() }) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Autosave failed');
      idField.value = result.id;
      lastSaved = snap;
      changed = snapshot() !== snap;
      setStatus(changed ? 'New changes pending' : `Draft saved · ${new Date(result.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, (changed ? 'pending' : 'saved'));
      return result;
    } catch (error) { setStatus(`${error.message}. Use Save draft to retry.`, 'error'); return null; }
    finally { saving = false; }
  };
  const schedule = () => {
    changed = true;
    setStatus('Unsaved changes', 'pending');
    clearTimeout(timer);
    timer = setTimeout(() => save(), 1800);
  };
  visual.addEventListener('input', ()=>{markBlocks();schedule();});
  markdown.addEventListener('input', schedule);
  title.addEventListener('input', schedule);
  section.addEventListener('change', schedule);
  linkField.addEventListener('input', schedule);

  tagsField?.addEventListener('input', schedule);
  publishField?.addEventListener('change', schedule);
  categoryField?.addEventListener('input', schedule);
  form.addEventListener('submit', () => { let hidden=form.querySelector('[name=publishAtIso]'); if(!hidden){hidden=document.createElement('input');hidden.type='hidden';hidden.name='publishAtIso';form.append(hidden);} hidden.value=toIso(); });
  document.querySelectorAll('[data-insert]').forEach(button => button.addEventListener('click', () => { if(sourceMode){ setStatus('Switch to Visual mode to insert blocks.'); return; } const kind=button.dataset.insert; const snippets={h2:'<h2>New heading</h2>',blockquote:'<blockquote>Quote goes here.</blockquote>',ul:'<ul><li>List item</li><li>Another item</li></ul>',figure:''}; visual.focus(); if(kind==='figure'){const url=prompt('Paste the image URL copied from Media Library (it should start with /files/):'); if(url && url.startsWith('/files/')) document.execCommand('insertHTML',false,'<figure><img src="'+url.replace(/["<>]/g,'')+'" alt=""></figure>');} else document.execCommand('insertHTML',false,snippets[kind]); markBlocks(); schedule(); }));
  let draggedBlock = null;
  const markBlocks = () => visual.querySelectorAll(':scope > p, :scope > h2, :scope > blockquote, :scope > ul, :scope > ol, :scope > figure, :scope > hr').forEach(block => { block.draggable=true; });
  markBlocks();
  visual.addEventListener('dragstart', e=>{ const block=e.target.closest('p,h2,blockquote,ul,ol,figure,hr'); if(block && visual.contains(block)){draggedBlock=block;block.classList.add('block-dragging');e.dataTransfer.setData('application/x-sokrucial-block','move');} });
  visual.addEventListener('dragend', ()=>{visual.querySelectorAll('.block-dragging,.block-drop-target').forEach(el=>el.classList.remove('block-dragging','block-drop-target'));draggedBlock=null;});
  visual.addEventListener('dragover', e=>{ if(draggedBlock){e.preventDefault();const target=e.target.closest('p,h2,blockquote,ul,ol,figure,hr');if(target&&target!==draggedBlock){target.classList.add('block-drop-target');}} else if(e.dataTransfer.types.includes('text/plain')){e.preventDefault();visual.classList.add('media-drop-active');} });
  visual.addEventListener('dragleave', e=>{const target=e.target.closest('p,h2,blockquote,ul,ol,figure,hr');target?.classList.remove('block-drop-target');if(!draggedBlock)visual.classList.remove('media-drop-active');});
  visual.addEventListener('drop', e=>{ if(draggedBlock){e.preventDefault();const target=e.target.closest('p,h2,blockquote,ul,ol,figure,hr');if(target&&target!==draggedBlock){const r=target.getBoundingClientRect();target.parentNode.insertBefore(draggedBlock,e.clientY>r.top+r.height/2?target.nextSibling:target);}visual.querySelectorAll('.block-drop-target').forEach(el=>el.classList.remove('block-drop-target'));draggedBlock=null;markBlocks();schedule();return;} const url=e.dataTransfer.getData('text/plain'); if(url.startsWith('/files/')){e.preventDefault();visual.classList.remove('media-drop-active');visual.focus();document.execCommand('insertHTML',false,'<figure><img src="'+url+'" alt=""></figure>');markBlocks();schedule();} });
  document.querySelectorAll('.editor-toolbar [data-command]').forEach(button => button.addEventListener('click', () => {
    if (sourceMode) return;
    visual.focus();
    const command = button.dataset.command;
    if (command === 'createLink') {
      const url = prompt('Paste a secure (https) link:');
      if (url && /^https:\/\//i.test(url)) document.execCommand(command, false, url);
    } else document.execCommand(command, false, button.dataset.value || null);
    schedule();
  }));
  modeButton.addEventListener('click', () => {
    if (!sourceMode) {
      markdown.value = getBody();
      visual.hidden = true;
      markdown.hidden = false;
      modeButton.textContent = 'Visual mode';
      modeButton.setAttribute('aria-pressed', 'true');
    } else {
      visual.innerHTML = markdownToHtml(markdown.value);
      markdown.hidden = true;
      visual.hidden = false;
      modeButton.textContent = 'Markdown mode';
      modeButton.setAttribute('aria-pressed', 'false');
    }
    sourceMode = !sourceMode;
    markBlocks();
    schedule();
  });
  document.querySelector('#save-draft').addEventListener('click', async () => {
    if (sourceMode) { visual.innerHTML = markdownToHtml(markdown.value); }
    const result=await save(true);
    if(result) setStatus('Draft saved. Your published version remains unchanged until you publish.', 'saved');
  });
  document.querySelector('#preview-post').addEventListener('click', async () => {
    if (sourceMode) visual.innerHTML = markdownToHtml(markdown.value);
    const result = await save(true);
    if (result?.slug) window.location.href = `/admin/preview/${encodeURIComponent(result.slug)}`;
  });
  form.addEventListener('submit', () => {
    if (sourceMode) visual.innerHTML = markdownToHtml(markdown.value);
    markdown.value = getBody();
    setStatus('Saving post…', 'saving');
  });
  // Keep a working draft if the tab is closed after a title/body change.
  window.addEventListener('beforeunload', (event) => {
    if (changed) { event.preventDefault(); event.returnValue = ''; }
  });
  if (title.value.trim()) { lastSaved = snapshot(); setStatus('Ready'); }
})();
