import {Buffer} from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import {lintRule} from 'unified-lint-rule';

const minimumPixelRatio = 2;
const maximumHeaderBytes = 512 * 1024;

const awesomeBadgeSources = new Set([
	'https://awesome.re/badge.svg',
	'https://awesome.re/badge-flat.svg',
	'https://awesome.re/badge-flat2.svg',
]);

const pixelValuePattern = /^(?<pixels>\d+(?:\.\d+)?)(?:px)?$/;
const styleWidthPattern = /(?:^|[;\s])width\s*:\s*(\d+(?:\.\d+)?)px\b/i;
const styleHeightPattern = /(?:^|[;\s])height\s*:\s*(\d+(?:\.\d+)?)px\b/i;
const densityDescriptorPattern = /^(?<density>\d+(?:\.\d+)?)x$/i;
const widthDescriptorPattern = /^(?<width>\d+)w$/i;

const headerImageRule = lintRule('remark-lint:awesome-header-image', (ast, file) => {
	const image = findHeaderImage(ast);
	if (!image?.url) {
		return;
	}

	const directory = file.dirname ?? (file.path ? path.dirname(file.path) : undefined);
	if (isAcceptableHeaderImage(image, directory)) {
		return;
	}

	file.message('Header image must be an SVG or at least 2x the displayed size', image.place);
});

export default headerImageRule;

function findHeaderImage(ast) {
	const children = ast.children ?? [];
	const headingIndex = children.findIndex(node => isMainHeading(node));
	if (headingIndex === -1) {
		return;
	}

	const candidates = [
		...imagesFromImageBlock(adjacentNode(children, headingIndex, -1)),
		...imagesFromHeading(children[headingIndex]),
	];

	if (!candidates.some(image => image.url && !isAwesomeBadge(image.url))) {
		candidates.push(...imagesFromImageBlock(adjacentNode(children, headingIndex, 1)));
	}

	return candidates.find(image => image.url && !isAwesomeBadge(image.url));
}

function isMainHeading(node) {
	if (node.type === 'heading') {
		return node.depth === 1;
	}

	return node.type === 'html' && isHtmlHeading(node.value);
}

function isHtmlHeading(html) {
	if (/<h1[>\s]/i.test(html)) {
		return true;
	}

	return isCentered(html) && /<img\b/i.test(html);
}

function isCentered(html) {
	return /align\s*=\s*(?:"center"|'center'|center[>\s])/i.test(html);
}

function adjacentNode(children, index, direction) {
	for (let cursor = index + direction; cursor >= 0 && cursor < children.length; cursor += direction) {
		if (!isHtmlComment(children[cursor])) {
			return children[cursor];
		}
	}
}

function isHtmlComment(node) {
	return node.type === 'html' && /^\s*<!--/.test(node.value);
}

function imagesFromHeading(node) {
	if (node.type === 'heading') {
		return imagesFromChildren(node.children);
	}

	if (node.type === 'html') {
		return imagesFromHtml(node);
	}

	return [];
}

function imagesFromImageBlock(node) {
	if (!node) {
		return [];
	}

	if (node.type === 'html' && isImageOnlyHtml(node.value)) {
		return imagesFromHtml(node);
	}

	if (node.type === 'paragraph' && isImageOnlyChildren(node.children)) {
		return imagesFromChildren(node.children);
	}

	return [];
}

function imagesFromChildren(children = []) {
	const images = [];

	for (const child of children) {
		switch (child.type) {
			case 'image': {
				images.push(imageFromMarkdown(child));
				break;
			}

			case 'html': {
				images.push(...imagesFromHtml(child));
				break;
			}

			case 'link': {
				images.push(...imagesFromChildren(child.children));
				break;
			}

			default: {
				break;
			}
		}
	}

	return images;
}

function imagesFromHtml(node) {
	const images = [];

	for (const match of node.value.matchAll(/<img\b[^>]*>/gi)) {
		images.push(imageFromTag(match[0], placeInHtml(node, match.index, match[0].length)));
	}

	return images;
}

function imageFromMarkdown(node) {
	return {
		url: node.url,
		place: node,
	};
}

function imageFromTag(tag, place) {
	const attributes = readAttributes(tag);
	const srcset = attributes.srcset?.trim();

	return {
		url: attributes.src?.trim() || firstSrcsetUrl(srcset),
		width: displayedPixels(attributes, 'width'),
		height: displayedPixels(attributes, 'height'),
		srcset,
		place,
	};
}

