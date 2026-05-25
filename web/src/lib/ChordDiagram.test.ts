/**
 * ChordDiagram component tests
 * Focus: User-facing behavior and rendering
 */

import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import ChordDiagram from './ChordDiagram.svelte';

describe('ChordDiagram - User Experience', () => {
	describe('Tab Format Support', () => {
		it('should render simple single-digit tab notation (e.g., x32010)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should render multi-digit frets with parentheses (e.g., x(10)(12)(11)x)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x(10)(12)(12)(11)x',
					notes: ['D', 'F#', 'A', 'C#'],
					rootNote: 'D',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should render mixed single and multi-digit (e.g., 9(11)(11)(10)99)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '9(11)(11)(10)99',
					notes: ['A', 'C#', 'E', 'G#'],
					rootNote: 'A',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should handle tab with separators (e.g., x-3-2-0-1-0)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x-3-2-0-1-0',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should handle tab with spaces (e.g., x 3 2 0 1 0)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x 3 2 0 1 0',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});
	});

	describe('Edge Cases', () => {
		it('should handle all muted strings (xxxxxx)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'xxxxxx',
					notes: [],
					rootNote: '',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should handle all open strings (000000)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '000000',
					notes: ['E', 'A', 'D', 'G', 'B', 'E'],
					rootNote: 'E',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should handle empty tab string gracefully', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '',
					notes: [],
					rootNote: '',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});

		it('should trim whitespace from tab input', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '  x32010  ',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toBeInTheDocument();
		});
	});

	describe('Visual Elements', () => {
		it('should render 6 strings (vertical lines)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			// Count vertical lines (strings)
			const lines = container.querySelectorAll('line');
			const verticalLines = Array.from(lines).filter((line) => {
				const x1 = line.getAttribute('x1');
				const x2 = line.getAttribute('x2');
				return x1 === x2; // Vertical line
			});

			expect(verticalLines.length).toBe(6);
		});

		it('should render frets (horizontal lines)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			// Count horizontal lines (frets) - should be 6 (nut + 5 frets)
			const lines = container.querySelectorAll('line');
			const horizontalLines = Array.from(lines).filter((line) => {
				const y1 = line.getAttribute('y1');
				const y2 = line.getAttribute('y2');
				return y1 === y2; // Horizontal line
			});

			expect(horizontalLines.length).toBeGreaterThanOrEqual(6);
		});

		it('should show muted string indicator (×) for x positions', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const text = container.textContent;
			expect(text).toContain('×');
		});

		it('should show fret number for high positions', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '(10)(12)(12)(11)(10)(10)',
					notes: ['D', 'F#', 'A', 'C#'],
					rootNote: 'D',
				},
			});

			const text = container.textContent;
			expect(text).toMatch(/\d+fr/); // Should show "10fr" or similar
		});

		it('should render finger position dots', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			const circles = container.querySelectorAll('circle');
			expect(circles.length).toBeGreaterThan(0);
		});
	});

	describe('Size Variants', () => {
		it('should render small size', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
					size: 'small',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toHaveAttribute('width', '120');
			expect(svg).toHaveAttribute('height', '160');
		});

		it('should render medium size (default)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
					size: 'medium',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toHaveAttribute('width', '160');
			expect(svg).toHaveAttribute('height', '200');
		});

		it('should render large size', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
					size: 'large',
				},
			});

			const svg = container.querySelector('svg');
			expect(svg).toHaveAttribute('width', '200');
			expect(svg).toHaveAttribute('height', '250');
		});
	});

	describe('Real-World Chord Examples', () => {
		it('should render C major chord (x32010)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render G major chord (320003)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '320003',
					notes: ['G', 'B', 'D', 'G', 'D', 'G'],
					rootNote: 'G',
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render D major chord (xx0232)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'xx0232',
					notes: ['D', 'A', 'D', 'F#'],
					rootNote: 'D',
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render F major barre chord (133211)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '133211',
					notes: ['F', 'C', 'F', 'A', 'C', 'F'],
					rootNote: 'F',
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render high position chord (9(11)(11)(10)99)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '9(11)(11)(10)99',
					notes: ['A', 'C#', 'E', 'G#'],
					rootNote: 'A',
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});
	});

	describe('Ukulele Support (4 strings)', () => {
		it('should render ukulele C major chord (0003)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '0003',
					notes: ['G', 'C', 'E', 'C'],
					rootNote: 'C',
					stringCount: 4,
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render 4 strings for ukulele', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '0003',
					notes: ['G', 'C', 'E', 'C'],
					rootNote: 'C',
					stringCount: 4,
				},
			});

			// Count vertical lines (strings)
			const lines = container.querySelectorAll('line');
			const verticalLines = Array.from(lines).filter((line) => {
				const x1 = line.getAttribute('x1');
				const x2 = line.getAttribute('x2');
				return x1 === x2; // Vertical line
			});

			expect(verticalLines.length).toBe(4);
		});

		it('should render ukulele Am chord (2000)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '2000',
					notes: ['A', 'C', 'E', 'A'],
					rootNote: 'A',
					stringCount: 4,
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render ukulele G chord (0232)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '0232',
					notes: ['G', 'D', 'G', 'B'],
					rootNote: 'G',
					stringCount: 4,
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should render ukulele barre chord (4442)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '4442',
					notes: ['B', 'E', 'G#', 'B'],
					rootNote: 'E',
					stringCount: 4,
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});

		it('should handle ukulele muted strings (x232)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x232',
					notes: ['D', 'G', 'B'],
					rootNote: 'G',
					stringCount: 4,
				},
			});

			const text = container.textContent;
			expect(text).toContain('×');
		});

		it('should render ukulele high position chord (7779)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '7779',
					notes: ['D', 'A', 'D', 'G'],
					rootNote: 'D',
					stringCount: 4,
				},
			});

			expect(container.querySelector('svg')).toBeInTheDocument();
		});
	});

	describe('String Names Display', () => {
		it('should display default guitar string names (E A D G B e)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
					stringCount: 6,
					stringNames: ['E', 'A', 'D', 'G', 'B', 'e'],
				},
			});

			const text = container.textContent || '';
			expect(text).toContain('E');
			expect(text).toContain('A');
			expect(text).toContain('D');
			expect(text).toContain('G');
			expect(text).toContain('B');
		});

		it('should display ukulele string names (G C E A)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '0003',
					notes: ['G', 'C', 'E', 'C'],
					rootNote: 'C',
					stringCount: 4,
					stringNames: ['G', 'C', 'E', 'A'],
				},
			});

			const text = container.textContent || '';
			expect(text).toContain('G');
			expect(text).toContain('C');
			expect(text).toContain('E');
			expect(text).toContain('A');
		});

		it('should display mandolin string names (G D A E)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '0230',
					notes: ['G', 'D', 'A', 'B'],
					rootNote: 'G',
					stringCount: 4,
					stringNames: ['G', 'D', 'A', 'E'],
				},
			});

			const text = container.textContent || '';
			expect(text).toContain('G');
			expect(text).toContain('D');
			expect(text).toContain('A');
			expect(text).toContain('E');
		});

		it('should display 7-string guitar names (B E A D G B E)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '(10)(12)(12)(12)(10)(12)(10)',
					notes: ['B', 'E', 'G#', 'C#'],
					rootNote: 'E',
					stringCount: 7,
					stringNames: ['B', 'E', 'A', 'D', 'G', 'B', 'E'],
				},
			});

			const text = container.textContent || '';
			// Should contain all 7 string names
			const stringNameCount = (text.match(/[BEADG]/g) || []).length;
			expect(stringNameCount).toBeGreaterThanOrEqual(7);
		});

		it('should display drop-D tuning names (D A D G B E)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '000232',
					notes: ['D', 'A', 'D', 'A', 'D', 'F#'],
					rootNote: 'D',
					stringCount: 6,
					stringNames: ['D', 'A', 'D', 'G', 'B', 'E'],
				},
			});

			const text = container.textContent || '';
			expect(text).toContain('D');
			expect(text).toContain('A');
			expect(text).toContain('G');
			expect(text).toContain('B');
			expect(text).toContain('E');
		});

		it('should display banjo string names (g D G B D) with lowercase g', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '00000',
					notes: ['g', 'D', 'G', 'B', 'D'],
					rootNote: 'G',
					stringCount: 5,
					stringNames: ['g', 'D', 'G', 'B', 'D'],
				},
			});

			const text = container.textContent || '';
			// Banjo has lowercase g for drone string
			expect(text).toContain('g');
			expect(text).toContain('D');
			expect(text).toContain('G');
			expect(text).toContain('B');
		});

		it('should display bass 5-string names (B E A D G)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x0000',
					notes: ['E', 'A', 'D', 'G'],
					rootNote: 'E',
					stringCount: 5,
					stringNames: ['B', 'E', 'A', 'D', 'G'],
				},
			});

			const text = container.textContent || '';
			expect(text).toContain('B');
			expect(text).toContain('E');
			expect(text).toContain('A');
			expect(text).toContain('D');
			expect(text).toContain('G');
		});

		it('should render correct number of string name labels', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x32010',
					notes: ['C', 'E', 'G', 'C', 'E'],
					rootNote: 'C',
					stringCount: 6,
					stringNames: ['E', 'A', 'D', 'G', 'B', 'e'],
				},
			});

			const textElements = container.querySelectorAll('text');
			// String names should be rendered (among other text elements)
			expect(textElements.length).toBeGreaterThan(0);
		});
	});

	describe('Barre Detection & Finger Assignment', () => {
		const getBarreLines = (container: HTMLElement) =>
			Array.from(container.querySelectorAll('line')).filter(
				(l) => l.getAttribute('stroke') === 'var(--diagram-barre)'
			);

		const getFingerNumbers = (container: HTMLElement): string[] =>
			Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4]$/.test(s));

		it('renders F-barre as 134211 with one anchor barre, no finger-3 mini-barre (133211)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '133211',
					notes: ['F', 'C', 'F', 'A', 'C', 'F'],
					rootNote: 'F',
				},
			});

			// Only the fret-1 anchor barre is drawn. Fret 3 [strings 1,2] does not reach the
			// high-pitch edge (strings 3..5 are fretted, not muted), so it stays as separate
			// fingers — matching how players actually finger 134211.
			expect(getBarreLines(container).length).toBe(1);

			// 134211: strings 0/4/5 → finger 1 (barre); string 3 → 2; string 1 → 3; string 2 → 4.
			const fingers = getFingerNumbers(container);
			expect(fingers.length).toBe(6);
			expect(fingers.filter((n) => n === '1').length).toBe(3);
			expect(fingers.filter((n) => n === '2').length).toBe(1);
			expect(fingers.filter((n) => n === '3').length).toBe(1);
			expect(fingers.filter((n) => n === '4').length).toBe(1);
		});

		it('uses thumb on A when low-E is muted, giving xT3041 (x35053)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x35053',
					notes: ['C', 'G', 'G', 'E', 'G'],
					rootNote: 'C',
				},
			});

			// No barres: the open G blocks both fret-3 and fret-5 spans.
			expect(getBarreLines(container).length).toBe(0);

			// Fret 3 [strings 1, 5] spans 5 strings, and low-E is muted — so the thumb
			// wraps to the A string. The hand anchors on the high-pitch side with finger 1
			// on high-e, and reaches across with ring/pinky (3, 4) at fret 5 — middle
			// finger can't reach in this rotated position. Resulting fingering: xT3041.
			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels.filter((l) => l === 'T').length).toBe(1);
			expect(new Set(labels)).toEqual(new Set(['T', '1', '3', '4']));
			expect(labels).not.toContain('2');
		});

		it('assigns distinct fingers 3 and 4 on the G-shape stretch — NO thumb (875558)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '875558',
					notes: ['C', 'E', 'G', 'C', 'E', 'G'],
					rootNote: 'C',
				},
			});

			// The barre at fret 5 anchors the hand below fret 8, so the thumb can't wrap
			// 3 frets ahead to fret 8. Strings 0 and 5 at fret 8 stay as separate fingers
			// 3 and 4 (the standard, if difficult, G-shape barre fingering).
			expect(getBarreLines(container).length).toBe(1);

			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels).not.toContain('T');
			expect(labels.filter((l) => l === '1').length).toBe(3); // barre at fret 5
			expect(labels.filter((l) => l === '3').length).toBe(1);
			expect(labels.filter((l) => l === '4').length).toBe(1);
		});

		it('barres only the anchor fret on A-shape C, fingers 2/3/4 above (x35553)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: 'x35553',
					notes: ['C', 'G', 'C', 'E', 'G'],
					rootNote: 'C',
				},
			});

			// Fret 3 [strings 1,5] reaches the high-pitch edge → barre with finger 1.
			// Fret 5 [strings 2,3,4] does NOT reach the edge (string 5 is fretted at 3,
			// not muted) → separate fingers 2/3/4 rather than a finger-3 mini-barre.
			expect(getBarreLines(container).length).toBe(1);

			const fingers = getFingerNumbers(container);
			expect(fingers.length).toBe(5);
			expect(fingers.filter((n) => n === '1').length).toBe(2);
			expect(new Set(fingers)).toEqual(new Set(['1', '2', '3', '4']));
		});

		it('renders low-E as thumb (T) on unrealistic same-fret stretches (8(10)(10)080)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '8(10)(10)080',
					notes: ['C', 'G', 'C', 'G', 'G', 'E'],
					rootNote: 'C',
				},
			});

			// String 0 (low E) at fret 8 sits 4 strings away from the other fret-8 note
			// (string 4) with the open G blocking any barre. Show the low-E as a thumb
			// wrap rather than asking finger 1 to bridge the gap.
			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels.filter((l) => l === 'T').length).toBe(1);

			// Finger-per-fret: fret 10 sits 2 frets above the anchor → natural fingers
			// are ring (3) and pinky (4). Finger 2 stays idle.
			const fingers = labels.filter((l) => l !== 'T');
			expect(new Set(fingers)).toEqual(new Set(['1', '3', '4']));
			expect(fingers).not.toContain('2');
		});

		it('skips finger 2 when there is a 2-fret gap from anchor (575558)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '575558',
					notes: ['A', 'E', 'G', 'C', 'E', 'C'],
					rootNote: 'A',
				},
			});

			// Anchor barre at fret 5. Fret 7 sits 2 frets above → natural finger 3.
			// Fret 8 sits 3 frets above → natural finger 4. Middle finger doesn't get
			// crammed against the barre; finger 2 is skipped entirely.
			expect(getBarreLines(container).length).toBe(1);

			const fingers = getFingerNumbers(container);
			expect(fingers.length).toBe(6);
			expect(fingers.filter((n) => n === '1').length).toBe(4); // barre across 4 strings
			expect(fingers.filter((n) => n === '3').length).toBe(1);
			expect(fingers.filter((n) => n === '4').length).toBe(1);
			expect(fingers).not.toContain('2');
		});

		it('mini-barres adjacent strings inside a thumb group when the anchor would have 3+ fingers (464404)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '464404',
					notes: ['G#', 'C#', 'F#', 'B', 'C#'],
					rootNote: 'C#',
				},
			});

			// Fret 4 [0, 2, 3, 5]: thumb on low-E, strings 2 and 3 adjacent → mini-barre.
			// Without the anchor-force rule, the chord would put fingers 1, 2, 3 in a row
			// at fret 4 alongside the thumb. The mini-barre keeps it to thumb + one barre
			// + one single finger at fret 4. Expected fingering: T-3-1-1-0-2.
			expect(getBarreLines(container).length).toBe(1);

			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels.filter((l) => l === 'T').length).toBe(1);
			expect(labels.filter((l) => l === '1').length).toBe(2); // mini-barre on strings 2-3
			expect(labels.filter((l) => l === '4').length).toBe(0); // only 3 regular fingers needed
			expect(new Set(labels)).toEqual(new Set(['T', '1', '2', '3']));
		});

		it('mini-barres adjacent same-fret strings inside a partition-blocked group (424402)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '424402',
					notes: ['C#', 'B', 'E', 'G#', 'B'],
					rootNote: 'E',
				},
			});

			// Fret 4 has strings 0, 2, 3; string 1 at fret 2 blocks any full-group barre.
			// But strings 2 and 3 are adjacent and same-fret — they partition into a
			// mini-barre that finger 4 covers, instead of duplicating finger 4 with no
			// barre line. Expected fingering: 314402 with a barre on strings 2..3.
			expect(getBarreLines(container).length).toBe(1);

			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels.length).toBe(5);
			expect(labels.filter((l) => l === '4').length).toBe(2); // mini-barre on 2-3
			expect(new Set(labels)).toEqual(new Set(['1', '2', '3', '4']));
		});

		it('partitions same-fret strings around a blocker without duplicating fingers (424404)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '424404',
					notes: ['C#', 'B', 'E', 'G#', 'C#'],
					rootNote: 'E',
				},
			});

			// Fret 4 has strings 0, 2, 3, 5 with string 1 at fret 2 blocking. Partition
			// yields {0}, {2,3}, {5}. The mini-barre on {2,3} keeps total at 4 fingers
			// (1 on fret 2, 2 on string 0, 3 on the mini-barre, 4 on string 5) — no
			// duplicate finger 4.
			expect(getBarreLines(container).length).toBe(1);

			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels.length).toBe(5);
			// finger 3 appears twice (mini-barre on strings 2-3); every other finger once.
			expect(labels.filter((l) => l === '3').length).toBe(2);
			expect(labels.filter((l) => l === '4').length).toBe(1);
			expect(new Set(labels)).toEqual(new Set(['1', '2', '3', '4']));
		});

		it('does not invoke thumb when low-E is in a feasible barre (133211)', () => {
			const { container } = render(ChordDiagram, {
				props: {
					tab: '133211',
					notes: ['F', 'C', 'F', 'A', 'C', 'F'],
					rootNote: 'F',
				},
			});

			const labels = Array.from(container.querySelectorAll('text'))
				.map((t) => t.textContent?.trim() ?? '')
				.filter((s) => /^[1-4T]$/.test(s));
			expect(labels).not.toContain('T');
		});
	});
});
