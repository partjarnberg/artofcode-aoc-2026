# Agenten för dag 07–12

En Cloudflare Worker startar ett GitHub Actions-jobb kl. **09:00 svensk tid** den 7–12 december 2026. Jobbet kör Claude Agent SDK, som löser släppta uppgifter, testar, lämnar svar till AoC och publicerar godkänd kod. Nästa släppta dag körs direkt; färdigpublicerade dagar hoppas över.

Worker schemalägger. Actions kör agenten. Claude väljer algoritm och skriver kod. Docker kör lösningarna. AoC avgör om svaren är rätt.

## Vad körs var?

Mappen `agent/` innehåller hela agentlösningen. **All kod i mappen körs inte i Cloudflare.**

| Plats | Ansvar | Kod och instruktioner |
| --- | --- | --- |
| Cloudflare Worker och Durable Object | Startar dagens GitHub-jobb och sparar budget, inlämningsförsök och status mellan körningar. | `worker/src/` och `shared/`. |
| GitHub Actions runner | Hämtar repot, väljer språk, läser instruktionerna, kör Claude Agent SDK och dess verktyg samt publicerar lösningen. Docker på samma runner kör kod och tester. | `runner/src/`. **Här läses `solve.md` och `runner/skills/<språk>/SKILL.md`.** |
| Anthropic | Kör språkmodellen, som tar emot instruktioner och verktygsresultat och väljer nästa steg. | Modellen anropas via API från Actions. Den kör inte själv vår Docker-container eller vårt GitHub-workflow. |

Workerns entrépunkt anges av `main` i `worker/wrangler.json`. Actions-jobbets steg finns i `.github/workflows/agent.yml`. Det är dessa två filer som avgör vad som startas på respektive plats.

## Paket och startpunkter

```text
agent/
├── config.json                 Dagar, språk, modell och budget
├── package.json                Gemensamma kommandon och npm workspaces
├── worker/                     Körs i Cloudflare
│   ├── wrangler.json           Konto, schema och Durable Object
│   ├── src/index.mjs           Entrépunkt för cron och API
│   └── src/agent-state.mjs     Beständig status och startlås
├── runner/                     Körs i GitHub Actions
│   ├── src/run.mjs             Huvudflödet, dag för dag
│   ├── src/solver.mjs          Claude Agent SDK och verktygen
│   ├── src/publish.mjs         Publicering och analysstart
│   ├── instructions/solve.md   Gemensam arbetsinstruktion
│   └── skills/                 Java, Python och Erlang
└── shared/                     Kod som båda paketen använder
    ├── src/rules.mjs           Konfiguration, budget och tillståndsregler
    └── src/github.mjs          Start av GitHub-workflows
```

Varje paket har egna tester och en egen `package.json`. Beroendena går från `worker` och `runner` till `shared`; paketen importerar inte varandras implementation. `shared` innehåller ingen Node- eller Cloudflare-specifik kod. En installation från `agent/` kopplar ihop alla tre, med en gemensam lockfil.

## Börja här om du vill följa koden

1. [`worker/src/index.mjs`](worker/src/index.mjs): `scheduled()` tar emot klockslaget. [`agent-state.mjs`](worker/src/agent-state.mjs) hindrar dubbla startbegäranden och ber GitHub starta jobbet.
2. [`agent.yml`](../.github/workflows/agent.yml): installerar, testar och startar `run.mjs --live`. Secrets finns på GitHub och tilldelas bara de steg som behöver dem.
3. [`run.mjs`](runner/src/run.mjs): `solveReleasedDays()` hittar återstående dagar. För varje dag väljer `solveDay()` språk, läser instruktionerna och startar agenten.
4. [`solver.mjs`](runner/src/solver.mjs): `runSolver()` ger Claude instruktionerna och åtta verktyg. Claude läser del 1, skriver kod, kör tester, rättar och lämnar svar. Efter godkänd del 1 kan den läsa och lösa del 2.
5. Tillbaka i [`run.mjs`](runner/src/run.mjs): `stageApprovedSolution()` kör testerna igen och kontrollerar att programmet fortfarande ger de svar AoC har accepterat. Den förbereder enbart verifierade filer för publicering.
6. [`publish.mjs`](runner/src/publish.mjs): uppdaterar checkouten, kopierar den verifierade lösningen, committar och pushar. Därefter startar den `advent.yml`, som registrerar pushen hos Julstök för analys.

