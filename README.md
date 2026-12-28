<div align="center">

<img src="public/logo.png" width="120" height="120" alt="LunarQuest Emblem" style="border-radius: 26px; box-shadow: 0 10px 30px rgba(0,0,0,0.6);" />

# LunarQuest (Retired / Source-Only)

> **END OF LIFE NOTICE (v3.0.0):** LunarQuest is **officially retired** as of **v3.0.0** (the final official release for Windows, Linux, and macOS).  
> The Lunar Org will ship no further official updates or security patches. **Any future updates, builds, or forks come solely from the community — exercise caution and verify source code, SHA-256 checksums, and signatures before installing third-party builds.**  
> The source code is **source-available only (All Rights Reserved)** for personal viewing and security auditing. Forking, redistribution, commercial use, and **all AI training/scraping** are strictly prohibited.

[![Release](https://img.shields.io/badge/Release-v4.1.1-black?style=flat-square)](https://github.com/The-Lunar-Org/lunarquest/releases/tag/v4.1.1)
[![Status](https://img.shields.io/badge/Status-Retired%20%2F%20EOL-red?style=flat-square)](#)
[![License](https://img.shields.io/badge/License-Source--Only%20(All%20Rights%20Reserved)-red?style=flat-square)](LICENSE)
[![No AI](https://img.shields.io/badge/AI%20Training-Prohibited-red?style=flat-square)](AI_POLICY.md)
[![Forks Welcome](https://img.shields.io/badge/Forks-Welcome-blue?style=flat-square)](CONTRIBUTING.md)
[![Stack](https://img.shields.io/badge/Stack-Tauri%202%20%2B%20Rust%20%2B%20React%2019-white?style=flat-square)](https://tauri.app)

</div>

---

## Downloads (v4.1.1 Release)

Final official installers for **Windows**, **Linux**, and **macOS** are published via GitHub Actions on the [v3.0.0 Release](https://github.com/The-Lunar-Org/lunarquest/releases/tag/v3.0.0).

> **Third-Party & Community Updates Disclaimer:** `v3.0.0` is the final official release from The Lunar Org. Any subsequent releases, forks, or update feeds are maintained independently by third-party community contributors and are **not** reviewed, endorsed, signed, or warranted by The Lunar Org. Install community builds strictly at your own risk after inspecting the source code and verifying checksums.

---

## Fork & Build Your Own Updates

Since upstream no longer ships updates, you are encouraged to fork this repository and build your own releases:

```bash
# 1. Fork on GitHub, then clone your fork
git clone https://github.com/<your-username>/lunarquest.git
cd lunarquest

# 2. Install dependencies
pnpm install

# 3. Run in development
pnpm tauri dev

# 4. Build desktop installers (macOS / Windows / Linux)
pnpm tauri build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to configure your own updater keys and GitHub Actions CI in a fork.

---


> **NO AI TRAINING NOTICE:** This repository is strictly **prohibited** from being used to train, fine-tune, evaluate, or scrape for any AI/ML model (including **Claude**, **Codex**, **GPT**, **Gemini**, **Copilot**, or any other AI system or data marketplace). See [AI_POLICY.md](AI_POLICY.md) and [LICENSE](LICENSE).

---

## Legal & Documentation

- [LICENSE](LICENSE) — Proprietary Source-Available License (All Rights Reserved, No AI)
- [AI_POLICY.md](AI_POLICY.md) — Strict No-AI Training & Scraping Policy
- [TERMS.md](TERMS.md) — End-of-Life & As-Is Terms of Use
- [PRIVACY.md](PRIVACY.md) — Zero-Telemetry Privacy Policy
- [SECURITY.md](SECURITY.md) — End-of-Life Security Policy
- [CONTRIBUTING.md](CONTRIBUTING.md) — Forking & Build Guide
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Community Code of Conduct
