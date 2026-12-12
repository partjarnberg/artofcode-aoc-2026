# Dag 12 – agentlösning

Lösningen genererades autonomt av en automatiserad agent (utan mänsklig hjälp).

## Algoritm (del 1)
- Varje rumstyp har fyra dörrar (vänster, topp, höger, botten) samt två virtuella noder: "valfri dörr på vänsterkanten" och "valfri dörr på högerkanten".
- Nivå 0 (mundant rum): BFS inuti rummet ger en 6x6-avståndsmatris.
- Nivå k: Dijkstra över mallens n×n barnrum (6 noder per barn, interna kanter från barnets matris, steg om 1 mellan grannars dörrar). Detta ger matrisen för nivå k och hanterar omvägar via syskonrum exakt.
- Svaret är avståndet mellan de virtuella noderna för T på nivå 9 (initial karta + åtta expansioner). Kartan med 19^10 rader behöver aldrig byggas.
- Komplexitet: ca 26 typer × 9 nivåer × 5 Dijkstra över n²·6 noder. Minne O(n²).
- Antaganden som kontrolleras: exakt en dörr per sida, kvadratiska lika stora rum, udda storlek.

## Del 2
Del 2-texten innehåller ingen ny beräkning (bara berättelse). `solvePart2` återanvänder därför del 1-svaret; detta är en ärlig begränsning.

## Tester
Syntetiska tester med ett 3x3-rum med raka korridorer kontrollerar att avståndet blir bredden minus ett för nivå 1 och 2.

## Docker (från repots rot)
```
docker build -f days/12/agent/Dockerfile -t advent-day12-agent .
docker run --rm -i advent-day12-agent --part 1 < /path/to/private/input.txt
docker run --rm -i advent-day12-agent --part 2 < /path/to/private/input.txt
```
