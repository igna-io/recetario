# Third-party notices

Original Recetario code is available under the [MIT license](LICENSE). Third-party components retain their own licenses and copyright notices. A household's recipes, source material, and cooking notes are private application data and are not included in this repository or licensed by its software license.

## Included notices

| Component | Use | License and notice |
| --- | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | Adapted UI component source in `src/components/ui` | MIT; Copyright (c) 2023 shadcn. The complete [upstream notice](licenses/shadcn-ui-MIT.txt) is preserved. |
| [Lucide](https://github.com/lucide-icons/lucide), `lucide-react` 1.49.0 | Interface icons | ISC; Copyright (c) 2026 Lucide Icons and Contributors. The package also includes MIT-licensed icons derived from Feather, Copyright (c) 2013-present Cole Bemis. Both notices and the upstream list of affected icons are preserved in [the package's full license](licenses/lucide-ISC-and-Feather-MIT.txt). |
| [Radix UI](https://github.com/radix-ui/primitives), `radix-ui` 1.6.7 | Accessible interface primitives | MIT; Copyright (c) 2022 WorkOS. See [the package's full license](licenses/radix-ui-MIT.txt). |
| [Class Variance Authority](https://github.com/joe-bell/cva), `class-variance-authority` 0.7.1 | UI variant styling | Apache-2.0; Copyright 2022 Joe Bell. See [the package's full license](licenses/class-variance-authority-Apache-2.0.txt). |
| [Vercel MCP Handler](https://github.com/vercel-labs/mcp-handler), `mcp-handler` 2.1.1 | MCP HTTP transport | Its published package metadata declares Apache-2.0. A complete copy of the [Apache License, Version 2.0](licenses/Apache-2.0.txt) is included. The installed package does not supply a separate `LICENSE` or `NOTICE` file; this project does not invent an upstream notice. |

The shadcn notice was obtained from the [official repository](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md). The Apache text was obtained from the [Apache Software Foundation](https://www.apache.org/licenses/LICENSE-2.0.txt). Lucide, Radix, and Class Variance Authority notices are unchanged copies from the installed versions named above.

## Other dependencies

Additional runtime and development dependencies are recorded in `package.json` and pinned in `package-lock.json`. Their own license files and notices remain part of their npm distributions; Recetario's MIT license does not replace those terms. Preserve applicable dependency notices when redistributing installed packages or compiled bundles, including the licenses of transitive dependencies. Dependency updates may change the applicable notices.

This file highlights copied component source and selected runtime dependencies; it is not an exhaustive inventory of the dependency tree.
