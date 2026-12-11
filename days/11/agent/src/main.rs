use std::io::Read;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Op {
    Add,
    SubFrom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cond {
    Always,
    Less(i64),
    Greater(i64),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Instr {
    pub op: Op,
    pub x: i64,
    pub cond: Cond,
}

impl Cond {
    pub fn holds(&self, acc: i64) -> bool {
        match *self {
            Cond::Always => true,
            Cond::Less(y) => acc < y,
            Cond::Greater(y) => acc > y,
        }
    }

    /// Inclusive interval of accumulator values for which the condition holds.
    fn interval(&self) -> Iv {
        match *self {
            Cond::Always => (-INF, INF),
            Cond::Less(y) => (-INF, y as i128 - 1),
            Cond::Greater(y) => (y as i128 + 1, INF),
        }
    }
}

impl Instr {
    pub fn apply(&self, acc: i64) -> i64 {
        if !self.cond.holds(acc) {
            return acc;
        }
        match self.op {
            Op::Add => acc + self.x,
            Op::SubFrom => self.x - acc,
        }
    }
}

pub fn parse(input: &str) -> Result<Vec<Instr>, String> {
    let mut out = Vec::new();
    for line in input.lines().map(str::trim).filter(|l| !l.is_empty()) {
        let t: Vec<&str> = line.split_whitespace().collect();
        let bad = || format!("bad line: {line}");
        if (t.len() != 5 && t.len() != 9) || t[0] != "acc" || t[1] != "=" {
            return Err(bad());
        }
        let num = |s: &str| s.parse::<i64>().map_err(|e| format!("{e}: {line}"));
        let (op, x) = if t[2] == "acc" {
            if t[3] != "+" {
                return Err(bad());
            }
            (Op::Add, num(t[4])?)
        } else {
            if t[3] != "-" || t[4] != "acc" {
                return Err(bad());
            }
            (Op::SubFrom, num(t[2])?)
        };
        let cond = if t.len() == 9 {
            if t[5] != "if" || t[6] != "acc" {
                return Err(bad());
            }
            let y = num(t[8])?;
            match t[7] {
                "<" => Cond::Less(y),
                ">" => Cond::Greater(y),
                _ => return Err(bad()),
            }
        } else {
            Cond::Always
        };
        out.push(Instr { op, x, cond });
    }
    Ok(out)
}

pub fn run(prog: &[Instr], start: i64) -> i64 {
    prog.iter().fold(start, |a, i| i.apply(a))
}

pub fn solve_part1(input: &str) -> i64 {
    run(&parse(input).expect("parse"), 2026)
}

type Iv = (i128, i128);
const INF: i128 = 1 << 100;

fn intersect(set: &[Iv], r: Iv) -> Vec<Iv> {
    set.iter()
        .filter_map(|&(l, h)| {
            let (a, b) = (l.max(r.0), h.min(r.1));
            (a <= b).then_some((a, b))
        })
        .collect()
}

/// Sorted, disjoint, merged (adjacent intervals joined).
fn normalize(mut v: Vec<Iv>) -> Vec<Iv> {
    v.sort();
    let mut out: Vec<Iv> = Vec::new();
    for (l, h) in v {
        match out.last_mut() {
            Some(last) if l <= last.1 + 1 => last.1 = last.1.max(h),
            _ => out.push((l, h)),
        }
    }
    out
}

/// All accumulator values a with `instr.apply(a)` in `set`.
fn preimage(instr: &Instr, set: &[Iv]) -> Vec<Iv> {
    let c = instr.cond.interval();
    let x = instr.x as i128;
    let mapped: Vec<Iv> = set
        .iter()
        .map(|&(l, h)| match instr.op {
            Op::Add => (l - x, h - x),
            Op::SubFrom => (x - h, x - l),
        })
        .collect();
    let mut out = intersect(&mapped, c);
    // Where the condition fails, the value passes through unchanged.
    match instr.cond {
        Cond::Always => {}
        Cond::Less(y) => out.extend(intersect(set, (y as i128, INF))),
        Cond::Greater(y) => out.extend(intersect(set, (-INF, y as i128))),
    }
    normalize(out)
}

pub fn count_preimages(prog: &[Instr], target: i64) -> i128 {
    let mut set = vec![(target as i128, target as i128)];
    for ins in prog.iter().rev() {
        set = preimage(ins, &set);
    }
    assert!(
        set.iter().all(|&(l, h)| l > -INF / 2 && h < INF / 2),
        "preimage unexpectedly unbounded"
    );
    set.iter().map(|&(l, h)| h - l + 1).sum()
}

pub fn solve_part2(input: &str) -> i128 {
    count_preimages(&parse(input).expect("parse"), 2026)
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let part = args
        .iter()
        .position(|a| a == "--part")
        .and_then(|i| args.get(i + 1))
        .expect("--part 1|2 required");
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).expect("stdin");
    match part.as_str() {
        "1" => println!("{}", solve_part1(&s)),
        "2" => println!("{}", solve_part2(&s)),
        _ => panic!("part must be 1 or 2"),
    }
}

#[cfg(test)]
#[path = "../tests/solution_tests.rs"]
mod solution_tests;
