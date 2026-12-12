# Agenten för dag 07–12

En Cloudflare Worker startar ett GitHub Actions-jobb kl. **08:00 svensk tid** den 7–12 december 2026. Jobbet kör Claude Agent SDK, som löser släppta uppgifter, testar, lämnar svar till AoC och publicerar godkänd kod. Nästa släppta dag körs direkt; färdigpublicerade dagar hoppas över.

## Flödet

```mermaid
flowchart TD
    subgraph CF["Cloudflare"]
        W["Worker · cron kl. 08:00"]
        S[("Durable Object<br/>Budget, försök och status")]
        W --> S
    end

    subgraph GH["GitHub Actions"]
        A["Hämta repo och hitta återstående dagar"]
        I["Välj dagens språk<br/>Läs solve.md och språkets SKILL.md"]
        R["Runner + Claude Agent SDK"]
        M["Lokala MCP-verktyg"]
        D["Docker<br/>Kör kod och tester"]
        V["Verifiera och förbered godkänd kod"]
        P["Commit och push"]
        A --> I --> R
        R <--> M
        M <--> D
        R --> V
        V -->|Ett rättningsförsök om gränserna tillåter| R
        A -->|Kontrollera befintlig kod utan Claude| V
        V -->|Nästa släppta dag| I
        V -->|Körningen avslutad| P
    end

    S -->|Starta workflow| A
    A -.->|Läs status via API| S
    R -.->|Budget och status via API| S
    R <-->|Modellanrop via budgetproxy| C["Claude · Anthropic API"]
    M <--> O["Advent of Code<br/>Uppgifter, privat indata och svar"]
    P -->|Starta publiceringsworkflow| J["Julstök<br/>Registrering och kodanalys"]
```

Cloudflare startar jobbet och lagrar tillstånd mellan körningarna. Actions kör agenten och dess verktyg. Claude väljer nästa steg utifrån instruktioner och verktygsresultat. AoC bekräftar rätt svar innan koden förbereds för publicering.

## Vad körs var?

| Plats | Ansvar | Kod |
| --- | --- | --- |
| Cloudflare | Schema, API, budget, inlämningsförsök och beständig status. | `worker/` |
| GitHub Actions | Språkval, instruktioner, Claude Agent SDK, MCP-verktyg, Docker och publicering. | `runner/` |
| Anthropic | Modellens resonemang, kodförslag och val av verktygsanrop. | Anropas via Claude API. |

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
│   └── skills/                 Python, Java, Erlang, Rust och Zig
└── shared/                     Kod som båda paketen använder
    ├── src/rules.mjs           Konfiguration, budget och tillståndsregler
    └── src/github.mjs          Start av GitHub-workflows