Läs dessa funktioner uppifrån och ned. Budget, filhantering och leverantörsanrop ligger i egna moduler så att huvudflödet går att följa utan deras detaljer.

En push med Actions `GITHUB_TOKEN` startar inte automatiskt andra push-workflows. Därför anropar `startAnalysis()` vårt vanliga publiceringsworkflow uttryckligen. En push från din dator fungerar som tidigare.

## Vad instruerar Claude?

Det är tre delar:

| Källa | Innehåll |
| --- | --- |
| [`runner/instructions/solve.md`](runner/instructions/solve.md) | Det gemensamma arbetsflödet: förstå, implementera, testa, rätta och lämna in båda delarna. |
| `runner/skills/<språk>/SKILL.md` | Språkets filstruktur, CLI, testkonventioner och kodstil. Endast dagens språk läses. |
| Repots [`README.md`](../README.md) | Referens för deltagandet och hur en lösning ska publiceras. |

I GitHub Actions läser [`loadInstructions()`](runner/src/languages.mjs) `solve.md` och den valda språk-skillen och skickar dem tillsammans som systeminstruktion till SDK:t. README följer med i uppdraget. Själva uppgiften och din privata indata hämtas senare genom verktygen.

Skill-filerna använder `SKILL.md`-formatet, men **vår kod väljer och laddar dem uttryckligen**. Vi använder alltså inte Claude Codes automatiska skill-upptäckt eller `Skill`-verktyg. Det gör språkvalet förutsägbart och håller agentens åtkomst till de åtta verktygen nedan. En ny fil i `runner/skills/` blir inte körbar av sig själv; ett nytt språk behöver också en körprofil och tester.

För **dag 9** läser `solveDay()` först `languagesByDay["9"]`, som är `java`. `loadInstructions()` läser därefter `runner/instructions/solve.md` och `runner/skills/java/SKILL.md`. `runSolver()` ger hela instruktionen till Claude **innan första modellanropet**. Samma Java-instruktion gäller för både del 1 och del 2. När dag 10 börjar skapas en ny agentsession med Erlang-skillen. Skillen väljs alltså av vårt schema, inte av modellen under lösningen.

## Varför både Cloudflare och GitHub?

GitHub Actions erbjuder redan schemaläggning. För att bara starta ett skript varje morgon hade ett enda workflow varit enklare: färre tjänster, ingen dispatch-token och ingen separat Worker-deploy.

Här ger Cloudflare oss också beständigt tillstånd: hur mycket varje dag har kostat, vilka svar som redan lämnats och vad som har publicerats. Durable Object gör ändringarna atomiskt, även när en runner startas om. Actions ger oss i sin tur en färdig Linuxmiljö med Docker och Git där agenten kan arbeta.

Uppdelningen är därför ett medvetet val för att öva orkestrering och hålla en budget över flera körningar. Priset är mer integration och felsökning mellan tjänsterna. Workern gör inte att GitHub-jobbet garanterat börjar exakt kl. 09:00; Actions kan fortfarande köa det. Vi kan flytta själva schemat till GitHub senare och behålla Cloudflare enbart för budget och status om det blir lättare att underhålla.

## Välj språk per dag

Ändra `languagesByDay` i [`config.json`](config.json) **innan dagen börjar köras**:

```json
"languagesByDay": {
  "7": "python",
  "8": "python",
  "9": "java",
  "10": "erlang",
  "11": "python",
  "12": "java"
}
```

| Språk och skill | Entrépunkt | Tester | Körmiljö |
| --- | --- | --- | --- |
| [Python](runner/skills/python/SKILL.md) | `src/main.py` | `tests/test_solution.py`, unittest | Python 3.15 |
| [Java](runner/skills/java/SKILL.md) | `src/App.java` | `tests/AppTest.java`, vanliga assertions | Java 25 på GraalVM JVM |
| [Erlang](runner/skills/erlang/SKILL.md) | `src/solution.erl` | `tests/solution_tests.erl`, EUnit | Erlang/OTP 29 |

