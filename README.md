# Julstök med ART of Code

**Utgå från det här startrepot för att delta.** Skapa ditt eget publika repo med **Use this template → Create a new repository**. Behåll filerna under `.github/`; de färdigkonfigurerade GitHub Actions-flödena registrerar repot och skickar dina lösningar till analys. Mallen har workflow, båda spåren och instruktioner klara. Du behöver ingen inloggning på vår sajt och ingen API-nyckel till oss.

**Alla deltagare visas på sajten.** När din första push har registrerats visas ditt namn, din presentation och repolänk på förstasidan. Du behöver ingen färdig lösning. Att bara gå med i AoC-listan registrerar dig inte här.

## Java i IntelliJ

**Dag 1, 2, 3 och 5 använder Java 25, Gradle 9.9.3 och JUnit Jupiter.**
Öppna repots rot i IntelliJ och importera `settings.gradle` som ett Gradle-projekt
(om det redan är öppet: välj **Link Gradle Project** i Gradle-fönstret).
Välj **JDK 25** som Project SDK och som **Gradle JVM** under
Settings → Build, Execution, Deployment → Build Tools → Gradle.
Använd Gradle-wrappern som följer med repot; Gradle behöver inte installeras separat.

1. Spara dagens privata indata i `.private/inputs/NN.txt`, med tvåsiffrigt dagnummer.
   För dag 5 använder du `.private/inputs/05.txt`.
2. Skriv lösningen i dagens `src/App.java`, i `solvePart1` och `solvePart2`.
3. Välj dagens körkonfiguration, exempelvis **Dag 05 – del 1** eller
   **Dag 05 – del 2**, i IntelliJ. Ladda om Gradle-projektet när en ny dag har lagts till.
   Konfigurationerna kör eller debuggar `App.main` i rätt Java-modul med argument som
   `--part 1 --input .private/inputs/05.txt`. Programmet läser filen direkt;
   IntelliJs **Redirect input** är avstängt.

| Dag | Gradle-modul | Kod | Tester |
| --- | --- | --- | --- |
| 1 | `day01` | [App.java](days/01/manual/src/App.java) | [AppTest.java](days/01/manual/tests/AppTest.java) |
| 2 | `day02` | [App.java](days/02/manual/src/App.java) | [AppTest.java](days/02/manual/tests/AppTest.java) |
| 3 | `day03` | [App.java](days/03/manual/src/App.java) | [AppTest.java](days/03/manual/tests/AppTest.java) |
| 5 | `day05` | [App.java](days/05/manual/src/App.java) | [AppTest.java](days/05/manual/tests/AppTest.java) |

Varje dag har egen `App`, `tests/`, `build.gradle` och Dockerfile.
Körinstruktionerna för Java-dagarna finns här i huvud-README:n.
Modulerna är separata och kan därför använda samma klassnamn.
Gemensamma språkversioner, testberoenden och källkodsmappar finns i rotens `build.gradle`.
Du skriver själv pusselalgoritmerna i `solvePart1` och `solvePart2`.

Från repots rot:

```sh
./gradlew build
./gradlew -q :day01:run --args="--part 1 --input .private/inputs/01.txt"
./gradlew :day01:test

./gradlew -q :day02:run --args="--part 1 --input .private/inputs/02.txt"
./gradlew -q :day02:run --args="--part 2 --input .private/inputs/02.txt"
./gradlew :day02:test

./gradlew :day05:build
./gradlew -q :day05:run --args="--part 1 --input .private/inputs/05.txt"
./gradlew -q :day05:run --args="--part 2 --input .private/inputs/05.txt"
./gradlew :day05:test
```

Installera Java 25 med Homebrew och välj den i terminalsessionen:

```sh
brew install openjdk@25
export JAVA_HOME="$(brew --prefix openjdk@25)/libexec/openjdk.jdk/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
```

Lägg de två `export`-raderna i `~/.zshrc` om Java 25 ska vara standard även i
nya terminalfönster. Ersätt eventuell tidigare inställning av `JAVA_HOME`.
Du behöver inte avinstallera Java 27.