```

Varje paket har egna tester och en egen `package.json`. `worker` och `runner` använder `shared` för gemensamma regler och GitHub-anrop. En installation från `agent/` kopplar ihop alla tre, med en gemensam lockfil.

## Börja här om du vill följa koden

1. [`worker/src/index.mjs`](worker/src/index.mjs): `scheduled()` tar emot klockslaget. [`agent-state.mjs`](worker/src/agent-state.mjs) hindrar dubbla startbegäranden och ber GitHub starta jobbet.
2. [`agent.yml`](../.github/workflows/agent.yml): installerar, testar och startar `run.mjs --live`. Secrets finns på GitHub och tilldelas bara de steg som behöver dem.
3. [`run.mjs`](runner/src/run.mjs): `solveReleasedDays()` hittar återstående dagar. För varje dag väljer `solveDay()` språk, läser instruktionerna och startar agenten.
4. [`solver.mjs`](runner/src/solver.mjs): `runSolver()` ger Claude instruktionerna och åtta verktyg. Claude läser del 1, skriver kod, kör tester, rättar och lämnar svar. Efter godkänd del 1 kan den läsa och lösa del 2.
5. [`verifyWorkspace()`](runner/src/verification.mjs) kör testerna igen och jämför programmets svar med de svar AoC har accepterat. [`runWithFeedback()`](runner/src/feedback.mjs) ger agenten en chans att rätta fel som slutkontrollen upptäcker. `stageApprovedSolution()` förbereder verifierade filer för publicering.
6. [`publish.mjs`](runner/src/publish.mjs): uppdaterar checkouten, kopierar den verifierade lösningen, committar och pushar. Därefter startar den `advent.yml`, som registrerar pushen hos Julstök för analys.

Läs dessa funktioner uppifrån och ned. Budget, filhantering och leverantörsanrop ligger i egna moduler så att huvudflödet går att följa utan deras detaljer.

`startAnalysis()` startar publiceringsworkflowet med `workflow_dispatch`, eftersom en push med Actions `GITHUB_TOKEN` inte utlöser nya push-workflows.

## Vad instruerar Claude?

Det är tre delar:

| Källa | Innehåll |
| --- | --- |
| [`runner/instructions/solve.md`](runner/instructions/solve.md) | Det gemensamma arbetsflödet: förstå, implementera, testa, rätta och lämna in de delar som kräver ett svar. |
| `runner/skills/<språk>/SKILL.md` | Språkets filstruktur, CLI, testkonventioner och kodstil. Endast dagens språk läses. |
| Repots [`README.md`](../README.md) | Referens för deltagandet och hur en lösning ska publiceras. |

Inför varje dag läser [`loadInstructions()`](runner/src/languages.mjs) `solve.md` och den språk-skill som `languagesByDay` anger. [`runSolver()`](runner/src/solver.mjs) skickar deras innehåll som `systemPrompt` före första modellanropet. Instruktionen gäller för båda delarna. Repots README följer med i uppdraget; uppgift och privat indata hämtas genom verktygen.

## Välj språk per dag

Ändra `languagesByDay` i [`config.json`](config.json) **innan dagen börjar köras**:

```json
"languagesByDay": {
  "7": "python",
  "8": "python",
  "9": "java",
  "10": "erlang",
  "11": "rust",
  "12": "zig"
}
```

| Språk och skill | Entrépunkt | Tester | Körmiljö |
| --- | --- | --- | --- |
| [Python](runner/skills/python/SKILL.md) | `src/main.py` | `tests/test_solution.py`, unittest | Python 3.15 |
| [Java](runner/skills/java/SKILL.md) | `src/App.java` | `tests/AppTest.java`, vanliga assertions | Java 25 på GraalVM JVM |
| [Erlang](runner/skills/erlang/SKILL.md) | `src/solution.erl` | `tests/solution_tests.erl`, EUnit | Erlang/OTP 29 |
| [Rust](runner/skills/rust/SKILL.md) | `src/main.rs` | `tests/solution_tests.rs`, rustc --test | Rust 1.100.1, edition 2024 |
| [Zig](runner/skills/zig/SKILL.md) | `src/main.zig` | `tests/solution_tests.zig`, zig test | Zig 0.15.2 |

Alla läser stdin och tar `--part 1` eller `--part 2`. Bara standardbibliotek används. Java kompileras med `javac`; ingen Gradle-konfiguration eller native-image-kompilering behövs för agentspåret.

Samma språkval bestämmer vilken skill som läses, vilka filer agenten får skriva, hur tester och lösningar körs och vilken Dockerfile som publiceras. Kopplingen finns samlad i [`languages.mjs`](runner/src/languages.mjs). `runtimeImages` anger Dockerbilderna. Rust använder [Dockers officiella Rust-image](https://hub.docker.com/_/rust). Zig använder [bare-devcontainers image](https://github.com/bare-devcontainer/images), låst till version och digest.

Rust och Zig kompilerar och kör binärer i en separat tillfällig `/build`-yta i containern. Källkoden är skrivskyddad, `/tmp` tillåter inte körbara filer och nätverk, hemligheter, CPU, minne och körtid är begränsade.

När du lägger till ett språk behövs dess skill, `runtimeImages`, språkprofilen i `languages.mjs`, ett körbart exempel i `runner/test/fixtures.mjs` och namnet för forumrapporter i `worker/src/discussions.mjs`. Kör `npm --prefix agent test` och `npm --prefix agent run test:docker`; det senare verifierar både agentens körmiljö och den Dockerfile som deltagare får.

En push av skill-filerna räcker för nästa Actions-körning. Vid ändring av språkvalet ska även Workern deployas med `npm --prefix agent run deploy`, eftersom forumrapporterna läser samma konfiguration i Cloudflare. Byt inte språk mitt i en delvis färdig dag. Omkörningar återanvänder dagens tidigare publicerade agentkod och budget. Redan färdigpublicerade dagar skrivs inte om automatiskt.

## MCP-verktyg

[`solver.mjs`](runner/src/solver.mjs) registrerar åtta verktyg i SDK:ts lokala MCP-server med `createSdkMcpServer()`. Verktygens implementation körs på Actions-runnern.

| Verktyg | Vad det gör |
| --- | --- |
| `read_puzzle` | Hämtar uppgiften. Del 2 blir tillgänglig efter godkänd del 1. |
| `read_input` | Läser privat indata, utan att publicera den. |
| `list_files`, `read_file`, `write_file` | Hanterar dagens källkod, tester och README. |
| `run_tests` | Kör språkets tester i Docker. |
| `run_solution` | Testkör med syntetisk indata. |
| `submit_solution` | Kör testerna, kontrollerar tidigare godkända delar och räknar själv fram svaret från privat indata innan det skickas till AoC. |

[`container.mjs`](runner/src/container.mjs) kör genererad kod utan nätverk eller hemligheter, som en användare utan rootbehörighet, med skrivskyddat filträd och begränsat minne, CPU och körtid.

## Från verktygsanrop till AoC-svar

Cloudflare startar Actions-jobbet och sparar budget, inlämningsförsök och status i ett Durable Object. Runnern identifierar sig mot Workern med GitHub OIDC. Claude väljer verktyg och argument; SDK:n kör verktyget på runnern och ger modellen resultatet. Diagrammet följer starten, arbetet med del 1 och publiceringen när dagen är klar.

```mermaid
sequenceDiagram
    participant F as Cloudflare Worker + lagring
    participant R as GitHub Actions / runner
    participant C as Claude
    participant D as Docker
    participant A as Advent of Code

    F->>F: Cron kl. 08:00 svensk tid, lås dagens start
    F->>R: Starta workflow via GitHub API
    R->>F: POST /state med OIDC: status och dagslås
    F-->>R: Sparad budget och tidigare resultat
    R->>R: Läs solve.md och dagens språk-skill
    Note over F,R: Budget reserveras före varje modellanrop.<br/>Förbrukningen sparas efter svaret.
    R->>C: Uppdrag, instruktioner och MCP-verktyg

    C->>R: read_puzzle(part: 1)
    R->>A: GET dagens uppgift
    A-->>R: HTML
    R-->>C: Uppgiften som Markdown

    loop Implementera, testa och rätta
        C->>R: write_file(sökväg, kod)
        R-->>C: Filen sparad
        C->>R: write_file(sökväg, tester)
        R-->>C: Filen sparad
        C->>R: run_tests()
        R->>D: Kör språkets testkommando
        D-->>R: Utdata, fel och exitkod
        R-->>C: Testresultat
    end

    C->>R: submit_solution(part: 1)
    R->>D: Kör testerna
    D-->>R: Resultat
    alt Testerna godkänns
        R->>A: GET privat indata, om den inte redan är hämtad
        A-->>R: Indata
        R->>D: Verifiera och kör koden med privat indata via stdin
        D-->>R: Beräknat svar
        R->>F: Registrera inlämningsförsök
        F-->>R: Försöket tillåts
        R->>A: POST formulär med level och answer
        A-->>R: HTML med inlämningsresultat
        opt AoC godkänner svaret
            R->>F: Spara godkänd del
            F-->>R: Status sparad
        end
        R-->>C: Godkänt, fel eller väntetid
    else Testerna misslyckas
        R-->>C: Testfel att rätta
    end

    R->>A: Läs dagens status efter godkänd del 1
    alt Del 2 har ett svarsfält
        R-->>C: Lös och testa del 2
    else AoC bekräftar finalen med ett enda svar
        R-->>C: Dokumentera enbart del 1
    else Oklart om dagen är klar
        R-->>C: Stoppa utan ny inlämning
    end
    opt Dagen är klar
        R->>R: Testa och jämför med registrerade svar
        opt Rättningsbart fel och utrymme kvar
            R-->>C: Beskriv felet
            C->>R: Rätta i samma arbetsmapp
            R->>R: Kör slutkontrollen igen
        end
        R->>R: Förbered verifierad kod för publicering
        Note over R: Nästa släppta dag körs före publiceringen.
        R->>R: Pusha verifierad kod och starta analys
        R->>F: Spara publicerad commit
        F-->>R: Dagen markerad som färdig
    end
