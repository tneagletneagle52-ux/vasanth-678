# VASANTH APK (build in the cloud, no Android Studio)
1. Create a new GitHub repo, upload ALL files from this folder (keep .github/workflows/build.yml).
2. Open the repo > Actions tab > "Build APK" > wait ~5 min (it runs on push; or click Run workflow).
3. Open the finished run > Artifacts > download VASANTH-apk > unzip > app-debug.apk.
4. Copy to your Android phone, tap it, allow "install unknown apps", install.
Local build instead: npm install && npx cap add android && (add RECORD_AUDIO + MODIFY_AUDIO_SETTINGS permissions to AndroidManifest.xml) && npx cap sync && open android/ in Android Studio > Build APK.
