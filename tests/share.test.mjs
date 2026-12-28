import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page = new URL('../public/', import.meta.url),
  html = fs.readFileSync(new URL('index.html', page), 'utf8'),
  tag = (name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
/** Width and height from a JPEG's frame header. */
const size = (b) => {
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2))
    if ([0xc0, 0xc1, 0xc2].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
};
test('a shared link has a title, a text and a picture that exists in the promised size', () => {
  for (const n of ['og:title', 'og:description', 'og:type', 'og:image:alt']) assert.ok(tag(n), n);
  assert.equal(tag('twitter:card'), 'summary_large_image');
  const url = tag('og:url'),
    image = tag('og:image');
  assert.match(url, /^https:\/\/.+\/$/);
  assert.ok(image.startsWith(url), 'Facebook and X need the full address of the picture');
  const file = fs.readFileSync(new URL(image.slice(url.length), page));
  assert.deepEqual(size(file), [+tag('og:image:width'), +tag('og:image:height')]);
  assert.ok(file.length < 1e6);
});
