import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseUiBlock } from '../src/ui-validation.js';
import { UiParser } from '../src/ui-parser.js';
import type { ModelEvent, UIBlock } from '../src/types.js';

const image = { url: '/images/mountain.svg', label: '山间湖泊', alt: '群山与湖泊的插画' };
const gallery: UIBlock = {
  id: 'scenery', initialState: {},
  tree: { id: 'gallery', type: 'imageGallery', label: '风景', images: [image, { ...image, url: 'https://example.com/coast.jpg' }] },
};

test('大图和图库可作为根节点，也可以与交互节点组合', () => {
  const single = { ...gallery, tree: { ...image, id: 'photo', type: 'image' } };
  assert.deepEqual(parseUiBlock(JSON.stringify(single)), single);
  assert.deepEqual(parseUiBlock(JSON.stringify(gallery)), gallery);
  const mixed = {
    id: 'mixed', initialState: { checked: false },
    tree: { id: 'card', type: 'card', label: '风景清单', children: [
      single.tree, gallery.tree,
      { id: 'check', type: 'checkbox', label: '想去', bind: 'checked' },
    ] },
  };
  assert.deepEqual(parseUiBlock(JSON.stringify(mixed)), mixed);
  const parser = new UiParser();
  const events: ModelEvent[] = [];
  for (const character of `前文\n:::ui\n${JSON.stringify(gallery)}\n:::endui\n后文`) {
    events.push(...parser.push(character));
  }
  events.push(...parser.finish());
  assert.deepEqual(events.filter((event) => event.type === 'ui.block'), [{ type: 'ui.block', block: gallery }]);
  assert.equal(events.filter((event) => event.type === 'text.delta').map((event) => event.text).join(''), '前文\n后文');
});

test('图片 URL 和图片列表边界校验', () => {
  for (const url of ['javascript:alert(1)', 'data:image/png;base64,a', 'file:///tmp/a.png', '//example.com/a.jpg', '/\\example.com/a.jpg', 'https://user:pass@example.com/a.jpg', '', 'relative.jpg', 'https://', ' https://example.com/a.jpg', '/images/a\nb.jpg']) {
    for (const tree of [
      { ...image, url, id: 'image', type: 'image' },
      { id: 'gallery', type: 'imageGallery', label: '风景', images: [{ ...image, url }] },
    ]) {
      assert.throws(() => parseUiBlock(JSON.stringify({ ...gallery, tree })), url);
    }
  }
  for (const images of [[], null, [null], [{ ...image, label: '' }], [{ ...image, alt: '' }], Array(201).fill(image)]) {
    assert.throws(() => parseUiBlock(JSON.stringify({ ...gallery, tree: { id: 'gallery', type: 'imageGallery', label: '风景', images } })));
  }
  // 同一张图允许重复出现，它们不是具有独立 ID 的 UI 节点。
  assert.doesNotThrow(() => parseUiBlock(JSON.stringify({ ...gallery, tree: { id: 'gallery', type: 'imageGallery', label: '风景', images: [image, image] } })));
});