function readAttributes(tag) {
	const attributes = {};

	for (const match of tag.matchAll(/\b([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/gi)) {
		const name = match[1].toLowerCase();
		if (attributes[name] === undefined) {
			attributes[name] = match[2] ?? match[3] ?? match[4];
		}
	}

	return attributes;
}

function displayedPixels(attributes, name) {
	const pattern = name === 'width' ? styleWidthPattern : styleHeightPattern;
	const styleMatch = attributes.style ? pattern.exec(attributes.style) : undefined;
	return parsePixels(styleMatch?.[1] ?? attributes[name]);
}

function parsePixels(value) {
	if (value === undefined) {
		return;
	}

	const match = pixelValuePattern.exec(String(value).trim());
	if (!match) {
		return;
	}

	const pixels = Number(match.groups.pixels);
	if (!Number.isFinite(pixels) || pixels <= 0) {
		return;
	}

	return pixels;
}

function firstSrcsetUrl(srcset) {
	const candidate = srcset?.split(',')[0]?.trim().split(/\s+/)[0];
	return candidate || undefined;
}

function isImageOnlyHtml(html) {
	if (!/<img\b/i.test(html)) {
		return false;
	}

	const text = html
		.replaceAll(/<!--[\s\S]*?-->/g, '')
		.replaceAll(/<[^>]*>/g, '')
		.replaceAll(/&nbsp;/gi, '')
		.replaceAll(/\s+/g, '');

	return text.length === 0;
}

function isImageOnlyChildren(children = []) {
	let hasImage = false;

	for (const child of children) {
		if (child.type === 'text' && child.value.trim() === '') {
			continue;
		}

		if (child.type === 'image' || (child.type === 'html' && isImageOnlyHtml(child.value))) {
			hasImage = true;
			continue;
		}

		if (child.type === 'link' && isImageOnlyChildren(child.children)) {
			hasImage = true;
			continue;
		}

		return false;
	}

	return hasImage;
}

function isAwesomeBadge(url) {
	return awesomeBadgeSources.has(url.split(/[?#]/)[0]);
}

function placeInHtml(node, index, length) {
	const start = node.position?.start;
	if (!start) {
		return node;
	}

	const lines = node.value.slice(0, index).split('\n');
	const line = start.line + lines.length - 1;
	const column = lines.length === 1 ? start.column + lines[0].length : lines.at(-1).length + 1;

	return {
		start: {line, column},
		end: {line, column: column + length},
	};
}

function isAcceptableHeaderImage(image, directory) {
	const sources = sourcesToCheck(image);
	let sawUnknown = false;

	for (const source of sources) {
		if (!source.url) {
			sawUnknown = true;
			continue;
		}

		if (isSvg(source.url)) {
			return true;
		}

		const intrinsic = readIntrinsicSize(source.url, directory);
		if (!intrinsic) {
			sawUnknown = true;
			continue;
		}

		if (meetsMinimumRatio(intrinsic, image, source.density)) {
			return true;
		}
	}

	return sawUnknown;
}

function sourcesToCheck(image) {
	const candidates = parseSrcset(image.srcset)
		.map(candidate => ({
			url: candidate.url,
			density: candidateDensity(candidate, image.width),
		}))
		.filter(candidate => candidate.density >= minimumPixelRatio);

	if (candidates.length > 0) {
		return candidates;
	}

	return [{url: image.url, density: 1}];
}

function parseSrcset(srcset) {
	if (!srcset) {
		return [];
	}

	const candidates = [];

	for (const part of srcset.split(',')) {
		const tokens = part.trim().split(/\s+/);
		if (!tokens[0]) {
			continue;
		}

		candidates.push({
			url: tokens[0],
			descriptor: tokens[1],
		});
	}

	return candidates;
}

function candidateDensity(candidate, displayWidth) {
	if (!candidate.descriptor) {
		return 1;
	}

	const density = densityDescriptorPattern.exec(candidate.descriptor);
	if (density) {
		return Number(density.groups.density);
	}

	const resourceWidth = widthDescriptorPattern.exec(candidate.descriptor);
	if (resourceWidth && displayWidth) {
		return Number(resourceWidth.groups.width) / displayWidth;
	}

	return 1;
}

function meetsMinimumRatio(intrinsic, image, density) {
	if (image.width === undefined && image.height === undefined) {
		return density >= minimumPixelRatio;
	}

	if (image.width !== undefined && intrinsic.width < image.width * minimumPixelRatio) {
		return false;
	}

	if (image.height !== undefined && intrinsic.height < image.height * minimumPixelRatio) {
		return false;
	}

	return true;
}

function isSvg(url) {
	const pathname = url.split(/[?#]/)[0];
	return /^data:image\/svg\+xml/i.test(url) || /\.svgz?$/i.test(pathname);
}

function readIntrinsicSize(url, directory) {
	const filePath = resolveLocalPath(url, directory);
	if (!filePath) {
		return;
	}

	try {
		const stats = fs.statSync(filePath);
		if (!stats.isFile() || stats.size === 0) {
			return;
		}

		const length = Math.min(stats.size, maximumHeaderBytes);
		const fileDescriptor = fs.openSync(filePath, 'r');

		try {
			const header = Buffer.alloc(length);
			const bytesRead = fs.readSync(fileDescriptor, header, 0, length, 0);
			return parseImageSize(header.subarray(0, bytesRead));
		} finally {
			fs.closeSync(fileDescriptor);
		}
	} catch {
		return undefined;
	}
}

function resolveLocalPath(url, directory) {
	if (!directory || !url || url.startsWith('//') || /^[a-z][\w+.-]*:/i.test(url)) {
		return;
	}

	let pathname;
	try {
		pathname = decodeURIComponent(url.split(/[?#]/)[0]);
	} catch {
		return;
	}

	if (!pathname || pathname.startsWith('/') || pathname.includes('\0')) {
		return;
	}

	return path.resolve(directory, pathname);
}

function parseImageSize(buffer) {
	return parsePng(buffer) ?? parseGif(buffer) ?? parseWebp(buffer) ?? parseJpeg(buffer);
}

function parsePng(buffer) {
	if (buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG' || buffer.toString('ascii', 12, 16) !== 'IHDR') {
		return;
	}

	return {
		width: buffer.readUInt32BE(16),
		height: buffer.readUInt32BE(20),
	};
}

function parseGif(buffer) {
	if (buffer.length < 10) {
		return;
	}

	const header = buffer.toString('ascii', 0, 6);
	if (header !== 'GIF87a' && header !== 'GIF89a') {
		return;
	}

	return {
		width: buffer.readUInt16LE(6),
		height: buffer.readUInt16LE(8),
	};
}

function parseWebp(buffer) {
	if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
		return;
	}

	const chunk = buffer.toString('ascii', 12, 16);

	if (chunk === 'VP8X') {
		return {
			width: buffer.readUIntLE(24, 3) + 1,
			height: buffer.readUIntLE(27, 3) + 1,
		};
	}

	if (chunk === 'VP8 ' && buffer[23] === 0x9D && buffer[24] === 0x01 && buffer[25] === 0x2A) {
		return {
			width: buffer.readUInt16LE(26) % 16_384,
			height: buffer.readUInt16LE(28) % 16_384,
		};
	}

	if (chunk === 'VP8L' && buffer[20] === 0x2F) {
		const bits = buffer.readUInt32LE(21);
		return {
			width: (bits % 16_384) + 1,
			height: (Math.trunc(bits / 16_384) % 16_384) + 1,
		};
	}
}

function parseJpeg(buffer) {
	if (buffer.length < 4 || buffer[0] !== 0xFF || buffer[1] !== 0xD8) {
		return;
	}

	let offset = 2;

	while (offset + 1 < buffer.length) {
		if (buffer[offset] !== 0xFF) {
			return;
		}

		while (buffer[offset] === 0xFF) {
			offset++;
			if (offset >= buffer.length) {
				return;
			}
		}

		const marker = buffer[offset];
		offset++;

		if (marker === 0xD9 || marker === 0xDA) {
			return;
		}

		if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
			continue;
		}

		if (offset + 1 >= buffer.length) {
			return;
		}

		const length = buffer.readUInt16BE(offset);
		if (length < 2 || offset + length > buffer.length) {
			return;
		}

		if (isJpegStartOfFrame(marker)) {
			return {
				height: buffer.readUInt16BE(offset + 3),
				width: buffer.readUInt16BE(offset + 5),
			};
		}

		offset += length;
	}
}

function isJpegStartOfFrame(marker) {
	return (marker >= 0xC0 && marker <= 0xC3)
		|| (marker >= 0xC5 && marker <= 0xC7)
		|| (marker >= 0xC9 && marker <= 0xCB)
		|| (marker >= 0xCD && marker <= 0xCF);
}