Alla läser stdin och tar `--part 1` eller `--part 2`. Bara standardbibliotek används. Java kompileras med `javac`; ingen Gradle-konfiguration eller native-image-kompilering behövs för agentspåret.

Samma språkval bestämmer vilken skill som läses, vilka filer agenten får skriva, hur tester och lösningar körs och vilken Dockerfile som publiceras. Kopplingen finns samlad i [`languages.mjs`](runner/src/languages.mjs). `runtimeImages` anger Dockerbilderna.

En push av språkvalet eller skill-filerna räcker för nästa Actions-körning; den kräver ingen Worker-deploy. Byt inte språk mitt i en delvis färdig dag. Omkörningar återanvänder dagens tidigare publicerade agentkod och budget. Redan färdigpublicerade dagar skrivs inte om automatiskt.

## Verktygen agenten kan använda

| Verktyg | Vad det gör |
| --- | --- |
| `read_puzzle` | Hämtar uppgiften. Del 2 blir tillgänglig efter godkänd del 1. |
| `read_input` | Läser privat indata, utan att publicera den. |
| `list_files`, `read_file`, `write_file` | Hanterar dagens källkod, tester och README. |
| `run_tests` | Kör språkets tester i Docker. |
| `run_solution` | Testkör med syntetisk indata. |
| `submit_solution` | Kör testerna, kontrollerar tidigare godkända delar och räknar själv fram svaret från privat indata innan det skickas till AoC. |

Claude får ingen fri terminal eller GitHub-nyckel. [`container.mjs`](runner/src/container.mjs) kör genererad kod utan nätverk eller hemligheter, som en användare utan rootbehörighet, med skrivskyddat filträd och begränsat minne, CPU och körtid.

## Vad hamnar i repot?

Lösningen publiceras under `days/NN/agent/`: `src/`, `tests/`, README, Dockerfile och `run.json`. Agenten skriver koden, testerna och README. Systemet skapar Dockerfile och modellrapporten från API:ets faktiska modell-ID:n och tokenantal. `human_interventions` är `null`; systemet gissar inte hur mycket mänsklig hjälp som förekommit.

Om bara del 1 blir godkänd kan den publiceras med `solution.json` som anger `parts: [1]`. Filen tas bort när båda delarna är klara. Privata arbetsfiler ligger under den ignorerade mappen `.private/agent/` på runnern. Indata, uppgiftstext, svar och modellkonversationer ska inte publiceras.

Filerna kontrolleras före publicering. Om publiceringen misslyckas sparar Actions enbart den verifierade publika koden som artifact i sju dagar.

## Nycklar i ett publikt repo

**Konfigurationen är publik. Hemligheterna är det inte.** Spara aldrig riktiga nycklar i filer, commits, issues eller chattar.

| Namn | Var det sparas | Vad det används till |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | GitHub → Settings → Secrets and variables → Actions → **Secrets** | Betalda anrop till Anthropic. Kräver API-konto med tillgänglig kredit; en Claude-prenumeration är inte samma sak. |
| `AOC_SESSION` | Samma GitHub **Secrets** | Värdet i din egen `session`-cookie från adventofcode.com. Enbart värdet, inte `session=`. Kontrollera att du är inloggad som AoC-ID 1487429. |
| `AGENT_WORKER_URL` | Samma GitHub-sida → **Variables** | `https://partjarnberg-aoc-2026-agent.artofcode-advent.workers.dev` (utan avslutande snedstreck). Ingen hemlighet. |
| `GITHUB_DISPATCH_TOKEN` | Cloudflare → den separata Workern → Settings → Variables and Secrets → **Secret** | Fine-grained GitHub-token med åtkomst till enbart `partjarnberg/artofcode-aoc-2026` och **Actions: Read and write**. Används av cron för att starta workflowet. Ingen Contents-skrivrätt behövs för denna nyckel. |

`GITHUB_TOKEN` skapas automatiskt för Actions-jobbet och behöver inte läggas in manuellt. Det används bara i publiceringssteget. Workern identifierar runnern med OIDC, så ingen extra gemensam API-nyckel behövs för budget/status.

