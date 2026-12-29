// Chia TOÀN BỘ nội dung thành các lô vừa sức model nhỏ, không bỏ từ nào
export function toBatches(blocks, size = 600) {
  const out = [];
  let buf = [];
  let tag = '';
  for (const { label, text } of blocks) {
    tag = label;
    for (const word of text.split(/\s+/).filter(Boolean)) {
      if (buf.length === 0 || tag) {
        buf.push(tag || label);
        tag = '';
      }
      buf.push(word);
      if (buf.length >= size) {
        out.push(buf.join(' '));
        buf = [];
      }
    }
  }
  if (buf.length) out.push(buf.join(' '));
  return out;
}
