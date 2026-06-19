//! 2D fretboard diagram rendering.
//!
//! Renders a fingering as monospace Unicode-art lines — a rotated vertical
//! chord diagram with the nut on the left, the thinnest string on top, and the
//! actual fret number printed in each fretted cell (rather than a dot) so the
//! reader can tell which fret to start from at a glance. This mirrors the TUI's
//! `renderDiagram` but trades dots for numbers.

use crate::fingering::StringState;

/// Default number of fret columns shown when a chord sits near the nut.
const WINDOW: usize = 4;

/// Render the fret grid for a fingering as a list of lines (low → high reversed
/// so the thinnest string is on top).
///
/// `strings` is ordered lowest (bass) to highest (treble); `string_names` is in
/// the same order. Open strings are marked `○`, muted strings `✕`, and fretted
/// strings show their fret number in the matching column. When the voicing sits
/// above the 4th fret, a `Nfr` base-fret label is prepended.
///
/// ```text
/// e ○ │───│───│───│───│
/// B   │─1─│───│───│───│
/// G ○ │───│───│───│───│
/// D   │───│─2─│───│───│
/// A   │───│───│─3─│───│
/// E ✕ │───│───│───│───│
/// ```
pub fn fret_grid(strings: &[StringState], string_names: &[String]) -> Vec<String> {
	let fretted: Vec<u8> = strings
		.iter()
		.filter_map(|s| match s {
			StringState::Fretted(f) if *f > 0 => Some(*f),
			_ => None,
		})
		.collect();

	let max_fret = fretted.iter().copied().max().unwrap_or(0);
	let min_fret = fretted.iter().copied().min().unwrap_or(0);

	// Keep the nut visible for low chords; otherwise slide the window to the
	// lowest fretted note.
	let window_start: u8 = if max_fret as usize <= WINDOW {
		1
	} else {
		min_fret
	};
	// Widen the window so every fretted note fits, even for stretched voicings.
	let window_width = WINDOW.max((max_fret.saturating_sub(window_start)) as usize + 1);

	let name_width = string_names
		.iter()
		.map(|n| n.chars().count())
		.max()
		.unwrap_or(1);

	let mut rows: Vec<String> = strings
		.iter()
		.enumerate()
		.map(|(i, state)| {
			let name = string_names.get(i).map(String::as_str).unwrap_or("?");
			let marker = match state {
				StringState::Fretted(0) => '○',
				StringState::Muted => '✕',
				_ => ' ',
			};

			let mut row = format!("{name:<name_width$} {marker} │");
			for col in 0..window_width {
				let fret_number = window_start as usize + col;
				let cell = match state {
					StringState::Fretted(f) if *f as usize == fret_number => {
						format!("{f:─^3}")
					}
					_ => "───".to_string(),
				};
				row.push_str(&cell);
				row.push('│');
			}
			row
		})
		.collect();

	// Thinnest string on top, matching tab orientation (string 0 ends up last).
	rows.reverse();

	if window_start > 1 {
		// Pad the base-fret label to roughly sit over the first fret column.
		let label = format!("{}{window_start}fr", " ".repeat(name_width + 6));
		let mut out = Vec::with_capacity(rows.len() + 1);
		out.push(label);
		out.extend(rows);
		out
	} else {
		rows
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	fn guitar_names() -> Vec<String> {
		["E", "A", "D", "G", "B", "e"]
			.iter()
			.map(|s| s.to_string())
			.collect()
	}

	/// Build string states low → high from a slice of `Option<u8>` (None = muted).
	fn states(frets: &[Option<u8>]) -> Vec<StringState> {
		frets
			.iter()
			.map(|f| match f {
				Some(n) => StringState::Fretted(*n),
				None => StringState::Muted,
			})
			.collect()
	}

	#[test]
	fn low_chord_keeps_nut_and_marks_open_muted() {
		// C major: x32010 (low → high: E muted, A3, D2, G0, B1, e0)
		let s = states(&[None, Some(3), Some(2), Some(0), Some(1), Some(0)]);
		let grid = fret_grid(&s, &guitar_names());

		assert_eq!(
			grid,
			vec![
				"e ○ │───│───│───│───│".to_string(),
				"B   │─1─│───│───│───│".to_string(),
				"G ○ │───│───│───│───│".to_string(),
				"D   │───│─2─│───│───│".to_string(),
				"A   │───│───│─3─│───│".to_string(),
				"E ✕ │───│───│───│───│".to_string(),
			]
		);
	}

	#[test]
	fn high_chord_gets_base_fret_label() {
		// F barre up the neck: 8 10 10 9 8 8 (low → high).
		let s = states(&[Some(8), Some(10), Some(10), Some(9), Some(8), Some(8)]);
		let grid = fret_grid(&s, &guitar_names());

		assert_eq!(grid[0], "       8fr");
		// Two-digit frets stay exactly 3 cells wide (`10─`), keeping columns aligned.
		assert_eq!(grid[1], "e   │─8─│───│───│───│");
		assert_eq!(grid[3], "G   │───│─9─│───│───│");
		assert_eq!(grid[4], "D   │───│───│10─│───│");
		// Every row has the same number of bar separators.
		let bars = grid[1].matches('│').count();
		assert!(grid[1..].iter().all(|r| r.matches('│').count() == bars));
	}

	#[test]
	fn wide_voicing_expands_window_past_four_frets() {
		// Span of 6 frets (fret 1 to fret 7) must not clip the top note.
		let s = states(&[Some(1), None, None, None, None, Some(7)]);
		let grid = fret_grid(&s, &guitar_names());

		// 7 fret columns => 8 bar separators per row.
		assert!(grid.iter().all(|r| r.matches('│').count() == 8));
		assert!(grid.last().unwrap().contains("─1─"));
		assert!(grid.first().unwrap().contains("─7─"));
	}
}