AoC-sessionen och den riktiga Anthropic-nyckeln finns hos Actions-processen. Claude-processen får en tillfällig lokal proxynyckel och avgränsade verktyg. Genererad kod körs utan nätverk och utan credentials i en container med skrivskyddat filsystem, begränsat minne, en CPU och tidsgräns.

**Uppgiftstext och din indata skickas till Anthropic** när agenten använder dem. De sparas inte i Git, Worker-lagringen eller avsiktligt i offentliga Actions-loggar. Därför loggar jobbet bara status och kostnadsmetadata. `.private/`, `.dev.vars*`, `.env*`, beroenden och Wrangler-cache ignoreras av Git. Vid publiceringsfel kan workflowet spara en artifact med enbart den kontrollerade kod som var avsedd att bli publik.

Repoägare och personer med skrivrätt kan ändra ett workflow som använder secrets. Ge därför sådan åtkomst bara till personer du litar på. Agentworkflowet körs endast via `workflow_dispatch` på detta repos `main`, inte på pull requests från andra.

## Kontrollera och starta

En push till `main` som ändrar `agent/` startar [Kontrollera agenten](../.github/workflows/agent-checks.yml). Det workflowet har enbart läsrätt till repot, använder inga API-nycklar och kör tester, Worker-bygge, en lokal startkontroll i Cloudflares körmiljö samt Dockerkontroller för alla tre språk. Det löser inga pussel och deployar ingenting.

Från repots rot, med Node.js 24 eller senare:

```sh
npm --prefix agent ci --ignore-scripts
npm --prefix agent test
npm --prefix agent run plan
npm --prefix agent run check:worker
```

Testerna använder en lokal modellmock och kostar inget hos Anthropic. `plan` visar språkval och släppta dagar. `check:worker` bygger utan deploy och kör den byggda Workern i Miniflare med syntetisk nyckel, lokal lagring och mockat GitHub; inga externa startbegäranden skickas.

Med Docker igång kan du också köra:

```sh
npm --prefix agent run test:docker
```

Kontrollen provar **alla tre språk** med syntetisk testdata: isolering, tester, stdin, båda delarna samt bygge och körning av den exporterade Dockerfilen. Den körs även i GitHub Actions.

Öppna **Actions → Lös dag 07–12 med Claude → Run workflow**, välj `main`:

- Lämna både `live` och `status` avmarkerade för kod- och Dockerkontroller utan externa kontokontroller.
- Markera bara `status` för att även läsa sparad budget/status och kontrollera modellåtkomst. Inga betalda svar genereras.
- Markera `live` för att lösa återstående släppta dagar och publicera koden. `live` har företräde framför `status`.

## Deploya Workern

Workern heter **partjarnberg-aoc-2026-agent** och ligger på **par.tjarnberg@artofcode.se**. Den är fristående från Julstöks API och D1-databaser. Ett eget SQLite-baserat Durable Object sparar budget, försök och slutförda dagar över körningarna.

```sh
cd agent
npx wrangler login
npm run deploy
```

Deploykommandot kontrollerar företagskontot före uppladdning. En commit/push deployar inte denna separata Worker automatiskt; kör kommandot när dess kod eller `worker/wrangler.json` ändras.

`ENABLED` i `worker/wrangler.json` styr om cron får starta jobb. Schemat `0 8 7-12 12 *` använder UTC och betyder kl. 09:00 svensk tid den 7–12 december. Koden begränsar schemat till **2026**. GitHub kan köa jobbet. En startbegäran låser datumet i 15 minuter. När GitHub bekräftar mottagandet markeras datumet som skickat. Ett avbrutet eller nekat anrop kan därför provas igen efter 15 minuter om en ny schematrigger kommer; låset kan inte fastna permanent. Det ordinarie schemat gör ett försök per dag och lägger inte självt till extra omförsök. Vid behov kan du starta workflowet manuellt. GitHub köar körningar, färdigpublicerade dagar hoppas över och samma sparade budget gäller även vid omkörning.

## Budget och omförsök

Budgeten är **högst 5 USD per dagspussel**, sammanlagt för båda delarna och alla omkörningar. Den nollställs inte när Actions startas om. Sex pussel har alltså tillsammans högst 30 USD i budgeterad modellanvändning. GitHub/Cloudflare och eventuell skatt ingår inte i modellbudgeten.

