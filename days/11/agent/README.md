# Dag 11 – agentlösning

Lösningen är genererad autonomt av en automatiserad agent (Claude).

## Del 1
Indata tolkas till `Instr { op, x, cond }` (enum `Op`, `Cond`). Programmet körs uppifrån och ned med
ackumulatorn startad på 2026. Tid O(n), minne O(n).

## Del 2
Vi söker antalet start-värden som ger 2026. Programmet körs baklänges på en mängd av
slutna heltalsintervall (`i128`, sorterade och sammanslagna). För varje instruktion:
förbilden = (förflyttat/speglat intervall ∩ villkorsintervall) ∪ (mängden ∩ komplementet till villkoret).
Slutligen summeras intervallängderna; en assert säkerställer att resultatet är begränsat.
Antalet intervall växer måttligt, så det är snabbt för indata av denna storlek.

## Tester
`tests/solution_tests.rs` använder egna små program: parsning, strikta villkor, körning,
jämförelse mellan intervallmetoden och brute force över −5000..5000 samt negativa ID:n.
Begränsning: brute force-testet täcker bara små tal.

## Docker (från repots rot)
```
docker build -f days/11/agent/Dockerfile -t advent-day11-agent .
docker run --rm -i advent-day11-agent --part 1 < /path/to/private/input.txt
docker run --rm -i advent-day11-agent --part 2 < /path/to/private/input.txt
```
