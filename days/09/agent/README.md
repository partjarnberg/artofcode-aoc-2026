# Dag 9 – Peaceful Parlor (agentspåret)

Den här lösningen är genererad och därefter refaktorerad av den automatiserade agenten (Claude Agent SDK) utan mänsklig inblandning i koden.

## Struktur
- `src/App.java` – tunn CLI (`--part 1|2`), läser stdin, kör lösaren i en tråd med stor stack, skriver ett svar.
- `src/Board.java` – brädet: parsning, propagering, backtracking och poängsättning.
- `src/Shape.java` – enum för de sex rörformerna (`| - F 7 L J`) med riktningar och kostnad.
- `src/Dir.java` – enum för riktningar med bitflagga och rad/kolumn-delta.

## Algoritm
- **Del 1:** Varje ruta har en mängd kandidatformer (bitmask). Kantkonsistens propageras med en kö:
  en form tas bort om en riktning den pekar mot inte kan mötas av grannen (kant, `#` eller form utan
  motsvarande anslutning), eller om den inte pekar mot en granne som måste peka tillbaka.
  Rutor med exakt en kandidat summeras med kostnad × (1 + rad + 1000 × kolumn).
- **Del 2:** Efter propagering görs backtracking: välj ruta med minst antal kandidater, prova varje form,
  propagera, och beskär grenar där redan bestämda rutor bildar en sluten slinga som inte täcker alla rutor.
  Lösningen är en enda sluten slinga över alla icke-`#`-rutor; saknas den kastas `IllegalStateException`.

## Komplexitet
Propagering är ungefär O(rutor × förbättringar). Backtracking är exponentiell i värsta fall men
propageringen avgör nästan allt i praktiken. Svaren använder `long`.

## Tester
`tests/AppTest.java` använder egna små syntetiska brädor (kör med `-ea`): tomma och fullt bestämda
brädor, CRLF/blankrader, en ring runt en vägg, 2×4 och 4×4 med en enda slinga, ett bräde utan lösning,
ogiltig indata (ojämna rader, okänt tecken, tom indata) samt invarianter för formtabellen.

## Docker (från repots rot)
```
docker build -f days/09/agent/Dockerfile -t advent-day09-agent .
docker run --rm -i advent-day09-agent --part 1 < /path/to/private/input.txt
docker run --rm -i advent-day09-agent --part 2 < /path/to/private/input.txt
```

## Begränsningar
Backtracking har ingen starkare slingeprunning (t.ex. parity), så mycket svåra indata kan bli långsamma.