API-anropen använder kontraktsversion `2026-10-21`, samma version som den installerade klienten. SDK:ts experimentella API-funktioner och dynamiska verktygssökning är avstängda; våra åtta verktyg laddas direkt. Proxyn normaliserar även beta-baserad progressvisning till det stabila visningsläget; privata modellsvar skrivs inte till Actions-loggen.

Priskontrollen är skriven för `claude-sonnet-5-5`: 2 USD per miljon indatatoken och 10 USD per miljon utdatatoken, kontrollerat 8 december 2026. Högst 8 192 utdatatoken tillåts per anrop. Premiumfunktioner och serververktyg är blockerade och prompt-cache-skrivningar stängs av.

Före varje anrop reserveras **2,20 USD**, tillräckligt för modellens hela kontextfönster plus maximal utdata enligt de priserna. Efter ett fullständigt svar avräknas den rapporterade användningen. Detta är medvetet försiktigt: en körning kan stanna innan hela femdollarsbudgeten har förbrukats, när resten inte räcker till en ny reservation. Ett uttryckligt HTTP-felsvar från Anthropic släpper reservationen för det anropet, eftersom nekade anrop inte debiteras. Vid nätverksavbrott eller okänd debitering ligger reservationen kvar. Den får inte släppas utan att den faktiska förbrukningen först har kontrollerats hos Anthropic.

SDK:ts `maxBudgetUsd` finns också som skydd, men den beständiga reservationen är den huvudsakliga spärren. Byt inte modell eller prisantaganden enbart i `config.json`; modellkontroll, reservation och beräkning i `shared/src/rules.mjs` måste också stämma med leverantörens priser.

Maximalt två inlämningsförsök per del sparas över omkörningar. Samma svar skickas inte igen. AoC:s väntetider respekteras och vid längre cooldown stannar jobbet. Agenten får högst 80 turer och 20 minuter per pussel. Körningar köas; de avbryter inte varandra.

Vid ett stopp: läs jobbets felkod och kör sedan med `status` markerad och `live` avmarkerad. Rätta orsaken innan du startar om. En omkörning återanvänder publicerad agentkod och sparad budget, men inte den föregående runnerns privata arbetsfiler. Om både delarna är godkända och publicerade hoppar jobbet över dagen. Om pushen lyckades men analysstarten misslyckades räcker **Actions → Publicera Advent-lösningar → Run workflow** på `main`.

## Var finns detaljerna?

| Fil | Ansvar |
| --- | --- |
| [`languages.mjs`](runner/src/languages.mjs) | Språkprofiler, skill-laddning och Dockerfil. |
| [`container.mjs`](runner/src/container.mjs) | Isolerad testning och exekvering. |
| [`aoc.mjs`](runner/src/aoc.mjs) | AoC-kontokontroll, hämtning och inlämning. |
| [`shared/src/rules.mjs`](shared/src/rules.mjs) | Budget, låsning, inlämningsregler och modellrapport. |
| [`model-proxy.mjs`](runner/src/model-proxy.mjs) | Reservation före modellanrop och avräkning efter svaret. |
| [`files.mjs`](runner/src/files.mjs) | Tillåtna filer, privata data och export av verifierad kod. |
| [`identity.mjs`](worker/src/identity.mjs), [`state-client.mjs`](runner/src/state-client.mjs) | GitHub Actions kortlivade identitet mellan runner och Worker. |
| [`github.mjs`](shared/src/github.mjs) | Start av GitHub-workflows. |
| [`process.mjs`](runner/src/process.mjs) | Externa processer med tids- och utmatningsgräns. |

För att justera hur agenten arbetar: börja i `solve.md` eller relevant `SKILL.md`. För att lägga till ett språk: lägg till en skill, en körprofil och en syntetisk fixture för Dockerkontrollen. Huvudflödet behöver inte skrivas om.

Referenser: [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview), [SDK:ts inbyggda skill-laddning](https://code.claude.com/docs/en/agent-sdk/skills), [Anthropics priser](https://platform.claude.com/docs/en/about-claude/pricing), [GitHub-token och workflow-triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow), [Cloudflare cron i UTC](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