```

`write_file` sparar källkod och tester i dagens arbetsmapp under `.private/agent/`. [`testSolution()`](runner/src/container.mjs) returnerar `stdout`, `stderr`, exitkod och `passed` från Docker. Claude får återkopplingen genom verktygsresultatet och kan skriva om filerna innan nästa test.

[`submitSolution()`](runner/src/solver.mjs) tar bara emot vilken del som ska lämnas in. Runnern testar koden, kontrollerar att tidigare godkända delar fortfarande fungerar och beräknar svaret med privat indata. Efter AoC-godkännande verifieras filerna på nytt och förbereds för publicering under `days/NN/agent/`.

### När finalen har ett enda svar

Efter del 1 läser `read_puzzle(part=2)` av AoC-sidan. En vanlig del 2 har en uppgift och ett svarsfält. I finalen kan AoC i stället visa att båda stjärnorna är klara med ett enda registrerat svar. Då får Claude status `complete_without_second_answer`. Agenten avslutar med tester och README för del 1. Runnern jämför svaret med AoC och sparar den sista stjärnan separat som `finalStar`. Därefter fortsätter jobbet till nästa släppta dag om det finns en.

Om svarsfältet saknas utan att AoC bekräftar resultatet läser verktyget om sidan en gång. Är läget fortfarande oklart stannar jobbet med `aoc_completion_uncertain`. Agenten skickar aldrig in del 1 igen som ersättning för en andra beräkning.

### Om slutkontrollen hittar ett fel

När Claude avslutar arbetet kan runnern ge en kort felbeskrivning och låta agenten göra **ett extra rättningsförsök** i samma arbetsmapp. Det gäller till exempel trasiga tester, en saknad fil eller en vanlig del 2 som agenten har lämnat ofärdig. Därefter körs slutkontrollen igen. Båda försöken delar på tid, modellturer, budget och inlämningsgränser. Oklar AoC-status, okänd debitering och fel i externa tjänster startar ingen automatisk omkörning.

### Inlämningen använder AoC:s webbformulär

[`aoc.mjs`](runner/src/aoc.mjs) skickar ett vanligt formuläranrop till samma endpoint som webbplatsens svarsfält använder:

```http
POST https://adventofcode.com/2026/day/{day}/answer
Content-Type: application/x-www-form-urlencoded
Cookie: session=<AOC_SESSION>

