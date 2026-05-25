//! Fret-by-fret layout planning for a fingering.
//!
//! Given a [`Fingering`], produce a [`FretPlan`] describing how the chord is laid
//! out across the player's hand: which strings form a barre, which sit on
//! individual fingers, where a thumb wrap is realistic, and how the lowest fret
//! anchors the hand.
//!
//! The planning logic lives here (rather than in each client) so that the visual
//! diagram and the generator's playability scoring agree on what "this many
//! fingers needed" actually means.
//!
//! # Heuristics
//!
//! 1. **Full barre**: if every string between the lowest and highest at one fret
//!    is muted/missing or fretted at-or-above the barre fret, the group can be a
//!    single-finger barre.
//! 2. **Thumb wrap**: when the anchor (lowest) fret has a 3+ string span that
//!    no barre can cover (open or lower-fret string in between), the lowest
//!    fretted string can be played with the thumb — low-E directly, or A only
//!    when low-E is muted (the thumb path must be clear).
//! 3. **Partition**: otherwise, split the fret group into the largest contiguous
//!    same-fret runs (each one a candidate mini-barre or single finger).
//! 4. **Natural barre**: a feasible 2+ string sub-group becomes a real barre if
//!    it reaches the high-pitch edge (top string, or every string above muted).
//! 5. **Anchor-force**: if the anchor fret would otherwise have 3+ regular
//!    fingers, promote a multi-string sub-group there to a mini-barre.
//! 6. **Budget-force**: if total fingers still exceeds `max_fingers`, promote
//!    additional sub-groups from the lowest fret upward.

use crate::fingering::{Fingering, StringState};
#[cfg(feature = "serde")]
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// One finger's worth of work: a barre/mini-barre across multiple strings, a
/// single string, or a thumb wrap that covers `thumb_string` while the rest of
/// `strings` (if any) take regular fingers.
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(Serialize, Deserialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase"))]
pub struct FretGroup {
	pub fret: u8,
	/// String indices in ascending order (0 = lowest-pitched string).
	pub strings: Vec<usize>,
	/// True if the group is rendered/played as a single-finger barre across
	/// `strings.first()..=strings.last()`.
	pub is_barre: bool,
	/// If set, this string within the group is played by the thumb (wrapped over
	/// the neck) and consumes no regular finger slot.
	pub thumb_string: Option<usize>,
}

impl FretGroup {
	/// How many regular (non-thumb) finger slots this group consumes.
	pub fn finger_cost(&self) -> usize {
		if self.is_barre {
			1
		} else {
			self.strings.len() - if self.thumb_string.is_some() { 1 } else { 0 }
		}
	}
}

/// Complete layout plan for a fingering: an ordered list of fret groups, each
/// representing one finger (or thumb wrap).
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(Serialize, Deserialize))]
pub struct FretPlan {
	pub groups: Vec<FretGroup>,
}

impl FretPlan {
	/// Total regular fingers required to play this plan (excludes thumb).
	pub fn total_fingers(&self) -> usize {
		self.groups.iter().map(|g| g.finger_cost()).sum()
	}
}

/// A barre across `[from, to]` at `fret` is feasible iff every string in that
/// range is either missing, muted, or fretted at-or-above `fret`. Open strings
/// (fret 0) and strings fretted below `fret` block the barre.
pub fn is_continuous_barre(strings: &[StringState], fret: u8, from: usize, to: usize) -> bool {
	(from..=to).all(|s| match strings.get(s) {
		None => true,
		Some(StringState::Muted) => true,
		Some(StringState::Fretted(f)) => *f >= fret,
	})
}

/// Greedy left-to-right partition of strings at one fret into the largest
/// contiguous spans each barre-able by a single finger.
pub fn partition_for_barre(strings: &[StringState], fret: u8, group: &[usize]) -> Vec<Vec<usize>> {
	if group.is_empty() {
		return Vec::new();
	}
	let mut sorted = group.to_vec();
	sorted.sort_unstable();
	let mut result: Vec<Vec<usize>> = Vec::new();
	let mut current = vec![sorted[0]];
	for &next in &sorted[1..] {
		if is_continuous_barre(strings, fret, current[0], next) {
			current.push(next);
		} else {
			result.push(std::mem::take(&mut current));
			current = vec![next];
		}
	}
	result.push(current);
	result
}

