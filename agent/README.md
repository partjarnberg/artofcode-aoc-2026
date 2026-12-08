# Agenten för dag 07–12

En separat Cloudflare Worker startar ett GitHub Actions-jobb kl. **09:00 svensk tid** den 7–12 december 2026. Jobbet använder Claude Agent SDK för att läsa uppgiften, skriva Python, testa, lämna svar och publicera godkända lösningar. Om nästa dag redan har släppts fortsätter jobbet direkt.

Du bygger agentsystemet; efter start driver det arbetet självt. Här finns ingen färdig lösning på dagarnas pussel.

## Så hänger det ihop

1. Workerns cron startar `.github/workflows/agent.yml` på `main`.
2. Actions kontrollerar att din AoC-session tillhör AoC-ID:t i `advent.json`.
3. Agenten väljer första släppta, ännu inte färdigpublicerade dagen mellan 7 och 12. AoC släpper uppgifterna kl. 06:00 svensk tid i december.
4. Claude läser del 1 och din privata indata via avgränsade verktyg. Den skriver kod och egna tester, kör dem i en isolerad Docker-container och rättar vid behov.
5. Verktyget för inlämning kör programmet på din indata och skickar det beräknade svaret till AoC. Först efter godkänd del 1 får agenten läsa del 2.
6. När en del är godkänd och testerna passerar förbereds koden för publicering under `days/NN/agent/`. Även en färdig del 1 kan publiceras om körningen stannar innan del 2 är klar.
7. Jobbet committar och pushar enbart verifierade agentlösningar. Sedan startar det **Publicera Advent-lösningar** (`advent.yml`) uttryckligen, så att Julstök får rätt commit och kan analysera koden efter AoC-godkännandet.

Den sista punkten behövs eftersom en push med Actions `GITHUB_TOKEN` inte automatiskt startar andra push-workflows. En vanlig push från din dator fungerar som tidigare. Agentjobbet har därför både `contents: write` och `actions: write`.

## Filerna

| Fil | Ansvar |
| --- | --- |
| `config.json` | Repo, år, dagintervall, modell och körgränser. |
| `wrangler.jsonc` | Separat Worker, företagskonto, cron och lagring av budget/status. Inga nycklar. |
| `instructions/solve.md` | Instruktionerna till Claude. |
| `src/worker.mjs` | Schemaläggning, verifiering av GitHub-identitet och beständigt tillstånd i ett Durable Object. |
| `src/core.mjs` | Budget, låsning, inlämningsgränser och metadata till `run.json`. |
| `src/run.mjs` | Kör dagarna i ordning och förbereder verifierad kod. |
| `src/aoc.mjs` | Hämtning, kontokontroll och inlämning till AoC. |
| `src/solver.mjs` | Agent SDK och agentens begränsade verktyg. |
| `src/model-proxy.mjs` | Lokal proxy som reserverar budget före varje betalt modellanrop. |
| `src/files.mjs` | Filgränser, Docker-körning och kontroll före publicering. |
| `src/publish.mjs` | Commit, push och start av det vanliga publiceringsworkflowet. |
| `src/state-client.mjs` | Anrop till Workern med GitHub Actions kortlivade OIDC-token. |
| `../.github/workflows/agent.yml` | Miljön som kör agenten och därefter publicerar resultatet. |

Lösningarna använder Python 3.15 och standardbiblioteket. Agenten skriver `src/main.py`, tester och README. Systemet skapar Dockerfile och `run.json` med faktiska modell-ID:n och tokenantal från API-svaren. `human_interventions` är `null`: systemet gissar inte hur mycket mänsklig hjälp som har förekommit. `solution.json` behövs bara när enbart del 1 är färdig; den tas bort när båda delarna är klara.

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

## Installera, kontrollera och deploya

Kör från repots rot med **Node.js 24 eller senare**:

```sh
npm --prefix agent ci --ignore-scripts
npm --prefix agent test
npm --prefix agent run plan
npm --prefix agent run build:worker
```

Testerna använder en lokal mock av modell-API:t och kostar inget hos Anthropic. `plan` visar släppta dagar utan att hämta AoC-material, lösa något eller pusha. Docker måste vara igång om du även kör:

```sh
node agent/test/docker-smoke.mjs
```

Den kontrollen körs alltid på GitHub-runnern, även när `live` är avmarkerad. Den testar containerisolering, egna syntetiska tester, stdin och `--part` utan personlig indata.

För deploy loggar du in i Wrangler med **par.tjarnberg@artofcode.se**. Konfigurationen är låst till företagskontot och deploykommandot kontrollerar kontot före uppladdning:

```sh
cd agent
npx wrangler login
npm run deploy
```

Workern heter **partjarnberg-aoc-2026-agent** och är fristående från Julstöks API och D1-databaser. Den använder ett eget SQLite-baserat Durable Object för små poster om budget, inlämningsförsök och slutförda dagar. `ENABLED` är initialt `false`, så cron gör ingenting innan konfigurationen är klar.