level=1&answer=<programmets svar>
```

Adressen och fältnamnen är angivna i koden. Uppgiftens HTML omvandlas till Markdown, och HTML-svaret efter inlämningen tolkas som godkänt, fel eller väntetid. Ett okänt svar stoppar körningen. Integrationen behöver därför följa eventuella ändringar i AoC:s formulär och svarstexter. AoC tar emot det beräknade svaret; källkoden publiceras på GitHub.

## Vad hamnar i repot?

Lösningen publiceras under `days/NN/agent/`: `src/`, `tests/`, README, Dockerfile och `run.json`. Agenten skriver koden, testerna och README. Systemet skapar Dockerfile och modellrapporten från API:ets faktiska modell-ID:n och tokenantal. `human_interventions` är `null`; systemet gissar inte hur mycket mänsklig hjälp som förekommit.

Om bara del 1 blir godkänd kan den publiceras med `solution.json` som anger `parts: [1]`. Filen tas bort när koden löser två delar. För finalen med en enda beräkning ligger den kvar även när båda stjärnorna är klara. Privata arbetsfiler ligger under den ignorerade mappen `.private/agent/` på runnern. Indata, uppgiftstext, svar och modellkonversationer ska inte publiceras.

Filerna kontrolleras före publicering. Om publiceringen misslyckas sparar Actions enbart den verifierade publika koden som artifact i sju dagar.

## Rapportera i Agentspåret

Efter publiceringen ber GitHub Actions agent-Workern att skapa ett inlägg i [Agentspåret](https://github.com/artofcode-se/advent-starter/discussions/categories/agentsp%C3%A5ret), med **partjarnberg** som avsändare. Inlägget anger dag och språk samt länkar till den publicerade kodversionen. AoC måste ha bekräftat dagen och koden måste vara pushad. Ingen uppgiftstext, indata eller svar ingår i inlägget.

`worker/src/discussions.mjs` skapar texten och anropar GitHubs Discussions-API. Forumrapporteringen börjar på dag 7, enligt `discussions.firstDay` i `config.json`. Durable Object sparar trådens URL separat från budgeten. En förbättrad lösning eller omkörning ger ingen ny tråd för samma dag.

Om rapporteringen misslyckas: välj **Actions → Lös dag 07–12 med Claude → Run workflow**, markera enbart **notify**. Det återförsöker forumrapporteringen utan Claude-anrop eller nya AoC-inlämningar. Lösningen och dess godkännanden finns kvar även om forumet är otillgängligt.

Vid ett avbrutet anrop som kan ha skapat tråden letar nästa försök upp den via en dold markör och rätt avsändare. Om det fortfarande är oklart skapas ingen ytterligare tråd. Felkoden `discussion_creation_uncertain` kräver kontroll i forumet innan statusen för `discussion:2026:N` får återställas till `pending` i Durable Object. Behåll eventuell befintlig tråd; ändra inte `day:N` eller budgeten.

### Aktivera rapporteringen

1. Skapa själv en fine-grained GitHub-token som **partjarnberg**. Välj resource owner **artofcode-se**, enbart **advent-starter**, och repository permission **Discussions: Read and write**. Godkänn organisationens eventuella tokenförfrågan.
2. Spara token som **Secret** `GITHUB_DISCUSSIONS_TOKEN` på Workern **partjarnberg-aoc-2026-agent** i ART of Codes Cloudflare-konto. Värdet ska aldrig in i Git eller Actions-loggar.
3. Sätt `DISCUSSIONS_ENABLED` till `"true"` i `worker/wrangler.json`, kör kontrollerna och `npm --prefix agent run deploy` från repots rot.
4. Kör **notify** enligt ovan. Länken till skapad tråd visas i Actions-loggen.

Julstök-botens allmänna pusselmeddelanden konfigureras separat i tjänsterepot `artofcode-se/artofcode-advent`.

## Nycklar i ett publikt repo

Konfigurationen ligger i repot. API-nycklar och AoC-session sparas som secrets hos GitHub respektive Cloudflare enligt tabellen.

| Namn | Var det sparas | Vad det används till |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | GitHub → Settings → Secrets and variables → Actions → **Secrets** | Betalda anrop till Anthropic. Kräver API-konto med tillgänglig kredit; en Claude-prenumeration är inte samma sak. |
| `AOC_SESSION` | Samma GitHub **Secrets** | Värdet i din egen `session`-cookie från adventofcode.com. Enbart värdet, inte `session=`. Kontrollera att du är inloggad som AoC-ID 1487429. |
| `AGENT_WORKER_URL` | Samma GitHub-sida → **Variables** | `https://partjarnberg-aoc-2026-agent.artofcode-advent.workers.dev` (utan avslutande snedstreck). Ingen hemlighet. |
| `GITHUB_DISPATCH_TOKEN` | Cloudflare → den separata Workern → Settings → Variables and Secrets → **Secret** | Fine-grained GitHub-token med åtkomst till enbart `partjarnberg/artofcode-aoc-2026` och **Actions: Read and write**. Används av cron för att starta workflowet. Ingen Contents-skrivrätt behövs för denna nyckel. |

