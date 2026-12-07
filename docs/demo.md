# Forklar fabrikken til eksamen

**Rød tråd:** Hvad bad jeg om? Hvad godkendte jeg? Hvad byggede agenten? Hvordan ved jeg, om det virker?

1. Åbn issue #1 med den korte idé. Vis den raffinerede kommentar og forklar, hvorfor acceptkriterierne kan testes.
2. Vis diagrammet og de fire workflows. Skeln mellem Ollama, der forfiner, og Codex, der skriver kode.
3. Vis en godkendelse og forklar, at runneren får et helt bestemt issue og kun arbejder med én kørsel ad gangen.
4. Åbn PR'en og vis testresultater samt ændringerne fra `issue-N`. Forklar hvilke funktioner du også tjekker i browseren.
5. Brug overlap som eksempel. Spørg om en reservation 11:00–12:00 må følge en 10:00–11:00. Vis at rum og dato også er en del af reglen.

Polling er valgt, fordi n8n kører lokalt uden offentligt webhook-endpoint. Forsinkelsen er typisk op til næste interval. GitHub holder den synlige historik. Runneren gemmer jobresultater lokalt til gentagen afhentning.

## Vis Forfin opgave i n8n

Åbn [Forfin opgave](http://localhost:5678/workflow/BookingFactory01) og følg pilene.

1. **Hent åbne GitHub-issues** viser, hvor fabrikkens input kommer fra.
2. **Vælg opgave og læs kommentarer** finder et issue, som skal have en ny forfinelse.
3. **Sæt Refining** viser, at n8n markerer arbejdet på issuet.
4. **Spørg Ollama** viser modellen og prompten. Ollama udfylder syv faste felter.
5. **Formatér de syv felter** gør svaret læsbart som en kommentar.
6. **Skriv forslag på GitHub** lægger kommentaren på issuet.
7. **Sæt Ready for approval** viser, hvor du overtager. Du læser forslaget og vælger, om opgaven skal godkendes.

Du kan sige: »n8n henter idéen fra GitHub, Ollama gør den mere konkret, og n8n skriver forslaget tilbage. Derefter beslutter jeg, om opgaven er klar.«

## Vis resten af fabrikken

| Workflow | Det du kan pege på i n8n |
|---|---|
| [Start opgave](http://localhost:5678/workflow/BookingFactory02) | GitHub-issues → vælg en godkendt opgave → Building. I Basic A starter du selv agenten. I Basic B kalder noden Start runneren automatisk. |
| [Saml runnerresultater](http://localhost:5678/workflow/BookingFactory04) | Hent runnerens svar. Et færdigt resultat giver en PR og Your QA. Spørgsmål og fejl skrives på issuet. |
| [Følg review](http://localhost:5678/workflow/BookingFactory03) | Hent issues og pull requests. Når du har merget, markerer fabrikken issuet som Done. |

**Huskeregel:** En model forfiner idéen. Runneren starter agenten. GitHub viser resultatet. Du bestemmer, hvad der kommer på main.
