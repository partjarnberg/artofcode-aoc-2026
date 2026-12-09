# Dag 9 – Peaceful Parlor (agentspåret)

Den här lösningen är genererad av den automatiserade agenten (Claude Agent SDK) utan mänsklig inblandning i koden.

## Algoritm
- **Del 1:** Varje ruta har en mängd kandidatformer (bitmask över `| - F 7 L J`). Kantkonsistens
  propageras med en kö: en form tas bort om en riktning den pekar mot inte kan mötas av grannen
  (kant, `#` eller form utan motsvarande anslutning), eller om den inte pekar mot en granne som måste peka tillbaka.
  Rutor med exakt en kandidat summeras med baskostnad × (1 + rad + 1000 × kolumn).
- **Del 2:** Efter propagering görs backtracking: välj ruta med minst antal kandidater, prova varje form,
  propagera, och beskär grenar där redan bestämda rutor bildar en sluten slinga som inte täcker alla rutor.
  Lösningen är en enda sluten slinga över alla icke-`#`-rutor.

## Komplexitet
Propagering är ungefär O(rutor × förbättringar). Backtracking är exponentiell i värsta fall men
fungerar i praktiken eftersom propageringen avgör nästan allt. Svaren använder `long`.

## Tester
`tests/AppTest.java` använder egna små syntetiska brädor (kör med `-ea`).

## Docker (från repots rot)
```
docker build -f days/09/agent/Dockerfile -t advent-day09-agent .
docker run --rm -i advent-day09-agent --part 1 < /path/to/private/input.txt
docker run --rm -i advent-day09-agent --part 2 < /path/to/private/input.txt
```

## Begränsningar
Backtracking har ingen starkare slingeprunning (t.ex. parity), så mycket svåra indata kan bli långsamma.