impl Fingering {
	/// Build the fret-by-fret layout plan for this fingering. See module docs
	/// for the heuristics applied.
	pub fn fret_plan(&self, max_fingers: u8) -> FretPlan {
		let strings = self.strings();
		let n_strings = strings.len();

		let mut by_fret: BTreeMap<u8, Vec<usize>> = BTreeMap::new();
		for (idx, state) in strings.iter().enumerate() {
			if let StringState::Fretted(f) = state
				&& *f > 0
			{
				by_fret.entry(*f).or_default().push(idx);
			}
		}

		let sorted_frets: Vec<u8> = by_fret.keys().copied().collect();
		if sorted_frets.is_empty() {
			return FretPlan { groups: Vec::new() };
		}
		let anchor_fret = sorted_frets[0];

		let mut groups: Vec<FretGroup> = Vec::new();
		for fret in &sorted_frets {
			let mut group_strings = by_fret.get(fret).cloned().unwrap_or_default();
			group_strings.sort_unstable();
			let bottom = group_strings[0];
			let top = *group_strings.last().unwrap();
			let full_barre_ok =
				group_strings.len() >= 2 && is_continuous_barre(strings, *fret, bottom, top);

			let thumb_string = if !full_barre_ok
				&& *fret == anchor_fret
				&& group_strings.len() >= 2
				&& top - bottom >= 3
			{
				if bottom == 0 {
					Some(0)
				} else if bottom == 1 {
					let low_e_out = matches!(strings.first(), None | Some(StringState::Muted));
					if low_e_out { Some(1) } else { None }
				} else {
					None
				}
			} else {
				None
			};

			if full_barre_ok {
				groups.push(FretGroup {
					fret: *fret,
					strings: group_strings,
					is_barre: false,
					thumb_string: None,
				});
			} else if let Some(ts) = thumb_string {
				let remaining: Vec<usize> =
					group_strings.iter().copied().filter(|&s| s != ts).collect();
				let partition = partition_for_barre(strings, *fret, &remaining);
				let has_mini_barre = partition.iter().any(|sub| sub.len() >= 2);
				if has_mini_barre {
					groups.push(FretGroup {
						fret: *fret,
						strings: vec![ts],
						is_barre: false,
						thumb_string: Some(ts),
					});
					for sub in partition {
						groups.push(FretGroup {
							fret: *fret,
							strings: sub,
							is_barre: false,
							thumb_string: None,
						});
					}
				} else {
					groups.push(FretGroup {
						fret: *fret,
						strings: group_strings,
						is_barre: false,
						thumb_string: Some(ts),
					});
				}
			} else {
				for sub in partition_for_barre(strings, *fret, &group_strings) {
					groups.push(FretGroup {
						fret: *fret,
						strings: sub,
						is_barre: false,
						thumb_string: None,
					});
				}
			}
		}

		// Natural barres: 2+ string sub-groups reaching the high-pitch edge.
		let reaches_high_edge = |g: &FretGroup| -> bool {
			let top = *g.strings.last().unwrap();
			if top == n_strings - 1 {
				return true;
			}
			(top + 1..n_strings).all(|s| matches!(strings.get(s), None | Some(StringState::Muted)))
		};

		for g in groups.iter_mut() {
			if g.thumb_string.is_some() || g.strings.len() < 2 {
				continue;
			}
			if reaches_high_edge(g) {
				g.is_barre = true;
			}
		}

		// Anchor-force: 3+ regular fingers at the anchor fret is cramped.
		// Promote multi-string sub-groups there to mini-barres until below
		// the threshold.
		loop {
			let count: usize = groups
				.iter()
				.filter(|g| g.fret == anchor_fret)
				.map(|g| g.finger_cost())
				.sum();
			if count < 3 {
				break;
			}
			let next = groups.iter_mut().find(|g| {
				g.fret == anchor_fret
					&& !g.is_barre && g.thumb_string.is_none()
					&& g.strings.len() >= 2
			});
			match next {
				Some(g) => g.is_barre = true,
				None => break,
			}
		}

		// Budget-force: total fingers must fit max_fingers.
		loop {
			let total: usize = groups.iter().map(|g| g.finger_cost()).sum();
			if total <= max_fingers as usize {
				break;
			}
			let next = groups
				.iter_mut()
				.find(|g| !g.is_barre && g.thumb_string.is_none() && g.strings.len() >= 2);
			match next {
				Some(g) => g.is_barre = true,
				None => break,
			}
		}

		FretPlan { groups }
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	fn plan(tab: &str) -> FretPlan {
		Fingering::parse(tab).unwrap().fret_plan(4)
	}

	fn group(fret: u8, strings: Vec<usize>, is_barre: bool, thumb: Option<usize>) -> FretGroup {
		FretGroup {
			fret,
			strings,
			is_barre,
			thumb_string: thumb,
		}
	}

	#[test]
	fn f_barre_has_one_natural_barre_at_fret_1() {
		let p = plan("133211");
		// fret 1 barre (0,4,5) — the natural-edge barre. Fret 2 single. Fret 3 has
		// two adjacent strings kept as one non-barre group; the diagram's
		// finger-per-fret pass turns those into fingers 3 and 4.
		assert_eq!(p.groups.len(), 3);
		assert_eq!(p.groups[0], group(1, vec![0, 4, 5], true, None));
		assert_eq!(p.groups[1], group(2, vec![3], false, None));
		assert_eq!(p.groups[2], group(3, vec![1, 2], false, None));
		assert_eq!(p.total_fingers(), 4);
	}

	#[test]
	fn open_g_blocks_barre_across_x35053() {
		// Low E muted, A on fret 3, D on fret 5, G open, B on fret 5, e on fret 3.
		// Thumb on A (low-E muted clears the path), no barres possible.
		let p = plan("x35053");
		assert!(p.groups.iter().any(|g| g.thumb_string == Some(1)));
		assert!(p.groups.iter().all(|g| !g.is_barre));
	}

	#[test]
	fn g_shape_barre_does_not_thumb_wrap_low_e() {
		// 875558: barre at fret 5 anchors hand below fret 8, thumb can't reach
		// 3 frets ahead.
		let p = plan("875558");
		assert!(p.groups.iter().all(|g| g.thumb_string.is_none()));
		// Anchor fret 5 has its barre.
		assert!(p.groups.iter().any(|g| g.fret == 5 && g.is_barre));
	}

	#[test]
	fn mini_barre_inside_thumb_group_when_anchor_crowded() {
		// 464404: thumb on low E, strings 2-3 mini-barre, string 5 single — anchor
		// fret 4 would otherwise have thumb + 3 fingers.
		let p = plan("464404");
		// Thumb sub-group on string 0.
		assert!(
			p.groups
				.iter()
				.any(|g| g.thumb_string == Some(0) && g.strings == [0])
		);
		// Mini-barre on strings 2..=3 at fret 4.
		assert!(
			p.groups
				.iter()
				.any(|g| g.fret == 4 && g.strings == [2, 3] && g.is_barre)
		);
		assert_eq!(p.total_fingers(), 3);
	}

	#[test]
	fn partition_around_blocker_no_duplicate_fingers() {
		// 424402: fret 4 has [0, 2, 3] with string 1 fret 2 blocking. Partition
		// must produce {0} + mini-barre {2,3}.
		let p = plan("424402");
		assert!(p.groups.iter().any(|g| g.fret == 4 && g.strings == [0]));
		assert!(
			p.groups
				.iter()
				.any(|g| g.fret == 4 && g.strings == [2, 3] && g.is_barre)
		);
		assert_eq!(p.total_fingers(), 4);
	}

	#[test]
	fn anchor_force_promotes_full_group_barre_575558() {
		// 575558: anchor fret 5 has 4 strings → anchor-force promotes to a
		// full-fret-5 barre even though it doesn't reach the high edge.
		let p = plan("575558");
		assert!(p.groups.iter().any(|g| g.fret == 5 && g.is_barre));
		assert_eq!(p.total_fingers(), 3);
	}

	#[test]
	fn open_chord_x32010_no_barres_no_thumb() {
		let p = plan("x32010");
		assert!(
			p.groups
				.iter()
				.all(|g| !g.is_barre && g.thumb_string.is_none())
		);
		assert_eq!(p.total_fingers(), 3);
	}

	#[test]
	fn all_muted_or_open_returns_empty_plan() {
		assert!(plan("xxxxxx").groups.is_empty());
		assert!(plan("000000").groups.is_empty());
	}

	#[test]
	fn is_continuous_barre_allows_higher_in_between() {
		// F-barre fret 1 in-between strings are at frets 2-3 — feasible.
		let f = Fingering::parse("133211").unwrap();
		assert!(is_continuous_barre(f.strings(), 1, 0, 5));
	}

	#[test]
	fn is_continuous_barre_blocked_by_open_string() {
		// x35053 fret 3 [1..=5]: string 3 open blocks the barre.
		let f = Fingering::parse("x35053").unwrap();
		assert!(!is_continuous_barre(f.strings(), 3, 1, 5));
	}

	#[test]
	fn partition_splits_around_lower_fret_strings() {
		// 424404 fret 4 strings [0, 2, 3, 5] — string 1 at fret 2 (below) blocks
		// the span past string 0, and string 4 open blocks past string 3.
		let f = Fingering::parse("424404").unwrap();
		let parts = partition_for_barre(f.strings(), 4, &[0, 2, 3, 5]);
		assert_eq!(parts, vec![vec![0], vec![2, 3], vec![5]]);
	}

	#[test]
	fn partition_includes_higher_fret_strings_in_span() {
		// 464404 fret 4 strings [0, 2, 3, 5] — string 1 at fret 6 sits ABOVE the
		// barre fret, so the index finger can lie under it. Partition keeps
		// {0, 2, 3} together; only the open B at string 4 forces a split.
		let f = Fingering::parse("464404").unwrap();
		let parts = partition_for_barre(f.strings(), 4, &[0, 2, 3, 5]);
		assert_eq!(parts, vec![vec![0, 2, 3], vec![5]]);
	}
}
