<img src="docs/Icona.png" width="90" align="right" alt="Espresso Lab">

# Espresso Lab

I finally pulled the perfect espresso.

Unfortunately, I have absolutely no idea what I did.

**[Download the Android APK](https://github.com/Ozozuz/EspressoLab/releases/latest/download/EspressoLab.apk)**

Espresso Lab is a tiny Android app for remembering what you did to the beans and deciding what to do to the remaining beans. The interface is in Italian. The coffee can be from anywhere.

<p align="center">
  <img src="docs/Brew-scuro.png" width="31%" alt="Logging an espresso in dark mode">
  <img src="docs/Ricette-chiaro.png" width="31%" alt="Roast recipes and extraction guide in light mode">
  <img src="docs/Bussola.png" width="31%" alt="Taste compass and suggested adjustment">
</p>

## A completely hypothetical example

You put 16 g of dark roast in the basket. Grinder at 19. You get 36 g out in 27 seconds. It tastes like a parking ticket.

Log it as **Amaro**. For a first retry, the app suggests stopping at **24 g**. Same dose, same grind. Let the time change. If you already liked a shot at 30 g with those settings, the app remembers that too.

Incidentally, it has no idea whether 20 is finer or coarser on your grinder. Neither do I. It was very early.

## Four tabs, because I have to use this before coffee

- **Brew** starts with the last shot for that coffee. Change what changed, tap a taste, save. There's a timer if you need it. Drag the target slider to plan the next shot without rewriting the last one. The weight in the cup is optional.
- **History** lets you compare shots and find the one you should have written down. Mark it *Perfetto* and you can load it again.
- **Coffee** keeps each bag's recipe and history separate. A name and roast level will do. Unknown is a perfectly respectable roast level.
- **Tools** has a ratio calculator, roast starting points and a taste compass. Try a different yield or water temperature without changing the diary. You still have to drink it.

## Install

Download the APK above on Android 8 or newer and open it. Allow installation from that source if Android asks. This is a development-signed build. Install updates over the existing app to keep your diary.

The diary, recommendations and tools work offline. Everything lives on your device. Export JSON or CSV from Settings before uninstalling. Imports replace the diary. Backups can include photos and notes in plain text.

## Optional ChatGPT features

On Android you can sign in with an eligible ChatGPT account to read a bag label or ask the Coach about recent shots. No API key or home server required. Usage counts against your plan and may use credits. A roast guessed from a photo is editable for reasons that become obvious under kitchen lighting.

Photo recognition sends the selected image. With your permission the Coach sends coffee details, equipment settings, up to ten recent shots including notes, the best recipe, the latest recommendation and up to five previous exchanges in this chat. Switching tabs or saving the coffee clears the chat. Skip sign-in to keep the whole routine offline.

## Run it locally

With Node.js 22+ you can run the web version directly from the repository. No dependency installation required.

```sh
npm start
```

Open [localhost:4173](http://127.0.0.1:4173). The browser has its own diary. ChatGPT integration lives in the Android app.

To build the APK on Linux, install JDK 17+, zip, Android SDK Platform 35 and Build Tools 35. Set `ANDROID_SDK_ROOT` to your SDK directory and run `./android/build.sh`. The output is `dist/EspressoLab.apk`. Your first build generates its own signing key, so back up your diary before switching between published and self-built APKs.

[DM Sans license](public/dm-sans-license.txt) · [Fraunces license](public/fraunces-license.txt)