I IntelliJ väljer du **Project Structure → SDKs → Add JDK from disk** om JDK 25
inte redan finns i listan. På en Mac med Apple Silicon och vanlig Homebrew-installation
är sökvägen `/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home`.
Välj sedan JDK 25 som både Project SDK och Gradle JVM och ladda om Gradle-projektet.

[Homebrews installationsinformation](https://formulae.brew.sh/formula/openjdk@25).

`./gradlew build` kompilerar de Java-dagar som ingår i `settings.gradle` och kör
deras tester. Dagens tester finns i `tests/AppTest.java`.
För dag 5 finns två testmallar med `@Disabled`. Fyll i egna testdata och
förväntade svar och ta bort `@Disabled` när respektive test är redo.
IntelliJ-konfigurationen **Dag 05 – tester** kör Gradle-tasken `:day05:test`.

### Docker

Kör kommandona från **repots rot**:

```sh
docker build -f days/01/manual/Dockerfile -t advent-2026-day01 .
docker run --rm -i advent-2026-day01 --part 1 < .private/inputs/01.txt
docker run --rm -i advent-2026-day01 --part 2 < .private/inputs/01.txt

docker build -f days/02/manual/Dockerfile -t advent-2026-day02 .
docker run --rm -i advent-2026-day02 --part 1 < .private/inputs/02.txt
docker run --rm -i advent-2026-day02 --part 2 < .private/inputs/02.txt

docker build -f days/05/manual/Dockerfile -t advent-2026-day05 .
docker run --rm -i advent-2026-day05 --part 1 < .private/inputs/05.txt
docker run --rm -i advent-2026-day05 --part 2 < .private/inputs/05.txt
```

På macOS behöver Docker-klienten en motor, exempelvis Colima eller Docker Desktop.
`docker version` ska visa både Client och Server. Om bara klienten finns, kan du
installera och starta Colima via Homebrew:

```sh
brew install colima docker-buildx
mkdir -p "$HOME/.docker/cli-plugins"
ln -sfn "$(brew --prefix)/lib/docker/cli-plugins/docker-buildx" "$HOME/.docker/cli-plugins/docker-buildx"
colima start --cpu 4 --memory 8
docker version
docker buildx version
```

Minnet anges i GiB; 8 GiB ger utrymme för native-kompileringen. Colima startar en
Linux-VM och kopplar Docker-klienten till den. Stoppa den med `colima stop` när du
är klar. Du behöver inte skapa `/var/run/docker.sock` manuellt.

[Colimas dokumentation](https://github.com/abiosoft/colima#usage) ·
[Buildx via Homebrew](https://formulae.brew.sh/formula/docker-buildx).

**Docker bygger en native-binär
med GraalVM Community 25i6 (Java 25)** och kör den utan JVM. Bygg- och körbilderna
stöder både Apple Silicon (`arm64`) och `amd64`. Native-bygget tar längre tid;
under utveckling använder du vanliga Gradle-körningar och Java-debuggern i IntelliJ.
GraalVM behövs bara inne i Docker och behöver inte installeras lokalt.
Utan `--input` läser Java stdin, tar vald del via `--part 1` eller `--part 2`
och skriver svaret till stdout, enligt sajtens körkontrakt. Docker använder detta
upplägg med `< inputfil`. Lokalt kan du lägga till `--input sökväg` för att öppna
en fil direkt. IntelliJ-körningarna för Java-dagarna använder den möjligheten och behöver
ingen stdin-omdirigering. För en egen `App`-konfiguration: ange till exempel
`--part 2 --input .private/inputs/01.txt`, använd repots rot som working directory
och stäng av **Redirect input**.

[GraalVMs containerbilder](https://www.graalvm.org/docs/getting-started/container-images/).

Källkoden ligger i `src/` och testerna separat i `tests/`, enligt Julstöks analysstruktur.
Ingen `solution.json` behövs. `.private/`, byggartefakter och lokala IDE-inställningar ignoreras
av Git och Docker. Lägg därför alltid riktiga indata i `.private/inputs/`.
Publiceringsflödet skiljer inte en mall från en färdig lösning: pusha dagskoden när den
är redo. AoC-godkännandet styr när den kan analyseras.

Varje Dockerfile kopierar bara sin egen dags `manual/`-mapp och de gemensamma
Gradle-filerna. Flaggan `-Pday=01` (eller aktuell dag) begränsar vilka moduler
Gradle laddar. Övriga dagars kod behövs alltså inte för att bygga dagens image.
Utan flaggan laddar IntelliJ och Gradle alla Java-dagar som anges i `settings.gradle`.

För nästa Java-dag: kopiera en dags `manual/`-struktur, lägg till dagnumret i
`javaDays` i `settings.gradle`, ändra dagsnumret i den nya Dockerfilen och
körkonfigurationerna och börja med tomma lösningsmetoder. Befintliga Dockerfiles
behöver inte ändras. Dagar med andra språk använder sina egna byggverktyg och
ska inte läggas till i `javaDays`.

## TypeScript · dag 4

Dag 4 är ett eget npm-projekt i `days/04/manual/`, med **Node.js 26 och TypeScript**.
Den använder inte Gradle och ska inte läggas till i `javaDays`.
Versionerna för byggberoenden är låsta i `package-lock.json`; ingen global
TypeScript-installation behövs.

1. Spara dina privata indata i `.private/inputs/04.txt` i repots rot.
2. Skriv lösningen i [solution.ts](days/04/manual/src/solution.ts), i `solvePart1`
   och `solvePart2`. Du får raderna som en `string[]`, med blankrader och mellanslag bevarade.
3. Lägg egna testdata och förväntade svar i [solution.test.ts](days/04/manual/tests/solution.test.ts).
   Ta bort `.skip` på respektive test när det är redo. De två testmallarna körs inte ännu.

Från **repots rot**:

```sh
npm --prefix days/04/manual ci
npm --prefix days/04/manual run build
npm --prefix days/04/manual run --silent part1
npm --prefix days/04/manual run --silent part2
npm --prefix days/04/manual test
```

`part1` och `part2` bygger om före varje körning och läser automatiskt
`.private/inputs/04.txt`. Innan du skrivit lösningen avbryter programmet med
`Part 1/2 is not implemented yet.`. Om du kör terminalen från `days/04/manual/`
kan du utelämna `--prefix days/04/manual` i kommandona.

I IntelliJ öppnar du dagens [package.json](days/04/manual/package.json) och kör
`part1`, `part2` eller `test` med körikonen bredvid respektive npm-script.
Det kräver JavaScript/TypeScript-stöd i din IntelliJ-installation. Välj Node.js 26
som interpreter om IDE:n frågar; terminalkommandona fungerar också direkt.

[main.ts](days/04/manual/src/main.ts) hanterar argument, inläsning och utskrift.
Utan `--input` läser den stdin, precis som Java-dagarna. Exempel med stdin:

```sh
npm --prefix days/04/manual run --silent start -- --part 1 < .private/inputs/04.txt
```

`--input` räknas från programmets arbetskatalog. npm kör scripts från dagens
paketmapp, så en explicit filsökväg till privat input blir `../../../.private/inputs/04.txt`.
De färdiga `part1`- och `part2`-kommandona har redan rätt sökväg.
Svaret skrivs till stdout och fel till stderr. Lösningsfunktionerna kan returnera
`number` eller `bigint`; använd `bigint` om du behöver exakt heltalsaritmetik
över `Number.MAX_SAFE_INTEGER`.

### Bygg och kör dag 4 med Docker

Från **repots rot**:

```sh
docker build -f days/04/manual/Dockerfile -t advent-2026-day04 .
docker run --rm -i advent-2026-day04 --part 1 < .private/inputs/04.txt
docker run --rm -i advent-2026-day04 --part 2 < .private/inputs/04.txt
```

Docker bygger TypeScript till JavaScript och kör testerna. Körimagen innehåller
Node.js och den kompilerade lösningen. Upplägget använder bara Nodes inbyggda
funktioner vid körning; TypeScript och Node-typerna behövs enbart vid bygget.
Privata indata skickas in först vid körning.

Källkoden ligger i `src/`, testerna i `tests/` och genererad JavaScript i `dist/`.
`node_modules/` och `dist/` ignoreras av Git och Docker. Analysen läser TypeScript-koden
i `src/`; du behöver ingen `solution.json`. Pusha när lösningen är redo.

[TypeScripts modulinställningar](https://www.typescriptlang.org/tsconfig/module.html) ·
[Nodes testverktyg](https://nodejs.org/api/test.html) ·
[Nodes Dockerbilder](https://github.com/nodejs/docker-node).

## Python · dag 6

Dag 6 använder Python 3.15 och standardbiblioteket, utan externa paket eller Gradle.
En lokal virtuell miljö finns i `days/06/manual/.venv/` och ignoreras av Git och Docker.
Efter en ny kloning skapar du den från repots rot med:

```sh
python3 -m venv days/06/manual/.venv
```

1. Spara privata indata i `.private/inputs/06.txt` i repots rot.
2. Skriv lösningen i [solution.py](days/06/manual/src/solution.py), i `solve_part1`
   och `solve_part2`. Du får raderna som en `list[str]`; blankrader och mellanslag bevaras.
3. Lägg egna testdata och förväntade svar i [test_solution.py](days/06/manual/tests/test_solution.py).
   Ta bort `@unittest.skip(...)` när respektive test är redo. De två testmallarna är tills vidare överhoppade.

I IntelliJ väljer du **Dag 06 – del 1**, **Dag 06 – del 2** eller **Dag 06 – tester**.
Python-pluginen behövs. Körkonfigurationerna använder dagens `.venv/bin/python`;
om IntelliJ frågar efter interpreter, välj den befintliga virtuella miljön på den sökvägen.
Du behöver inte ändra projektets Java-SDK eller lägga till dag 6 i `settings.gradle`.

Från **repots rot**:

```sh
days/06/manual/.venv/bin/python days/06/manual/src/main.py --part 1 --input .private/inputs/06.txt
days/06/manual/.venv/bin/python days/06/manual/src/main.py --part 2 --input .private/inputs/06.txt
days/06/manual/.venv/bin/python -m unittest discover -s days/06/manual/tests -v
```

[main.py](days/06/manual/src/main.py) hanterar argument, inläsning och utskrift.
Utan `--input` läser programmet stdin. Svaret skrivs till stdout och fel till stderr.
Lösningsmetoderna är tomma och ger `Part 1/2 is not implemented yet.` tills du har skrivit dem.

### Bygg och kör dag 6 med Docker

Från **repots rot**:

```sh
docker build -f days/06/manual/Dockerfile -t advent-2026-day06 .
docker run --rm -i advent-2026-day06 --part 1 < .private/inputs/06.txt
docker run --rm -i advent-2026-day06 --part 2 < .private/inputs/06.txt
```

Docker använder den [officiella Python-imagen](https://github.com/docker-library/official-images/blob/master/library/python)
`python:3.15.2-slim-bookworm`, kopierar enbart dag 6 och kör testerna vid bygget.
Privata indata skickas in först vid körning. Docker-motorn måste vara igång.

Källkoden ligger i `src/` och testerna i `tests/`, enligt analysstrukturen.
Ingen `solution.json` behövs. Pusha dagskoden när lösningen är redo.

## Registrera dig i tre steg

Du kan göra hela registreringen i webbläsaren. [Haka på](https://aoc.artofcode.se/kom-igang/) visar samma steg med årsväljare och kopierbar gruppkod.

1. **Gå med på AoC.** Logga in och gå med i ART of Codes [privata lista](https://adventofcode.com/2025/leaderboard/private) med koden `1487429-4647410c`. Hämta också ditt numeriska AoC-ID i [Settings](https://adventofcode.com/2025/settings): siffrorna efter `#` i **Anonymous User #123456**. Du behöver inte välja alternativet eller ändra namn. Samma gruppkod gäller för 2025 och 2026.
2. **Skapa ditt repo från mallen.** På [advent-starter](https://github.com/artofcode-se/advent-starter) väljer du **Use this template → Create a new repository**, ditt personliga GitHub-konto och **Public**. Skapa ett repo per år. Har du redan skapat ditt repo från mallen är detta klart. Behåll `.github/` med de färdigkonfigurerade Actions-flödena.
3. **Fyll i och spara.** Öppna `advent.json` i ditt nya repo på GitHub och klicka på pennan. Fyll i `aoc_user_id`, `display_name` och `year`: 2025 för övning eller 2026 för premiären. Lägg gärna till `bio`, en valfri presentation på högst 160 tecken. Välj **Commit changes** och spara till repots default branch, vanligtvis `main`. Du kan också redigera lokalt, committa och pusha. Workflowet registrerar GitHub-konto och repo automatiskt.

**Klart när ditt namn syns på [förstasidan](https://aoc.artofcode.se/#deltagare).** Det sker inom ungefär en minut efter lyckad registrering. I **Actions → Publicera Advent-lösningar → senaste körningen** ser du om den har tagits emot. Ditt AoC-medlemskap bekräftas vid nästa synk, normalt inom 15 minuter; därefter syns du även på topplistorna. Du behöver ingen färdig lösning. Förstasidan samlar dina årsrepon i samma presentation, med årsmärken och ett filter för anmälningsår.

Vi litar på att du anger ditt eget AoC-ID. GitHub bekräftar repo och ägare; AoC-listan bekräftar medlemskap, inte kontoägarskap. Om AoC-resultaten inte visas, kontrollera ID, år och gruppmedlemskap. Rätta filen och spara igen. Kontakta ART of Code om ett redan anslutet ID är fel.

## Registrerad? Börja koda

Klona ditt nya repo och välj **eget hantverk**, där du skriver lösningen själv utan generativ AI, eller **automatiserat agentsystem**, där du bygger systemet som löser uppgiften. Du kan prova båda spåren i samma repo.

**Målet för agentspåret är ett automatiserat flöde med så lite mänsklig inblandning som möjligt.** Du bygger och konfigurerar systemet i `agent/`. Efter start driver det arbetet: hämta uppgift → skriv kod → testa → rätta fel och testa igen → lämna svar → publicera lösningen i `days/NN/agent/`.

Du får använda AI när du bygger systemet. Att själv styra en chatt som löser dagens pussel är AI-assisterad problemlösning och uppfyller inte i sig agentspårets mål. Börja gärna med ett steg och bygg vidare. Redovisa i README vad som var automatiserat, när du behövde ingripa och vad du vill automatisera härnäst. Försök med mänsklig hjälp är också välkomna.

Skriv lösning, egna tester, Dockerfile och README under `days/01/manual/` eller `days/01/agent/`. Lägg själva koden i `src/`; du behöver ingen extra config-fil. Lämna svaret på AoC och pusha koden. Workflowet registrerar versionen; servern väntar på godkännande för rätt år, dag och del innan den analyserar. Fortsätt förbättra och pusha när du vill. Historiken sparar nya commits; samma commit ger inga dubbletter. Workflowet kan också startas manuellt via **Run workflow**.

[Förstå startrepot, fil för fil](https://aoc.artofcode.se/startrepot/) visar vad varje fil gör och hur pushflödet fungerar.

För testmiljön kan en repository variable `ADVENT_API_URL` peka på test-API:ts `/api/v1/github/push`. Standard är produktion på `https://aoc.artofcode.se/api/v1/github/push`. GitHub Actions behöver `contents: read` och `id-token: write`, vilket redan är angivet i workflowet. Token skapas kortvarigt av GitHub; du ska inte skapa en egen nyckel.

## När är analysen färdig?

1. **Du är registrerad.** `advent.json` innehåller rätt år och ditt numeriska AoC-ID. Repot är publikt på ditt personliga GitHub-konto och ID:t finns i vår AoC-grupp för samma år.
2. **Koden är pushad till `main`** (eller repots default branch). Lägg lösningen i `days/NN/manual/src/` eller `days/NN/agent/src/`, där `NN` är två siffror, exempelvis `01`. Minst en källfil måste innehålla text. Tomma mappar och undervisningsexemplen registreras inte.
3. **Publiceringen har lyckats.** Öppna **Actions → Publicera Advent-lösningar → senaste körningen**. Sammanfattningen visar hur många dagslösningar som registrerades. En grön körning betyder att API:t har tagit emot versionen; analysen kan fortfarande vänta.
4. **Rätt år, dag och del är godkända på AoC.** Vi hämtar resultat högst en gång per kvart. Del 1 kan analyseras även om del 2 återstår. AoC godkänner ditt svar, inte en viss GitHub-commit.
5. **Workern har läst och analyserat koden.** När AoC-godkännandet finns startar analysen via vår kö, där flera lösningar kan behandlas samtidigt. Förbättringar av en redan godkänd uppgift behöver inte vänta på nästa AoC-synk. Resultatet kan sedan dröja upp till en minut i sidans cache. Om GitHubs API-kvot är slut väntar vi tills GitHub tillåter nya anrop och fortsätter automatiskt; du behöver inte pusha igen. När resultatet finns under **Topplistor → Kodrader**, med rätt år, dag, del och spår samt länk till den analyserade versionen, är analysen färdig.

**Ingen `solution.json` behövs för standardstrukturen.** Språket identifieras automatiskt. Båda delarna registreras som standard och väntar var för sig på AoC-godkännande. Om programmet bara stöder en del kan du begränsa det med den valfria konfigurationen nedan.

Lägg egna tester i `tests/`, och dokumentera körning och huvudidé i README. Skriv en Dockerfile så att andra kan prova lösningen. De är en del av vår övning i att dela körbar, begriplig kod, men dagens statiska analys kräver eller kör inte Docker eller testerna. En modellrapport är valfri och behövs endast för att dina AI-modeller ska kunna räknas.

Analysen läser högst 80 textfiler, 100 kB per fil och 1 MB totalt. Koden ska vara UTF-8. Beroenden, byggartefakter, README, rapporter och kända binärfiler räknas inte. Inputfiler, privata kataloger, hemligheter, loggar och symlänkar ska inte finnas i analysområdet; upptäckta sådana filer stoppar analysen. En tom eller felaktig analys blir inte ett resultat med noll kodrader.

### Bara om du behöver en annan struktur

Skapa `solution.json` i dagslösningens mapp **endast om du behöver ändra standardvalen**. Exempel för kod i `code/`, bara del 1 och egen delad kod:

```json
{
  "source_paths": ["code"],
  "parts": [1],
  "shared_paths": ["shared/manual"]
}
```

Alla fält är valfria. Utan filen används `source_paths: ["src"]`, `parts: [1, 2]` och `shared_paths: []`. Källkodsmapparna anges relativt dagens spårmapp, exempelvis `days/01/manual/`. Delade filer eller mappar anges från repots rot och måste ligga under `shared/`. Ange bara egen kod som lösningen faktiskt använder; den räknas med i kodraderna. Sökvägar får inte lämna dagsmappen med `../`. Tester ligger separat under `tests/`. Du ska inte ange programmeringsspråk.


`parts` betyder **vilka delar av dagens AoC-uppgift som koden stöder**:

- `[1]`: bara del 1.
- `[2]`: bara del 2.
- `[1, 2]`: både del 1 och del 2.

Varje del väntar på sitt eget AoC-godkännande. Har bara del 1 godkänts kan den analyseras medan del 2 väntar. `parts` väljer inte källfiler: hela den angivna källkodsmappen räknas för varje del, så samma kodversion får samma kodradsantal på båda listorna. Även om du har separata filer för delarna räknas båda om de ligger i den mapp som analyseras.

Det är en annan sak än `--part 1` eller `--part 2`, som väljer vilken del programmet ska köra när du testar det själv. Workern kör inte programmet. Om koden bara löser del 1 anger du `"parts": [1]`; när den stöder båda kan du ta bort fältet eller hela config-filen om övriga standardval passar.

Äldre filer med `schema_version: 1` och `language` fungerar fortfarande, men språkfältet används inte. Ta bort filen om du använder standardvalen. Vid ändring av en dagslösning, dess konfiguration eller gemensam kod registrerar nästa push en ny version för analys.

## Hitta i repot

```text
agent/                    Ditt eget agentsystem och dess instruktioner
days/01/manual/           Din egen dagslösning
days/01/agent/            Agentens producerade dagslösning
shared/                   Din återanvändbara kod
days/01/agent/run.json     Valfri rapport över verktyg och modeller
runs/                     Dokumentation av rapportformatet
examples/2025/day01/      Två färdiga undervisningsexempel (spoilers)
.private/                 Dina privata indata och lokala loggar; aldrig Git
.github/workflows/        Pushflödet till ART of Codes API
```

Färdiga exempel ligger utanför `days/` och registreras inte som dina egna lösningar. Båda skapades med AI-stöd för undervisning. Hantverksexemplet visar arbetssättet; det är inte en deltagares handskrivna tävlingsinlämning. Agentexemplet visar en producerad dagslösning, inte ett färdigt automatiserat agentsystem.

## Körkontrakt för dina lösningar

Dockerfile beskriver hur språk, beroenden och kod sätts ihop till en körmiljö. Det gör att andra kan klona ditt repo och prova lösningen med Docker, utan att installera ditt språk lokalt. Att själv beskriva miljön, testa den och dokumentera körningen är en del av övningen.

Bygg från repots rot med en Dockerfile per dag och spår:

```sh
docker build -f days/01/manual/Dockerfile -t advent-day01 .
docker run --rm -i advent-day01 --part 1 < .private/inputs/01.txt
```

Programmet läser stdin, skriver svaret på stdout och diagnostik på stderr. Dina privata indata skickas in först vid körning; de ska inte byggas in i imagen. `.dockerignore` utesluter `.private/` från byggkontexten. Publicera egna små testdata som andra kan använda utan tillgång till dina AoC-indata.

Dag-1-exemplens Dockerfiles kör tester under bygget. Startrepots workflow **Verify teaching examples** bygger dessutom båda exempelcontainrarna och kontrollerar CLI:t för båda delarna med egna testdata. Detta workflow gäller exemplen; lägg till motsvarande kontroll för dina egna `days/`-lösningar om du vill ha den i CI.

Vår server gör i dagsläget statisk analys och kör inte deltagarkod eller Dockerfiles. Dockerfile räknas som infrastruktur, separat från lösningens kodrader. Vi mäter eller rangordnar ingen exekveringstid. Docker ger ett gemensamt sätt att starta programmen, men en rättvis prestandajämförelse skulle även behöva samma testdata, hårdvara, resursgränser och upprepade mätningar.

I agentspåret kör dagens container den producerade lösningen. Själva agentsystemet och instruktionerna för att köra det hör hemma i `agent/`; att köra dagslösningen startar inte en AI-modell.

## Gör det lätt att lära av dig

Beskriv installation och versioner, körkommandon, tester, kodens huvudidé och ett förbättringsförslag. För agenten: dela instruktioner, verktyg/modeller, hur den startas och hur man ändrar flödet. Länka till inspiration. Topplistorna länkar till ditt repo så att andra kan förstå, prova och bygga vidare.

## Modeller och topplistor

Låt agenten skriva en valfri `run.json` i agentens dagsmapp, exempelvis `days/01/agent/run.json`. Se [rapportformatet](runs/README.md). Rapportera faktiskt modell-ID från anropets svar, inte bara verktygsnamnet. Modeller märks alltid som självrapporterade. Samma modell räknas en gång per år; nya versioner och språk finns kvar i historiken.

Kodrader jämförs per dag och del. **Alla** visar både hantverk och agent, med en märkt rad per deltagare och spår. Har du lösningar i båda spåren syns båda, med den senaste färdiga analysen för respektive spår. Du kan också filtrera på ett spår. Inlämningstid ger inga poäng.

## Öppet och privat

- Publicera egen kod, tester med egna data, Dockerfiles och agentinstruktioner.
- Publicera aldrig AoC:s uppgiftstext, personliga inputfiler, sessionscookies, modellnycklar eller råa agentloggar.
- `.gitignore` och `.dockerignore` hjälper men tar inte bort filer som redan checkats in.
- Deltagandet är publikt: namn, valfri presentation och repolänk visas efter första registrerade pushen. AoC-medlemskap öppnar för stjärnor och analyser.
- Redovisa modeller och mänskliga ingripanden ärligt. Okända mätvärden ska inte gissas.

[Onboarding och spelregler](https://aoc.artofcode.se/kom-igang/) · [Stöd Eric Wastl och Advent of Code](https://adventofcode.com/2026/support)
