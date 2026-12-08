# Software Factory til grupperumsbooking

[Offentligt GitHub-repo](https://github.com/Aminrz123/studieplan-software-factory)

## 1. Arkitektur og modelvalg

Fabrikken fører en idé fra GitHub Issues til en ændring i en lille bookingapp. n8n styrer forløbet, GitHub viser status og godkendelser, og Codex foreslår kode. I Basic B modtager Python-runneren den godkendte opgave, kører Codex og tester ændringen. Ejeren beslutter, om en pull request skal merges. [Arkitekturdiagram](arkitektur.md)

Ollama kører Llama 3.1 8B lokalt til forfinelse. Modellen kan foreslå afgrænsning og testbare kriterier på dansk. Den lokale model har ingen særskilt betaling pr. kald, men bruger maskinens ressourcer. Codex står for implementeringen og kan læse den eksisterende kode og foreslå ændringer. Adgangen afhænger af den aktive Codex-konto, og kørslerne her har ingen dokumenteret pris pr. opgave. Den første forfinelse udelod et sorteringskrav og introducerede en administratorrolle. Derfor bevares den oprindelige issue-tekst i agentens input og læses af ejeren før godkendelse.

## 2. Specifikationsskabelon

Hver opgave har et mål, et brugerbehov, omfang, afhængigheder, acceptkriterier, test og åbne spørgsmål. En linje som `Kræver: #4` angiver en afhængighed. Fabrikken kontrollerer, at den afhængige opgave er lukket gennem en merget PR til `main`. Kriterierne beskriver noget, man kan observere i produktet. [Skabelon](../prompts/spec-template.md)

## 3. AI-prompt og eksempel

Prompten beder modellen om at bevare ejerens beslutninger, bruge alle felter og lægge tvivl under åbne spørgsmål. Modellen svarer i struktureret JSON, som workflowet omsætter til en læsbar GitHub-kommentar. I #5 foreslog modellen at genindlæse tidligere bookinger, vise prøvedata før første lagring og håndtere ugyldig lagring. Den spurgte også, hvad der skulle ske, når browseren blokerede lageret. Spørgsmålet viste sig at være relevant, da det første kodeforslag fejlede på netop det tilfælde. [Prompt](../prompts/refine-prompt.md) · [Output på issue #5](https://github.com/Aminrz123/studieplan-software-factory/issues/5)

## 4. Implementering

01 forfiner idéen. 02 kontrollerer godkendelse og afhængigheder. I Basic A starter ejeren selv Codex. I Basic B starter 02 Python-runneren, som arbejder i et midlertidigt checkout. 04 samler resultatet og håndterer testfejl, spørgsmål og oprettelse af PR. 03 følger review og sætter afsluttede opgaver til `Done`. Feedback fra ejeren kan sende en opgave tilbage til `Approved`. [Opsætning](opsaetning.md)

## 5. Evaluering

Fem opgaver har mergede PR’er. De dækker oversigt, oprettelse, dobbeltbooking, filtre og antallet af bookinger. Issue #12 er et Basic A-eksempel. Opgave #5 blev desuden stoppet af runneren med 20 af 21 beståede tests og ingen publiceret PR. Første forsøg på #1 stoppede også, men et nyt forsøg blev merget. Medianen var 68,8 sekunder for seks loggede automatiske forsøg. Ved en efterfølgende lokal rettelse til #5 bestod alle 21 booking- og workflowtests. En ny booking blev bevaret efter genindlæsning i Chromium. [Kørsler, PR-links og testoutput](evaluering.md)

Mergede ændringer [PR #6](https://github.com/Aminrz123/studieplan-software-factory/pull/6), [PR #8](https://github.com/Aminrz123/studieplan-software-factory/pull/8), [PR #9](https://github.com/Aminrz123/studieplan-software-factory/pull/9), [PR #10](https://github.com/Aminrz123/studieplan-software-factory/pull/10) og [PR #13](https://github.com/Aminrz123/studieplan-software-factory/pull/13).

## 6. Tilladelser og sikkerhed

Ejeren godkender opgaver og gennemgår ændringerne før merge. Runneren validerer agentens filforslag og begrænser dem til `booking/`. Ændringer i eksisterende testfiler kan flagges, og filer uden for produktmappen afvises. Runneren kører Node-tests i en separat Docker-container med skrivebeskyttet mount og uden netværk. Agenten kører på Windows-værten. Den opsætning giver Basic B med isolerede tests, men er ingen dokumentation for fuld Advanced-isolering af selve kodeagenten. [Runnerens kildekode](../runner/server.py)

## 7. Refleksion og næste skridt

Struktureret output gjorde forfinelserne lettere at validere. Det erstatter ikke ejerens gennemlæsning af kriterierne. Den fejlede kørsel på #5 viste værdien af en selvstændig test før push. Næste tekniske skridt er at flytte kodeagenten til et afgrænset kørselsmiljø uden GitHub-token og efterprøve et helt liveforløb med spørgsmål og ejersvar. Til den mundtlige demo kan #12 bruges til at vise appen, testen, PR’en og ejerens kontrol, og #5 til at forklare, hvordan en fejl bliver stoppet.
