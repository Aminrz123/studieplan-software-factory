# Opsætning

Krav til værten er Python 3, Node, Git, GitHub CLI, Codex CLI, Ollama og Docker. Docker skal have node:22-alpine til runnerens tests. Hold værktøjerne logget ind på din egen konto. Bootstrap er indtjekket, og de fire importerbare workflows ligger i `n8n/`.

## Konfiguration

| Variabel | Værdi |
|---|---|
| FACTORY_REPO | GitHub owner/repo |
| FACTORY_OWNER | Brugernavn med ret til godkendelse |
| FACTORY_GITHUB_TOKEN | Valgfrit token til runneren. Ellers bruger den gh auth token. Giv Issues og PR Read/Write samt Contents Read. |
| FACTORY_KEY | Lokal delt nøgle på mindst 24 tegn for n8n og runneren |
| FACTORY_RUNNER | http://host.docker.internal:8765 fra Docker |
| FACTORY_OLLAMA | http://host.docker.internal:11434 fra Docker |
| FACTORY_MODEL | llama3.1:8b |
| FACTORY_MODE | manual eller auto |
| FACTORY_BIND | 127.0.0.1 normalt. Brug 0.0.0.0 med lokal firewall, hvis Docker kræver det. |

Runneren formidler n8ns GitHub-kald gennem et afgrænset lokalt API. GitHub-tokenet ligger ikke i n8n. Runnerens Git-push bruger GitHub CLI-login. Sæt Git-forfatter og committer e-mail til kontoens GitHub noreply-adresse, hvis e-mailen skal holdes privat. Giv kun adgang til den lokale n8n-instans til pålidelige brugere, da workflow-koden kan læse miljøet. Gem aldrig tokens i dokumentation, kode eller screenshots.

## Start

1. Start Ollama og tjek modellen med `ollama list`.
2. Sæt FACTORY_REPO, FACTORY_KEY og evt. FACTORY_BIND og start python runner/server.py. Runnerens GitHub-adapter bruges også i manuel tilstand, hvor kodeagenten startes manuelt.
3. Tilføj n8n/compose.factory.yml som override til det eksisterende Compose-projekt. Fabrikken er installeret på ejerens eksisterende n8n på port 5678. Importér de fire workflow-JSON-filer, og udgiv dem efter gennemgang. Sørg for, at kun betroede brugere kan redigere n8n-workflows.
4. Kør `node n8n/build-workflows.js` efter ændring af workflow-kilde eller prompt. Importér de opdaterede JSON-filer efter review.

## Basic A

1. Sæt `FACTORY_MODE=manual` i miljøet, og genskab n8n-containeren med samme Compose-filer som ved installationen. Behold runneren kørende, så n8n kan læse og opdatere GitHub.
2. Opret et GitHub-issue med `Ideas`. Læs n8ns forslag, når issuet får `Ready for approval`. Erstat labelen med `Approved`, hvis du godkender forslaget.
3. Når n8n har sat `Building`, opret en branch `issue-N` fra den nyeste `main` i et rent checkout. Start selv en ny Codex-chat i det checkout.
4. Indsæt den godkendte specifikation og skriv fx: »Implementér denne opgave i `booking/`. Spørg mig, hvis noget er uklart. Kør `node --test booking/*.test.js`. Vis mig ændringen og testresultatet.«
5. Gennemgå ændringen, push branchen, og opret en PR til `main` med `Closes #N`. Track-workflowet sætter `Your QA`. Gennemgå PR'en i GitHub, og merge den, hvis du godkender ændringen. Track-workflowet registrerer derefter `Done`.
6. Gem skærmbilleder af din manuelle start, testresultatet og PR-reviewet i `docs/screenshots/`. Sæt `FACTORY_MODE=auto`, og genskab n8n-containeren med samme Compose-filer, når du går tilbage til Basic B.

## Basic B

Brug `FACTORY_MODE=auto`. Runneren kvitterer straks og afslutter i baggrunden. Vent højst 30 minutter på Codex. Ved `Waiting for you` svarer ejeren på issuet. Ved `Stuck` læser ejeren kommentaren og erstatter labelen med `Approved` for et nyt forsøg. Runnerens rå data og agentlogs ligger lokalt i den ignorerede mappe `.factory/`.

## Sikkerhedsgrænse

Codex kører med read-only-sandkasse, får kilden med i prompten og foreslår komplette filer som JSON. Runneren validerer filnavne og udfører ændringer i booking/. Den kører tests i en Docker-container med skrivebeskyttet mount og uden netværk. Agentprocessen er stadig på værten og Advanced-kravet om en isoleret agentcontainer er derfor ikke opfyldt. Løsningen merger aldrig kode automatisk.

## AI-review i workflow 4

Når workflow 4 har oprettet eller opdateret en pull request og sat opgaven til Your QA, henter det de ændrede filer og opgavens specifikation. Ollama sammenholder ændringerne og acceptkriterierne og skriver en rådgivende kommentar på PR'en. Prompten ligger i [review-prompt.md](../prompts/review-prompt.md). Gennemgå kommentar, diff og testresultater, før du beslutter, om ændringen skal merges.
