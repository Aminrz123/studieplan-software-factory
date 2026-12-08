# Arkitektur

![Fra idé til review](arkitektur.png)

```mermaid
flowchart LR
  H["Ejer"] -->|"Idé, godkendelse og review"| G["GitHub · issue, labels og PR"]
  N["n8n · fire workflows"] <-->|"Polling og tilstand"| G
  N -->|"Idé og specifikationsprompt"| O["Ollama · Llama 3.1 8B"]
  O -->|"Forslag og åbne spørgsmål"| N
  N <-->|"POST /run · GET /results"| R["Python-runner · én kørsel"]
  R -->|"Godkendt specifikation"| C["Codex CLI"]
  C -->|"Ændringer + status"| R
  R -->|"Push issue-N efter test"| G
```

## Ét issue hele vejen

```mermaid
stateDiagram-v2
  [*] --> Ideas
  Ideas --> Refining
  Refining --> Ready
  Ready --> Refining: kommentar
  Ready --> Approved: ejer markerer
  Approved --> Building: ledig plads
  Building --> Waiting: spørgsmål
  Waiting --> Approved: ejer svarer
  Building --> Stuck: fejl eller timeout
  Stuck --> Approved: ejer prøver igen
  Building --> QA: pull request
  QA --> Approved: ejer sender tilbage
  QA --> Done: merge eller lukning
```

Ready, Waiting og QA står for GitHub-labels `Ready for approval`, `Waiting for you` og `Your QA`.

I Basic A starter ejeren agenten manuelt efter `Building`. I Basic B starter workflowet via runnerens HTTP-interface. Agenten arbejder på en separat branch. Ejerens merge er den afgørende handling på main.

| Workflow | Ansvar |
|---|---|
| 01 · Forfin opgave | Beder Ollama om en testbar specifikation og sender forslaget tilbage til GitHub. |
| 02 · Start opgave | Kontrollerer ejerens godkendelse og afhængigheder. Starter runneren i Basic B. |
| 03 · Følg review | Registrerer PR’en og opdaterer GitHub-status efter review og merge. |
| 04 · Saml runnerresultater | Læser runnerens resultat og sender opgaven videre til review, spørgsmål eller fejlstatus. |

Numrene viser, hvor workflowene hører til i projektet. Under en automatisk kørsel kan 04 oprette PR'en, som 03 derefter følger.
