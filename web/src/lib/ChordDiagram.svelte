<script lang="ts">
	/**
	 * SVG-based chord diagram component
	 * Displays fingerings visually on a fretboard
	 *
	 * Supports multiple instruments with variable string counts:
	 * - Guitar: 6 strings
	 * - Ukulele: 4 strings
	 *
	 * Workshop Warmth Design - styled like a vintage chord chart
	 */

	import { fingeringPlan, type FretGroup, type Position } from '$lib/wasm';
	import {
		COLORS,
		DIMENSIONS,
		MARGIN_BOTTOM,
		MARGIN_SIDE,
		VISIBLE_FRETS,
	} from '$lib/utils/fretboard-constants';

	// ============================================================================
	// Props
	// ============================================================================

	let {
		tab,
		notes = [],
		rootNote = '',
		size = 'medium',
		stringCount = 6,
		stringNames = ['E', 'A', 'D', 'G', 'B', 'e'],
	}: {
		tab: string;
		notes?: string[];
		rootNote?: string;
		size?: 'small' | 'medium' | 'large';
		stringCount?: number;
		stringNames?: string[];
	} = $props();

	// ============================================================================
	// Types
	// ============================================================================

	type FingerLabel = number | 'T';

	interface FingerPosition extends Position {
		note: string;
		isRoot: boolean;
		fingerNumber?: FingerLabel;
	}

	interface Barre {
		fret: number;
		fromString: number;
		toString: number;
	}

	// ============================================================================
	// Computed Layout
	// ============================================================================

	let { width, height, dotRadius, marginTop } = $derived(DIMENSIONS[size]);
	let fretboardWidth = $derived(width - MARGIN_SIDE * 2);
	let fretboardHeight = $derived(height - marginTop - MARGIN_BOTTOM);
	let stringSpacing = $derived(fretboardWidth / (stringCount - 1));
	let fretSpacing = $derived(fretboardHeight / VISIBLE_FRETS);

	// ============================================================================
	// Pure Functions
	// ============================================================================

	/**
	 * Pull positions + fret groups from the Rust core (via WASM). Layout heuristics
	 * — barre detection, mini-barre partitioning, thumb wraps, anchor-force — live
	 * there so the diagram and the generator's playability scoring stay in sync.
	 * Empty / muted-only / open-only tabs produce empty groups.
	 */
	const planFingering = (tab: string): { positions: Position[]; groups: FretGroup[] } => {
		const trimmed = tab.trim();
		if (!trimmed) return { positions: [], groups: [] };
		try {
			const plan = fingeringPlan(trimmed);
			return { positions: plan.positions, groups: plan.groups };
		} catch {
			// Malformed tabs — render an empty diagram rather than crashing.
			return { positions: [], groups: [] };
		}
	};

	/**
	 * Pick the visible fret window based on which positions are fretted.
	 */
	const calculateFretRange = (positions: Position[]): [number, number] => {
		const frets = positions.filter((p) => p.fret > 0).map((p) => p.fret);
		if (frets.length === 0) return [0, VISIBLE_FRETS];
		const minFret = Math.min(...frets);
		const maxFret = Math.max(...frets);
		return maxFret <= VISIBLE_FRETS
			? [0, VISIBLE_FRETS]
			: [Math.max(1, minFret - 1), Math.max(1, minFret - 1) + VISIBLE_FRETS];
	};

	/**
	 * Pick `count` consecutive unallocated fingers around `natural`.
	 *
	 * Tries windows including `natural` first, sliding from natural toward lower
	 * fingers (so a 2-finger pick for natural=4 yields [3,4] rather than spilling
	 * outside [1..4]). Falls back to any unallocated fingers if no contiguous
	 * window fits.
	 */
	const pickFingers = (natural: number, count: number, allocated: number[]): number[] => {
		if (count === 0) return [];
		const tryWindow = (start: number): number[] | null => {
			if (start < 1 || start + count - 1 > 4) return null;
			const window: number[] = [];
			for (let f = start; f < start + count; f++) {
				if (allocated.includes(f)) return null;
				window.push(f);
			}
			return window;
		};
		for (let start = natural; start >= 1; start--) {
			const w = tryWindow(start);
			if (w) return w;
		}
		for (let start = natural + 1; start <= 4; start++) {
			const w = tryWindow(start);
			if (w) return w;
		}
		const fallback: number[] = [];
		for (let f = 1; f <= 4 && fallback.length < count; f++) {
			if (!allocated.includes(f)) fallback.push(f);
		}
		return fallback;
	};

	/**
	 * Assign finger numbers using a finger-per-fret model.
	 *
	 * Each finger has a natural fret distance from the anchor (finger 1 sits at the
	 * anchor; 2 covers +1; 3 covers +2; 4 covers +3). For a chord that uses some
	 * but not all of those frets — e.g. 575558 with notes at frets 5, 7, 8 — we
	 * want to *skip* the unused finger rather than packing sequentially. So fret 7
	 * goes to finger 3 (its natural) and fret 8 to finger 4, leaving finger 2 idle.
	 *
	 * Allocation processes frets highest-to-lowest so the furthest reach picks its
	 * natural finger first. Lower frets settle for what remains — this is how
	 * 875558 lands at 3-2-1-1-1-4: fret 8 grabs [3,4] for its two strings, forcing
	 * fret 7 down to finger 2.
	 *
	 * Within a fret, strings are assigned ascending against the allocated fingers
	 * (sorted ascending), so a mini-barre or single low-string slot takes the
	 * lower-numbered finger of the fret's window.
	 */
	const assignFingerNumbers = (groups: FretGroup[]): Map<string, FingerLabel> => {
		if (groups.length === 0) return new Map();
		const anchorFret = Math.min(...groups.map((g) => g.fret));

		const fretCounts: Record<number, number> = {};
		for (const g of groups) {
			const need = g.isBarre ? 1 : g.strings.length - (g.thumbString != null ? 1 : 0);
			fretCounts[g.fret] = (fretCounts[g.fret] ?? 0) + need;
		}

		const fretToFingers: Record<number, number[]> = {};
		const allocated: number[] = [];
		const fretsHighFirst = Object.keys(fretCounts)
			.map(Number)
			.sort((a, b) => b - a);
		for (const fret of fretsHighFirst) {
			const count = fretCounts[fret] ?? 0;
			if (count === 0) continue;
			const natural = Math.min(Math.max(1 + (fret - anchorFret), 1), 4);
			const fingers = pickFingers(natural, count, allocated);
			fretToFingers[fret] = [...fingers].sort((a, b) => a - b);
			allocated.push(...fingers);
		}

		const cursor: Record<number, number> = {};
		const entries: [string, FingerLabel][] = [];
		for (const g of groups) {
			const fingers = fretToFingers[g.fret] ?? [];
			const c = cursor[g.fret] ?? 0;
			if (g.isBarre) {
				const f = fingers[c];
				for (const s of g.strings) entries.push([`${s}-${g.fret}`, f]);
				cursor[g.fret] = c + 1;
			} else {
				let localC = c;
				for (const s of g.strings) {
					if (s === g.thumbString) {
						entries.push([`${s}-${g.fret}`, 'T']);
					} else {
						entries.push([`${s}-${g.fret}`, fingers[localC]]);
						localC++;
					}
				}
				cursor[g.fret] = localC;
			}
		}

		return new Map(entries);
	};

	/**
	 * Build finger positions with note information
	 */
	const buildFingerPositions = (
		positions: Position[],
		notes: string[],
		rootNote: string,
		fingerNumbers: Map<string, FingerLabel>
	): FingerPosition[] =>
		positions
			.map((pos, index) => ({
				...pos,
				note: notes[index] || '',
				isRoot: notes[index] === rootNote,
				fingerNumber: fingerNumbers.get(`${pos.string}-${pos.fret}`),
			}))
			.filter((p) => p.fret >= 0); // Exclude muted strings

	/**
	 * Convert string index and fret to SVG coordinates
	 */
	const getCoordinates =
		(minFret: number, marginTop: number) =>
		(stringIndex: number, fret: number): { x: number; y: number } => ({
			x: MARGIN_SIDE + stringIndex * stringSpacing,
			y: marginTop + (fret - minFret) * fretSpacing,
		});

	/**
	 * Get Y position for a fret line
	 */
	const getFretY =
		(minFret: number, marginTop: number) =>
		(fret: number): number =>
			marginTop + (fret - minFret) * fretSpacing;

	// ============================================================================
	// Reactive Computations
	// ============================================================================

	let plan = $derived(planFingering(tab));
	let positions = $derived(plan.positions);
	let fretGroups = $derived(plan.groups);
	let [minFret] = $derived(calculateFretRange(positions));
	let isHighPosition = $derived(minFret > 0);
	let barres = $derived<Barre[]>(
		fretGroups
			.filter((g) => g.isBarre)
			.map((g) => ({
				fret: g.fret,
				fromString: g.strings[0],
				toString: g.strings[g.strings.length - 1],
			}))
	);
	let fingerNumbers = $derived(assignFingerNumbers(fretGroups));
	let fingerPositions = $derived(buildFingerPositions(positions, notes, rootNote, fingerNumbers));
	let getPosition = $derived(getCoordinates(minFret, marginTop));
	let getFretYPos = $derived(getFretY(minFret, marginTop));

	// ============================================================================
	// Helper Functions for Rendering
	// ============================================================================

	const getStringStrokeWidth = (stringIndex: number, totalStrings: number): number =>
		stringIndex === 0 || stringIndex === totalStrings - 1 ? 2 : 1.5;

	const getFretStrokeWidth = (isNut: boolean): number => (isNut ? 4 : 1.5);

	const getDisplayY = (fret: number, y: number): number =>
		fret === 0 ? marginTop - 12 : y - fretSpacing / 2;
