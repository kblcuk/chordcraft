/**
 * Test setup file
 * Runs before all tests
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterEach, beforeAll } from 'vitest';
import { cleanup } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';
import init from 'chordcraft-wasm';

// Initialize the WASM module once for all tests. wasm-pack --target web emits
// a fetch-based init() that doesn't work under happy-dom, so we pass the .wasm
// bytes directly from disk.
beforeAll(async () => {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const wasmPath = path.resolve(here, '../../../crates/wasm/pkg/chordcraft_wasm_bg.wasm');
	const bytes = readFileSync(wasmPath);
	await init(bytes);
});

// Cleanup after each test
afterEach(() => {
	cleanup();
});