1. Lägg in hemligheterna och Worker-adressen enligt tabellen ovan. GitHub-inställningarna finns på [Actions secrets and variables](https://github.com/partjarnberg/artofcode-aoc-2026/settings/secrets/actions).
2. Öppna **Actions → Lös dag 07–12 med Claude → Run workflow**, välj `main` och lämna `live` avmarkerad. Kontrollerna körs utan modellkostnad.
3. Markera `status` för att även kontrollera OIDC-kopplingen och läsa sparad budget/status. Ingen Claude-körning startas. Nyckelns modellåtkomst kontrolleras med modellmetadata och tokenräkning av en syntetisk testtext; inget svar genereras.
4. För första riktiga körningen markerar du `live`. Då körs alla släppta, återstående dagar i ordning, inklusive 7 och 8 om båda har släppts. `live` har företräde framför `status`.
5. När kopplingen fungerar ändrar du `ENABLED` till `"true"` i `agent/wrangler.jsonc`, committar ändringen och kör `npm run deploy` från `agent/`. Då startar cron kommande körningar.

Cron-uttrycket `0 8 7-12 12 *` använder UTC. Koden begränsar schemat till **2026**. GitHub kan köa körningen, så 09:00 är startbegärans tid, inte en garanti om exakt startsekund. En commit/push deployar inte denna separata Worker automatiskt; använd deploykommandot ovan när dess kod eller konfiguration ändras.

## Budget och omförsök

Budgeten är **högst 5 USD per dagspussel**, sammanlagt för båda delarna och alla omkörningar. Den nollställs inte när Actions startas om. Sex pussel har alltså tillsammans högst 30 USD i budgeterad modellanvändning. GitHub/Cloudflare och eventuell skatt ingår inte i modellbudgeten.

API-anropen använder kontraktsversion `2026-10-21`, samma version som den installerade klienten. SDK:ts experimentella API-funktioner och dynamiska verktygssökning är avstängda; våra åtta verktyg laddas direkt. Proxyn normaliserar även beta-baserad progressvisning till det stabila visningsläget; privata modellsvar skrivs inte till Actions-loggen.

Priskontrollen är skriven för `claude-sonnet-5-5`: 2 USD per miljon indatatoken och 10 USD per miljon utdatatoken, kontrollerat 8 december 2026. Högst 8 192 utdatatoken tillåts per anrop. Premiumfunktioner och serververktyg är blockerade och prompt-cache-skrivningar stängs av.

Före varje anrop reserveras **2,20 USD**, tillräckligt för modellens hela kontextfönster plus maximal utdata enligt de priserna. Efter ett fullständigt svar avräknas den rapporterade användningen. Detta är medvetet försiktigt: en körning kan stanna innan hela femdollarsbudgeten har förbrukats, när resten inte räcker till en ny reservation. Ett uttryckligt HTTP-felsvar från Anthropic släpper reservationen för det anropet, eftersom nekade anrop inte debiteras. Vid nätverksavbrott eller okänd debitering ligger reservationen kvar. Den får inte släppas utan att den faktiska förbrukningen först har kontrollerats hos Anthropic.

SDK:ts `maxBudgetUsd` finns också som skydd, men den beständiga reservationen är den huvudsakliga spärren. Byt inte modell eller prisantaganden enbart i `config.json`; modellkontroll, reservation och beräkning i `src/core.mjs` måste också stämma med leverantörens priser.

Maximalt två inlämningsförsök per del sparas över omkörningar. Samma svar skickas inte igen. AoC:s väntetider respekteras och vid längre cooldown stannar jobbet. Agenten får högst 80 turer och 20 minuter per pussel. Körningar köas; de avbryter inte varandra.

Vid ett stopp: läs jobbets felkod och kör sedan med `status` markerad och `live` avmarkerad. Rätta orsaken innan du startar om. En omkörning återanvänder publicerad agentkod och sparad budget, men inte den föregående runnerns privata arbetsfiler. Om både delarna är godkända och publicerade hoppar jobbet över dagen. Om pushen lyckades men analysstarten misslyckades räcker **Actions → Publicera Advent-lösningar → Run workflow** på `main`.

## Vidareutveckla

Börja med instruktionerna i `instructions/solve.md` och egna syntetiska tester. Flödet är avsiktligt begränsat till Python utan externa paket; fler språk kräver motsvarande container, filregler och testverktyg. En förbättring är att beräkna en verifierbar, snävare kostnadsreservation per anrop så att mer av femdollarsbudgeten kan användas, utan att förlora skyddet över omkörningar.

Referenser: [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview), [Anthropics priser](https://platform.claude.com/docs/en/about-claude/pricing), [GitHub-token och workflow-triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow), [Cloudflare cron i UTC](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