`GITHUB_DISCUSSIONS_TOKEN` ligger enbart i agent-Workern enligt instruktionen ovan. Det inbyggda Actions-tokenet kan inte skriva i ett annat repo.

`GITHUB_TOKEN` skapas automatiskt för Actions-jobbet och behöver inte läggas in manuellt. Det används bara i publiceringssteget. Workern identifierar runnern med OIDC, så ingen extra gemensam API-nyckel behövs för budget/status.

AoC-sessionen och den riktiga Anthropic-nyckeln finns hos Actions-processen. Claude-processen får en tillfällig lokal proxynyckel och avgränsade verktyg. Genererad kod körs utan nätverk och utan credentials i en container med skrivskyddat filsystem, begränsat minne, en CPU och tidsgräns.

**Uppgiftstext och din indata skickas till Anthropic** när agenten använder dem. De sparas inte i Git, Worker-lagringen eller avsiktligt i offentliga Actions-loggar. Därför loggar jobbet bara status och kostnadsmetadata. `.private/`, `.dev.vars*`, `.env*`, beroenden och Wrangler-cache ignoreras av Git. Vid publiceringsfel kan workflowet spara en artifact med enbart den kontrollerade kod som var avsedd att bli publik.

Repoägare och personer med skrivrätt kan ändra ett workflow som använder secrets. Ge därför sådan åtkomst bara till personer du litar på. Agentworkflowet körs endast via `workflow_dispatch` på detta repos `main`, inte på pull requests från andra.

