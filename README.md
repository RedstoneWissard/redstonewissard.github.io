# PLAYZONE – Gaming-Portal mit Admin-Login

## Architektur und Funktionsumfang
- Statische öffentliche Website auf GitHub Pages.
- Supabase Auth für E-Mail-/Passwort-Login.
- Nur eine explizit in `public.admin_users` eingetragene UUID darf Spiele verwalten.
- Supabase Postgres mit Row Level Security (RLS): Besucher lesen die Spieleliste; nur der Admin darf Einträge erstellen, ändern oder löschen.
- Supabase Storage für öffentliche Thumbnails; Upload/Änderung/Löschen nur durch den Admin.
- Spielkarten öffnen die eingetragene URL in einem neuen Browser-Tab. Es wird kein iframe verwendet.

## 1. Supabase-Projekt anlegen
1. Lege unter https://supabase.com ein Projekt an.
2. Öffne **Project Settings → API** (oder **API Keys**, je nach Dashboard-Version).
3. Kopiere die **Project URL** und den **anon/public** bzw. **publishable** Key.
4. Öffne `config.js` und trage beide Werte ein.
5. Niemals den `service_role`- oder Secret-Key in `config.js`, GitHub oder sonstigen Browser-Code eintragen.

## 2. Administrator anlegen
1. Öffne Supabase **Authentication → Users**.
2. Erstelle dort deinen persönlichen Benutzer mit deiner E-Mail-Adresse und einem starken, einzigartigen Passwort. Verwende keine öffentliche Registrierungsseite.
3. Kopiere die UUID/ID dieses Benutzers aus der Benutzerliste.
4. Öffne **SQL Editor** und führe `supabase-setup.sql` aus.
5. Ersetze in der letzten INSERT-Anweisung `ADMIN_USER_UUID` durch die echte UUID, entferne die Kommentarzeichen `--` vor der INSERT-Zeile und führe diese Zeile aus:
   `insert into public.admin_users (user_id) values ('DEINE-ECHTE-UUID');`
6. Deaktiviere öffentliche Registrierungen unter **Authentication → Settings / Sign In / User Signups** (Dashboard-Bezeichnung kann variieren). Falls verfügbar, deaktiviere auch anonyme Anmeldungen.
7. Aktiviere E-Mail-Bestätigung und richte einen sicheren Passwort-Wiederherstellungsweg ein.

## 3. GitHub Pages veröffentlichen
1. Erstelle oder öffne dein Repository `DEINBENUTZERNAME.github.io`.
2. Lade `index.html`, `style.css`, `app.js`, `config.js` und `supabase-setup.sql` hoch. `README.md` ist die Anleitung.
3. Unter **Settings → Pages**: Deploy from a branch → `main` → `/(root)` → Save.
4. Warte, bis GitHub Pages die Veröffentlichung abgeschlossen hat.

## 4. Supabase URL-Konfiguration
In Supabase Authentication → URL Configuration:
- Site URL: `https://DEINBENUTZERNAME.github.io`
- Redirect URLs: `https://DEINBENUTZERNAME.github.io/**`
Wenn du eine Projekt-Unterseite statt einer User-Site verwendest, trage die vollständige URL mit Repository-Pfad ein.

## 5. Nutzung
- Besucher sehen die Spielekarten, aber keinen Verwaltungsbereich.
- Du klickst auf **Admin-Login** und meldest dich mit dem angelegten Konto an.
- Im Verwaltungsbereich kannst du Spielname, Beschreibung, URL und Thumbnail hinzufügen, ändern oder löschen.
- Thumbnail: JPG, PNG oder WebP, maximal 5 MB.
- Beim Speichern wird das Bild in den Supabase-Bucket `game-thumbnails` geladen.
- Besucher klicken auf **Spiel starten** und gelangen direkt zur jeweiligen externen Spieleseite.

## Sicherheitsgrenzen
- `config.js` enthält nur Project URL und einen öffentlichen anon/publishable Key. Diese Werte sind keine Geheimnisse; RLS ist die eigentliche Zugriffskontrolle.
- Der `service_role`-/Secret-Key darf niemals im Browser oder Repository liegen.
- RLS-Policies prüfen die UID gegen `admin_users`; ein beliebiger angemeldeter Benutzer erhält dadurch keine Schreibrechte.
- Deaktiviere Sign-ups. Entferne den Admin aus `admin_users`, um Schreibzugriff sofort zu entziehen.
- Verwende ein langes, einzigartiges Passwort und aktiviere MFA/2FA für das Admin-Konto, falls dein Supabase-Plan und Auth-Konfiguration das anbieten.
- Die Thumbnails sind absichtlich öffentlich abrufbar, da sie auf der öffentlichen Landingpage angezeigt werden. Keine privaten Bilder dort hochladen.
- Dies ist kein Schutz für die externen Spieleseiten selbst. Deren eigene Zugriffskontrollen bleiben separat.

## Hinweise / mögliche Anpassungen
- Der Admin-Login erscheint auf der öffentlichen Seite, aber die Verwaltung bleibt durch Auth + Datenbank-RLS geschützt.
- GitHub Pages ist statisches Hosting und führt keinen geheimen Backend-Code aus.
- Ein Spiel wird in einem neuen Tab geöffnet. Manche Websites blockieren Einbettung per iframe; diese Implementierung umgeht das Problem durch direkte Navigation.
