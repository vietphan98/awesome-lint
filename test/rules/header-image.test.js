import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import remarkLint from 'remark-lint';
import lint from '../_lint.js';
import headerImageRule from '../../rules/header-image.js';

const message = 'Header image must be an SVG or at least 2x the displayed size';

const lintFixture = filename => lint({
	config: {
		plugins: [
			remarkLint,
			headerImageRule,
		],
	},
	filename: `test/fixtures/header-image/${filename}`,
});

const errorAt = line => [{
	line,
	ruleId: 'awesome-header-image',
	message,
}];

describe('rules › header-image', () => {
	it('header-image - success (svg after heading)', async () => {
		const messages = await lintFixture('success-svg.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (svg inside html heading)', async () => {
		const messages = await lintFixture('success-html-heading.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (linked svg after heading)', async () => {
		const messages = await lintFixture('success-linked.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (local raster at 2x)', async () => {
		const messages = await lintFixture('success-2x.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (width only, height keeps aspect ratio)', async () => {
		const messages = await lintFixture('success-width.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (css size at 2x)', async () => {
		const messages = await lintFixture('success-style.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (srcset density)', async () => {
		const messages = await lintFixture('success-srcset.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (srcset 2x without a width)', async () => {
		const messages = await lintFixture('success-srcset-density.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (srcset width descriptor)', async () => {
		const messages = await lintFixture('success-srcset-width.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (jpeg at 2x)', async () => {
		const messages = await lintFixture('success-jpeg.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (gif at 2x)', async () => {
		const messages = await lintFixture('success-gif.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (webp at 2x)', async () => {
		const messages = await lintFixture('success-webp.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (badge only)', async () => {
		const messages = await lintFixture('success-badge.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (no header image)', async () => {
		const messages = await lintFixture('success-none.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (ignores images outside the header)', async () => {
		const messages = await lintFixture('success-body.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (ignores later images in the header block)', async () => {
		const messages = await lintFixture('success-sponsors.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - success (remote raster is not fetched)', async () => {
		const messages = await lintFixture('success-remote.md');
		assert.deepEqual(messages, []);
	});

	it('header-image - error (raster after the heading)', async () => {
		const messages = await lintFixture('error-after-heading.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (raster after an html heading)', async () => {
		const messages = await lintFixture('error-html-then-image.md');
		assert.deepEqual(messages, errorAt(5));
	});

	it('header-image - error (raster in the same html block as the heading)', async () => {
		const messages = await lintFixture('error-merged.md');
		assert.deepEqual(messages, errorAt(2));
	});

	it('header-image - error (raster inside an html heading)', async () => {
		const messages = await lintFixture('error-in-html-heading.md');
		assert.deepEqual(messages, errorAt(2));
	});

	it('header-image - error (raster inside a centered header)', async () => {
		const messages = await lintFixture('error-centered.md');
		assert.deepEqual(messages, errorAt(2));
	});

	it('header-image - error (raster before the heading)', async () => {
		const messages = await lintFixture('error-before-heading.md');
		assert.deepEqual(messages, errorAt(1));
	});

	it('header-image - error (linked raster after the heading)', async () => {
		const messages = await lintFixture('error-linked.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (markdown image after the heading)', async () => {
		const messages = await lintFixture('error-markdown.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (markdown image inside the heading)', async () => {
		const messages = await lintFixture('error-in-markdown-heading.md');
		assert.deepEqual(messages, errorAt(1));
	});

	it('header-image - error (displayed at full size)', async () => {
		const messages = await lintFixture('error-full-size.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (@2x filename is not high-dpi)', async () => {
		const messages = await lintFixture('error-filename.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (just under 2x width)', async () => {
		const messages = await lintFixture('error-short.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (just under 2x height)', async () => {
		const messages = await lintFixture('error-height.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (srcset 2x stretched to full size)', async () => {
		const messages = await lintFixture('error-srcset.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (jpeg displayed at full size)', async () => {
		const messages = await lintFixture('error-jpeg.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (gif displayed at full size)', async () => {
		const messages = await lintFixture('error-gif.md');
		assert.deepEqual(messages, errorAt(3));
	});

	it('header-image - error (webp displayed at full size)', async () => {
		const messages = await lintFixture('error-webp.md');
		assert.deepEqual(messages, errorAt(3));
	});
});
