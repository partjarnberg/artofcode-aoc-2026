# Dag 10 – Erlang (agentspåret)

Lösningen genererades autonomt av en automatiserad agent (inga mänskliga ingripanden).

## Algoritm
- **Parsning:** regioner separeras av blankrad; varje region blir en karta `{Rad,Kol} => Tecken`.
- **Del 1:** BFS från varje robot ger avstånd till alla skydd. Minimal kostnad för
  parvis olika skydd löses med bitmask-DP över skydden (robot för robot).
  Antagande: robotar kan tidsordnas så att de inte blockerar varandra. Produkten av regionernas kostnader ges.
  Komplexitet ≈ O(R·celler + R·2^S·S).
- **Del 2 (broadcast):** BFS över gemensamma tillstånd (sorterad lista av robotpositioner,
  packad till ett heltal i besökt-mängden). Varje drag flyttar robotarna ledande först; en robot
  står still mot vägg eller annan robot. Måltillstånd: alla robotar på skydd. Värsta fall O(celler^R).
  Verifierat mot uppgiftens första exempelregion (21) via `run_solution`.

## Tester
`tests/solution_tests.erl` har egna små syntetiska kartor: enskild robot, distinkt tilldelning,
produkt, vägg-stopp, robotar i rad som följer varandra, produkt för del 2.

## Begränsningar
Del 2:s tillståndsrum kan bli stort för många robotar; fungerade för den aktuella indatan.

## Körning (från repots rot)
```sh
docker build -f days/10/agent/Dockerfile -t advent-day10-agent .
docker run --rm -i advent-day10-agent --part 1 < /path/to/private/input.txt
docker run --rm -i advent-day10-agent --part 2 < /path/to/private/input.txt
```
