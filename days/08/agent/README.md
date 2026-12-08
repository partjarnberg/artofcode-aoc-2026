# Dag 8 – agentlösning

Lösningen är genererad av en automatiserad agent (Claude) via agentspårets verktyg.

## Algoritm
- **Del 1:** simulerar strängförlängningen direkt tills lösenordet ryms. Tid/minne O(start+längd).
- **Del 2:** startvärdet blir ~1e14, så strängen byggs inte. Efter steg n är längden L0 + n(n+1)/2.
  Steg n lägger på tecknen på position 2n-j för j=1..n. För position p hittas n med heltalskvadratrot
  och p ersätts med 2n-j. Positionen krymper snabbt (≈ p → √p), så varje tecken kräver få iterationer.
  Komplexitet ungefär O(längd · log log p).

## Antaganden
Indata har raderna "Seed", "Password start" och "Password length". Positioner är 1-indexerade.

## Tester
`python -m unittest discover -s tests` i dagens agentmapp; jämför snabb och långsam metod på små egna fall.

## Docker (från repots rot)
```sh
docker build -f days/08/agent/Dockerfile -t advent-2026-day08-agent .
docker run --rm -i advent-2026-day08-agent --part 1 < .private/inputs/08.txt
docker run --rm -i advent-2026-day08-agent --part 2 < .private/inputs/08.txt
```

## Begränsningar
Inga kända.