## Kontrollera och starta

En push till `main` som ändrar `agent/` startar [Kontrollera agenten](../.github/workflows/agent-checks.yml). Det workflowet har enbart läsrätt till repot, använder inga API-nycklar och kör tester, Worker-bygge, en lokal startkontroll i Cloudflares körmiljö samt Dockerkontroller för alla fem språk. Det löser inga pussel och deployar ingenting.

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

- Lämna `live`, `status` och `notify` avmarkerade för kod- och Dockerkontroller utan externa kontokontroller.
- Markera bara `status` för att även läsa sparad budget/status och kontrollera modellåtkomst. Inga betalda svar genereras.
- Markera bara `verify` för att slutföra publiceringen av sparad kod. Jobbet testar koden i Docker och jämför svaren med AoC. Det kan starta analysen och publicera en saknad forumrapport. Det kör ingen modell och skickar inga svar till AoC.
- Markera `live` och låt `improve_day` stå på `none` för att lösa återstående släppta dagar och publicera koden. `live` har företräde framför `status`.
- För att förbättra en färdig lösning: markera `live` och välj dagen i `improve_day`. Då körs **bara den dagen**, med den publicerade koden, aktuella instruktioner och dagens återstående budget. Dagen måste redan vara godkänd och publicerad. Agenten verifierar svaren mot AoC:s tidigare godkännanden utan nya svarsinlämningar. Koden publiceras först när agenten har avslutat arbetet, testerna är gröna och alla registrerade svar stämmer. Ett avbrutet förbättringsförsök ersätter inte den publicerade lösningen. Ingen ny forumtråd skapas.

## Deploya Workern

Workern heter **partjarnberg-aoc-2026-agent** och ligger på **par.tjarnberg@artofcode.se**. Den är fristående från Julstöks API och D1-databaser. Ett eget SQLite-baserat Durable Object sparar budget, försök och slutförda dagar över körningarna.

```sh
cd agent
npx wrangler login
npm run deploy
```

