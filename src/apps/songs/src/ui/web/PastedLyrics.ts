const blocks = 'p, div, li, h1, h2, h3, h4, h5, h6, blockquote, pre, tr';

// Browsers often put two newlines between paragraphs in text/plain. Read only
// text and line breaks from the detached document, never the clipboard markup.
function webLyrics(html: string) {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];
  let line = '';
  let trailingBreak = false;

  function finish() {
    lines.push(line);
    line = '';
    trailingBreak = false;
  }

  function visit(node: Node, preformatted: boolean) {
    if (node instanceof Text) {
      const text = preformatted ? node.data : node.data.replaceAll(/[\t\n\r ]+/gu, ' ');
      if (preformatted || line || text.trim()) {
        line += text;
      }
      return;
    }
    if (!(node instanceof Element) || node.matches('script, style, noscript, [hidden]')) {
      return;
    }
    if (node.matches('br')) {
      finish();
      trailingBreak = true;
      return;
    }
    const block = node.matches(blocks);
    if (block && line) {
      finish();
    }
    const preserve = preformatted || node.matches('pre');
    for (const child of node.childNodes) {
      visit(child, preserve);
    }
    if ((block && line) || node.matches('p:empty')) {
      finish();
    }
  }

  visit(body, false);
  if (line || trailingBreak) {
    lines.push(line);
  }
  return lines.join('\n').replaceAll('\u00A0', ' ');
}

export function pastedLyrics(data: DataTransfer, plain: boolean) {
  const text = data.getData('text/plain');
  const html = data.getData('text/html');
  return (!plain && html && webLyrics(html)) || text;
}
