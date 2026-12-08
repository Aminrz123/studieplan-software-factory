# Evaluering

## Observerede kørsler 7. december 2026

| Issue | Opgave | Afhængighed | Verificeret resultat |
|---|---|---|---|
| [#1](https://github.com/Aminrz123/studieplan-software-factory/issues/1) | Dagens bookingoversigt | Ingen | Forfinet, godkendt, Stuck og gennemført ved retry. [PR #6](https://github.com/Aminrz123/studieplan-software-factory/pull/6) |
| [#2](https://github.com/Aminrz123/studieplan-software-factory/issues/2) | Opret booking | #1 | Første forsøg bestod. [PR #8](https://github.com/Aminrz123/studieplan-software-factory/pull/8), merget efter review. |
| [#3](https://github.com/Aminrz123/studieplan-software-factory/issues/3) | Dobbeltbooking | #2 | Første forsøg bestod. [PR #9](https://github.com/Aminrz123/studieplan-software-factory/pull/9), merget. |
| [#4](https://github.com/Aminrz123/studieplan-software-factory/issues/4) | Filtrér på rum og dato | #3 | [PR #10](https://github.com/Aminrz123/studieplan-software-factory/pull/10) merget efter review. |
| [#5](https://github.com/Aminrz123/studieplan-software-factory/issues/5) | Gem lokalt | #4 | Første forsøg endte i Stuck efter 81,8 sekunder. |
| [#12](https://github.com/Aminrz123/studieplan-software-factory/issues/12) | Vis antal bookinger | Ingen angivet | Basic A. [PR #13](https://github.com/Aminrz123/studieplan-software-factory/pull/13) merget 8. december, og n8n satte `Done`. |

### Forfinelse #1

Første Ollama-forsøg tog ca. 65 sekunder og blev afvist af vores overskriftskontrol. Efter ændring til struktureret JSON og genererede overskrifter tog workflowet ca. 30 sekunder. AI'en overså sorteringskravet i acceptkriterierne og tilføjede rollen administrator. Original issue-tekst er med i kodeagentens input.

### Kodekørsel #1

Første forsøg tog 11,9 sekunder og endte i Stuck, da Windows blokerede skrivning og terminal. Ejeren godkendte en ny kørsel. Codex foreslog derefter afgrænsede filer som struktureret JSON. Runneren byggede ændringen og kørte separat fire Node-tests i Docker uden netværk. Alle fire bestod, og PR #6 blev oprettet efter 54,1 sekunders runnerarbejde. Eksisterende tests blev bevaret. Ejeren mergede PR’en. n8n på 5678 flyttede issue #1 til Done. Se [råt testoutput](resultater/issue-1-retry-node-test.txt).

### Kodekørsel #2

Runneren gennemførte på 78,7 sekunder med syv af syv beståede tests. Formularen blev også prøvet i browseren med en ugyldig sluttid og dernæst en gyldig booking til Birk. Begge forventede udfald blev observeret. Ejeren godkendte merge. Se [råt testoutput](resultater/issue-2-node-test.txt).

### Kodekørsel #3

Runneren gennemførte på 59,0 sekunder med 11 af 11 beståede tests. Test i browseren bekræftede, at 09.30–10.30 i Birk blev afvist, mens samme rum kunne bookes fra 10.00, umiddelbart efter første aftale. Fejlen bevarede de indtastede værdier. Se [råt testoutput](resultater/issue-3-node-test.txt).

### Kodekørsel #4

Runnerens første kørsel varede 81,5 sekunder og bestod 15 tests på den oprindelige branch. Efter sammenfletning med den aktuelle main skulle filterets synlige rumnavne og testens forventninger opdateres. Derefter bestod alle 18 booking- og workflowtests. Filteret blev afprøvet i browseren med Rum 2 og blev merget efter ejerens review. Se [runnerens oprindelige testoutput](resultater/issue-4-node-test.txt) og [filter i browseren](screenshots/14-bookingtavle-filter-rum-2.jpg).

### Kodekørsel #5

Runneren stoppede første forsøg efter 81,8 sekunder. 20 af 21 tests bestod. Forslaget viste prøvebookinger, når browseren afviste adgang til lageret, mens testen forventede en tom tavle. Runneren publicerede derfor ingen branch eller PR. Se [runnerens testoutput](resultater/issue-5-stuck-node-test.txt).

### Dækning

Fem opgaver har en merget PR (`#1`, `#2`, `#3`, `#4`, `#12`). #5 dokumenterer desuden en stoppet automatisk kørsel. Ved den manuelle kørsel på #12 bestod 16 bookingtests. Valgene Alle rum, Rum 1 og Rum 2 viste 3, 2 og 1 i browseren. Se [bookingtavlen med Rum 2](screenshots/booking-issue-12.png).

En efterfølgende lokal rettelse til #5 gemmer bookinger i browseren. 18 bookingtests og 3 workflowtests bestod, og runnerens Python-check bestod. De 18 bookingtests bestod også i en skrivebeskyttet Docker-container uden netværk. I Chromium blev en ny booking til Rum 2 kl. 15.00 gemt. Tavlen viste fire bookinger både før og efter genindlæsning, inklusive den nye booking. Denne rettelse er kontrolleret lokalt og tæller ikke som en ny automatisk fabrikskørsel.

n8n-workflows er importeret og udgivet på eksisterende lokal n8n port 5678. Runnerens filgrænse og spørgsmålskontrakt er testet lokalt. En hel livekørsel med spørgsmål og efterfølgende ejersvar samt en 30-minutters timeout er endnu ikke observeret. Agenten kører på værten, mens testcontaineren er isoleret. Det fulde Advanced-niveau er derfor ikke dokumenteret.

Se også [skærmbillederne](screenshots/README.md).
