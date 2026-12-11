use super::*;

const PROG: &str = "acc = acc + 48 if acc < 460\nacc = 1538 - acc\nacc = 2109 - acc if acc > 1055\nacc = acc + 513\nacc = acc + -8 if acc > 1554\n";

const PROG2: &str = "acc = acc + 3 if acc < 5\nacc = 10 - acc if acc > 6\nacc = acc + -2 if acc > 100\nacc = 4 - acc if acc < 0\n";

#[test]
fn parses_all_forms() {
    let p = parse(PROG).unwrap();
    assert_eq!(p.len(), 5);
    assert_eq!(p[0], Instr { op: Op::Add, x: 48, cond: Cond::Less(460) });
    assert_eq!(p[1], Instr { op: Op::SubFrom, x: 1538, cond: Cond::Always });
    assert_eq!(p[2].cond, Cond::Greater(1055));
}

#[test]
fn conditions_are_strict() {
    let i = Instr { op: Op::Add, x: 10, cond: Cond::Less(100) };
    assert_eq!(i.apply(90), 100);
    assert_eq!(i.apply(100), 100);
    let j = Instr { op: Op::SubFrom, x: 5, cond: Cond::Greater(3) };
    assert_eq!(j.apply(3), 3);
    assert_eq!(j.apply(4), 1);
}

#[test]
fn runs_small_program() {
    assert_eq!(solve_part1(PROG), 25);
}

#[test]
fn rejects_garbage() {
    assert!(parse("acc = acc * 3").is_err());
}

fn brute(prog: &[Instr], target: i64, lo: i64, hi: i64) -> i128 {
    (lo..=hi).filter(|&a| run(prog, a) == target).count() as i128
}

#[test]
fn preimage_matches_brute_force() {
    for src in [PROG, PROG2] {
        let p = parse(src).unwrap();
        for target in [-3, 0, 2, 7, 25, 2026] {
            let c = count_preimages(&p, target);
            assert_eq!(c, brute(&p, target, -5000, 5000), "target {target}");
        }
    }
}

#[test]
fn includes_negative_ids() {
    let p = parse("acc = 0 - acc\n").unwrap();
    assert_eq!(count_preimages(&p, 5), 1);
}
