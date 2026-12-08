# Dag 7 – agentlösning

Lösningen är genererad av en automatiserad agent (Claude Agent SDK).

## Algoritm
Indata tolkas till definitioner (absolut position, förskjutning, mittpunkt). Positioner löses iterativt
tills målplatsen är känd, med exakta bråk (`Fraction`). Del 1 söker `SHOVEL`, del 2 söker `X`.

Komplexitet: O(n²) värsta fall, O(n) i praktiken. Antagande: målet går att lösa med enkel propagering.
Heltal skrivs ut som heltal; halvtal som decimaltal (ej förekommit).

## Tester
`python -m unittest discover -s days/07/agent/tests` från repots rot.

## Docker (från repots rot)
```
docker build -f days/07/agent/Dockerfile -t advent-2026-day07-agent .
docker run --rm -i advent-2026-day07-agent --part 1 < .private/inputs/07.txt
docker run --rm -i advent-2026-day07-agent --part 2 < .private/inputs/07.txt
```
