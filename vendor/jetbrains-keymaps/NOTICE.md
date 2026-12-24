# JetBrains keymap files

These three files are unmodified copies from
[JetBrains/intellij-community](https://github.com/JetBrains/intellij-community), licensed under the
Apache License 2.0:

| File here | Path in intellij-community |
|---|---|
| `$default.xml` | `platform/platform-resources/src/keymaps/$default.xml` |
| `Mac OS X 10.5+.xml` | `platform/platform-resources/src/keymaps/Mac OS X 10.5+.xml` |
| `ActionsBundle.properties` | `platform/platform-resources-en/src/messages/ActionsBundle.properties` |

Keymaps taken at commit `b2c8cba8d450` (2 November 2026), fetched 24 December 2026.

From the upstream NOTICE.txt:

> This software includes code from IntelliJ IDEA
> Copyright (C) JetBrains s.r.o.
> https://www.jetbrains.com/idea/

The macOS rule used by the deck generator (shortcuts inherited from `$default` swap Ctrl and Cmd;
shortcuts listed in the macOS file are used as written) follows
`platform/platform-impl/src/com/intellij/openapi/keymap/impl/MacOSDefaultKeymap.kt` in the same repository.
