# Third-party notices

Coinkeep is © 2026 Silverlight DevTech. All rights reserved. Its own code is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). The components below keep their own licences.

## Fonts (shipped with the app)

The fonts are stored in `src/fonts/` and served from the app itself; nothing is downloaded from a font service at run time. They are the Latin subsets published by the [Fontsource](https://fontsource.org/) project (package version 5.3.1), unmodified.

| File | Family | Weight | Licence | SHA-256 |
| --- | --- | --- | --- | --- |
| `src/fonts/spectral-latin-400-normal.woff2` | Spectral | 400 | SIL Open Font License 1.1 | `cf8daee3b83c1e662196c6e34e444bc41344d54bfeb4fb5351e197de6ce94539` |
| `src/fonts/spectral-latin-600-normal.woff2` | Spectral | 600 | SIL Open Font License 1.1 | `33faca8b5795a0de1af77cbc43a050a3655c4b1e03e04847fdef4d19d2e361d2` |
| `src/fonts/sora-latin-400-normal.woff2` | Sora | 400 | SIL Open Font License 1.1 | `98141d7eaa6e9ee35e0827d279018cd33c3e59c6650541ec7de1c692efd93942` |
| `src/fonts/sora-latin-600-normal.woff2` | Sora | 600 | SIL Open Font License 1.1 | `fa9ab76f30510ad92153c6d6d72d0508884b85e9f0148abdfa963231b2a4845a` |

- **Spectral**: Copyright 2017 The Spectral Project Authors (https://github.com/productiontype/Spectral).
- **Sora**: Copyright 2019 The Sora Project Authors (https://github.com/sora-xor/sora-font).

Both are licensed under the SIL Open Font License, Version 1.1. The full licence text is at https://openfontlicense.org/open-font-license-official-text/. The fonts may be used, bundled and redistributed with software, but may not be sold on their own.

## Libraries

React, React DOM, Vite, vite-plugin-pwa and Vitest are used under their own licences (MIT). They are listed in `package.json` and installed by npm; their licence files ship inside each package.
