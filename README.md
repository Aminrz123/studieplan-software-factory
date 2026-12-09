# Software Factory til grupperumsbooking

Skriv en idé i GitHub. n8n forfiner den med lokal Ollama. Når ejeren godkender, bygger Codex ændringen på `issue-N`. Ejeren gennemgår PR'en. Bookingtavlen i `booking/` er fabrikkens første produkt.

## Find rundt

- [Afleveringsrapport (PDF)](docs/afleveringsrapport.pdf)
- [Arkitektur og tilstande](docs/arkitektur.md)
- [Kørsler og testbeviser](docs/evaluering.md)
- [Screenshots](docs/screenshots/README.md)
- [Skabelon](prompts/spec-template.md) og [AI-prompt](prompts/refine-prompt.md)
- [Opsætning](docs/opsaetning.md)

## Kontrollér startsiden

```powershell
node --test booking/*.test.js
python -m http.server 8090 --bind 127.0.0.1 --directory booking
```

Åbn http://127.0.0.1:8090 i browseren.

## Kontrollér fabrikken

```powershell
node --test n8n/check-workflows.js
python runner/check_runner.py
python runner/metrics.py
```

Genstart værtsrunneren efter en Windows-genstart med `./runner/start-local.ps1`, når n8n-containeren er i gang.

## Godkendelsesflow

1. Sæt labelen `Ideas` på et issue, som du selv har oprettet.
2. Læs forfinelsen. Skriv en kommentar for at præcisere idéen eller erstat `Ready for approval` med `Approved`, når indholdet er klar.
3. For en afhængighed bruges en selvstændig linje med fx `Kræver: #1`. Nummeret skal være lukket via en merget PR fra `issue-1` til `main`.
4. Gennemgå PR'en, test selv og vælg merge, lukning eller en ny runde. Ved en ny runde skriver du feedback på issuet og erstatter `Your QA` med `Approved`.