Deploykommandot kontrollerar företagskontot före uppladdning. En commit/push deployar inte denna separata Worker automatiskt; kör kommandot när dess kod eller `worker/wrangler.json` ändras.

`ENABLED` i `worker/wrangler.json` styr om cron får starta jobb. Schemat `0 7 7-12 12 *` använder UTC och betyder kl. 08:00 svensk tid den 7–12 december. Koden begränsar schemat till **2026**. GitHub kan köa jobbet. En startbegäran låser datumet i 15 minuter. När GitHub bekräftar mottagandet markeras datumet som skickat. Ett avbrutet eller nekat anrop kan därför provas igen efter 15 minuter om en ny schematrigger kommer; låset kan inte fastna permanent. Det ordinarie schemat gör ett försök per dag och lägger inte självt till extra omförsök. Vid behov kan du starta workflowet manuellt. GitHub köar körningar, färdigpublicerade dagar hoppas över och samma sparade budget gäller även vid omkörning.

## Budget och omförsök

Budgeten är **högst 5 USD per dagspussel**, sammanlagt för båda delarna och alla omkörningar. Den nollställs inte när Actions startas om. Sex pussel har alltså tillsammans högst 30 USD i budgeterad modellanvändning. GitHub/Cloudflare och eventuell skatt ingår inte i modellbudgeten.

API-anropen använder kontraktsversion `2026-10-21`, samma version som den installerade klienten. SDK:ts experimentella API-funktioner och dynamiska verktygssökning är avstängda; våra åtta verktyg laddas direkt. Proxyn normaliserar även beta-baserad progressvisning till det stabila visningsläget; privata modellsvar skrivs inte till Actions-loggen.

Priskontrollen är skriven för `claude-sonnet-5-5`: 2 USD per miljon indatatoken och 10 USD per miljon utdatatoken, kontrollerat 8 december 2026. Högst 8 192 utdatatoken tillåts per anrop. Premiumfunktioner och serververktyg är blockerade och prompt-cache-skrivningar stängs av.

Före varje anrop reserveras **2,20 USD**, tillräckligt för modellens hela kontextfönster plus maximal utdata enligt de priserna. Efter ett fullständigt svar avräknas den rapporterade användningen. Detta är medvetet försiktigt: en körning kan stanna innan hela femdollarsbudgeten har förbrukats, när resten inte räcker till en ny reservation. Ett uttryckligt HTTP-felsvar från Anthropic släpper reservationen för det anropet, eftersom nekade anrop inte debiteras. Vid nätverksavbrott eller okänd debitering ligger reservationen kvar. Den får inte släppas utan att den faktiska förbrukningen först har kontrollerats hos Anthropic.

SDK:ts `maxBudgetUsd` finns också som skydd, men den beständiga reservationen är den huvudsakliga spärren. Byt inte modell eller prisantaganden enbart i `config.json`; modellkontroll, reservation och beräkning i `shared/src/rules.mjs` måste också stämma med leverantörens priser.

Maximalt två inlämningsförsök per del sparas över omkörningar. Samma svar skickas inte igen. AoC:s väntetider respekteras och vid längre cooldown stannar jobbet. Agenten får högst 80 turer och 20 minuter per pussel. Körningar köas; de avbryter inte varandra.

Vid ett stopp: läs jobbets felkod och kör sedan med `status` markerad och `live` avmarkerad. Rätta orsaken innan du startar om. En omkörning återanvänder publicerad agentkod och sparad budget, men inte den föregående runnerns privata arbetsfiler. Om dagen är godkänd och publicerad hoppar jobbet över dagen. Om pushen lyckades men analysstarten misslyckades räcker **Actions → Publicera Advent-lösningar → Run workflow** på `main`.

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

Referenser: [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview), [MCP-verktyg i Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/custom-tools), [Anthropics priser](https://platform.claude.com/docs/en/about-claude/pricing), [GitHub-token och workflow-triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow), [Cloudflare cron i UTC](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
