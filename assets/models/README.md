# 3D models

| File | Work | Author | Licence | Where it is used |
| --- | --- | --- | --- | --- |
| `gazelle.glb` | [Gazelle](https://skfb.ly/osDGE) | hendrikReyneke | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | The antelopes on the home page |
| `lion.glb` | [Black-Maned Male Lion - Rigged & Animated](https://sketchfab.com/3d-models/black-maned-male-lion-rigged-animated-2c724cd1629641389f58eaffce7e8a37) | [Animal Animator](https://animalanimator.com) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | The lion on the home page |

These are the original files. `npm run gazelle:build` turns `gazelle.glb` into
`public/models/gazelle.glb`: it shortens and recolours the tail, adds a skeleton
and a gallop, and makes the pictures smaller. `npm run lion:build` turns `lion.glb`
into `public/models/lion.glb`: it keeps only the gallop, with far fewer triangles
and hairs and smaller pictures.

The licences ask us to name the authors and to say what we changed. The site
footer does this, so keep that line.
