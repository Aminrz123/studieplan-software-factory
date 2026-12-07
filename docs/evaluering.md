# Evaluering

## Observerede kørsler 7. december 2026

| Issue | Opgave | Afhængighed | Verificeret resultat |
|---|---|---|---|
| [#1](https://github.com/Aminrz123/studieplan-software-factory/issues/1) | Dagens bookingoversigt | Ingen | Forfinet, godkendt, Stuck og gennemført ved retry. [PR #6](https://github.com/Aminrz123/studieplan-software-factory/pull/6) |
| [#2](https://github.com/Aminrz123/studieplan-software-factory/issues/2) | Opret booking | #1 | Forfinet |
| [#3](https://github.com/Aminrz123/studieplan-software-factory/issues/3) | Dobbeltbooking | #2 | Forfinet |
| [#4](https://github.com/Aminrz123/studieplan-software-factory/issues/4) | Filtrér på rum og dato | #3 | Forfinet |
| [#5](https://github.com/Aminrz123/studieplan-software-factory/issues/5) | Gem lokalt | #4 | Forfinet |

### Forfinelse #1

Første Ollama-forsøg tog ca. 65 sekunder og blev afvist af vores overskriftskontrol. Efter ændring til struktureret JSON og genererede overskrifter tog workflowet ca. 30 sekunder. AI'en overså sorteringskravet i acceptkriterierne og tilføjede rollen administrator. Brug disse observationer i evalueringen. Original issue-tekst er med i kodeagentens input.

### Kodekørsel #1

Første forsøg tog 11,9 sekunder og endte i Stuck, da Windows blokerede skrivning og terminal. Ejeren godkendte en ny kørsel. Codex foreslog derefter afgrænsede filer som struktureret JSON. Runneren byggede ændringen og kørte separat fire Node-tests i Docker uden netværk. Alle fire bestod, og PR #6 blev oprettet efter 54,1 sekunders runnerarbejde. Eksisterende tests blev bevaret. Ejeren mergede PR’en. n8n på 5678 flyttede issue #1 til Done. Se [råt testoutput](resultater/issue-1-retry-node-test.txt).

### Dækning

n8n-workflows er importeret og udgivet på eksisterende lokal n8n port 5678. Runnerens filgrænse og spørgsmålskontrakt er testet lokalt. En hel livekørsel med spørgsmål og efterfølgende ejersvar samt en 30-minutters timeout er endnu ikke observeret. Agenten kører på værten, mens testcontaineren er isoleret. Det fulde Advanced-niveau er derfor ikke dokumenteret.

Se også [skærmbillederne](screenshots/README.md).
