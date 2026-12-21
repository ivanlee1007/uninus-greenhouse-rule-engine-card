# UNiNUS Greenhouse Rule Engine Card

![預覽](assets/preview.png)

UNiNUS 溫室規則引擎（`uninus_greenhouse_rule_engine`）的 Lovelace 管理卡片：
群組、規則鏈、門檻值、紀錄、dry-run、匯出／匯入——沿用家族已驗證的
design-A 密集表格語言，零運行時依賴（esbuild 打包）。

- 元素：`uninus-greenhouse-rule-engine-card`（picker 型別：`custom:uninus-greenhouse-rule-engine-card`）
- 管理式卡片：設定在卡片上（entry 選擇），無視覺編輯器
- 配套整合：`uninus_greenhouse_rule_engine`（HACS）

## 開發

```bash
npm install        # esbuild（僅開發期）
npm test           # node --test（model 層單元測試）
npm run build      # → uninus-greenhouse-rule-engine-card.js
```

版本 0.1.0 — M3 進行中：model 層（payload↔編輯器列映射、驗證、範本、
紀錄／命中格式化）已落地並通過單元測試；卡片 UI 與實機驗證隨後。