# BOXGames

Game demos and experiments. Small, playable, mostly-in-the-browser projects, each built with whatever suited it
(three.js, WebGPU, Godot, WebXR). There's no shared engine; every project stands on its own.

<table>
<tr>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/BOXGames/pj-dirt-jumper/"><img src="docs/images/pj-dirt-jumper.jpg" alt="PJ's Dirt Jumper: the Bass God rises over the trail"></a>

**PJ's Dirt Jumper**<br>
Over-the-top arcade slopestyle and pump track. Pump, pop, flip and grab, and the deeper you ride the weirder it
gets: the Bass God, Dad Bluegill's 1950s advice, a rocket-strapped pikeminnow that tows you through hyperspace.
Keyboard, touch or gamepad.<br>
**[Play](https://boxwrench.github.io/BOXGames/pj-dirt-jumper/)** · [Source](pj-dirt-jumper/) · Vite + TypeScript + three.js
</td>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/Droppie/"><img src="docs/images/droppie.jpg" alt="Droppie, a smiling water droplet on a hardwood floor"></a>

**Droppie**<br>
A tiny water droplet to poke at. Tap to hop, drag to stretch and throw. A small lab for real-time soft-body
physics, refraction, touch interaction and procedural audio. Needs a WebGPU browser.<br>
**[Play](https://boxwrench.github.io/Droppie/)** · [Source](https://github.com/boxwrench/Droppie) · WebGPU + three.js
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/squish-crew/"><img src="docs/images/squish-crew.jpg" alt="Squish Crew mascot character turnaround: cap, sunglasses, work shirt and jeans"></a>

**Squish Crew**<br>
A mobile-first soft-body toy built on the Droppie engine: a round union-mascot bean-person in a cartoon boiler
room who grunts, squeals and sweats when you squish him. Needs a WebGPU browser.<br>
**[Play](https://boxwrench.github.io/squish-crew/)** · [Source](https://github.com/boxwrench/squish-crew) · WebGPU + three.js
</td>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/SFPUC-Soccer/"><img src="docs/images/sfpuc-soccer.jpg" alt="SFPUC Soccer title screen: pixel-art stadium with the San Francisco skyline"></a>

**SFPUC Super Soccer**<br>
Pixel-art arcade soccer for the SFPUC: Water, Power, Sewer and Hetch Hetchy face off in a solo tournament or
two-player local co-op and versus. Based on Nicolas Bize's MIT-licensed Godot soccer course.<br>
**[Play](https://boxwrench.github.io/SFPUC-Soccer/)** · [Source](https://github.com/boxwrench/SFPUC-Soccer) · Godot 4 (web + Windows)
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/SnowVR/"><img src="docs/images/snowvr.jpg" alt="SnowVR banner: a snowboarding penguin casting ice and fire"></a>

**SnowVR**<br>
A WebXR snowboarding sandbox: GPU-deformed snow, carving and elemental spells, tuned for 72 fps on Meta Quest 3.
Also rideable on desktop.<br>
**[Play](https://boxwrench.github.io/SnowVR/)** · [Source](https://github.com/boxwrench/SnowVR) · three.js + WebXR
</td>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/landscape-forge/"><img src="docs/images/landscape-forge.jpg" alt="Landscape Forge: a snow-streaked peak rising out of a still fjord"></a>

**Landscape Forge**<br>
Explorable procedural landscapes in one HTML file: eroded mountains, reflective lakes, forests and wind-blown
grass, with Painterly, Cel and Watercolor styles. Fly, walk or take the guided tour, and remix worlds as JSON.<br>
**[Play](https://boxwrench.github.io/landscape-forge/)** · [Source](https://github.com/boxwrench/landscape-forge) · three.js
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://boxwrench.github.io/BOXGames/frontier-block/"><img src="docs/images/frontier-block.jpg" alt="Frontier Block: an orange monster knocks a San Francisco building into its neighbour"></a>

**Frontier Block**<br>
Five escaped AI models, one breakable San Francisco. Topple buildings into each other like dominoes, go on a
rampage, and drop a tower block on Sutro Tower when it walks into town. Keyboard or touch.<br>
**[Play](https://boxwrench.github.io/BOXGames/frontier-block/)** · [Source](frontier-block/) · Vite + TypeScript + three.js
</td>
<td width="50%" valign="top"></td>
</tr>
</table>

## In this repo

| Folder | What it is |
| --- | --- |
| [`snow-crown/`](snow-crown/) | Snow Crown: Roblox snowboarding game in preparation, with a portable Studio and local-worker setup. |
| [`pj-dirt-jumper/`](pj-dirt-jumper/) | PJ's Dirt Jumper: source, design docs, tests. Deployed to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every push to `main` that touches it. |
| [`frontier-block/`](frontier-block/) | Frontier Block: source, design doc, tests. Published by the same workflow. |
| [`archive/noise-floor/`](archive/noise-floor/) | **Archived.** NOISE FLOOR, an early Go + Vulkan (Kaiju Engine) demo starring BX-77 "Boxwrench". Kept for reference; not maintained. |

The other games live in their own repositories (linked above) and host their own pages.