</script>

<svg
	{width}
	{height}
	viewBox="0 0 {width} {height}"
	class="bg-diagram rounded-lg"
	xmlns="http://www.w3.org/2000/svg"
>
	<!-- Subtle wood grain texture (decorative) -->
	<defs>
		<pattern id="woodGrain" patternUnits="userSpaceOnUse" width="100" height="100">
			<rect width="100" height="100" fill="none" />
			<path
				d="M0 20 Q25 18 50 20 T100 20"
				stroke={COLORS.woodGrain}
				stroke-width="0.5"
				fill="none"
				opacity="0.5"
			/>
			<path
				d="M0 40 Q25 42 50 40 T100 40"
				stroke={COLORS.woodGrain}
				stroke-width="0.5"
				fill="none"
				opacity="0.5"
			/>
			<path
				d="M0 60 Q25 58 50 60 T100 60"
				stroke={COLORS.woodGrain}
				stroke-width="0.5"
				fill="none"
				opacity="0.5"
			/>
			<path
				d="M0 80 Q25 82 50 80 T100 80"
				stroke={COLORS.woodGrain}
				stroke-width="0.5"
				fill="none"
				opacity="0.5"
			/>
		</pattern>
	</defs>
	<rect {width} {height} fill="url(#woodGrain)" rx="8" />

	{#if isHighPosition}
		<text
			x="5"
			y={marginTop + fretSpacing / 2}
			class="text-xs font-medium select-none"
			text-anchor="start"
			dominant-baseline="central"
			fill={COLORS.fretNumber}
		>
			{minFret + 1}fr
		</text>
	{/if}

	{#each [...Array(stringCount).keys()] as stringIndex (stringIndex)}
		{@const x = MARGIN_SIDE + stringIndex * stringSpacing}
		<line
			x1={x}
			y1={marginTop}
			x2={x}
			y2={marginTop + fretboardHeight}
			stroke={COLORS.string}
			stroke-width={getStringStrokeWidth(stringIndex, stringCount)}
			stroke-linecap="round"
		/>
	{/each}

	{#each [...Array(VISIBLE_FRETS + 1).keys()] as fretIndex (fretIndex)}
		{@const y = getFretYPos(minFret + fretIndex)}
		{@const isNut = fretIndex === 0 && minFret === 0}
		<line
			x1={MARGIN_SIDE}
			y1={y}
			x2={MARGIN_SIDE + fretboardWidth}
			y2={y}
			stroke={isNut ? COLORS.nut : COLORS.fret}
			stroke-width={getFretStrokeWidth(isNut)}
			stroke-linecap="butt"
		/>
	{/each}

	{#each barres as barre (`${barre.fret}-${barre.fromString}-${barre.toString}`)}
		{@const y = getPosition(0, barre.fret).y - fretSpacing / 2}
		{@const x1 = MARGIN_SIDE + barre.fromString * stringSpacing}
		{@const x2 = MARGIN_SIDE + barre.toString * stringSpacing}
		<line
			{x1}
			y1={y}
			{x2}
			y2={y}
			stroke={COLORS.barre}
			stroke-width="6"
			stroke-linecap="round"
			opacity="0.7"
		/>
	{/each}

	{#each fingerPositions as pos (pos)}
		{@const { x, y } = getPosition(pos.string, pos.fret)}
		{@const displayY = getDisplayY(pos.fret, y)}
		{@const isOpen = pos.fret === 0}
		{@const strokeColor = pos.isRoot ? COLORS.rootOpenString : COLORS.openString}
		{@const fillColor = pos.isRoot ? COLORS.rootDot : COLORS.fingerDot}

		{#if isOpen}
			<circle
				cx={x}
				cy={displayY}
				r={dotRadius - 2}
				fill="none"
				stroke={strokeColor}
				stroke-width="2"
			/>
		{:else}
			<circle cx={x} cy={displayY + 1} r={dotRadius} fill="rgba(0,0,0,0.15)" />
			<circle cx={x} cy={displayY} r={dotRadius} fill={fillColor} />
			{#if pos.fingerNumber}
				<text
					{x}
					y={displayY}
					class="pointer-events-none font-bold select-none"
					text-anchor="middle"
					dominant-baseline="central"
					fill={COLORS.dotText}
					font-size={dotRadius * 1.2}
				>
					{pos.fingerNumber}
				</text>
			{/if}
		{/if}
	{/each}

	{#each positions.filter((p) => p.fret === -1) as pos (pos)}
		{@const x = MARGIN_SIDE + pos.string * stringSpacing}
		<text
			{x}
			y={marginTop - 14}
			class="font-bold select-none"
			text-anchor="middle"
			font-size="14"
			fill={COLORS.mutedString}
		>
			×
		</text>
	{/each}

	<!-- String names at bottom -->
	{#each [...Array(stringCount).keys()] as stringIndex (stringIndex)}
		{@const x = MARGIN_SIDE + stringIndex * stringSpacing}
		{@const stringName = stringNames[stringIndex] || `${stringIndex + 1}`}
		<text
			{x}
			y={height - 8}
			class="text-xs select-none"
			text-anchor="middle"
			fill={COLORS.fretNumber}
			font-size="10"
		>
			{stringName}
		</text>
	{/each}
</svg>
