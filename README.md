# Lessico vivo

App Android per allenare il vocabolario attivo in italiano: Raccolta, Allenamento con ripetizione dilazionata (FSRS) e parole Allenate, con promemoria sul telefono.

## Come si ottiene l'APK

1. In *Settings → Secrets and variables → Actions* crea due secret: `KEYSTORE_BASE64` e `KEYSTORE_PASSWORD` (i valori sono nei file della chiave di firma, che **non** vanno caricati qui).
2. Carica i file di questo progetto nel repository.
3. GitHub compila da solo (scheda *Actions*, circa 10 minuti).
4. Scarica `LessicoVivo.apk` dalla pagina *Releases* e installalo sul telefono.

Ogni modifica caricata produce una nuova versione, che si installa sopra la precedente senza perdere le parole.

## Struttura

- `www/index.html`: interfaccia e stile
- `src/app.js`: logica dell'app
- `src/fsrs.js`: algoritmo di ripasso (FSRS-5, passi brevi di 1 ora e 5 ore)
- `src/main.js`: collega i plugin Capacitor (notifiche, file, condivisione)
- `res/`: icone
- `.github/workflows/build.yml`: compilazione e firma
