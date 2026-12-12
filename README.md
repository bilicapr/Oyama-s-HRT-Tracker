# HRT Recorder Web

**HRT Recorder Web** — A privacy-focused, web-based tool for simulating and tracking estradiol and selected antiandrogen levels during Hormone Replacement Therapy (HRT).

**HRT Recorder Web**（HRT 网页记录工具）——一个注重隐私的网页工具，用于在激素替代疗法（HRT）期间模拟和追踪雌二醇及部分抗雄药物的水平。

---

## Algorithm & Core Logic 算法逻辑

The pharmacokinetic algorithms, mathematical models, and parameters used in this simulation are derived directly from the **[HRT-Recorder-PKcomponent-Test](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test)** repository.

本模拟中使用的药代动力学算法、数学模型与相关参数，直接来源于 **[HRT-Recorder-PKcomponent-Test](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test)** 仓库。

We strictly adhere to the `PKcore.swift` and `PKparameter.swift` logic provided by **@LaoZhong-Mihari**, ensuring that the web simulation matches the accuracy of the original native implementation (including 3-compartment models, two-part depot kinetics, and specific sublingual absorption tiers).

我们严格遵循 **@LaoZhong-Mihari** 提供的 `PKcore.swift` 与 `PKparameter.swift` 中的逻辑，确保网页端模拟与原生实现在精度上保持一致（包括三室模型、双相肌注库房动力学以及特定的舌下吸收分层等）。

### Antiandrogen model 抗雄药物模型

Oral **cyproterone acetate (CPA)**, **spironolactone**, and **bicalutamide** use a simple one-compartment oral model (first-order absorption and elimination, fixed bioavailability and apparent volume of distribution). These curves are trend estimates for tracking, not measured blood levels or dosing advice.

口服 **醋酸环丙孕酮（CPA）**、**螺内酯** 与 **比卡鲁胺** 采用简化的一室口服模型（一级吸收/消除，固定生物利用度与表观分布容积）。曲线仅用于趋势估算，不能替代血检，也不构成用药建议。

- **CPA**: terminal t½ ≈ 40.8 h, F ≈ 0.7, Vd ≈ 14 L/kg.
- **Spironolactone**: active-moiety t½ ≈ 16.5 h, F ≈ 0.85, Vd ≈ 6 L/kg.
- **Bicalutamide**: terminal t½ ≈ 5.8 days, F ≈ 0.9, Vd ≈ 0.6 L/kg.

Parameters are based on public labels and PK databases: [DrugBank CPA (DB04839)](https://go.drugbank.com/drugs/DB04839), [spironolactone (DB00421)](https://go.drugbank.com/drugs/DB00421), [bicalutamide (DB01128)](https://go.drugbank.com/drugs/DB01128), [DailyMed labels](https://dailymed.nlm.nih.gov/dailymed/), and the [EMA cyproterone referral](https://www.ema.europa.eu/en/medicines/human/referrals/cyproterone-acetate). The original estradiol model is unchanged.

参数参考公开说明书与药代数据库：[DrugBank CPA（DB04839）](https://go.drugbank.com/drugs/DB04839)、[螺内酯（DB00421）](https://go.drugbank.com/drugs/DB00421)、[比卡鲁胺（DB01128）](https://go.drugbank.com/drugs/DB01128)、[DailyMed 说明书](https://dailymed.nlm.nih.gov/dailymed/) 与 [EMA 环丙孕酮评估](https://www.ema.europa.eu/en/medicines/human/referrals/cyproterone-acetate)。原有雌二醇模型未改动。

---

## Features 功能

- **Multi-Route Simulation**: Supports Injection (Valerate, Benzoate, Cypionate, Enanthate), Oral, Sublingual, Gel, and Patches.

  **多给药途径模拟**：支持注射（戊酸酯 Valerate、苯甲酸酯 Benzoate、环戊丙酸酯 Cypionate、庚酸酯 Enanthate）、口服、舌下、凝胶以及贴片等多种给药方式。

- **Antiandrogen Simulation**: Oral cyproterone acetate, spironolactone, and bicalutamide can be tracked alongside estradiol, each with its own native unit and chart axis.

  **抗雄药物模拟**：可在雌二醇之外记录口服醋酸环丙孕酮、螺内酯与比卡鲁胺，并使用各自的单位和图表坐标轴。

- **Real-time Visualization**: Interactive charts showing estimated estradiol concentration (pg/mL) over time.

  **实时可视化**：通过交互式图表展示随时间变化的雌二醇估算浓度（pg/mL）。

- **Sublingual Guidance**: Detailed "Hold Time" and absorption parameter (θ) guidance based on strict medical modeling.

  **舌下服用指导**：基于严格的医学建模，提供详细的"含服时间（Hold Time）"与吸收参数（θ）参考。

- **Privacy First**: All data is stored entirely in your browser's `localStorage`. No data is ever sent to a server.

  **隐私优先**：所有数据都完全存储在你浏览器的 `localStorage` 中，绝不会发送到任何服务器。

- **Internationalization**: Native support for **Simplified Chinese**, **English**, **Cantonese**, **Russian**, **Ukrainian**, and more.

  **多语言支持**：原生支持简体中文、英语、粤语、俄语、乌克兰语等多语言界面。

---

## 🧪 Run Locally 本地运行

This project is built with **React** and **TypeScript**, bundled with [Vite](https://vitejs.dev/).

本项目基于 **React** 与 **TypeScript** 构建，使用 [Vite](https://vitejs.dev/) 打包。

1. **Clone the repository 克隆仓库**

   ```bash
   git clone https://github.com/SmirnovaOyama/Oyama-s-HRT-Tracker.git
   cd Oyama-s-HRT-Tracker
   ```

2. **Install dependencies 安装依赖**

   ```bash
   # using npm
   npm install

   # or using pnpm
   pnpm install
   ```

3. **Start the dev server 运行项目**

   ```bash
   npm run dev
   # or: pnpm dev
   ```

   Then open <http://localhost:3000> in your browser.

   然后在浏览器中打开 <http://localhost:3000>。

---

## Deployment & Hosting 部署与托管

You are **very welcome** to deploy this application to your own personal website, blog, or server!

我们**非常欢迎**你将此应用部署到自己的个人网站、博客或服务器上！

We want this tool to be accessible to everyone who needs it. You do not need explicit permission to host it.

我们希望所有需要这款工具的人都能方便地使用它。你无需额外获得授权即可自行托管与部署。

**Attribution Requirement 署名要求**

If you deploy this app publicly, please: / 如果你将该应用公开部署，请：

1. **Keep the original algorithm credits**: Visibly link back to the [HRT-Recorder-PKcomponent-Test](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test) repository.

   **保留原始算法的鸣谢信息**：在显眼位置添加指向 [HRT-Recorder-PKcomponent-Test](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test) 仓库的链接。

2. **Respect the license**: Ensure you follow any licensing terms associated with the original algorithm code.

   **遵守许可协议**：确保你遵循原始算法代码所适用的全部许可条款。

---

I wish you a smooth transition and Happy Estimating! 🏳️‍⚧️

祝你性转顺利，快乐估测(>^ω^<)

同时，祝所有用此 webapp 的停经期女性身体健康 ❤️
At the same time, I wish good health to all the women using this web app who are going through menopause. ❤️

---

## TODO

- [ ] 2FA

---

## License 许可

本项目遵守 MIT License。See [LICENSE](./LICENSE) for details.
